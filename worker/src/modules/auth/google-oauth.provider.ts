import { label } from '@shared/http/request';
import { AuthenticationError } from '@shared/errors/domain-error';

type GoogleProfileInput = { code: string; clientId: string; secret: string; redirect: string; verifier: string };

type GoogleProfile = { subject: string; displayName: string };

const TOKEN_URL = 'https://oauth2.googleapis.com/token';

const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';

export async function googleProfile({ code, clientId, secret, redirect, verifier }: GoogleProfileInput): Promise<GoogleProfile> {
  const tokenResponse = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: secret,
      redirect_uri: redirect,
      grant_type: 'authorization_code',
      code_verifier: verifier,
    }),
    signal: AbortSignal.timeout(4000),
  });
  if (!tokenResponse.ok) throw new AuthenticationError();
  const tokens = await tokenResponse.json() as { access_token?: string };
  if (!tokens.access_token) throw new AuthenticationError();
  const response = await fetch(USERINFO_URL, {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) throw new AuthenticationError();
  const info = await response.json() as { sub?: unknown; name?: unknown };
  const subject = label(info.sub, 200);
  const displayName = label(info.name) || 'Leitor';
  if (!subject) throw new AuthenticationError();
  return { subject, displayName };
}
