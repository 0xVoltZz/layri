import { afterEach, describe, expect, test } from 'bun:test';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from '../apps/api/src/env';
import { loadProjectEnv, parseProjectEnv } from '../scripts/project-env';

const starter = fileURLToPath(new URL('../', import.meta.url));
const fixtures: string[] = [];
const fixture = () => {
  const dir = mkdtempSync(join(tmpdir(), 'layri-config-'));
  fixtures.push(dir);
  return dir;
};
const cleanEnv = { PATH: `${dirname(process.execPath)}:${process.env.PATH ?? ''}` };
afterEach(() => fixtures.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('shared server configuration', () => {
  test('keeps local defaults and parses false as false', () => {
    const env = parseEnv({ COOKIE_SECURE: 'false' });
    expect(env.COOKIE_SECURE).toBe(false);
    expect(env.HOST).toBe('127.0.0.1');
    expect(env.API_MAX_TRANSACTIONS).toBe(8);
    expect(new URL(env.DATABASE_URL).port).toBe('5450');
    expect(() => parseEnv({ COOKIE_SECURE: 'yes' })).toThrow();
  });

  test('encodes credentials and honors explicit database URLs', () => {
    const password = "test@:/?#%'";
    const env = parseEnv({ DB_PORT: '55491', DB_PASSWORD: password, APP_DB_PASSWORD: password });
    const app = new URL(env.DATABASE_URL);
    expect(app.port).toBe('55491');
    expect(decodeURIComponent(app.password)).toBe(password);
    expect(decodeURIComponent(new URL(env.MIGRATE_URL).password)).toBe(password);
    const explicit = 'postgres://external:fixture@database.example:5433/existing';
    const overridden = parseEnv({ DATABASE_URL: explicit, MIGRATE_URL: explicit });
    expect(overridden.DATABASE_URL).toBe(explicit);
    expect(overridden.MIGRATE_URL).toBe(explicit);
    expect(new URL(parseEnv({ DATABASE_URL: '', MIGRATE_URL: '' }).DATABASE_URL).username).toBe('app_user');
    expect(() => parseEnv({ DATABASE_URL: 'not-a-url' })).toThrow();
    expect(() => parseEnv({ DB_HOST: 'localhost:1234' })).toThrow();
    expect(new URL(parseEnv({ DB_HOST: '[::1]' }).DATABASE_URL).hostname).toBe('[::1]');
  });

  test('requires secure cookies for public HTTPS and tunnels', () => {
    expect(() => parseEnv({ PUBLIC_URL: 'https://demo.example' })).toThrow();
    expect(() => parseEnv({ PUBLIC_URL: 'HTTPS://demo.example' })).toThrow();
    expect(() => parseEnv({ TUNNEL_METRICS: 'http://tunnel:2000' })).toThrow();
    expect(parseEnv({ PUBLIC_URL: 'https://demo.example', COOKIE_SECURE: 'true' }).COOKIE_SECURE).toBe(true);
    expect(parseEnv({ TUNNEL_METRICS: 'http://tunnel:2000', COOKIE_SECURE: 'true' }).COOKIE_SECURE).toBe(true);
    expect(parseEnv({ PUBLIC_URL: '', TUNNEL_METRICS: '' }).COOKIE_SECURE).toBe(false);
  });

  test('rejects malformed database hosts instead of falling back to localhost', () => {
    for (const host of ['db:80', 'db:', 'db:5432', 'db\\path', 'db/path', 'postgres://db', 'db?x', 'user@db', 'db#part', '::1', '[::1]:5432', '[invalid]']) {
      expect(() => parseEnv({ DB_HOST: host })).toThrow();
    }
    for (const [host, expected] of [['db', 'db'], ['db.example', 'db.example'], ['192.0.2.10', '192.0.2.10'], ['[::1]', '[::1]'], ['[0:0:0:0:0:0:0:1]', '[::1]']]) {
      const settings = parseEnv({ DB_HOST: host, DB_PORT: '55491' });
      for (const value of [settings.DATABASE_URL, settings.MIGRATE_URL]) {
        const url = new URL(value);
        expect(url.hostname).toBe(expected);
        expect(url.port).toBe('55491');
      }
    }
  });

  test('rejects unsafe or impossible resource limits', () => {
    for (const name of ['API_BODY_MAX_BYTES', 'API_BODY_TIMEOUT_MS', 'API_RATE_PER_MINUTE', 'API_MAX_BODY_READERS', 'API_MAX_TRANSACTIONS', 'DEMO_CREATE_PER_MINUTE', 'DEMO_WRITE_PER_MINUTE', 'DEMO_RESET_PER_MINUTE', 'DEMO_MAX_SANDBOXES', 'DEMO_IDLE_DAYS']) {
      expect(() => parseEnv({ [name]: '0' })).toThrow();
      expect(() => parseEnv({ [name]: '-1' })).toThrow();
    }
    expect(() => parseEnv({ API_MAX_TRANSACTIONS: '9' })).toThrow();
    expect(() => parseEnv({ DEMO_MAX_TASKS_PER_SANDBOX: '2' })).toThrow();
  });

  test('API and Drizzle scripts load root .env after --cwd; shell values win', () => {
    const dir = fixture();
    const api = join(dir, 'apps/api');
    mkdirSync(join(api, 'src'), { recursive: true });
    mkdirSync(join(api, 'node_modules/.bin'), { recursive: true });
    mkdirSync(join(dir, 'scripts'));
    for (const name of ['project-env.ts', 'run-with-env.ts']) {
      writeFileSync(join(dir, 'scripts', name), readFileSync(join(starter, 'scripts', name)));
    }
    for (const name of ['bunfig.toml', 'apps/api/bunfig.toml']) {
      writeFileSync(join(dir, name), readFileSync(join(starter, name)));
    }
    writeFileSync(join(dir, '.env'), "DB_PORT=55491\nAPP_DB_PASSWORD='fixture$UNSETsuffix#%\"'\n");
    writeFileSync(join(dir, '.env.local'), 'DB_PORT=1\nAPP_DB_PASSWORD=wrong-local-value\n');
    writeFileSync(join(api, '.env'), 'DB_PORT=2\nAPP_DB_PASSWORD=wrong-workspace-value\n');
    writeFileSync(join(api, '.env.local'), 'DB_PORT=3\nAPP_DB_PASSWORD=wrong-workspace-local-value\n');
    const manifest = JSON.parse(readFileSync(join(starter, 'apps/api/package.json'), 'utf8'));
    manifest.scripts['env-probe'] = manifest.scripts.dev.replace('--watch ', '');
    writeFileSync(join(api, 'package.json'), JSON.stringify(manifest));
    writeFileSync(join(dir, 'package.json'), JSON.stringify({
      workspaces: ['apps/*'], scripts: { 'dev:api': 'bun run --cwd apps/api env-probe', 'db:generate': 'bun run --cwd apps/api db:generate' },
    }));
    const expected = `(process.env.LAYRI_FIXTURE_PASSWORD ?? ${JSON.stringify('fixture$UNSETsuffix#%"')})`;
    const source = `import { parseEnv } from ${JSON.stringify(join(starter, 'apps/api/src/env.ts'))};\nconsole.log(JSON.stringify({ port: new URL(parseEnv(process.env).DATABASE_URL).port, loaded: process.env.APP_DB_PASSWORD === ${expected} }));\n`;
    writeFileSync(join(api, 'src/index.ts'), source);
    const drizzle = join(api, 'node_modules/.bin/drizzle-kit');
    writeFileSync(drizzle, `#!/usr/bin/env bun\nconsole.log(JSON.stringify({port:process.env.DB_PORT,loaded:process.env.APP_DB_PASSWORD === ${expected}}));\n`);
    chmodSync(drizzle, 0o755);
    for (const args of [['run', '--cwd', 'apps/api', 'env-probe'], ['run', '--cwd', 'apps/api', 'db:generate'], ['run', 'dev:api'], ['run', 'db:generate']]) {
      for (const override of [undefined, '55492']) {
        const result = Bun.spawnSync([process.execPath, ...args], {
          cwd: dir, env: { ...cleanEnv, ...(override ? {
            DB_PORT: override, APP_DB_PASSWORD: 'shell$UNSET#%"\'', LAYRI_FIXTURE_PASSWORD: 'shell$UNSET#%"\'',
          } : {}) },
        });
        expect(result.exitCode).toBe(0);
        expect(JSON.parse(result.stdout.toString().trim())).toEqual({ port: override ?? '55491', loaded: true });
      }
    }
  });

  test('the literal format preserves password characters and never evaluates shell syntax', () => {
    const parsed = parseProjectEnv(String.raw`APP_DB_PASSWORD='fixture$UNSET#%"\'\\value'
UNQUOTED=hash#inside # trailing comment
DOUBLE="quotes\" and slash\\ and tab\t"
COMMAND='$(touch should-never-exist)'
EMPTY=
`);
    expect(parsed.APP_DB_PASSWORD).toBe(String.raw`fixture$UNSET#%"'\\value`);
    expect(parsed.UNQUOTED).toBe('hash#inside');
    expect(parsed.DOUBLE).toBe('quotes" and slash\\ and tab\t');
    expect(parsed.COMMAND).toBe('$(touch should-never-exist)');
    expect(parsed.EMPTY).toBe('');
    const dir = fixture();
    const path = join(dir, '.env');
    writeFileSync(path, "APP_DB_PASSWORD='from-file$'\nDB_PORT=55491\n");
    const env = loadProjectEnv(path, { APP_DB_PASSWORD: 'shell$#%"\'', DB_PORT: '', UNSET: undefined });
    expect(env.APP_DB_PASSWORD).toBe('shell$#%"\'');
    expect(env.DB_PORT).toBe('');
    expect(env.UNSET).toBeUndefined();
  });

  test('unsupported interpolation fails with actionable diagnostics that omit secret values', () => {
    for (const value of ['secret$OTHER', '"secret${OTHER}"']) {
      let message = '';
      try { parseProjectEnv(`APP_DB_PASSWORD=${value}\n`); } catch (error) { message = (error as Error).message; }
      expect(message).toContain('line 1 (APP_DB_PASSWORD)');
      expect(message).toContain('single-quote');
      expect(message).not.toContain('secret');
    }
    expect(() => parseProjectEnv('INVALID LINE')).toThrow('NAME=value');
    expect(() => parseProjectEnv("APP_DB_PASSWORD='unterminated")).toThrow('missing closing quote');
  });
});

const composeAvailable = Boolean(Bun.which('docker')) && Bun.spawnSync(['docker', 'compose', 'version'], { env: cleanEnv }).exitCode === 0;
describe.skipIf(!composeAvailable)('Compose configuration without starting services', () => {
  test('literal password variants resolve identically in the launcher and Compose', () => {
    const dir = fixture();
    writeFileSync(join(dir, 'compose.yaml'), readFileSync(join(starter, 'compose.yaml')));
    const variants = [
      String.raw`'fixture$UNSETsuffix#%"\'\\value'`,
      String.raw`"fixture#%\"'\\value"`,
      'fixture#percent%and@:/?',
      "'contains space # and dollar $' # comment",
      '#hash-at-start',
      String.raw`'ends-with\\'`,
      String.raw`"escaped\n\r\t\"\\ and apostrophe '"`,
      "'line one\nline two$#%'",
      '"line one\nline two"',
    ];
    for (const value of variants) {
      const source = `COMPOSE_PROJECT_NAME=literal-fixture\nAPP_DB_PASSWORD=${value}\n`;
      writeFileSync(join(dir, '.env'), source);
      for (const override of [undefined, 'shell$UNSET#%"\'']) {
        const env = { ...cleanEnv, ...(override !== undefined ? { APP_DB_PASSWORD: override } : {}) };
        const result = Bun.spawnSync(['docker', 'compose', 'config', '--format', 'json'], { cwd: dir, env });
        expect(result.exitCode).toBe(0);
        // Rendered Compose documents escape each literal dollar for a subsequent Compose parse.
        const actual = JSON.parse(result.stdout.toString()).services.app.environment.APP_DB_PASSWORD.replaceAll('$$', '$');
        expect(actual).toBe(loadProjectEnv(join(dir, '.env'), env).APP_DB_PASSWORD);
      }
    }
  });

  const config = (name?: string) => {
    const dir = fixture();
    writeFileSync(join(dir, 'compose.yaml'), readFileSync(join(starter, 'compose.yaml')));
    writeFileSync(join(dir, '.env'), `COMPOSE_PROJECT_NAME=${name ?? ''}\nDB_PORT=55491\nAPP_PORT=8891\nAPP_DB_PASSWORD=fixture-password\n`);
    const result = Bun.spawnSync(['docker', 'compose', 'config', '--format', 'json'], { cwd: dir, env: cleanEnv });
    return { result, value: result.exitCode === 0 ? JSON.parse(result.stdout.toString()) : null };
  };

  test('requires a name and isolates two projects while preserving a legacy volume', () => {
    expect(config().result.exitCode).not.toBe(0);
    const first = config('fixture-alpha').value;
    const second = config('fixture-beta').value;
    expect(first.volumes.db.name).toBe('fixture-alpha_db');
    expect(second.volumes.db.name).toBe('fixture-beta_db');
    expect(first.networks.default.name).not.toBe(second.networks.default.name);
    expect(config('app').value.volumes.db.name).toBe('app_db');
  });

  test('uses the container address internally and configured host ports externally', () => {
    const { value } = config('fixture-address');
    expect(value.services.db.ports[0].published).toBe('55491');
    expect(value.services.app.environment.DB_HOST).toBe('db');
    expect(value.services.app.environment.DB_PORT).toBe('5432');
    expect(value.services.app.environment.HOST).toBe('0.0.0.0');
    expect(value.services.app.environment.APP_DB_PASSWORD).toBe('fixture-password');
    expect(value.services.app.healthcheck.test.join(' ')).toContain('/api/ready');
  });

  test('the documented candidate wrapper rejects inherited production routing and credentials', () => {
    const dir = fixture();
    const live = join(dir, 'live');
    const candidate = join(dir, 'candidate');
    mkdirSync(live);
    mkdirSync(candidate);
    const liveCompose = join(live, 'compose.yaml');
    const liveEnv = join(live, '.env');
    writeFileSync(liveCompose, 'name: production-fixture\nservices:\n  forbidden:\n    image: postgres:17.10-alpine\n');
    writeFileSync(liveEnv, 'COMPOSE_PROJECT_NAME=production-fixture\nDATABASE_URL=postgres://live:live@production.invalid/live\n');
    writeFileSync(join(candidate, 'compose.yaml'), readFileSync(join(starter, 'compose.yaml')));
    const candidateEnv = join(dir, 'candidate.env');
    writeFileSync(candidateEnv, 'COMPOSE_PROJECT_NAME=isolated-fixture\nDB_PORT=55493\nAPP_PORT=8893\nDB_PASSWORD=candidate-owner\nAPP_DB_PASSWORD=candidate-user\nDATABASE_URL=\nMIGRATE_URL=\nPUBLIC_URL=\nTUNNEL_METRICS=\nCOOKIE_SECURE=false\n');
    const readme = readFileSync(join(starter, 'docs/README.md'), 'utf8');
    const wrapper = readme.match(/candidate_compose\(\) \{[\s\S]*?\n\}/)?.[0];
    expect(wrapper).toBeDefined();
    const script = `candidate_dir=$1\ncandidate_env=$2\ncandidate_context=default\n${wrapper}\ncandidate_compose config --format json`;
    const result = Bun.spawnSync(['/bin/sh', '-c', script, 'fixture', candidate, candidateEnv], {
      cwd: live,
      env: {
        ...cleanEnv, HOME: process.env.HOME ?? '',
        COMPOSE_PROJECT_NAME: 'production-fixture', COMPOSE_FILE: liveCompose,
        COMPOSE_PROFILES: 'share', COMPOSE_ENV_FILES: liveEnv, COMPOSE_PROJECT_DIRECTORY: live,
        COMPOSE_PATH_SEPARATOR: '|', COMPOSE_DISABLE_ENV_FILE: 'true',
        DOCKER_CONTEXT: 'must-not-be-used-fixture', DOCKER_HOST: 'tcp://production.invalid:2375',
        DATABASE_URL: 'postgres://live:live@production.invalid/live',
        MIGRATE_URL: 'postgres://owner:owner@production.invalid/live',
        DB_PASSWORD: 'live-owner', APP_DB_PASSWORD: 'live-user', DB_PORT: '5432', APP_PORT: '80',
        DB_INIT_PATH: join(live, 'production-initializer.sh'),
        PUBLIC_URL: 'https://production.invalid', TUNNEL_METRICS: 'http://production.invalid:2000', COOKIE_SECURE: 'true',
      },
    });
    expect(result.exitCode).toBe(0);
    const value = JSON.parse(result.stdout.toString());
    expect(value.name).toBe('isolated-fixture');
    expect(value.volumes.db.name).toBe('isolated-fixture_db');
    expect(value.services.forbidden).toBeUndefined();
    expect(value.services.tunnel).toBeUndefined();
    expect(value.services.db.ports[0].published).toBe('55493');
    expect(value.services.app.ports[0].published).toBe('8893');
    expect(value.services.app.environment.DB_PASSWORD).toBe('candidate-owner');
    expect(value.services.app.environment.APP_DB_PASSWORD).toBe('candidate-user');
    for (const key of ['DATABASE_URL', 'MIGRATE_URL', 'PUBLIC_URL', 'TUNNEL_METRICS']) expect(value.services.app.environment[key]).toBe('');
    expect(value.services.app.environment.COOKIE_SECURE).toBe('false');
    const mount = value.services.db.volumes.find((volume: { type: string }) => volume.type === 'bind');
    expect(mount.source).toBe(join(candidate, 'docker/db-init.sh'));
  });
});
