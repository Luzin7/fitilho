import type { Context } from 'hono';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import type { AppError } from '@shared/errors/domain-error';
export function presentError(context: Context, error: AppError, payload: Record<string, unknown> = {}): Response {
  return context.json({ error: error.message, ...payload }, error.status as ContentfulStatusCode);
}
