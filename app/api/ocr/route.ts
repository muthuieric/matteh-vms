import { NextResponse } from "next/server";
import { requireRequestAuth, apiErrorResponse } from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { isUuid } from "@/lib/validation";

const OCR_SPACE_URL = "https://api.ocr.space/parse/image";

export async function POST(req: Request) {
  try {
    // Rate limit OCR (expensive external call) per IP.
    const ip = getClientIp(req);
    const ocrRate = rateLimit(`ocr:${ip}`, 20, 60_000);
    if (!ocrRate.allowed) {
      return NextResponse.json({ error: "Too many OCR requests. Try again later." }, { status: 429 });
    }

    // Require authenticated staff for ID scanning (collects PII).
    const { ctx, supabaseAdmin } = await requireRequestAuth(req, {
      roles: ["guard", "company_admin", "super_admin", "host"],
      requireCompany: true,
    });

    const ocrApiKey = process.env.OCR_SPACE_API_KEY;
    if (!ocrApiKey || ocrApiKey === "helloworld") {
      return NextResponse.json({ error: "OCR service is not configured." }, { status: 500 });
    }

    const formData = await req.formData();
    const file = formData.get("file") as File;
    const bodyCompanyId = formData.get("companyId") as string;

    if (!file) {
      return NextResponse.json({ error: "No image file provided" }, { status: 400 });
    }

    const MAX_FILE_SIZE = 5 * 1024 * 1024;
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "File too large. Maximum size is 5MB." }, { status: 413 });
    }

    const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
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

    const arrayBuffer = await file.arrayBuffer();
    const base64Image = Buffer.from(arrayBuffer).toString("base64");
    const dataUrl = `data:${file.type};base64,${base64Image}`;

    const ocrFormData = new FormData();
    ocrFormData.append("base64Image", dataUrl);
    ocrFormData.append("language", "eng");
    ocrFormData.append("isOverlayRequired", "false");

    const response = await fetch(OCR_SPACE_URL, {
      method: "POST",
      headers: {
        apikey: ocrApiKey,
      },
      body: ocrFormData as unknown as BodyInit,
    });

    const result = await response.json();

    if (!result || result.IsErroredOnProcessing || !result.ParsedResults || result.ParsedResults.length === 0) {
      // Do NOT log raw OCR output (may contain PII).
      return NextResponse.json({ error: "OCR Processing Failed" }, { status: 400 });
    }

    const fullText = result.ParsedResults[0].ParsedText || "";

    // Extract ID Number (standard 7 or 8 digit ID)
    const idRegex = /\b\d{7,8}\b/;
    const idMatch = fullText.match(idRegex);
    const extractedId = idMatch ? idMatch[0] : "";

    // Extract Name
    let extractedName = "";
    const lines = fullText.split("\n").map((line: string) => line.trim()).filter((line: string) => line.length > 0);
    for (let i = 0; i < lines.length; i++) {
      const upperLine = lines[i].toUpperCase();
      if (upperLine.includes("FULL NAMES") || upperLine.includes("NAMES") || upperLine.includes("NAME")) {
        if (upperLine.includes(":") && upperLine.split(":")[1].trim().length > 0) {
          extractedName = lines[i].split(":")[1].trim();
          break;
        } else if (lines[i + 1]) {
          extractedName = lines[i + 1].replace(/[^a-zA-Z\s]/g, "").trim();
          break;
        }
      }
    }

    // Audit the OCR event without logging the extracted PII values.
    await supabaseAdmin
      .from("audit_logs")
      .insert({
        company_id: companyId,
        actor_id: ctx.userId,
        actor_role: ctx.role,
        action: "ID_SCANNED",
        resource_type: "ocr",
        metadata: { has_id: Boolean(extractedId), has_name: Boolean(extractedName) },
      });

    return NextResponse.json({
      success: true,
      data: { name: extractedName, id_number: extractedId },
    });
  } catch (error) {
    return apiErrorResponse(error, "Failed to process ID image");
  }
}
