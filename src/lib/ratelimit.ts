interface RateLimitResult {
  success: boolean;
  remaining: number;
  reset: number;
}

// In-memory fallback for local dev when Vercel KV is not configured
const memoryMap = new Map<string, { count: number; reset: number }>();

async function rateLimitMemory(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const now = Math.floor(Date.now() / 1000);
  const window = Math.floor(now / windowSeconds);
  const fullKey = `rl:${key}:${window}`;
  const entry = memoryMap.get(fullKey);
  const reset = (window + 1) * windowSeconds;

  if (!entry || now >= entry.reset) {
    memoryMap.set(fullKey, { count: 1, reset });
    return { success: true, remaining: limit - 1, reset };
  }

  entry.count++;
  return {
    success: entry.count <= limit,
    remaining: Math.max(0, limit - entry.count),
    reset,
  };
}

async function rateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  // Use in-memory when Vercel KV is not configured (local dev)
  if (!process.env['KV_REST_API_URL']) {
    return rateLimitMemory(key, limit, windowSeconds);
  }

  try {
    const { kv } = await import('@vercel/kv');
    const now = Math.floor(Date.now() / 1000);
    const window = Math.floor(now / windowSeconds);
    const kvKey = `rl:${key}:${window}`;

    const count = await kv.incr(kvKey);
    if (count === 1) {
      await kv.expire(kvKey, windowSeconds + 1);
    }

    return {
      success: count <= limit,
      remaining: Math.max(0, limit - count),
      reset: (window + 1) * windowSeconds,
    };
  } catch {
    // If KV fails, fail open rather than blocking requests
    return { success: true, remaining: limit, reset: 0 };
  }
}

export async function standardLimit(userId: string): Promise<RateLimitResult> {
  return rateLimit(`standard:${userId}`, 10, 10);
}

export async function authLimit(ip: string): Promise<RateLimitResult> {
  return rateLimit(`auth:${ip}`, 5, 60);
}

export async function uploadLimit(userId: string): Promise<RateLimitResult> {
  return rateLimit(`upload:${userId}`, 20, 3600);
}

export async function serviceLimit(serviceId: string): Promise<RateLimitResult> {
  return rateLimit(`service:${serviceId}`, 100, 10);
}
