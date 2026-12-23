import { NextResponse } from "next/server";
import { ApiAuthError, apiErrorResponse } from "@/lib/api-auth";
import { distributedRateLimit } from "@/lib/rate-limit";
import { requireVisitorActor } from "@/lib/visitors/access";
import { createVisitor } from "@/lib/visitors/service";

/** Registers a visitor from the public pages or the guard dashboard. */
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") throw new ApiAuthError("Invalid request.", 400);

    const { supabaseAdmin, companyId, staff } = await requireVisitorActor(request, body.companyId, {
      scope: "visitor-register",
      perMinute: 10,
    });
    if (!staff) {
      const rate = await distributedRateLimit(`visitor-register:${companyId}`, 300, 60 * 60_000);
      if (!rate.allowed) {
        throw new ApiAuthError("Self check-in is busy. Please speak to the guard.", 429);
      }
    }

    // A visitor registered at the gate is texted a code at once. Visitors on their own phone, and visits
    // booked ahead, get a pass to show at the gate.
    const visitor = await createVisitor(supabaseAdmin, companyId, body, staff, {
      issuePass: !staff || Boolean(body.visitDate),
      textCode: staff?.role === "guard" || staff?.role === "company_admin",
      preRegistration: body.preRegistration === true,
    });
    return NextResponse.json({ success: true, visitor }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, "The visitor could not be registered. Please speak to the guard.");
  }
}
