// One bounded background probe; HTTP health checks never enqueue database work.
import postgres from 'postgres';
import { env } from '../env';
import { transactions } from '../lib/admission';

export function createReadiness(url: string, options: { intervalMs?: number; timeoutMs?: number; staleMs?: number } = {}) {
  const intervalMs = options.intervalMs ?? 5000;
  const timeoutMs = options.timeoutMs ?? 1000;
  const staleMs = options.staleMs ?? 10_000;
  let healthy = false;
  let checkedAt = 0;
  let stopped = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  let running: Promise<void> | undefined;
  let client: ReturnType<typeof postgres> | undefined;

  async function probe() {
    const connection = postgres(url, {
      max: 1,
      connect_timeout: 1,
      connection: { application_name: 'layri_readiness', statement_timeout: 500 },
      onnotice: () => {},
    });
    client = connection;
    let deadline: ReturnType<typeof setTimeout> | undefined;
    try {
      const query = connection`select 1`.execute();
      await Promise.race([
        query,
        new Promise<never>((_resolve, reject) => {
          deadline = setTimeout(() => {
            void Promise.resolve(query.cancel()).catch(() => {});
            void connection.end({ timeout: 0 }).catch(() => {});
            reject(new Error('readiness timeout'));
          }, timeoutMs);
        }),
      ]);
      healthy = !stopped;
    } catch {
      healthy = false;
    } finally {
      clearTimeout(deadline);
      await connection.end({ timeout: 0 });
      client = undefined;
      checkedAt = Date.now();
    }
  }

  const check = () => {
    if (stopped) return Promise.resolve();
    if (!running) running = probe().finally(() => { running = undefined; });
    return running;
  };

  return {
    ready: () => healthy && Date.now() - checkedAt <= staleMs && transactions.active < transactions.maximum,
    async start() {
      if (timer || stopped) return;
      await check();
      if (!stopped) timer = setInterval(() => { void check(); }, intervalMs);
    },
    async stop() {
      stopped = true;
      healthy = false;
      clearInterval(timer);
      await client?.end({ timeout: 0 });
      await running;
    },
  };
}

export const readiness = createReadiness(env.DATABASE_URL);
