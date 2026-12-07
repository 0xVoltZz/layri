// Validates server settings and builds encoded database URLs from the shared root configuration.
import { z } from 'zod';

const optional = (value: unknown) => value === '' ? undefined : value;
const positive = (value: number) => z.coerce.number().int().positive().default(value);
const hasProtocol = (value: string, protocols: string[]) => {
  try {
    return protocols.includes(new URL(value).protocol);
  } catch {
    return false;
  }
};
const address = z.preprocess(optional, z.url().refine((value) =>
  hasProtocol(value, ['http:', 'https:']), 'Use an HTTP or HTTPS URL.').optional());
const databaseAddress = z.preprocess(optional, z.url().refine((value) =>
  hasProtocol(value, ['postgres:', 'postgresql:']), 'Use a PostgreSQL URL.').optional());

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(8801),
  DB_HOST: z.string().min(1).regex(/^[^\s\\\/@?#]+$/).refine((value) => {
    try {
      if (value.includes(':') && !(value.startsWith('[') && value.endsWith(']'))) return false;
      const url = new URL(`postgres://${value}/app`);
      return Boolean(url.hostname) && !url.port;
    } catch {
      return false;
    }
  }, 'Use a hostname or bracketed IPv6 address without a port.').default('127.0.0.1'),
  DB_PORT: z.coerce.number().int().min(1).max(65535).default(5450),
  DB_PASSWORD: z.string().min(1).default('app-local-only'),
  APP_DB_PASSWORD: z.string().min(1).default('app-user-local-only'),
  DATABASE_URL: databaseAddress,
  MIGRATE_URL: databaseAddress,
  WEB_DIST: z.string().optional(),
  TUNNEL_METRICS: address,
  PUBLIC_URL: address,
  COOKIE_SECURE: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  API_BODY_MAX_BYTES: positive(16384),
  API_BODY_TIMEOUT_MS: positive(5000),
  API_RATE_PER_MINUTE: positive(600),
  API_MAX_BODY_READERS: positive(32),
  API_MAX_TRANSACTIONS: z.coerce.number().int().min(1).max(8).default(8),
  DEMO_CREATE_PER_MINUTE: positive(20),
  DEMO_WRITE_PER_MINUTE: positive(30),
  DEMO_RESET_PER_MINUTE: positive(2),
  DEMO_MAX_SANDBOXES: positive(500),
  DEMO_MAX_TASKS_PER_SANDBOX: z.coerce.number().int().min(3).default(200),
  DEMO_IDLE_DAYS: positive(7),
}).superRefine((value, context) => {
  if (!value.COOKIE_SECURE && ((value.PUBLIC_URL && hasProtocol(value.PUBLIC_URL, ['https:'])) || value.TUNNEL_METRICS)) {
    context.addIssue({ code: 'custom', path: ['COOKIE_SECURE'], message: 'Set COOKIE_SECURE=true for HTTPS or tunnel sharing.' });
  }
});

export function parseEnv(input: Record<string, string | undefined>) {
  const value = schema.parse(input);
  const databaseUrl = (username: string, password: string) => {
    const url = new URL(`postgres://${value.DB_HOST}:${value.DB_PORT}/app`);
    url.username = username;
    url.password = encodeURIComponent(password);
    return url.href;
  };
  return {
    ...value,
    DATABASE_URL: value.DATABASE_URL ?? databaseUrl('app_user', value.APP_DB_PASSWORD),
    MIGRATE_URL: value.MIGRATE_URL ?? databaseUrl('app', value.DB_PASSWORD),
  };
}

export const env = parseEnv(process.env);
export const isProd = env.NODE_ENV === 'production';
