import { SupabaseClient, createClient } from "@supabase/supabase-js";

export type Role =
  | "super_admin"
  | "superadmin"
  | "company_admin"
  | "company-admin"
  | "guard"
  | "host";

export type AuthContext = {
  userId: string;
  role: Role;
  companyId: string | null;
  gateId: string | null;
};

function normalizeRole(role: string): Role {
  const r = (role || "").trim().toLowerCase();
  if (r === "superadmin" || r === "super_admin") return "super_admin";
  if (r === "company-admin" || r === "companyadmin") return "company_admin";
  return r as Role;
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
    companyId: profile.company_id,
    gateId: profile.gate_id,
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
  if (ctx.companyId !== companyId) {
    throw new Error("Forbidden: company access denied");
  }
}

export async function requireAuth(
  supabase: SupabaseClient
): Promise<AuthContext> {
  const ctx = await getAuthContext(supabase);
  if (!ctx) throw new Error("Unauthorized");
  return ctx;
}

export async function requireRole(
  supabase: SupabaseClient,
  roles: Role[]
): Promise<AuthContext> {
  const ctx = await requireAuth(supabase);
  if (!roles.includes(ctx.role)) {
    throw new Error("Forbidden: insufficient role");
  }
  return ctx;
}

export function getBearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") || request.headers.get("Authorization");
  if (!header) return null;
  return header.match(/^Bearer\s+(.+)$/i)?.[1] || null;
}

export async function getAuthContextFromToken(
  supabaseAdmin: SupabaseClient,
  token: string
): Promise<AuthContext | null> {
  const supabaseAnon = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
  const { data: { user } } = await supabaseAnon.auth.getUser(token);
  if (!user) return null;

  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("role, company_id, gate_id")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) return null;

  return {
    userId: user.id,
    role: normalizeRole(profile.role),
    companyId: profile.company_id,
    gateId: profile.gate_id,
  };
}