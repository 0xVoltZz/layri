// Example table: a short to-do list that each visitor adds to and ticks off.
import { boolean, pgTable, text } from 'drizzle-orm/pg-core';
import { boxed, boxedExtras, createdAt } from './base';

export const tasks = pgTable(
  'tasks',
  {
    ...boxed(),
    title: text().notNull(),
    done: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  boxedExtras('tasks'),
);
