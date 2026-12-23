import { NextResponse } from "next/server";
import { SupabaseClient, createClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { hasVerifiedAdminOtp, isAdminEmailOtpEnabled, isAdminRole } from "@/lib/auth/otp";
import { reportOtpBypass } from "@/lib/auth/otp-bypass";
import { isCompanyLocked } from "@/lib/company-access";

export type Role =
  | "super_admin"
  | "superadmin"
  | "company_admin"
  | "company-admin"
  | "guard"
  | "host";

export type CanonicalRole = "super_admin" | "company_admin" | "guard" | "host";

export type AuthContext = {
  userId: string;
  role: CanonicalRole;
  companyId: string | null;
  gateId: string | null;
  email: string | null;
  /** Supabase auth session behind the access token. */
  sessionId: string | null;
  /** Most recent sign-in method Supabase recorded, for example "password". */
  authMethod: string | null;
  isArchived: boolean;
  isCompromised: boolean;
  mustChangePassword: boolean;
};

export type ApiErrorCode =
  | "account_disabled"
  | "password_change_required"
  | "company_locked"
  | "company_closed"
  | "admin_otp_required";

export class ApiAuthError extends Error {
  status: number;
  code?: ApiErrorCode;

  constructor(message: string, status = 403, code?: ApiErrorCode) {
    super(message);
    this.name = "ApiAuthError";
    this.status = status;
    this.code = code;
  }
}

export function normalizeRole(role: string | null | undefined): CanonicalRole {
  const r = (role || "").trim().toLowerCase();
  if (r === "superadmin" || r === "super_admin") return "super_admin";
  if (r === "company-admin" || r === "companyadmin" || r === "company_admin" || r === "admin") {
    return "company_admin";
  }
  if (r === "guard") return "guard";
  return "host";
}

function normalizeAllowedRoles(roles: Role[]): CanonicalRole[] {
  return roles.map((r) => normalizeRole(r));
}

export function getBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") || request.headers.get("Authorization");
  if (!header) return null;
  return header.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || null;
}

let cachedAnonClient: SupabaseClient | null = null;

export function getAnonClient(): SupabaseClient {
  if (!cachedAnonClient) {
    cachedAnonClient = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
  }
  return cachedAnonClient;
}

type SessionClaims = { sessionId: string | null; authMethod: string | null };

/** Reads claims from a token that Supabase Auth has already verified. */
function readSessionClaims(verifiedToken: string): SessionClaims {
  try {
    const payload: { session_id?: unknown; amr?: unknown } = JSON.parse(
      Buffer.from(verifiedToken.split(".")[1], "base64url").toString("utf8")
    );
    const methods = Array.isArray(payload.amr)
      ? (payload.amr as { method?: unknown; timestamp?: unknown }[])
      : [];
    const latest = [...methods].sort(
      (x, y) => (Number(y?.timestamp) || 0) - (Number(x?.timestamp) || 0)
    )[0];
    return {
      sessionId: typeof payload.session_id === "string" ? payload.session_id : null,
      authMethod: typeof latest?.method === "string" ? latest.method : null,
    };
  } catch {
    return { sessionId: null, authMethod: null };
  }
}

export async function getAuthContextFromToken(
  supabaseAdmin: SupabaseClient,
  token: string
): Promise<AuthContext | null> {
  const {
    data: { user },
    error,
  } = await getAnonClient().auth.getUser(token);
  if (error || !user) return null;

  const { data: profile, error: profileError } = await supabaseAdmin
    .from("profiles")
    .select("role, company_id, gate_id, is_archived, is_compromised, must_change_password")
    .eq("id", user.id)
    .maybeSingle();

  // A failed lookup is a server fault, not a signed-out user.
  if (profileError) throw profileError;
  if (!profile) return null;

  return {
    userId: user.id,
    role: normalizeRole(profile.role),
    companyId: profile.company_id ?? null,
    gateId: profile.gate_id ?? null,
    email: user.email ?? null,
    ...readSessionClaims(token),
    isArchived: Boolean(profile.is_archived),
    isCompromised: Boolean(profile.is_compromised),
    mustChangePassword: Boolean(profile.must_change_password),
  };
}

