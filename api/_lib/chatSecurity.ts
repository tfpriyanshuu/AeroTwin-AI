import type { IncomingMessage } from 'node:http';

export interface RateLimitResult {
  ok: boolean;
  statusCode: number;
  retryAfterSeconds?: number;
  error?: string;
}

const RATE_LIMIT_MAX_REQUESTS = 5;
const RATE_LIMIT_WINDOW_MS = 60_000;
const ipBuckets = new Map<string, { count: number; resetAt: number }>();

function getClientIp(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0 && forwarded[0].trim()) {
    return forwarded[0].split(',')[0].trim();
  }
  const realIp = req.headers['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return req.socket?.remoteAddress ?? 'unknown';
}

/**
 * Best-effort per-IP in-memory rate limiter (5 requests per minute per IP)
 * for temporary demo deployments.
 */
export function enforceBestEffortIpRateLimit(req: IncomingMessage): RateLimitResult {
  const ip = getClientIp(req);
  const now = Date.now();

  // Opportunistic cleanup to keep map bounded
  if (ipBuckets.size > 1000) {
    for (const [key, entry] of ipBuckets.entries()) {
      if (now >= entry.resetAt) {
        ipBuckets.delete(key);
      }
    }
  }

  const existing = ipBuckets.get(ip);
  if (!existing || now >= existing.resetAt) {
    ipBuckets.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { ok: true, statusCode: 200 };
  }

  if (existing.count >= RATE_LIMIT_MAX_REQUESTS) {
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return {
      ok: false,
      statusCode: 429,
      retryAfterSeconds,
      error: `Rate limit exceeded (${RATE_LIMIT_MAX_REQUESTS} requests per minute). Please retry in ${retryAfterSeconds}s.`,
    };
  }

  existing.count += 1;
  return { ok: true, statusCode: 200 };
}
