import { NextResponse } from "next/server";
import { ApiAuthError, apiErrorResponse, requireRequestAuth } from "@/lib/api-auth";
import { distributedRateLimit } from "@/lib/rate-limit";
import { isUuid } from "@/lib/validation";
import { notifyHost } from "@/lib/visitors/service";

/** Sends the arrival email again. The recipient always comes from the visit. */
export async function POST(request: Request) {
  try {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
      roles: ["guard", "company_admin"],
      requireCompany: true,
    });
    const body = await request.json().catch(() => null);
    if (!isUuid(body?.visitorId)) throw new ApiAuthError("Visitor not found.", 404);

    const rate = await distributedRateLimit(`notify-host:${body.visitorId}`, 3, 10 * 60_000);
    if (!rate.allowed) throw new ApiAuthError("The host was already told. Try again later.", 429);

    const sent = await notifyHost(supabaseAdmin, ctx.companyId!, body.visitorId, ctx);
    return sent
      ? NextResponse.json({ success: true })
      : NextResponse.json({ error: "The host could not be notified by email." }, { status: 502 });
  } catch (error) {
    return apiErrorResponse(error, "The host could not be notified.");
  }
}
