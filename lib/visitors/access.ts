import type { SupabaseClient } from "@supabase/supabase-js";
import {
  ApiAuthError,
  assertCompanyAccess,
  getBearerToken,
  requireRequestAuth,
  type AuthContext,
} from "@/lib/api-auth";
import { distributedRateLimit, getClientIp } from "@/lib/rate-limit";
import { createSignedToken, readSignedToken } from "@/lib/signed-token";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isUuid } from "@/lib/validation";
import { cleanVisitorCode, findVisitorIdByCode } from "@/lib/visitors/codes";

export const VISITOR_TOKEN_HEADER = "x-visitor-token";
const VISITOR_TOKEN_TTL_MS = 60 * 60 * 1000;

/** Lets a public visitor page call the visitor routes of one company for an hour. */
export function createVisitorAccessToken(companyId: string): string {
  return createSignedToken(
    "visitor-access",
    companyId,
    new Date(Date.now() + VISITOR_TOKEN_TTL_MS)
  );
}

export async function limitPublicCalls(
  request: Request,
  scope: string,
  perMinute: number
): Promise<void> {
  const rate = await distributedRateLimit(
    `public:${scope}:${getClientIp(request)}`,
    perMinute,
    60_000
  );
  if (!rate.allowed) {
    throw new ApiAuthError("Too many requests. Please wait a minute and try again.", 429);
  }
}

export type VisitorActor = {
  supabaseAdmin: SupabaseClient;
  companyId: string;
  /** Null for a visitor using a public page. */
  staff: AuthContext | null;
};

/**
 * Accepts signed-in staff of the company, or a public page holding a visitor
 * token for it. Public calls are rate limited per address.
 */
export async function requireVisitorActor(
  request: Request,
  companyId: unknown,
  options: { scope: string; perMinute: number }
): Promise<VisitorActor> {
  if (!isUuid(companyId)) throw new ApiAuthError("Invalid company.", 400);

  if (getBearerToken(request)) {
    const { ctx, supabaseAdmin } = await requireRequestAuth(request, { requireCompany: true });
    assertCompanyAccess(ctx, companyId);
    return { supabaseAdmin, companyId, staff: ctx };
  }

  await limitPublicCalls(request, options.scope, options.perMinute);
  if (readSignedToken("visitor-access", request.headers.get(VISITOR_TOKEN_HEADER) ?? "") !== companyId) {
    throw new ApiAuthError("This page has expired. Please reload it.", 401);
  }
  return { supabaseAdmin: getSupabaseAdmin(), companyId, staff: null };
}

/**
 * Guards and admins acting on one visitor. The company comes from the staff
 * member's own profile, so a visitor of another company is simply not found.
 */
export async function requireGateStaff(
  request: Request,
  params: Promise<{ id: string }>
): Promise<{
  supabaseAdmin: SupabaseClient;
  companyId: string;
  visitorId: string;
  staff: AuthContext;
}> {
  const { id: visitorId } = await params;
  const { ctx, supabaseAdmin } = await requireRequestAuth(request, {
    roles: ["guard", "company_admin"],
    requireCompany: true,
  });
  if (!isUuid(visitorId)) throw new ApiAuthError("Visitor not found.", 404);
  if (!ctx.companyId) throw new ApiAuthError("Company context required.", 403);
  return { supabaseAdmin, companyId: ctx.companyId, visitorId, staff: ctx };
}

/** Finds the checked-in visit behind a code typed on a public page. */
export async function requireVisitByCode(
  request: Request,
  scope: "checkout" | "host-confirm"
): Promise<{ actor: VisitorActor; body: Record<string, unknown>; visit: CodeVisit }> {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const actor = await requireVisitorActor(request, body?.companyId, { scope, perMinute: 10 });

  // Also limited per building, so changing address does not allow more guesses.
  const rate = await distributedRateLimit(`visit-code:${actor.companyId}`, 120, 60_000);
  if (!rate.allowed) {
    throw new ApiAuthError("Too many attempts. Please wait a minute and try again.", 429);
  }

  const code = cleanVisitorCode(body?.code);
  const visitorId = code
    ? await findVisitorIdByCode(actor.supabaseAdmin, actor.companyId, code)
    : null;
  if (!visitorId) throw new ApiAuthError("No active visit was found for this code.", 404);

  const { data, error } = await actor.supabaseAdmin
    .from("visitors")
    .select("id, name, purpose, checked_in_at, host_confirmed")
    .eq("id", visitorId)
    .eq("company_id", actor.companyId)
    .eq("status", "checked_in")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new ApiAuthError("No active visit was found for this code.", 404);
  return { actor, body: body!, visit: data };
}

type CodeVisit = {
  id: string;
  name: string;
  purpose: string | null;
  checked_in_at: string | null;
  host_confirmed: boolean | null;
};
