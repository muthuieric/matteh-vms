import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/api-auth";
import { logAudit } from "@/lib/audit-log";
import { readImage } from "@/lib/storage";
import { requireVisitorActor } from "@/lib/visitors/access";

const OCR_SPACE_URL = "https://api.ocr.space/parse/image";

/** Reads the name and number from an ID photo. The image is not stored here. */
export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const { supabaseAdmin, companyId, staff } = await requireVisitorActor(
      request,
      formData.get("companyId"),
      { scope: "ocr", perMinute: 5 }
    );

    const ocrApiKey = process.env.OCR_SPACE_API_KEY;
    if (!ocrApiKey || ocrApiKey === "helloworld") {
      return NextResponse.json({ error: "ID scanning is not configured." }, { status: 503 });
    }

    const image = await readImage(formData.get("file"));
    const dataUrl = `data:${image.mime};base64,${image.bytes.toString("base64")}`;

    const ocrFormData = new FormData();
    ocrFormData.append("base64Image", dataUrl);
    ocrFormData.append("language", "eng");
    ocrFormData.append("isOverlayRequired", "false");

    const response = await fetch(OCR_SPACE_URL, {
      method: "POST",
      headers: {
        apikey: ocrApiKey,
      },
      body: ocrFormData,
      signal: AbortSignal.timeout(20_000),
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
    await logAudit(supabaseAdmin, {
      company_id: companyId,
      actor_id: staff?.userId,
      actor_role: staff?.role ?? "visitor",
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
