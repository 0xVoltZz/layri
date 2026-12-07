// Runs each request in a transaction scoped to the visitor's sandbox; any error rolls it back.
import { TransactionRollbackError } from 'drizzle-orm';
import { getCookie, setCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import { db } from '../db/client';
import { env } from '../env';
import { admitWrite, busy, transactions } from '../lib/admission';
import type { AppEnv } from '../lib/types';
import { enter, ensure } from '../services/sandbox';

const COOKIE = 'app_box';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const sandbox = (options: { write?: boolean; reset?: boolean } = {}) => createMiddleware<AppEnv>(async (c, next) => {
  const release = transactions.enter();
  if (!release) throw busy();
  try {
    let id = getCookie(c, COOKIE);
    if (!id || !UUID.test(id)) id = crypto.randomUUID();
    const boxId = id;
    await db.transaction(async (tx) => {
      await enter(tx, boxId);
      c.set('db', tx);
      c.set('box', await ensure(tx, boxId, !!options.write));
      if (options.write) admitWrite(boxId, !!options.reset);
      await next();
      if (c.error || c.res.status >= 400) tx.rollback();
    });
    setCookie(c, COOKIE, boxId, { path: '/', httpOnly: true, secure: env.COOKIE_SECURE, sameSite: 'Lax', maxAge: 60 * 60 * 24 * 30 });
  } catch (err) {
    if (!(err instanceof TransactionRollbackError)) throw err;
  } finally {
    release();
  }
});
