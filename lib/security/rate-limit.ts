import {
  rateLimit,
  distributedRateLimit,
  getClientIp,
  rateLimitHeaders,
  type RateLimitResult,
} from "@/lib/rate-limit";

export {
  rateLimit,
  distributedRateLimit,
  getClientIp,
  rateLimitHeaders,
  type RateLimitResult,
};

const AUTH_LIMIT = 5;
const AUTH_WINDOW = 60_000;
const API_LIMIT = 60;
const API_WINDOW = 60_000;

export function checkAuthRateLimit(request: Request): RateLimitResult {
  const ip = getClientIp(request);
  return rateLimit(`auth:${ip}`, AUTH_LIMIT, AUTH_WINDOW);
}

export function checkApiRateLimit(request: Request): RateLimitResult {
  const ip = getClientIp(request);
  return rateLimit(`api:${ip}`, API_LIMIT, API_WINDOW);
}
