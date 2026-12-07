// Consume a small JSON body completely before validation or any database transaction.
import { createMiddleware } from 'hono/factory';
import { env } from '../env';
import { bodyReaders, busy } from '../lib/admission';
import { AppError } from '../lib/errors';

const jsonType = /^application\/(?:[\w.-]+\+)?json(?:\s*;.*)?$/i;
const tooLarge = () => new AppError(413, 'payload_too_large', 'حجم الطلب أكبر من المسموح.');

export async function readBoundedBody(request: Request, maximum: number, timeoutMs: number) {
  const reader = request.body?.getReader();
  if (!reader) return new ArrayBuffer(0);
  const chunks: Uint8Array[] = [];
  let size = 0;
  let failure: AppError | undefined;
  let rejectDeadline: (reason: AppError) => void = () => {};
  const deadline = new Promise<never>((_resolve, reject) => { rejectDeadline = reject; });
  const cancel = (error: AppError) => {
    if (failure) return;
    failure = error;
    rejectDeadline(error);
    void reader.cancel(error).catch(() => {});
  };
  const aborted = () => cancel(new AppError(408, 'request_timeout', 'انقطع إرسال الطلب. أعد المحاولة.'));
  const timer = setTimeout(() => cancel(new AppError(408, 'request_timeout', 'استغرق إرسال الطلب وقتًا طويلًا.')), timeoutMs);
  request.signal.addEventListener('abort', aborted, { once: true });
  if (request.signal.aborted) aborted();
  try {
    while (true) {
      const part = await Promise.race([reader.read(), deadline]);
      if (failure) throw failure;
      if (part.done) break;
      size += part.value.byteLength;
      if (size > maximum) {
        void reader.cancel().catch(() => {});
        throw tooLarge();
      }
      chunks.push(part.value);
    }
    const result = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength; }
    return result.buffer;
  } catch (error) {
    void reader.cancel(error).catch(() => {});
    if (error instanceof AppError) throw error;
    throw new AppError(400, 'invalid_body', 'لم نتمكن من قراءة الطلب.');
  } finally {
    clearTimeout(timer);
    request.signal.removeEventListener('abort', aborted);
    reader.releaseLock();
  }
}

export const boundedJson = createMiddleware(async (c, next) => {
  const reject = (error: AppError): never => {
    void c.req.raw.body?.cancel(error).catch(() => {});
    throw error;
  };
  if (!jsonType.test(c.req.header('content-type') || '') || !['', 'identity'].includes(c.req.header('content-encoding') || '')) {
    reject(new AppError(415, 'unsupported_media_type', 'أرسل الطلب بصيغة JSON دون ضغط.'));
  }
  const length = c.req.header('content-length');
  if (length && (!/^\d+$/.test(length) || Number(length) > env.API_BODY_MAX_BYTES)) reject(tooLarge());
  const release = bodyReaders.enter();
  if (!release) reject(busy());
  try {
    const body = await readBoundedBody(c.req.raw, env.API_BODY_MAX_BYTES, env.API_BODY_TIMEOUT_MS);
    c.req.raw = new Request(c.req.raw, { body });
  } finally {
    release!();
  }
  await next();
});
