import { NextResponse } from "next/server";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { requireRequestAuth, assertCompanyAccess, apiErrorResponse } from "@/lib/api-auth";
import { isUuid } from "@/lib/validation";

// Initialize Cloudflare R2
const s3Client = new S3Client({
  region: "auto",
  endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
  },
});

// SECURITY: Define exact allowed types and a strict size limit (5MB)
const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_FILE_SIZE = 5 * 1024 * 1024;

function safeExtension(mime: string): string {
  const map: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  };
  return map[mime] || "bin";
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

    const publicUrl = `${process.env.R2_PUBLIC_URL}/${safeFileName}`;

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

    return NextResponse.json({ success: true, url: publicUrl });
  } catch (error) {
    return apiErrorResponse(error, "Failed to process upload");
  }
}
