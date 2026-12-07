// Applies pending SQL migrations as the owner role at boot, then closes that connection.
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { fileURLToPath } from 'node:url';
import postgres from 'postgres';
import { env } from '../env';

export async function runMigrations() {
  const owner = postgres(env.MIGRATE_URL, { max: 1, onnotice: () => {} });
  const folder = fileURLToPath(new URL('../../drizzle', import.meta.url));
  try {
    await migrate(drizzle(owner), { migrationsFolder: folder });
  } finally {
    await owner.end({ timeout: 1 });
  }
}
