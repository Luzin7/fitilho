import { expect, it } from 'vitest';
import { equalState, googleRedirect, newSession } from './auth.service';

it('restricts OAuth redirect to a safe configured origin', () => {
  expect(googleRedirect('https://example.test/path')).toBe('https://example.test/api/auth/google/callback');
  expect(googleRedirect('http://localhost:5173')).toBe('http://localhost:5173/api/auth/google/callback');
  expect(googleRedirect('http://example.test')).toBeNull();
  expect(googleRedirect('https://user@example.test')).toBeNull();
});

it('compares OAuth state and creates separate opaque sessions', async () => {
  expect(await equalState('state', 'state')).toBe(true);
  expect(await equalState('state', 'other')).toBe(false);
  expect(newSession('user').token).not.toBe(newSession('user').token);
});
