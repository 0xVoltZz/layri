// The link to share: PUBLIC_URL when set, else the quick tunnel's address read from its metrics port.
import { env } from '../env';

let cache: { url: string | null; at: number } | null = null;

async function quickTunnelUrl() {
  if (!env.TUNNEL_METRICS) return null;
  if (cache && Date.now() - cache.at < (cache.url ? 60_000 : 5_000)) return cache.url;
  let url: string | null = null;
  try {
    const res = await fetch(`${env.TUNNEL_METRICS}/quicktunnel`, { signal: AbortSignal.timeout(1500) });
    const body = (await res.json()) as { hostname?: string };
    url = body.hostname ? `https://${body.hostname}` : null;
  } catch {
    url = null;
  }
  cache = { url, at: Date.now() };
  return url;
}

export async function publicLink() {
  return env.PUBLIC_URL || (await quickTunnelUrl());
}
