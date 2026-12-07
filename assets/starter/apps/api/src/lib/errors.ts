// Typed API errors with an Arabic message the web shows as is.
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';

export class AppError extends Error {
  constructor(
    public status: ContentfulStatusCode,
    public code: string,
    public messageAr: string,
    public fields?: Record<string, string>,
    public retryAfterSeconds?: number,
  ) {
    super(code);
  }
}

export const notFound = (what = 'العنصر') => new AppError(404, 'not_found', `لم نجد ${what}.`);
export const conflict = (code: string, messageAr: string) => new AppError(409, code, messageAr);
export const invalid = (code: string, messageAr: string) => new AppError(400, code, messageAr);

export function onError(err: Error, c: Context) {
  if (err instanceof AppError) {
    if (err.retryAfterSeconds) c.header('Retry-After', String(err.retryAfterSeconds));
    return c.json({ error: { code: err.code, messageAr: err.messageAr, fields: err.fields } }, err.status);
  }
  if (err instanceof HTTPException && err.status === 400) {
    return c.json({ error: { code: 'invalid_json', messageAr: 'صيغة JSON غير صالحة.' } }, 400);
  }
  console.error(err);
  return c.json({ error: { code: 'server', messageAr: 'حدث خطأ غير متوقع. جرّب مرة أخرى.' } }, 500);
}
