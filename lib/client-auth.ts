"use client";

import { authedFetch } from "@/lib/client-api";
import { supabase } from "@/lib/supabase";

/**
 * The only sign-out used by the app: ends the admin email verification on the
 * server, then the Supabase session. A server failure does not keep the user
 * signed in, because the verification is unusable without its session.
 */
export async function signOut(): Promise<void> {
  await authedFetch("/api/auth/sign-out", { method: "POST" }).catch((error: unknown) => {
    console.warn("Admin verification could not be ended on the server:", error);
  });
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

/** Changes the signed-in user's password. Throws with a message for the user. */
export async function changePassword(input: {
  password: string;
  currentPassword?: string;
}): Promise<void> {
  const response = await authedFetch("/api/auth/password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (response.ok) return;
  const result = (await response.json().catch(() => null)) as { error?: string } | null;
  throw new Error(result?.error || "Your password could not be changed.");
}
