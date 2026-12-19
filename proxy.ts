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
    })
  : null;

const apiRatelimit = redis
  ? new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(60, "1 m"),
      prefix: "karibu-vms:api-ratelimit",
    })
  : null;

const AUTH_ROUTES = ["/login", "/register", "/forgot-password", "/reset-password"];

// Public API routes that do not require bearer-token auth (rate-limited/signature protected)
const PUBLIC_API_PREFIXES = [
  "/api/register",
  "/api/sms",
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

function hasSupabaseAuthCookie(req: NextRequest): boolean {
  const cookieHeader = req.headers.get("cookie") || "";
  return cookieHeader.includes("sb-") && cookieHeader.includes("auth-token");
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const ip = getClientIp(request);
  const response = NextResponse.next();

  // --- Auth route rate limiting ---
  if (isAuthRoute(pathname) && ratelimit) {
    const { success, limit, remaining, reset } = await ratelimit.limit(`auth:${ip}`);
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
  if (pathname.startsWith("/api/") && apiRatelimit) {
    const { success, limit, remaining, reset } = await apiRatelimit.limit(`api:${ip}`);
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
    // All other API routes perform bearer-token validation via requireRequestAuth().
    // Reject early if no Supabase session cookie is present.
    if (!hasSupabaseAuthCookie(request)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return response;
  }

  // --- Dashboard page route protection ---
  if (pathname.startsWith("/dashboard/")) {
    if (!hasSupabaseAuthCookie(request)) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("callbackUrl", pathname);
      return NextResponse.redirect(loginUrl);
    }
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
