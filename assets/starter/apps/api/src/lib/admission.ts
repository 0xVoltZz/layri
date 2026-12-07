// All limits apply before expensive work; forwarded headers never identify a visitor.
import { createMiddleware } from 'hono/factory';
import { env } from '../env';
import { AppError } from './errors';
import { Bucket, Gate, KeyedBuckets } from './limits';

export const bodyReaders = new Gate(env.API_MAX_BODY_READERS);
export const transactions = new Gate(env.API_MAX_TRANSACTIONS);
const requests = new Bucket(env.API_RATE_PER_MINUTE, Math.min(40, env.API_RATE_PER_MINUTE));
const creations = new Bucket(env.DEMO_CREATE_PER_MINUTE, env.DEMO_CREATE_PER_MINUTE);
const writes = new KeyedBuckets(env.DEMO_WRITE_PER_MINUTE, Math.min(10, env.DEMO_WRITE_PER_MINUTE), env.DEMO_MAX_SANDBOXES);
const resets = new KeyedBuckets(env.DEMO_RESET_PER_MINUTE, env.DEMO_RESET_PER_MINUTE, env.DEMO_MAX_SANDBOXES);

function enforce(retry: number) {
  if (retry) throw new AppError(429, 'rate_limited', 'طلبات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.', undefined, retry);
}

export const admitRequest = createMiddleware(async (_c, next) => {
  enforce(requests.take());
  await next();
});

export const admitCreation = () => enforce(creations.take());
export const admitWrite = (id: string, reset: boolean) => {
  enforce(writes.take(id));
  if (reset) enforce(resets.take(id));
};

export const busy = () => new AppError(503, 'busy', 'الخدمة مشغولة الآن. حاول بعد قليل.', undefined, 1);
