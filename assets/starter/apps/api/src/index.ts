// Boots the API: migrate, purge idle sandboxes, then serve /api and the built web app.
import { serveStatic } from 'hono/bun';
import { app } from './app';
import { runMigrations } from './db/migrate';
import { env } from './env';
import { purgeIdle } from './services/sandbox';
import { readiness } from './services/readiness';
import { sql } from './db/client';

await runMigrations();
await purgeIdle();
await readiness.start();
let purging = false;
const purgeTimer = setInterval(() => {
  if (purging) return;
  purging = true;
  void purgeIdle().catch(console.error).finally(() => { purging = false; });
}, 6 * 60 * 60 * 1000);

if (env.WEB_DIST) {
  const root = env.WEB_DIST;
  const noCache = (_path: string, c: { header: (name: string, value: string) => void }) => c.header('Cache-Control', 'no-cache');
  app.use('/assets/*', serveStatic({ root, onFound: (_p, c) => c.header('Cache-Control', 'public, max-age=31536000, immutable') }));
  app.use('*', serveStatic({ root, onFound: noCache }));
  app.get('*', serveStatic({ root, path: 'index.html', onFound: noCache }));
}

const server = Bun.serve({ hostname: env.HOST, port: env.PORT, maxRequestBodySize: env.API_BODY_MAX_BYTES, fetch: app.fetch });
const stop = async () => {
  clearInterval(purgeTimer);
  await server.stop(true);
  await readiness.stop();
  await sql.end({ timeout: 1 });
  process.exit(0);
};
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
console.log(`api on ${env.HOST}:${env.PORT}`);
