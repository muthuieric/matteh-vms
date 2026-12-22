import { NextResponse } from "next/server";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { isUuid } from "@/lib/validation";

// Initialize Cloudflare R2 (private bucket, no public access)
const s3Client = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
  },
});

// SECURITY: Exact allowed MIME types + strict size limit (5MB)
const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_FILE_SIZE = 5 * 1024 * 1024;
// Short-lived signed URL lifetime (seconds)
const SIGNED_URL_TTL_SECONDS = 900; // 15 minutes

// Magic-byte signatures for allowed image types (defense in depth against MIME spoofing)
const MAGIC_BYTES: Record<string, Buffer[]> = {
  "image/jpeg": [Buffer.from([0xff, 0xd8, 0xff])],
  "image/png": [Buffer.from([0x89, 0x50, 0x4e, 0x47])],
  "image/webp": [
    Buffer.from([0x52, 0x49, 0x46, 0x46]), // RIFF
    Buffer.from([0x57, 0x45, 0x42, 0x50]), // WEBP at offset 8
  ],
};

function safeExtension(mime: string): string {
  const map: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  };
  return map[mime] || "bin";
}

function hasValidMagicBytes(buffer: Buffer, mime: string): boolean {
  const signatures = MAGIC_BYTES[mime];
  if (!signatures) return false;
  // Some signatures (WEBP) appear at a fixed offset rather than the start.
  if (mime === "image/webp") {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).equals(signatures[0]) &&
      buffer.subarray(8, 12).equals(signatures[1])
    );
  }
  return signatures.some((sig) => buffer.subarray(0, sig.length).equals(sig));
}

export async function POST(request: Request) {
  try {
    // Require authenticated staff; company ownership verified below.
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["guard", "company_admin", "super_admin", "host"],
      requireCompany: true,
    });

    const formData = await request.formData();
    const file = formData.get("file") as File;
    const bodyCompanyId = formData.get("companyId") as string;

    if (!file) {
      return NextResponse.json({ error: "Missing file" }, { status: 400 });
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "File too large. Maximum size is 5MB." }, { status: 413 });
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return NextResponse.json({ error: "Invalid file type. Only JPG, PNG, and WebP are allowed." }, { status: 415 });
    }

    // Never trust client-supplied companyId; use the caller's own company.
    const companyId = ctx.companyId;
    if (!companyId || !isUuid(companyId)) {
      return NextResponse.json({ error: "Company context required" }, { status: 403 });
    }
    if (bodyCompanyId && bodyCompanyId !== companyId) {
      return NextResponse.json({ error: "companyId does not match your company" }, { status: 403 });
    }

    // Assert the caller's company (defense in depth).
    assertCompanyAccess(ctx, companyId);

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Magic-byte validation: reject files whose content does not match the declared MIME.
    if (!hasValidMagicBytes(buffer, file.type)) {
      return NextResponse.json({ error: "File content does not match declared type." }, { status: 415 });
    }

    // Sanitize filename: no user-controlled path segments.
    const fileExtension = safeExtension(file.type);
    const safeFileName = `visitor-photos/${companyId}/${Date.now()}-${crypto.randomUUID()}.${fileExtension}`;

    await s3Client.send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME,
        Key: safeFileName,
        Body: buffer,
        ContentType: file.type,
      })
    );

    // Generate a short-lived signed URL for private (non-public) bucket access.
    const getObjectCommand = new GetObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      Key: safeFileName,
    });
    const signedUrl = await getSignedUrl(s3Client as never, getObjectCommand, {
      expiresIn: SIGNED_URL_TTL_SECONDS,
    });

    await supabaseAdmin
      .from("audit_logs")
      .insert({
        company_id: companyId,
        actor_id: ctx.userId,
        actor_role: ctx.role,
        action: "VISITOR_PHOTO_UPLOADED",
        resource_type: "upload",
        metadata: { content_type: file.type, size: file.size },
      });

    return NextResponse.json({
      success: true,
      url: signedUrl,
      key: safeFileName,
      expiresIn: SIGNED_URL_TTL_SECONDS,
    });
  } catch (error) {
    return apiErrorResponse(error, "Failed to process upload");
  }
}
