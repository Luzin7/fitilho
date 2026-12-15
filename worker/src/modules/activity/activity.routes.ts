import type { Hono } from 'hono';
import type { Env } from '@shared/http/env';
import { handleGetSoloActivity, handlePutGoalsByYear, handlePostSoloByIdCheckIn } from './activity.handlers';

export function registerActivity(app: Hono<Env>) {
  app.get('/api/solo/activity', handleGetSoloActivity);
  app.put('/api/goals/:year', handlePutGoalsByYear);
  app.post('/api/solo/:id/check-in', handlePostSoloByIdCheckIn);
}
