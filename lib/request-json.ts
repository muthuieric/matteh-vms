"use client";

import { authedFetch } from "@/lib/client-api";

/**
 * Calls one of our routes as the signed-in user and returns its JSON.
 * Throws the route's own message, or `fallback` when there is none.
 */
export async function requestJson<T>(
  path: string,
  fallback: string,
  init: { method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown } = {},
  options?: { cacheTtlMs?: number }
): Promise<T> {
  const { body, method } = init;
  const isForm = body instanceof FormData;
  const response = await authedFetch(
    path,
    {
      method,
      headers: body && !isForm ? { "Content-Type": "application/json" } : undefined,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    },
    options
  );
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.error) throw new Error(result?.error || fallback);
  return result as T;
}
