// Typed client for the API over Hono RPC, plus a helper that turns error bodies into thrown errors.
import type { AppType } from '@app/api/rpc';
import { hc, type ClientResponse } from 'hono/client';

export const api = hc<AppType>('/', { init: { credentials: 'same-origin' } }).api;

export class ApiError extends Error {
  constructor(
    public status: number | null,
    public code: string,
    message: string,
    public fields: Record<string, string> = {},
    public kind: 'api' | 'network' | 'response' = 'api',
  ) {
    super(message);
  }
}

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

export function errorMessage(error: unknown) {
  return error instanceof ApiError ? error.message : 'تعذّر إكمال الطلب. حاول تحديث البيانات.';
}

export function uncertainWrite(error: unknown) {
  return error instanceof ApiError && (error.kind !== 'api' || (error.status ?? 0) >= 500);
}

/** A lost or unreadable response cannot establish whether a write reached the server. */
export async function unwrap<T>(call: Promise<ClientResponse<T>>, valid?: (body: unknown) => boolean): Promise<T> {
  let res: ClientResponse<T>;
  try {
    res = await call;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new ApiError(null, 'network', 'تعذّر الاتصال بالخادم. تحقق من الاتصال ثم حدّث البيانات.', {}, 'network');
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new ApiError(res.status, 'response', 'تعذّر قراءة رد الخادم. حدّث البيانات للتحقق من النتيجة.', {}, 'response');
  }
  if (res.ok) {
    if (valid && !valid(body)) throw new ApiError(res.status, 'response', 'وصل رد غير مكتمل من الخادم. حدّث البيانات للتحقق من النتيجة.', {}, 'response');
    return body as T;
  }
  const detail = isRecord(body) && isRecord(body.error) ? body.error : {};
  const fields = isRecord(detail.fields)
    ? Object.fromEntries(Object.entries(detail.fields).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
    : {};
  throw new ApiError(
    res.status,
    typeof detail.code === 'string' ? detail.code : 'error',
    typeof detail.messageAr === 'string' && detail.messageAr.trim() ? detail.messageAr : 'تعذّر إكمال الطلب. حاول تحديث البيانات.',
    fields,
  );
}
