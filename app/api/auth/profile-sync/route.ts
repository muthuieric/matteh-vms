import { NextResponse } from "next/server";
import { ApiAuthError, apiErrorResponse, getAnonClient, getBearerToken } from "@/lib/api-auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

/**
 * Returns the signed-in user's profile. It never creates one: user_metadata is
 * editable by the user and a matching email proves nothing about a role, so
 * profiles are only created by company registration and by administrators.
 */
export async function POST(request: Request) {
  try {
    const token = getBearerToken(request);
    if (!token) throw new ApiAuthError("Unauthorized", 401);
    const {
      data: { user },
      error: userError,
    } = await getAnonClient().auth.getUser(token);
    if (userError || !user) throw new ApiAuthError("Unauthorized", 401);

    const { data: profile, error } = await getSupabaseAdmin()
      .from("profiles")
      .select("id, company_id, role, full_name, email")
      .eq("id", user.id)
      .maybeSingle();
    if (error) throw error;
    if (!profile) {
      throw new ApiAuthError("This login has no profile. Contact your administrator.", 403);
    }
    return NextResponse.json({ success: true, profile });
  } catch (error) {
    return apiErrorResponse(error, "Failed to sync profile");
  }
}
