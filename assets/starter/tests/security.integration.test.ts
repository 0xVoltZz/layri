import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test';
import net from 'node:net';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const database = process.env.SECURITY_TEST_DATABASE_URL;
const migration = process.env.SECURITY_TEST_MIGRATE_URL;
if (!database || !migration) throw new Error('Set SECURITY_TEST_DATABASE_URL and SECURITY_TEST_MIGRATE_URL to an owned disposable layri_security_* database.');
for (const value of [database, migration]) {
  if (!new URL(value).pathname.startsWith('/layri_security_')) throw new Error('Refusing to clear a database without the layri_security_ prefix.');
}
const target = (value: string) => { const url = new URL(value); return `${url.host}${url.pathname}`; };
if (target(database) !== target(migration)) throw new Error('Both test URLs must use the same disposable database.');
Object.assign(process.env, {
  DATABASE_URL: database, MIGRATE_URL: migration, COOKIE_SECURE: 'true',
  PUBLIC_URL: '', TUNNEL_METRICS: '', NODE_ENV: 'test', HOST: '127.0.0.1',
  API_BODY_MAX_BYTES: '16384', API_MAX_TRANSACTIONS: '8',
  API_BODY_TIMEOUT_MS: '150', API_RATE_PER_MINUTE: '60000', API_MAX_BODY_READERS: '12',
  DEMO_CREATE_PER_MINUTE: '60000', DEMO_WRITE_PER_MINUTE: '60000', DEMO_RESET_PER_MINUTE: '2',
  DEMO_MAX_SANDBOXES: '6', DEMO_MAX_TASKS_PER_SANDBOX: '4',
});
const postgres = createRequire(new URL('../apps/api/package.json', import.meta.url))('postgres').default;
const owner = postgres(migration, { max: 1, onnotice: () => {} });
let server: ReturnType<typeof Bun.serve>;
let base: string;
let api: typeof import('../apps/api/src/app');
let client: typeof import('../apps/api/src/db/client');
let readiness: typeof import('../apps/api/src/services/readiness');
let admission: typeof import('../apps/api/src/lib/admission');

const get = (path: string, cookie = '') => fetch(`${base}${path}`, { headers: { cookie } });
const send = (path: string, body: unknown, cookie = '', method = 'POST') => fetch(`${base}${path}`, {
  method, headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(body),
});
const identity = async () => {
  const response = await get('/api/demo/me');
  expect(response.status).toBe(200);
  await response.text();
  return response.headers.get('set-cookie')!.split(';')[0]!;
};
const boxes = async () => Number((await owner`select count(*) as n from sandboxes`)[0].n);

beforeAll(async () => {
  const { runMigrations } = await import('../apps/api/src/db/migrate');
  await runMigrations();
  api = await import('../apps/api/src/app');
  client = await import('../apps/api/src/db/client');
  readiness = await import('../apps/api/src/services/readiness');
  admission = await import('../apps/api/src/lib/admission');
  server = Bun.serve({ hostname: '127.0.0.1', port: 0, fetch: api.app.fetch, maxRequestBodySize: 16384 });
  base = `http://127.0.0.1:${server.port}`;
});

beforeEach(async () => {
  await owner`truncate tasks, sandboxes`;
});

afterAll(async () => {
  await server?.stop(true);
  await readiness?.readiness.stop();
  await client?.sql.end({ timeout: 0 });
  await owner.end({ timeout: 0 });
});

test('unknown routes, unsupported methods and share links never create a sandbox', async () => {
  const responses = await Promise.all(Array.from({ length: 20 }, () => get('/api/does-not-exist')));
  for (const response of responses) { expect(response.status).toBe(404); expect(response.headers.get('set-cookie')).toBeNull(); await response.text(); }
  expect((await send('/api/demo/me', {})).status).toBe(404);
  expect((await get('/api/demo/links')).status).toBe(200);
  expect(await boxes()).toBe(0);
  expect(admission.transactions.active).toBe(0);
});

