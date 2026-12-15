import { RateLimitUnavailableError } from '@shared/errors/domain-error';

export async function apiRateLimited({ db, key, seconds, max }: { db: D1Database; key: string; seconds: number; max: number }): Promise<boolean> {
  const time = Math.floor(Date.now() / 1000);
  await db.prepare('DELETE FROM api_rate_limits WHERE window_start <= ?').bind(time - 60).run();
  const result = await db.prepare('INSERT INTO api_rate_limits (rate_key,window_start,requests) VALUES (?,?,1) ON CONFLICT(rate_key) DO UPDATE SET window_start=CASE WHEN window_start<=? THEN excluded.window_start ELSE window_start END, requests=CASE WHEN window_start<=? THEN 1 ELSE requests+1 END RETURNING requests')
    .bind(key, time, time - seconds, time - seconds).first<{ requests: number }>();
  if (!result) throw new RateLimitUnavailableError();
  return result.requests > max;
}
