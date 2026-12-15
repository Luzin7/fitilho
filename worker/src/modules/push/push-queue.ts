import type { Context } from 'hono';
import type { Env } from '@shared/http/env';
import { dispatchPush, runInBackground } from './push.service';
import type { PushEvent } from './push.service';

export function queuePush(c: Context<Env>, event: PushEvent): void {
  if (!c.env.VAPID_PUBLIC_KEY || !c.env.VAPID_PRIVATE_KEY || !c.env.VAPID_SUBJECT) {
    console.warn('push configuration unavailable', { eventType: event.type, clubId: event.clubId });
    return;
  }
  try {
    runInBackground(c.executionCtx, deadline => dispatchPush({ db: c.env.DB, env: c.env, event, deadline }), event);
  } catch {
    console.error('push context unavailable', { eventType: event.type, clubId: event.clubId, status: 'error' });
  }
}
