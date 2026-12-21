"use client";

import { supabase } from "@/lib/supabase";

/**
 * Retrieves the current Supabase access token for authenticated API calls.
 */
export async function getAccessToken(): Promise<string | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.access_token ?? null;
}

type CacheEntry = {
  expires: number;
  status: number;
  headers: Headers;
  body: string;
};

const apiGetCache = new Map<string, CacheEntry>();
const apiGetInflight = new Map<string, Promise<CacheEntry>>();

function stripHopByHop(headers: Headers): Headers {
  const copy = new Headers();
  headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (lower === "content-length" || lower === "transfer-encoding") return;
    copy.set(key, value);
  });
  return copy;
}

function entryToResponse(entry: CacheEntry): Response {
  return new Response(entry.body, {
    status: entry.status,
    headers: stripHopByHop(entry.headers),
  });
}

/**
 * Clears the GET cache. Called on every mutation (POST/PATCH/DELETE) so a
 * refreshed list is never served stale after a write.
 */
export function invalidateApiCache(prefix?: string): void {
  if (!prefix) {
    apiGetCache.clear();
    apiGetInflight.clear();
    return;
  }
  for (const key of [...apiGetCache.keys()]) {
    if (key.startsWith(prefix)) apiGetCache.delete(key);
  }
  for (const key of [...apiGetInflight.keys()]) {
    if (key.startsWith(prefix)) apiGetInflight.delete(key);
  }
}

/**
 * Wrapper around fetch that attaches the user's Supabase Bearer token.
 *
 * GET requests can opt into a short-lived client cache + in-flight dedupe via
 * `cacheTtlMs` (ms). Mutations and payment status checks never cache, and any
 * mutation invalidates all cached GETs.
 */
export async function authedFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
  options?: { cacheTtlMs?: number; cachePrefix?: string }
): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase();
  const ttl = options?.cacheTtlMs ?? 0;
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;

  // Mutations: never cache, invalidate all cached GETs.
  if (method !== "GET") {
    invalidateApiCache(options?.cachePrefix);
    const token = await getAccessToken();
    const headers = new Headers(init.headers);
    if (token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    return fetch(input, { ...init, headers, cache: "no-store" });
  }

  // GET without TTL: always fresh (no-store), used for live/payment data.
  if (ttl <= 0) {
    const token = await getAccessToken();
    const headers = new Headers(init.headers);
    if (token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    return fetch(input, { ...init, headers, cache: "no-store" });
  }

  // GET with TTL: serve from cache when valid, dedupe concurrent requests.
  const cacheKey = url;
  const cached = apiGetCache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return entryToResponse(cached);

  let pending = apiGetInflight.get(cacheKey);
  if (!pending) {
    pending = (async (): Promise<CacheEntry> => {
      const token = await getAccessToken();
      const headers = new Headers(init.headers);
      if (token && !headers.has("Authorization")) {
        headers.set("Authorization", `Bearer ${token}`);
      }
      const response = await fetch(url, { ...init, headers, cache: "no-store" });
      const body = await response.text();
      const entry: CacheEntry = {
        expires: response.ok ? Date.now() + ttl : 0,
        status: response.status,
        headers: stripHopByHop(response.headers),
        body,
      };
      apiGetInflight.delete(cacheKey);
      if (entry.expires > 0) apiGetCache.set(cacheKey, entry);
      return entry;
    })();
    apiGetInflight.set(cacheKey, pending);
  }

  const entry = await pending;
  return entryToResponse(entry);
}