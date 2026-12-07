// Creates, resets and purges per-visitor demo sandboxes.
import { and, count, eq, lt, sql } from 'drizzle-orm';
import { db, type Tx } from '../db/client';
import { sandboxes } from '../db/schema';
import { seedSandbox, type Preset } from '../db/seed';
import { env } from '../env';
import { admitCreation } from '../lib/admission';
import { AppError } from '../lib/errors';

/** Scopes every later statement in this transaction to one sandbox. */
export const enter = (tx: Tx, id: string) => tx.execute(sql`select set_config('app.sandbox', ${id}, true)`);

/** Returns the sandbox, creating and seeding it on first sight. */
export async function ensure(tx: Tx, id: string, write = false) {
  const find = () => {
    const query = tx.select().from(sandboxes).where(eq(sandboxes.id, id));
    return write ? query.for('update') : query;
  };
  let [box] = await find();
  if (!box) {
    await tx.execute(sql`select pg_advisory_xact_lock(1818325618, 1)`);
    [box] = await find();
    if (!box) {
      const [total] = await tx.select({ value: count() }).from(sandboxes);
      if (total!.value >= env.DEMO_MAX_SANDBOXES) {
        throw new AppError(503, 'demo_capacity', 'وصلت النسخة التجريبية إلى سعتها. حاول لاحقًا.');
      }
      admitCreation();
      const [made] = await tx.insert(sandboxes).values({ id }).returning();
      await seedSandbox(tx, 'fresh');
      return made!;
    }
  }
  const [touched] = await tx
    .update(sandboxes)
    .set({ seenAt: sql`now()` })
    .where(and(eq(sandboxes.id, id), lt(sandboxes.seenAt, sql`now() - interval '10 minutes'`)))
    .returning();
  if (touched) return touched;
  return box;
}

/** Drops every row of the sandbox and seeds it again with the chosen preset. */
export async function reset(tx: Tx, id: string, preset: Preset) {
  await tx.delete(sandboxes).where(eq(sandboxes.id, id));
  const [box] = await tx.insert(sandboxes).values({ id, preset }).returning();
  await seedSandbox(tx, preset);
  return box!;
}

/** Deletes sandboxes nobody opened for a week; their rows go with them by cascade. */
export async function purgeIdle() {
  const gone = await db
    .delete(sandboxes)
    .where(lt(sandboxes.seenAt, sql`now() - make_interval(days => ${env.DEMO_IDLE_DAYS})`))
    .returning({ id: sandboxes.id });
  if (gone.length) console.log(`purged ${gone.length} idle sandboxes`);
}