export function isSuperAdmin(ctx: AuthContext): boolean {
  return ctx.role === "super_admin";
}

export function assertCompanyAccess(
  ctx: AuthContext,
  companyId: string
): void {
  if (isSuperAdmin(ctx)) return;
  if (!ctx.companyId || ctx.companyId !== companyId) {
    throw new ApiAuthError("Forbidden: company access denied", 403);
  }
}

async function assertCompanyOpen(
  supabaseAdmin: SupabaseClient,
  ctx: AuthContext,
  allowLockedCompany: boolean
): Promise<void> {
  if (isSuperAdmin(ctx) || !ctx.companyId) return;

  const { data: company, error } = await supabaseAdmin
    .from("companies")
    .select("is_locked, hard_locked, deleted_at")
    .eq("id", ctx.companyId)
    .maybeSingle();
  if (error) throw error;

  if (!company || company.deleted_at) {
    throw new ApiAuthError("This company account is closed.", 403, "company_closed");
  }
  if (!allowLockedCompany && isCompanyLocked(company)) {
    throw new ApiAuthError(
      "This company account is locked. Only billing and support are available.",
      423,
      "company_locked"
    );
  }
}

/** Requires the admin email code for this sign-in session. */
export async function assertAdminOtp(
  supabaseAdmin: SupabaseClient,
  request: Request,
  ctx: AuthContext
): Promise<void> {
  if (!isAdminRole(ctx.role)) return;
  if (!isAdminEmailOtpEnabled()) {
    await reportOtpBypass(supabaseAdmin, ctx);
    return;
  }
  if (!(await hasVerifiedAdminOtp(supabaseAdmin, request, ctx))) {
    throw new ApiAuthError("Admin email verification required", 403, "admin_otp_required");
  }
}

export async function requireRequestAuth(
  request: Request,
  options: {
    roles?: Role[];
    companyId?: string | null;
    requireCompany?: boolean;
    /** Only for the OTP, sign-out and password routes. */
    skipAdminOtp?: boolean;
    /** Only for billing, support and the account routes. */
    allowLockedCompany?: boolean;
    /** Only for the password-change and sign-out routes. */
    allowPasswordChangeRequired?: boolean;
  } = {}
): Promise<{ ctx: AuthContext; supabaseAdmin: SupabaseClient }> {
  const token = getBearerToken(request);
  if (!token) {
    throw new ApiAuthError("Missing Authorization header", 401);
  }

  const supabaseAdmin = getSupabaseAdmin();
  const ctx = await getAuthContextFromToken(supabaseAdmin, token);
  if (!ctx) {
    throw new ApiAuthError("Unauthorized", 401);
  }

  if (ctx.isArchived || ctx.isCompromised) {
    throw new ApiAuthError(
      "This account is disabled. Contact your administrator.",
      403,
      "account_disabled"
    );
  }
  if (ctx.mustChangePassword && !options.allowPasswordChangeRequired) {
    throw new ApiAuthError(
      "Change your password before continuing.",
      403,
      "password_change_required"
    );
  }

  if (options.roles && options.roles.length > 0) {
    const allowed = normalizeAllowedRoles(options.roles);
    if (!allowed.includes(ctx.role)) {
      throw new ApiAuthError("Forbidden: insufficient role", 403);
    }
  }

  if (options.requireCompany && !ctx.companyId && !isSuperAdmin(ctx)) {
    throw new ApiAuthError("Company context required", 403);
  }

  if (options.companyId) {
    assertCompanyAccess(ctx, options.companyId);
  }

  await assertCompanyOpen(supabaseAdmin, ctx, options.allowLockedCompany ?? false);
  if (!options.skipAdminOtp) await assertAdminOtp(supabaseAdmin, request, ctx);

  return { ctx, supabaseAdmin };
}

export function apiErrorResponse(
  error: unknown,
  fallbackMessage = "Request failed."
): NextResponse {
  if (error instanceof ApiAuthError) {
    return NextResponse.json(
      { error: error.message, ...(error.code ? { code: error.code } : {}) },
      { status: error.status }
    );
  }
  console.warn(fallbackMessage, error);
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
