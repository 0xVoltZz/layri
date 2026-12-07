// Hono context variables every sandboxed route can read.
import type { Tx } from '../db/client';
import type { sandboxes } from '../db/schema';

export type Box = typeof sandboxes.$inferSelect;
export type AppEnv = { Variables: { db: Tx; box: Box } };
