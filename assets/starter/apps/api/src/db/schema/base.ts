// Sandbox registry plus the columns, key and row-level-security policy every demo table shares.
import { sql } from 'drizzle-orm';
import { type ExtraConfigColumn, pgPolicy, pgRole, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

export const appRole = pgRole('app_user').existing();

export const sandboxes = pgTable('sandboxes', {
  id: uuid().primaryKey(),
  preset: text().notNull().default('fresh'),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  seenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/** The sandbox of the current transaction, or null outside the sandbox middleware. */
const current = sql`nullif(current_setting('app.sandbox', true), '')::uuid`;

/** Owning sandbox (filled from the transaction setting) and a text id unique inside it. */
export const boxed = () => ({
  sandboxId: uuid()
    .notNull()
    .default(current)
    .references(() => sandboxes.id, { onDelete: 'cascade' }),
  id: text().notNull(),
});

/** Composite key and the policy that hides rows of every other sandbox. */
export const boxedExtras =
  (name: string) =>
  (t: { sandboxId: ExtraConfigColumn; id: ExtraConfigColumn }) => [
    primaryKey({ columns: [t.sandboxId, t.id] }),
    pgPolicy(`${name}_sandbox`, {
      for: 'all',
      to: appRole,
      using: sql`sandbox_id = ${current}`,
      withCheck: sql`sandbox_id = ${current}`,
    }),
  ];

export const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
