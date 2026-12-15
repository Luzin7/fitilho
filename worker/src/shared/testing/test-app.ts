import type { Hono } from 'hono';
import type { Env } from '@shared/http/env';
import type { DatabaseSync } from 'node:sqlite';
type TestRequest = { app: Hono<Env>; env: Env['Bindings']; path: string; method?: string; payload?: unknown; cookie?: string; headers?: Record<string, string>; context?: ExecutionContext };
export function testRequest({ app, env, path, method = 'GET', payload, cookie, headers = {}, context }: TestRequest) {
  return app.request(path, {
    method,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  }, env, context);
}

export function testDatabase(database: DatabaseSync): D1Database {
  const prepare = (sql: string) => {
    const statement = database.prepare(sql);
    let args: unknown[] = [];
    const bound = {
      bind: (...values: unknown[]) => { args = values; return bound; },
      first: async () => statement.get(...args as never[]),
      all: async () => ({ results: statement.all(...args as never[]) }),
      run: async () => sql.trim().toUpperCase().startsWith('SELECT')
        ? { results: statement.all(...args as never[]) }
        : { meta: { changes: Number(statement.run(...args as never[]).changes) } },
    };
    return bound;
  };
  return {
    prepare,
    batch: async (queries: Array<{ run: () => Promise<unknown> }>) => {
      const results = [];
      database.exec('BEGIN');
      try {
        for (const query of queries) results.push(await query.run());
        database.exec('COMMIT');
        return results;
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    },
  } as unknown as D1Database;
}
