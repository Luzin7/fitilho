export async function rateLimited(db: D1Database, clientHash: string, minute: number): Promise<boolean | null> {
  try {
    await db.prepare('DELETE FROM search_rate_limits WHERE minute<?').bind(minute - 1).run();
    const limit = await db.prepare(
      'INSERT INTO search_rate_limits (client_hash,minute,requests) VALUES (?,?,1) '
        + 'ON CONFLICT(client_hash,minute) DO UPDATE SET requests=requests+1 RETURNING requests',
    ).bind(clientHash, minute).first<{ requests: number }>();
    return limit ? limit.requests > 30 : null;
  } catch (error) {
    console.error('[search-rate-limiter]', error instanceof Error ? error.message : String(error));
    return null;
  }
}
