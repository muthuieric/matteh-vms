import {
  DeleteObjectsCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { ApiAuthError } from "@/lib/api-auth";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const PHOTO_URL_TTL_SECONDS = 15 * 60;
const PHOTO_FOLDER = "visitor-photos";
const LOGO_FOLDER = "company-logos";

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

let cachedClient: S3Client | null = null;

function storage(): { client: S3Client; bucket: string } {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET_NAME) {
    throw new Error("Photo storage is not configured (R2_* variables).");
  }
  cachedClient ??= new S3Client({
    region: "auto",
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
  });
  return { client: cachedClient, bucket: R2_BUCKET_NAME };
}

function hasImageSignature(bytes: Buffer, mime: string): boolean {
  switch (mime) {
    case "image/jpeg":
      return bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
    case "image/png":
      return bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    case "image/webp":
      return (
        bytes.subarray(0, 4).toString("latin1") === "RIFF" &&
        bytes.subarray(8, 12).toString("latin1") === "WEBP"
      );
    default:
      return false;
  }
}

/** Validates type, size and content of an uploaded image. */
export async function readImage(file: unknown): Promise<{ bytes: Buffer; mime: string }> {
  if (!(file instanceof File) || file.size === 0) throw new ApiAuthError("Missing image file.", 400);
  if (file.size > MAX_IMAGE_BYTES) {
    throw new ApiAuthError("File too large. Maximum size is 5MB.", 413);
  }
  if (!EXTENSIONS[file.type]) {
    throw new ApiAuthError("Invalid file type. Only JPG, PNG, and WebP are allowed.", 415);
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!hasImageSignature(bytes, file.type)) {
    throw new ApiAuthError("File content does not match its type.", 415);
  }
  return { bytes, mime: file.type };
}

async function putImage(
  folder: string,
  companyId: string,
  image: { bytes: Buffer; mime: string }
): Promise<string> {
  const { client, bucket } = storage();
  const name = `${crypto.randomUUID()}.${EXTENSIONS[image.mime]}`;
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: `${folder}/${companyId}/${name}`,
      Body: image.bytes,
      ContentType: image.mime,
    })
  );
  return name;
}

/** Stores a visitor photo and returns its object key. */
export async function storeVisitorPhoto(
  companyId: string,
  image: { bytes: Buffer; mime: string }
): Promise<string> {
  return `${PHOTO_FOLDER}/${companyId}/${await putImage(PHOTO_FOLDER, companyId, image)}`;
}

export function isVisitorPhotoKey(key: string, companyId: string): boolean {
  const prefix = `${PHOTO_FOLDER}/${companyId}/`;
  return key.startsWith(prefix) && /^[\w-]+\.(jpg|png|webp)$/.test(key.slice(prefix.length));
}

/** A link that expires after 15 minutes. Create one per read; never store it. */
export async function visitorPhotoUrl(key: string | null | undefined): Promise<string | null> {
  if (!key) return null;
  const { client, bucket } = storage();
  // The presigner ships its own copy of the client types; the runtime is the same.
  return getSignedUrl(client as never, new GetObjectCommand({ Bucket: bucket, Key: key }), {
    expiresIn: PHOTO_URL_TTL_SECONDS,
  });
}

export async function deletePhotos(keys: (string | null | undefined)[]): Promise<void> {
  const unique = [...new Set(keys.filter((key): key is string => Boolean(key)))];
  if (unique.length === 0) return;

  const { client, bucket } = storage();
  for (let i = 0; i < unique.length; i += 1000) {
    const result = await client.send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: { Objects: unique.slice(i, i + 1000).map((Key) => ({ Key })), Quiet: true },
      })
    );
    if (result.Errors?.length) {
      throw new Error(`${result.Errors.length} photo(s) could not be deleted from storage.`);
    }
  }
}

/** Lists one page of photo keys last written before the given time. */
export async function listPhotosBefore(
  cutoff: Date,
  continuationToken?: string
): Promise<{ keys: string[]; next?: string }> {
  const { client, bucket } = storage();
  const page = await client.send(
    new ListObjectsV2Command({
      Bucket: bucket,
      Prefix: `${PHOTO_FOLDER}/`,
      ContinuationToken: continuationToken,
    })
  );
  const keys = (page.Contents ?? [])
    .filter((object) => object.Key && object.LastModified && object.LastModified < cutoff)
    .map((object) => object.Key!);
  return { keys, next: page.NextContinuationToken };
}

/** Stores a logo and returns the permanent address the app serves it from. */
export async function storeCompanyLogo(
  companyId: string,
  image: { bytes: Buffer; mime: string }
): Promise<string> {
  return `/api/logos/${companyId}/${await putImage(LOGO_FOLDER, companyId, image)}`;
}

export async function readCompanyLogo(
  companyId: string,
  name: string
): Promise<{ body: ReadableStream; mime: string } | null> {
  const { client, bucket } = storage();
  try {
    const object = await client.send(
      new GetObjectCommand({ Bucket: bucket, Key: `${LOGO_FOLDER}/${companyId}/${name}` })
    );
    if (!object.Body) return null;
    return {
      body: object.Body.transformToWebStream(),
      mime: object.ContentType ?? "application/octet-stream",
    };
  } catch (error) {
    if (error instanceof Error && error.name === "NoSuchKey") return null;
    throw error;
  }
}
