import { presentError } from '@shared/errors/error.presenter';
import { InvalidYearError } from './activity.errors';
import type { Context } from 'hono';
import type { Env } from '@shared/http/env';
import { body } from '@shared/http/request';
import { calendarYear, checkInSolo, getSoloActivity, upsertReadingGoal } from './activity.service';


export const handleGetSoloActivity = async (c: Context<Env>) => {
  const year = calendarYear(c.req.query('year') ?? String(new Date().getUTCFullYear()));
  if (year === null) return presentError(c, new InvalidYearError());
  return c.json(await getSoloActivity({ db: c.env.DB, userId: c.get('userId'), year }));
};

export const handlePutGoalsByYear = async (c: Context<Env>) => {
  const year = calendarYear(c.req.param('year')!);
  if (year === null) return presentError(c, new InvalidYearError());
  const result = await upsertReadingGoal({ db: c.env.DB, userId: c.get('userId'), year, input: await body(c.req.raw) });
  if ('error' in result) return presentError(c, result.error);
  return c.json(result);
};

export const handlePostSoloByIdCheckIn = async (c: Context<Env>) => {
  const result = await checkInSolo({ db: c.env.DB, userId: c.get('userId'), readingId: c.req.param('id')!, input: await body(c.req.raw) });
  if ('error' in result) return presentError(c, result.error);
  return c.json(result.data, result.status);
};
