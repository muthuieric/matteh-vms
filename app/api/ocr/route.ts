import { NextResponse } from "next/server";
import { ApiAuthError, apiErrorResponse } from "@/lib/api-auth";
import { logAudit } from "@/lib/audit-log";
import { distributedRateLimit } from "@/lib/rate-limit";
import { readImage } from "@/lib/storage";
import { requireVisitorActor } from "@/lib/visitors/access";
import { isIdScanConfigured, scanKenyanId } from "@/lib/visitors/id-scan";

/**
 * Reads the full name and ID number from a photo of a Kenyan national ID, for the form to
 * fill in. The photo stays in memory and is never stored.
 */
export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const { supabaseAdmin, companyId, staff } = await requireVisitorActor(
      request,
      formData.get("companyId"),
      { scope: "ocr", perMinute: 5 }
    );

    if (!isIdScanConfigured()) {
      throw new ApiAuthError("ID scanning is not set up. Type the details below.", 503);
    }

    // Every scan is paid for, and signed-in staff have no limit of their own.
    const rate = await distributedRateLimit(`ocr-company:${companyId}`, 30, 60_000);
    if (!rate.allowed) {
      throw new ApiAuthError("Too many ID scans at once. Type the details below.", 429);
    }

    const data = await scanKenyanId(await readImage(formData.get("file")));

    // Audit the scan without the values that were read.
    await logAudit(supabaseAdmin, {
      company_id: companyId,
      actor_id: staff?.userId,
      actor_role: staff?.role ?? "visitor",
      action: "ID_SCANNED",
      resource_type: "ocr",
      metadata: { has_id: Boolean(data.id_number), has_name: Boolean(data.full_name) },
    });

    return NextResponse.json(
      { success: true, data },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return apiErrorResponse(error, "The card could not be read. Type the details below.");
  }
}