test('invalid bodies are rejected before any database writes', async () => {
  expect((await send('/api/tasks', { title: 'x' })).status).toBe(400);
  expect((await fetch(`${base}/api/tasks`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' })).status).toBe(400);
  expect((await fetch(`${base}/api/tasks`, { method: 'POST', body: 'plain text' })).status).toBe(415);
  expect((await send('/api/tasks', { title: 'x'.repeat(17000) })).status).toBe(413);
  expect(await boxes()).toBe(0);
  expect(admission.bodyReaders.active).toBe(0);
});

test('two visitors remain isolated and a failed write rolls back initial seeds', async () => {
  const failed = await send('/api/tasks/missing', { done: true }, '', 'PATCH');
  expect(failed.status).toBe(404);
  expect(failed.headers.get('set-cookie')).toBeNull();
  expect(await boxes()).toBe(0);
  const a = await identity(), b = await identity();
  const made = await send('/api/tasks', { title: 'private A task' }, a);
  const task = await made.json() as { id: string };
  expect(made.status).toBe(201);
  const other = await (await get('/api/tasks', b)).text();
  expect(other).not.toContain('private A task');
  expect((await send(`/api/tasks/${task.id}`, { done: true }, b, 'PATCH')).status).toBe(404);
  const cookie = (await get('/api/demo/me', a)).headers.get('set-cookie')!;
  expect(cookie).toContain('; Secure');
  expect(cookie).toContain('; HttpOnly');
});

test('concurrent task writes and sandbox creations cannot exceed storage caps', async () => {
  const cookie = await identity();
  const writes = await Promise.all(Array.from({ length: 6 }, (_, i) => send('/api/tasks', { title: `task ${i}` }, cookie)));
  expect(writes.filter(r => r.status === 201)).toHaveLength(1);
  expect(writes.filter(r => r.status === 409)).toHaveLength(5);
  const total = await owner`select count(*)::int as n from tasks`;
  expect(total[0].n).toBe(4);
  const creates = await Promise.all(Array.from({ length: 8 }, () => get('/api/demo/me')));
  expect(creates.filter(r => r.status === 200)).toHaveLength(5);
  expect(await boxes()).toBe(6);
  const freshProcess = Bun.spawn([process.execPath, '-e', `
    import { app } from './apps/api/src/app';
    import { sql } from './apps/api/src/db/client';
    console.log((await app.request('http://localhost/api/demo/me')).status);
    await sql.end({ timeout: 0 });
  `], { cwd: fileURLToPath(new URL('..', import.meta.url)), env: process.env, stdout: 'pipe', stderr: 'pipe' });
  expect(await new Response(freshProcess.stdout).text()).toBe('503\n');
  expect(await freshProcess.exited).toBe(0);
});

test('successful task updates and reset persist beyond their write responses', async () => {
  const cookie = await identity();
  const made = await send('/api/tasks', { title: 'persisted task state' }, cookie);
  expect(made.status).toBe(201);
  const task = await made.json() as { id: string };
  for (const done of [true, false]) {
    const changed = await send(`/api/tasks/${task.id}`, { done }, cookie, 'PATCH');
    expect(changed.status).toBe(200);
    expect((await changed.json() as { done: boolean }).done).toBe(done);
    const response = await get('/api/tasks', cookie);
    expect(response.status).toBe(200);
    const rows = await response.json() as { id: string; done: boolean }[];
    expect(rows.find(row => row.id === task.id)?.done).toBe(done);
    const stored = await owner`select done from tasks where id=${task.id}`;
    expect(stored).toHaveLength(1);
    expect(stored[0].done).toBe(done);
  }
  const reset = await send('/api/demo/reset', { preset: 'fresh' }, cookie);
  expect(reset.status).toBe(200);
  await reset.text();
  const response = await get('/api/tasks', cookie);
  expect(response.status).toBe(200);
  const rows = await response.json() as { id: string; done: boolean }[];
  expect(rows).toHaveLength(3);
  expect(rows.some(row => row.id === task.id)).toBe(false);
  expect(rows.every(row => !row.done)).toBe(true);
  expect(await owner`select id from tasks where id=${task.id}`).toHaveLength(0);
});

test('reset limits cannot be bypassed by spoofing forwarding headers', async () => {
  const cookie = await identity();
  for (let i = 0; i < 3; i++) {
    const response = await fetch(`${base}/api/demo/reset`, {
      method: 'POST', headers: { cookie, 'content-type': 'application/json', 'x-real-ip': `192.0.2.${i}`, 'x-forwarded-for': `192.0.2.${i}`, 'cf-connecting-ip': `192.0.2.${i}` },
      body: '{"preset":"fresh"}',
    });
    expect(response.status).toBe(i < 2 ? 200 : 429);
    if (i === 2) expect(Number(response.headers.get('retry-after'))).toBeGreaterThan(0);
    await response.text();
  }
});

test('ten incomplete HTTP bodies hold no database transactions and time out', async () => {
  const cookie = await identity();
  const sockets: net.Socket[] = [];
  const replies: Promise<string>[] = [];
  try {
    for (let i = 0; i < 10; i++) {
      const socket = net.connect(server.port!, '127.0.0.1');
      sockets.push(socket);
      replies.push(new Promise(resolve => {
        let reply = '';
        socket.on('data', chunk => { reply += chunk; if (reply.includes('\r\n')) { resolve(reply.split('\r\n')[0]!); socket.destroy(); } });
        socket.on('error', () => resolve(reply));
        socket.on('close', () => resolve(reply));
      }));
      socket.write(`POST /api/tasks HTTP/1.1\r\nHost: localhost\r\nCookie: ${cookie}\r\nContent-Type: application/json\r\nContent-Length: 100\r\n\r\n{"title":"`);
    }
    await Bun.sleep(50);
    expect(admission.transactions.active).toBe(0);
    const held = await owner`select count(*)::int as n from pg_stat_activity where datname=current_database() and usename='app_user' and state='idle in transaction'`;
    expect(held[0].n).toBe(0);
    expect((await get('/api/tasks', cookie)).status).toBe(200);
    const statuses = await Promise.all(replies);
    expect(statuses.every(value => value.includes('408'))).toBe(true);
    expect(admission.bodyReaders.active).toBe(0);
  } finally {
    for (const socket of sockets) socket.destroy();
  }
});

test('readiness is cached, reports saturation, and leaves no probe connections', async () => {
  await readiness.readiness.start();
  expect((await get('/api/ready')).status).toBe(200);
  const releases: (() => void)[] = [];
  for (let i = 0; i < admission.transactions.maximum; i++) releases.push(admission.transactions.enter()!);
  try {
    expect((await get('/api/ready')).status).toBe(503);
    expect((await get('/api/health')).status).toBe(200);
    expect((await get('/api/demo/me')).status).toBe(503);
  } finally { releases.forEach(release => release()); }
  const probes = await owner`select count(*)::int as n from pg_stat_activity where datname=current_database() and application_name='layri_readiness'`;
  expect(probes[0].n).toBe(0);
  const unreachable = readiness.createReadiness('postgres://test:test@127.0.0.1:1/layri_security_absent', { timeoutMs: 50, intervalMs: 100 });
  await unreachable.start();
  expect(unreachable.ready()).toBe(false);
  await unreachable.stop();
});

test('a silent database handshake is forcibly closed at the readiness deadline', async () => {
  const connections = new Set<net.Socket>();
  const sink = net.createServer(socket => {
    connections.add(socket);
    socket.resume();
    socket.on('close', () => connections.delete(socket));
  });
  await new Promise<void>(resolve => sink.listen(0, '127.0.0.1', resolve));
  const port = (sink.address() as net.AddressInfo).port;
  const probe = readiness.createReadiness(`postgres://test:test@127.0.0.1:${port}/layri_security_absent`, { timeoutMs: 50, intervalMs: 1000 });
  try {
    const started = Date.now();
    await probe.start();
    expect(Date.now() - started).toBeLessThan(500);
    expect(probe.ready()).toBe(false);
    await probe.stop();
    await Bun.sleep(20);
    expect(connections.size).toBe(0);
  } finally {
    await probe.stop();
    for (const socket of connections) socket.destroy();
    await new Promise<void>(resolve => sink.close(() => resolve()));
  }
});
