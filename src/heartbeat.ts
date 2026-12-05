// Battement de cœur vers Uptime Kuma (moniteur « Push ») : toutes les 60 s, si le bot est connecté
// à Discord ET que la base répond. Plus de signal = Kuma passe le moniteur en rouge.
import type { Client } from 'discord.js';
import { sql } from 'drizzle-orm';
import { config } from './config.ts';
import { db } from './db/client.ts';

const EVERY_MS = 60_000;
let timer: NodeJS.Timeout | undefined;
let lastError: string | null = null; // pour ne logger qu'au changement d'état

async function beat(client: Client) {
  if (!client.isReady()) return; // pas de signal : Kuma verra le bot « down »
  try {
    await db.execute(sql`select 1`);
    const url = new URL(`/api/push/${config.KUMA_PUSH_TOKEN}`, config.KUMA_URL);
    url.searchParams.set('status', 'up');
    url.searchParams.set('msg', 'OK');
    url.searchParams.set('ping', String(Math.max(client.ws.ping, 0)));
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`Kuma a répondu HTTP ${res.status}`);
    if (lastError) console.log('Uptime Kuma : signal rétabli');
    lastError = null;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg !== lastError) console.warn('Uptime Kuma : signal non envoyé :', msg);
    lastError = msg;
  }
}

export function startHeartbeat(client: Client) {
  if (!config.KUMA_PUSH_TOKEN) {
    console.log('Uptime Kuma : KUMA_PUSH_TOKEN absent, pas de battement de cœur');
    return;
  }
  void beat(client);
  timer = setInterval(() => void beat(client), EVERY_MS);
  console.log('Uptime Kuma : battement de cœur toutes les 60 s');
}

export function stopHeartbeat() {
  clearInterval(timer);
}
