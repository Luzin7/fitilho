import { afterEach, expect, it, vi } from 'vitest';
import { runInBackground } from './push.service';

afterEach(() => vi.useRealTimers());

it('ends background work at the twenty second deadline and aborts delivery', async () => {
  vi.useFakeTimers();
  let task: Promise<unknown> | undefined;
  let signal: AbortSignal | undefined;
  runInBackground({ waitUntil: value => { task = value; } }, current => {
    signal = current;
    return new Promise<void>(() => {});
  }, { type: 'memberJoined', clubId: 'club', actorId: 'actor' });
  expect(signal?.aborted).toBe(false);
  await vi.advanceTimersByTimeAsync(20000);
  await task;
  expect(signal?.aborted).toBe(true);
});
