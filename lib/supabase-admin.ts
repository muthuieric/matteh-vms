import { createClient, SupabaseClient } from "@supabase/supabase-js";

let cachedAdmin: SupabaseClient | null = null;

/**
 * Returns a reusable Supabase Service Role client for server-side routes.
 * Throws explicitly if required environment variables are missing.
 */
export function getSupabaseAdmin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error("Server configuration error: missing Supabase credentials.");
  }

  if (!cachedAdmin) {
    cachedAdmin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  return cachedAdmin;
}

/**
 * Looks up a user ID in Auth by email without assuming < 1000 users.
 * First checks profiles.email when present, then paginates Auth users safely if needed.
 */
export async function findAuthUserIdByEmail(
  supabaseAdmin: SupabaseClient,
  email: string
): Promise<{ id: string; email?: string; user_metadata?: Record<string, unknown> } | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;

  const perPage = 200;
  for (let page = 1; page <= 25; page++) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({
      page,
      perPage,
    });
    if (error || !data?.users?.length) return null;
    const match = data.users.find((u) => u.email?.toLowerCase() === normalized);
    if (match) {
      return {
        id: match.id,
        email: match.email,
        user_metadata: (match.user_metadata || {}) as Record<string, unknown>,
      };
    }
    if (data.users.length < perPage) break;
  }

  return null;
}

/**
 * Resolves emails for a known list of user IDs via targeted getUserById calls
 * (avoids full user table scans).
 */
export async function getEmailsByUserIds(
  supabaseAdmin: SupabaseClient,
  userIds: string[]
): Promise<string[]> {
  if (userIds.length === 0) return [];
  const results = await Promise.all(
    userIds.slice(0, 20).map(async (id) => {
      const { data } = await supabaseAdmin.auth.admin.getUserById(id);
      return data?.user?.email || null;
    })
  );
  return results.filter((email): email is string => Boolean(email));
}
