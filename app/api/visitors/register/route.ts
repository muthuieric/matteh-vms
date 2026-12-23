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
    // A booking page left open must not put someone in today's queue who is not here.
    if (body.visitDate || body.preRegistration) {
      throw new ApiAuthError(
        "Visits can no longer be booked ahead. Please register at the gate when you arrive.",
        410
      );
    }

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

    const visitor = await createVisitor(supabaseAdmin, companyId, body, staff);
    return NextResponse.json({ success: true, visitor }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, "The visitor could not be registered. Please speak to the guard.");
  }
}
