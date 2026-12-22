import { NextResponse } from "next/server";
import { SupabaseClient, createClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  getOtpCookieValue,
  isAdminEmailOtpEnabled,
  isAdminRole,
  verifyOtpCookieValue,
} from "@/lib/auth/otp";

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
};

export class ApiAuthError extends Error {
  status: number;

  constructor(message: string, status = 403) {
    super(message);
    this.name = "ApiAuthError";
    this.status = status;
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

export async function getAuthContextFromToken(
  supabaseAdmin: SupabaseClient,
  token: string
): Promise<AuthContext | null> {
  const supabaseAnon = getAnonClient();
  const { data: { user }, error } = await supabaseAnon.auth.getUser(token);
  if (error || !user) return null;

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("role, company_id, gate_id")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) return null;

  return {
    userId: user.id,
    role: normalizeRole(profile.role),
    companyId: profile.company_id ?? null,
    gateId: profile.gate_id ?? null,
    email: user.email ?? null,
  };
}

export async function getAuthContext(
  supabase: SupabaseClient
): Promise<AuthContext | null> {
  const { data: userData } = await supabase.auth.getUser();
  const user = userData?.user;
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, company_id, gate_id")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) return null;

  return {
    userId: user.id,
    role: normalizeRole(profile.role),
    companyId: profile.company_id ?? null,
    gateId: profile.gate_id ?? null,
    email: user.email ?? null,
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

export async function requireAuth(
  supabase: SupabaseClient
): Promise<AuthContext> {
  const ctx = await getAuthContext(supabase);
  if (!ctx) throw new ApiAuthError("Unauthorized", 401);
  return ctx;
}

export async function requireRole(
  supabase: SupabaseClient,
  roles: Role[]
): Promise<AuthContext> {
  const ctx = await requireAuth(supabase);
  const allowed = normalizeAllowedRoles(roles);
  if (!allowed.includes(ctx.role)) {
    throw new ApiAuthError("Forbidden: insufficient role", 403);
  }
  return ctx;
}

export async function requireRequestAuth(
  request: Request,
  options: {
    roles?: Role[];
    companyId?: string | null;
    requireCompany?: boolean;
    skipAdminOtp?: boolean;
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

  if (
    !options.skipAdminOtp &&
    isAdminEmailOtpEnabled() &&
    isAdminRole(ctx.role) &&
    !verifyOtpCookieValue(getOtpCookieValue(request), ctx.userId)
  ) {
    throw new ApiAuthError("Admin email verification required", 403);
  }

  return { ctx, supabaseAdmin };
}

export function apiErrorResponse(
  error: unknown,
  fallbackMessage = "Request failed."
): NextResponse {
  if (error instanceof ApiAuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.warn(fallbackMessage, error);
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}
