import { afterEach, expect, test } from 'bun:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const fixtures: string[] = [];
afterEach(() => fixtures.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

test.skipIf(!Bun.which('rsync'))('fresh release files and link replacement preserve shared and previous-release data', () => {
  const root = mkdtempSync(join(tmpdir(), 'layri-release-'));
  fixtures.push(root);
  for (const path of ['shared/uploads', 'shared/backups', 'releases/old', 'releases/new', 'source']) mkdirSync(join(root, path), { recursive: true });
  writeFileSync(join(root, 'shared/.env'), 'COMPOSE_PROJECT_NAME=app\n');
  writeFileSync(join(root, 'shared/compose.local.yaml'), 'services: {}\n');
  writeFileSync(join(root, 'shared/uploads/photo.txt'), 'customer upload');
  writeFileSync(join(root, 'shared/backups/database.dump'), 'backup fixture');
  writeFileSync(join(root, 'releases/old/removed-route.ts'), 'old code');
  writeFileSync(join(root, 'source/index.ts'), 'new code');
  symlinkSync('releases/old', join(root, 'current'));

  const copy = Bun.spawnSync(['rsync', '-az', `${join(root, 'source')}/`, `${join(root, 'releases/new')}/`]);
  expect(copy.exitCode).toBe(0);
  symlinkSync('../../shared/.env', join(root, 'releases/new/.env'));
  symlinkSync('../../shared/compose.local.yaml', join(root, 'releases/new/compose.local.yaml'));
  expect(readlinkSync(join(root, 'current'))).toBe('releases/old');
  expect(existsSync(join(root, 'releases/new/removed-route.ts'))).toBe(false);
  expect(readFileSync(join(root, 'releases/new/.env'), 'utf8')).toBe('COMPOSE_PROJECT_NAME=app\n');

  symlinkSync('releases/new', join(root, 'current.next'));
  renameSync(join(root, 'current.next'), join(root, 'current'));
  expect(readFileSync(join(root, 'current/index.ts'), 'utf8')).toBe('new code');
  expect(readFileSync(join(root, 'shared/uploads/photo.txt'), 'utf8')).toBe('customer upload');
  expect(readFileSync(join(root, 'shared/backups/database.dump'), 'utf8')).toBe('backup fixture');
  expect(readFileSync(join(root, 'shared/compose.local.yaml'), 'utf8')).toBe('services: {}\n');
  expect(readFileSync(join(root, 'releases/old/removed-route.ts'), 'utf8')).toBe('old code');
});

const composeEnv = { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '' };
const composeAvailable = Boolean(Bun.which('docker')) && Bun.spawnSync(['docker', 'compose', 'version'], { env: composeEnv }).exitCode === 0;

test.skipIf(!composeAvailable)('a fixed initializer keeps the database configuration hash stable across releases', () => {
  const root = mkdtempSync(join(tmpdir(), 'layri-release-config-'));
  fixtures.push(root);
  const shared = join(root, 'shared');
  const oldRelease = join(root, 'releases/old');
  const newRelease = join(root, 'releases/new');
  for (const dir of [shared, oldRelease, newRelease]) mkdirSync(dir, { recursive: true });
  const composeSource = fileURLToPath(new URL('../compose.yaml', import.meta.url));
  for (const release of [oldRelease, newRelease]) writeFileSync(join(release, 'compose.yaml'), readFileSync(composeSource));
  const initializer = join(shared, 'db-init.sh');
  writeFileSync(initializer, '#!/bin/sh\nexit 0\n');
  const envFile = join(shared, '.env');
  const settings = 'COMPOSE_PROJECT_NAME=release-fixture\nDB_PASSWORD=fixture-owner\nAPP_DB_PASSWORD=fixture-app\n';
  const compose = (release: string, ...args: string[]) => {
    const result = Bun.spawnSync(['docker', '--context', 'default', 'compose', '--project-directory', release,
      '--env-file', envFile, '-f', join(release, 'compose.yaml'), 'config', ...args], { cwd: root, env: composeEnv });
    expect(result.exitCode).toBe(0);
    return result.stdout.toString().trim();
  };

  writeFileSync(envFile, `${settings}DB_INIT_PATH=\n`);
  const fresh = JSON.parse(compose(oldRelease, '--format', 'json'));
  expect(fresh.services.db.volumes.find((mount: { type: string }) => mount.type === 'bind').source).toBe(join(oldRelease, 'docker/db-init.sh'));
  expect(compose(oldRelease, '--hash', 'db')).not.toBe(compose(newRelease, '--hash', 'db'));

  writeFileSync(envFile, `${settings}DB_INIT_PATH=${initializer}\n`);
  const oldConfig = JSON.parse(compose(oldRelease, '--format', 'json'));
  const newConfig = JSON.parse(compose(newRelease, '--format', 'json'));
  expect(compose(oldRelease, '--hash', 'db')).toBe(compose(newRelease, '--hash', 'db'));
  expect(newConfig.services.db).toEqual(oldConfig.services.db);
  expect(newConfig.volumes.db.name).toBe('release-fixture_db');
  expect(newConfig.services.db.volumes.find((mount: { type: string }) => mount.type === 'bind').source).toBe(initializer);
  expect(newConfig.services.app.build.context).not.toBe(oldConfig.services.app.build.context);
});
