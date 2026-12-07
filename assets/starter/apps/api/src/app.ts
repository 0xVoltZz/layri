// The API: health check, then sandboxed routers chained with .route() so the web gets their types over RPC.
import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import { onError } from './lib/errors';
import type { AppEnv } from './lib/types';
import { admitRequest } from './lib/admission';
import { readiness } from './services/readiness';
import { demo } from './routes/demo';
import { tasks } from './routes/tasks';

const api = new Hono<AppEnv>().route('/demo', demo).route('/tasks', tasks);

export const app = new Hono()
  .use(secureHeaders())
  .get('/api/health', (c) => c.json({ ok: true }))
  .get('/api/ready', (c) => readiness.ready()
    ? c.json({ ok: true })
    : c.json({ error: { code: 'not_ready', messageAr: 'الخدمة غير جاهزة الآن.' } }, 503))
  .use('/api/*', admitRequest)
  .route('/api', api)
  .all('/api/*', (c) => c.json({ error: { code: 'not_found', messageAr: 'المسار غير موجود.' } }, 404));

app.onError(onError);

export type AppType = typeof app;
