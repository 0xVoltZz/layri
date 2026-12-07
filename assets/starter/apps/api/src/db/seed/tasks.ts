// Sample tasks; the "ready" preset shows the list part done.
import type { Tx } from '../client';
import { tasks } from '../schema';
import type { Preset } from './index';

const SAMPLE = [
  { id: 't1', title: 'راجع طلب العميل الجديد' },
  { id: 't2', title: 'جهّز عرض السعر' },
  { id: 't3', title: 'أكّد موعد الزيارة مع المورد' },
];

export async function seedTasks(tx: Tx, preset: Preset) {
  const done = preset === 'ready' ? new Set(['t1', 't2']) : new Set<string>();
  await tx.insert(tasks).values(SAMPLE.map((t) => ({ ...t, done: done.has(t.id) })));
}
