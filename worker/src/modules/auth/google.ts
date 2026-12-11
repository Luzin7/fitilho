import { id, label, now } from '../../lib/http';

type GoogleProfileInput = { code: string; clientId: string; secret: string; redirect: string };

type GoogleProfile = { subject: string; displayName: string };

const TOKEN_URL = 'https://oauth2.googleapis.com/token';

const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

export async function googleProfile({ code, clientId, secret, redirect }: GoogleProfileInput): Promise<GoogleProfile> {
  const tokenResponse = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: secret,
      redirect_uri: redirect,
      grant_type: 'authorization_code',
    }),
    signal: AbortSignal.timeout(4000),
  });
  if (!tokenResponse.ok) throw new Error('Autenticação indisponível.');
  const tokens = await tokenResponse.json() as { access_token?: string };
  if (!tokens.access_token) throw new Error('Autenticação inválida.');
  const response = await fetch(USERINFO_URL, {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) throw new Error('Autenticação indisponível.');
  const info = await response.json() as { sub?: unknown; name?: unknown };
  const subject = label(info.sub, 200);
  const displayName = label(info.name) || 'Leitor';
  if (!subject) throw new Error('Autenticação inválida.');
  return { subject, displayName };
}

export async function googleUser(
  db: D1Database,
  { subject, displayName }: { subject: string; displayName: string },
): Promise<string> {
  const existing = await db.prepare("SELECT id FROM users WHERE auth_provider='google' AND auth_subject=?")
    .bind(subject)
    .first<{ id: string }>();
  if (existing) return existing.id;
  const userId = id();
  const timestamp = now();
  const handle = `@${userId.slice(0, 8)}`;
  await db.prepare(
    'INSERT INTO users (id,auth_provider,auth_subject,display_name,handle,created_at,updated_at) '
      + "VALUES (?,'google',?,?,?,?,?)",
  ).bind(userId, subject, displayName, handle, timestamp, timestamp).run();
  return userId;
}
