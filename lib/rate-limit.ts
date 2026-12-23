import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

type Bucket = { count: number; resetAt: number };

const store = new Map<string, Bucket>();
const MAX_LOCAL_KEYS = 5000;

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  resetAt: number;
};

const upstashRedis =
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
    ? new Redis({
        url: process.env.UPSTASH_REDIS_REST_URL,
        token: process.env.UPSTASH_REDIS_REST_TOKEN,
      })
    : null;

// A slow Redis must not hold up a visitor at the gate.
const REDIS_TIMEOUT_MS = 1000;

const limiterCache = new Map<string, Ratelimit>();

function getUpstashLimiter(limit: number, windowMs: number): Ratelimit | null {
  if (!upstashRedis) return null;
  const seconds = Math.max(1, Math.ceil(windowMs / 1000));
  const cacheKey = `${limit}:${seconds}`;
  let instance = limiterCache.get(cacheKey);
  if (!instance) {
    instance = new Ratelimit({
      redis: upstashRedis,
      limiter: Ratelimit.slidingWindow(limit, `${seconds} s`),
      prefix: "matteh-vms:rl",
      timeout: REDIS_TIMEOUT_MS,
    });
    limiterCache.set(cacheKey, instance);
  }
  return instance;
}

function pruneExpired(now: number): void {
  if (store.size < MAX_LOCAL_KEYS) return;
  for (const [k, v] of store.entries()) {
    if (now >= v.resetAt) store.delete(k);
  }
  if (store.size >= MAX_LOCAL_KEYS) {
    store.clear();
  }
}

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  pruneExpired(now);
  const existing = store.get(key);

  if (!existing || now >= existing.resetAt) {
    const resetAt = now + windowMs;
    store.set(key, { count: 1, resetAt });
    return { allowed: true, remaining: limit - 1, resetAt };
  }

  existing.count += 1;
  const allowed = existing.count <= limit;
  return {
    allowed,
    remaining: Math.max(0, limit - existing.count),
    resetAt: existing.resetAt,
  };
}

export async function distributedRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<RateLimitResult> {
  const upstash = getUpstashLimiter(limit, windowMs);
  if (upstash) {
    try {
      const res = await upstash.limit(key);
      // On a timeout Upstash reports success; the local limit decides instead.
      if (res.reason !== "timeout") {
        return {
          allowed: res.success,
          remaining: res.remaining,
          resetAt: res.reset,
        };
      }
    } catch {
      // Fallback to local memory rate limit if Redis is transiently unreachable
    }
  }
  return rateLimit(key, limit, windowMs);
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "unknown";
}

export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  return {
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000)),
  };
}
