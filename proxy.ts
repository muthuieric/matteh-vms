import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

// Security headers live in next.config.ts headers() (single source).
// This proxy handles rate limiting + auth protection for API/dashboard routes.

const upstashUrl = process.env.UPSTASH_REDIS_REST_URL;
const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;

const redis = upstashUrl && upstashToken
  ? new Redis({ url: upstashUrl, token: upstashToken })
  : null;

const ratelimit = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(5, "1 m"),
      prefix: "karibu-vms:ratelimit",
      timeout: 1000,
    })
  : null;

const apiRatelimit = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(60, "1 m"),
      prefix: "karibu-vms:api-ratelimit",
      timeout: 1000,
    })
  : null;

const LIMITER_ALERT_EVERY_MS = 60_000;
let lastLimiterAlert = 0;

/**
 * Null when Upstash answers with an error (quota used up, token revoked). The request
 * then goes on without this limit: a broken limiter must not close the gate or stop
 * PayHero callbacks. Routes that need a limit also have their own (lib/rate-limit.ts).
 */
async function checkLimit(limiter: Ratelimit, scope: "auth" | "api", ip: string) {
  try {
    return await limiter.limit(`${scope}:${ip}`);
  } catch (error) {
    const now = Date.now();
    if (now - lastLimiterAlert >= LIMITER_ALERT_EVERY_MS) {
      lastLimiterAlert = now;
      // Upstash repeats the command, which holds the caller's address. Leave that out.
      const message = error instanceof Error ? error.message.split(", command was")[0] : "unknown";
      console.error(
        JSON.stringify({ level: "error", event: "rate_limiter_unavailable", scope, message })
      );
    }
    return null;
  }
}

// This counts loads of these pages, not password attempts: the browser signs in with
// Supabase directly. See docs/runbooks/login-protection.md.
const AUTH_ROUTES = ["/login", "/register", "/forgot-password", "/reset-password"];

// Public API routes that do not require bearer-token auth (rate-limited/signature protected)
const PUBLIC_API_PREFIXES = [
  "/api/register",
  "/api/retention/cleanup", // cron-secret protected
  "/api/payhero/callback",  // signature protected
];

function isAuthRoute(pathname: string): boolean {
  return AUTH_ROUTES.some((route) => pathname.startsWith(route));
}

function isPublicApi(pathname: string): boolean {
  return PUBLIC_API_PREFIXES.some((p) => pathname.startsWith(p));
}

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "unknown";
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const ip = getClientIp(request);
  const response = NextResponse.next();

  // --- Auth route rate limiting ---
  const authLimit =
    isAuthRoute(pathname) && ratelimit ? await checkLimit(ratelimit, "auth", ip) : null;
  if (authLimit) {
    const { success, limit, remaining, reset } = authLimit;
    response.headers.set("X-RateLimit-Limit", String(limit));
    response.headers.set("X-RateLimit-Remaining", String(remaining));
    response.headers.set("X-RateLimit-Reset", String(Math.ceil(reset / 1000)));

    if (!success) {
      return new NextResponse(
        JSON.stringify({ error: "Too many requests. Please try again later." }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": String(Math.ceil((reset - Date.now()) / 1000)),
          },
        }
      );
    }
  }

  // --- API route rate limiting ---
  const apiLimit =
    pathname.startsWith("/api/") && apiRatelimit ? await checkLimit(apiRatelimit, "api", ip) : null;
  if (apiLimit) {
    const { success, limit, remaining, reset } = apiLimit;
    response.headers.set("X-RateLimit-Limit", String(limit));
    response.headers.set("X-RateLimit-Remaining", String(remaining));
    response.headers.set("X-RateLimit-Reset", String(Math.ceil(reset / 1000)));

    if (!success) {
      return new NextResponse(
        JSON.stringify({ error: "API rate limit exceeded. Please slow down." }),
        {
          status: 429,
          headers: {
            "Content-Type": "application/json",
            "Retry-After": String(Math.ceil((reset - Date.now()) / 1000)),
          },
        }
      );
    }
  }

  // --- API route auth protection ---
  if (pathname.startsWith("/api/")) {
    if (isPublicApi(pathname)) {
      return response;
    }
    // API routes perform their own bearer-token validation via requireRequestAuth().
    // The proxy does NOT reject on cookie absence here: client-side authedFetch sends
    // Authorization: Bearer <token> headers (not cookies), and fetch omits cookies by
    // default. Removing the cookie check lets Bearer-token requests reach route handlers.
    return response;
  }

  // --- Dashboard page route protection ---
  // NOTE: Sessions are stored in localStorage via @supabase/supabase-js, not
  // cookies. The proxy cannot see them, so we do NOT redirect here. Each
  // dashboard layout/client guard handles unauthenticated users after
  // Supabase hydrates from localStorage (avoiding redirect loops).
  if (pathname.startsWith("/dashboard/")) {
    return response;
  }

  return response;
}

export const config = {
  matcher: [
    "/login",
    "/register",
    "/forgot-password",
    "/reset-password",
    "/api/:path*",
    "/dashboard/:path*",
  ],
};
