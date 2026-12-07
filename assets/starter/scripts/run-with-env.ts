// Starts Bun with the root project's literal settings; exported shell values retain precedence.
import { fileURLToPath } from 'node:url';
import { loadProjectEnv } from './project-env';

try {
  const args = process.argv.slice(2);
  if (!args.length) throw new Error('Pass a Bun entry point or command to run-with-env.ts.');
  const env = loadProjectEnv(fileURLToPath(new URL('../.env', import.meta.url)), process.env);
  const child = Bun.spawn([process.execPath, '--no-env-file', ...args], {
    cwd: process.cwd(), env, stdin: 'inherit', stdout: 'inherit', stderr: 'inherit',
  });
  process.once('SIGINT', () => child.kill('SIGINT'));
  process.once('SIGTERM', () => child.kill('SIGTERM'));
  process.exitCode = await child.exited;
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Could not start the configured Bun command.');
  process.exitCode = 1;
}
