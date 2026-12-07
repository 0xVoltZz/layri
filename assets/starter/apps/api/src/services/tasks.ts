// Task rules: list the visitor's tasks, add one, and mark one done or not done.
import { asc, count, desc, eq } from 'drizzle-orm';
import type { Tx } from '../db/client';
import { tasks } from '../db/schema';
import { AppError, notFound } from '../lib/errors';
import { env } from '../env';
import { newId } from '../lib/ids';

/** Columns sent to the web; sandbox_id stays on the server. */
const shown = { id: tasks.id, title: tasks.title, done: tasks.done, createdAt: tasks.createdAt };

export const listTasks = (tx: Tx) => tx.select(shown).from(tasks).orderBy(desc(tasks.createdAt), asc(tasks.id));

export async function addTask(tx: Tx, title: string) {
  const [total] = await tx.select({ value: count() }).from(tasks);
  if (total!.value >= env.DEMO_MAX_TASKS_PER_SANDBOX) {
    throw new AppError(409, 'demo_quota_reached', 'وصلت إلى حد المهام في هذه النسخة. يمكنك البدء من جديد.');
  }
  const [row] = await tx.insert(tasks).values({ id: newId('t'), title }).returning(shown);
  return row!;
}

export async function setDone(tx: Tx, id: string, done: boolean) {
  const [row] = await tx.update(tasks).set({ done }).where(eq(tasks.id, id)).returning(shown);
  if (!row) throw notFound('المهمة');
  return row;
}
