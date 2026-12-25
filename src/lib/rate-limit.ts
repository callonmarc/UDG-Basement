import { sql } from "./db";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  if (buckets.size > 5000) {
    for (const [name, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(name);
    }
  }
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= limit) return false;
  current.count += 1;
  return true;
}

export async function rateLimitStore(key: string, limit: number, windowMs: number): Promise<boolean> {
  const resetAt = new Date(Date.now() + windowMs).toISOString();
  try {
    // These hold internet addresses, so they don't stay around once they're done.
    if (Math.random() < 0.02) await sql(`delete from rate_limits where reset_at < now()`);
    const rows = await sql<{ hits: number }>(
      `insert into rate_limits (key, hits, reset_at)
       values ($1, 1, $2)
       on conflict (key) do update set
         hits = case when rate_limits.reset_at <= now() then 1 else rate_limits.hits + 1 end,
         reset_at = case when rate_limits.reset_at <= now() then excluded.reset_at else rate_limits.reset_at end
       returning hits`,
      [key.slice(0, 180), resetAt],
    );
    return Number(rows[0]?.hits ?? limit + 1) <= limit;
  } catch {
    return rateLimit(key, limit, windowMs);
  }
}

export function clientKey(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip") || "unknown";
}
