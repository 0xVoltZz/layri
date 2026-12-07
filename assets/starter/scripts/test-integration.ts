// Runs database regressions in a uniquely named disposable PostgreSQL container.
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const owner = crypto.randomUUID();
const suffix = owner.replaceAll('-', '').slice(0, 12);
const container = `layri-test-${suffix}`;
const database = `layri_security_${suffix}`;
const password = `test-'@:#%${crypto.randomUUID()}`;
const image = 'postgres:17.10-alpine';
const dockerEnv = { PATH: process.env.PATH, HOME: process.env.HOME };
let context = process.env.LAYRI_TEST_DOCKER_CONTEXT;
let creationAttempted = false;
let interrupted: number | undefined;
let active: { process: ReturnType<typeof Bun.spawn>; settle: boolean } | undefined;

function checkInterrupted() {
  if (interrupted) throw new Error('Integration test interrupted.');
}

async function command(args: string[], options: { env?: typeof dockerEnv & Record<string, string | undefined>; settle?: boolean; cleanup?: boolean; allowFailure?: boolean } = {}) {
  if (!options.cleanup) checkInterrupted();
  const proc = Bun.spawn(['docker', ...(context ? ['--context', context] : []), ...args], {
    cwd: root, env: options.env ?? dockerEnv, stdout: 'pipe', stderr: 'pipe',
  });
  const current = { process: proc, settle: !!options.settle || !!options.cleanup };
  active = current;
  try {
    const [out, error, code] = await Promise.all([
      new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited,
    ]);
    if (!options.cleanup) checkInterrupted();
    if (code !== 0 && !options.allowFailure) throw new Error(`docker ${args[0]} failed (${code}): ${error.replaceAll(password, '[test credential]')}`);
    return { out: out.trim(), code };
  } finally {
    if (active === current) active = undefined;
  }
}

async function cleanup() {
  if (!creationAttempted) return;
  const result = await command([
    'ps', '--all', '--no-trunc', '--filter', `name=^/${container}$`,
    '--filter', `label=layri.test-owner=${owner}`, '--format', '{{.ID}}',
  ], { cleanup: true });
  if (result.out) {
    if (!/^[a-f0-9]{64}$/.test(result.out)) throw new Error('Refusing ambiguous test-container cleanup.');
    await command(['rm', '-f', '-v', result.out], { cleanup: true });
  }
}

const stop = (code: number) => {
  interrupted ??= code;
  const current = active;
  // Let creation settle before looking up its owner label; killing its CLI can leave a late container.
  if (!current || current.settle) return;
  current.process.kill('SIGTERM');
  const timer = setTimeout(() => {
    if (active === current) current.process.kill('SIGKILL');
  }, 1000);
  void current.process.exited.finally(() => clearTimeout(timer));
};
process.on('SIGINT', () => stop(130));
process.on('SIGTERM', () => stop(143));

try {
  // Capture the configured context without inherited DOCKER_HOST/DOCKER_CONTEXT overrides, then pin it.
  context ??= (await command(['context', 'show'])).out;
  const endpoint = (await command(['context', 'inspect', context, '--format', '{{.Endpoints.docker.Host}}'])).out;
  if (!endpoint.startsWith('unix:///') && !endpoint.startsWith('npipe:///')) {
    throw new Error('Integration tests require a local Docker socket. Select one with LAYRI_TEST_DOCKER_CONTEXT.');
  }
  await command(['info', '--format', '{{.ServerVersion}}']);
  const installed = await command(['image', 'inspect', image], { allowFailure: true });
  if (installed.code !== 0) await command(['pull', image]);
  checkInterrupted();
  creationAttempted = true;
  await command([
    'create', '--pull=never', '--name', container,
    '--label', 'layri.disposable-test=true', '--label', `layri.test-owner=${owner}`,
    '--publish', '127.0.0.1::5432',
    '--env', 'POSTGRES_USER=app', '--env', `POSTGRES_DB=${database}`,
    '--env', 'POSTGRES_PASSWORD', '--env', 'APP_DB_PASSWORD',
    '--volume', `${fileURLToPath(new URL('../docker/db-init.sh', import.meta.url))}:/docker-entrypoint-initdb.d/init.sh:ro`,
    image,
  ], { settle: true, env: { ...dockerEnv, POSTGRES_PASSWORD: password, APP_DB_PASSWORD: password } });
  await command(['start', container]);
  let ready = false;
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      await command(['exec', container, 'pg_isready', '-h', '127.0.0.1', '-U', 'app', '-d', database]);
      ready = true;
      break;
    } catch {
      checkInterrupted();
      await Bun.sleep(250);
    }
  }
  if (!ready) throw new Error('The isolated PostgreSQL container did not become ready.');
  const address = (await command(['port', container, '5432/tcp'])).out;
  const match = /^127\.0\.0\.1:(\d+)$/.exec(address);
  if (!match) throw new Error('Expected a loopback-only PostgreSQL test port.');
  const connection = (role: string) => `postgres://${role}:${encodeURIComponent(password)}@127.0.0.1:${match[1]}/${database}`;
  checkInterrupted();
  const child = Bun.spawn([process.execPath, 'test', 'tests/security.integration.test.ts'], {
    cwd: root,
    env: {
      ...process.env,
      SECURITY_TEST_DATABASE_URL: connection('app_user'), SECURITY_TEST_MIGRATE_URL: connection('app'),
      PUBLIC_URL: '', TUNNEL_METRICS: '', HOST: '127.0.0.1', NODE_ENV: 'test',
      API_BODY_MAX_BYTES: '16384', API_MAX_TRANSACTIONS: '8',
    },
    stdout: 'inherit', stderr: 'inherit',
  });
  active = { process: child, settle: false };
  process.exitCode = await child.exited;
  active = undefined;
} catch (error) {
  if (!interrupted) console.error(error instanceof Error ? error.message : 'Integration setup failed.');
  process.exitCode = 1;
} finally {
  try {
    await cleanup();
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Integration cleanup failed.');
    process.exitCode = 1;
  }
  if (interrupted) process.exitCode = interrupted;
}
