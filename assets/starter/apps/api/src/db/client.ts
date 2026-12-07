// Drizzle over postgres-js as the restricted app role, so row-level security applies.
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { env } from '../env';
import * as schema from './schema';

export const sql = postgres(env.DATABASE_URL, {
  max: 10,
  connect_timeout: 2,
  connection: { statement_timeout: 2000, lock_timeout: 1000, idle_in_transaction_session_timeout: 5000 },
  onnotice: () => {},
});
export const db = drizzle(sql, { schema, casing: 'snake_case' });

export type Db = typeof db;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
