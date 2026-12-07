import { describe, expect, test } from 'bun:test';
import { Bucket, Gate, KeyedBuckets } from '../apps/api/src/lib/limits';
import { readBoundedBody } from '../apps/api/src/middleware/body';

describe('bounded request bodies', () => {
  test('counts bytes across chunks and cancels an oversized stream', async () => {
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      start(c) { c.enqueue(new Uint8Array(7)); c.enqueue(new Uint8Array(7)); },
      cancel() { cancelled = true; },
    });
    const req = new Request('http://localhost/test', { method: 'POST', body: stream });
    await expect(readBoundedBody(req, 10, 1000)).rejects.toMatchObject({ status: 413 });
    expect(cancelled).toBe(true);
    expect(req.body!.locked).toBe(false);
  });

  test('an absolute deadline cancels a stream even while chunks keep arriving', async () => {
    let cancelled = false;
    let interval: ReturnType<typeof setInterval>;
    const stream = new ReadableStream<Uint8Array>({
      start(c) { interval = setInterval(() => c.enqueue(new Uint8Array(1)), 5); },
      cancel() { cancelled = true; clearInterval(interval); },
    });
    const req = new Request('http://localhost/test', { method: 'POST', body: stream });
    await expect(readBoundedBody(req, 1024, 30)).rejects.toMatchObject({ status: 408 });
    expect(cancelled).toBe(true);
    expect(req.body!.locked).toBe(false);
  });

  test('client abort cancels the underlying stream and releases its reader', async () => {
    let cancelled = false;
    const abort = new AbortController();
    const req = new Request('http://localhost/test', {
      method: 'POST', signal: abort.signal,
      body: new ReadableStream({ cancel() { cancelled = true; } }),
    });
    const result = readBoundedBody(req, 100, 1000);
    abort.abort();
    await expect(result).rejects.toMatchObject({ status: 408 });
    expect(cancelled).toBe(true);
    expect(req.body!.locked).toBe(false);
  });
});

describe('admission counters', () => {
  test('concurrency rejects excess work and releases a permit only once', () => {
    const gate = new Gate(1);
    const release = gate.enter()!;
    expect(gate.enter()).toBeNull();
    release(); release();
    expect(gate.active).toBe(0);
    expect(gate.enter()).toBeFunction();
  });

  test('a global rate bucket does not accept additional bursts', () => {
    const bucket = new Bucket(1, 2);
    expect(bucket.take()).toBe(0);
    expect(bucket.take()).toBe(0);
    expect(bucket.take()).toBeGreaterThan(0);
  });

  test('visitor buckets are independent and have bounded key storage', () => {
    const buckets = new KeyedBuckets(1, 1, 2);
    expect(buckets.take('a')).toBe(0);
    expect(buckets.take('b')).toBe(0);
    expect(buckets.take('a')).toBeGreaterThan(0);
    expect(buckets.take('c')).toBe(0);
    expect(buckets.take('a')).toBeGreaterThan(0);
  });
});
