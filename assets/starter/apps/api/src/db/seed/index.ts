// Fills one sandbox with demo data for the chosen preset; sandbox_id comes from the column default.
import type { Tx } from '../client';
import { seedTasks } from './tasks';

/** Points in the journey a visitor can start from: the beginning, or already under way. */
export const PRESETS = ['fresh', 'ready'] as const;
export type Preset = (typeof PRESETS)[number];

export async function seedSandbox(tx: Tx, preset: Preset) {
  await seedTasks(tx, preset);
}
