// Seul module qui parle à l'API HenrikDev (non officielle, peut changer ou tomber en panne) :
// file d'attente avec priorité, respect du quota, timeout, erreurs et validation des réponses.
import { z } from 'zod';
import { config } from '../config.ts';

const BASE_URL = 'https://api.henrikdev.xyz';
const MIN_INTERVAL_MS = 2_100; // ~28 requêtes/min, sous la limite de 30 de la clé Basic
const FAST_INTERVAL_MS = 250; // tant qu'il reste de la marge dans le quota de la minute
const FAST_WHEN_REMAINING = 10;
const TIMEOUT_MS = 10_000;
const QUOTA_RESERVE = 3; // pause quand il reste si peu de crédits dans la minute
const PLATFORM = 'pc';

/** high = commande d'un joueur (passe devant), low = collecte en tâche de fond */
export type Priority = 'high' | 'low';

export class HenrikError extends Error {
  readonly status: number;
  readonly code: number | undefined;

  constructor(message: string, status: number, code?: number) {
    super(message);
    this.name = 'HenrikError';
    this.status = status;
    this.code = code;
  }

  /** Panne, timeout ou quota : la faute n'est pas à la requête */
  get isUnavailable() {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

const errorBody = z.object({
  errors: z.array(z.object({ code: z.number().optional(), message: z.string().optional() })),
});

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// --- File d'attente --------------------------------------------------------
// Les requêtes partent une par une : 0,25 s d'écart tant que le quota a de la marge, 2,1 s sinon ;
// celles des commandes passent avant celles de la collecte.

interface Job {
  run: () => Promise<Response>;
  resolve: (res: Response) => void;
  reject: (err: unknown) => void;
}

const queues: Record<Priority, Job[]> = { high: [], low: [] };
let pumping = false;
let nextAllowedAt = 0;
let lastRemaining = 0; // crédits restants annoncés par la dernière réponse (0 = inconnu : prudence)

function schedule(run: () => Promise<Response>, priority: Priority): Promise<Response> {
  return new Promise((resolve, reject) => {
    queues[priority].push({ run, resolve, reject });
    void pump();
  });
}

async function pump() {
  if (pumping) return;
  pumping = true;
  try {
    for (;;) {
      const job = queues.high.shift() ?? queues.low.shift();
      if (!job) break;
      const wait = nextAllowedAt - Date.now();
      if (wait > 0) await sleep(wait);
      nextAllowedAt = Date.now() + (lastRemaining >= FAST_WHEN_REMAINING ? FAST_INTERVAL_MS : MIN_INTERVAL_MS);
      try {
        const res = await job.run();
        respectQuota(res);
        job.resolve(res);
      } catch (err) {
        job.reject(err);
      }
    }
  } finally {
    pumping = false;
  }
}

/** Un appel peut coûter plus d'un crédit (1 + 1 par requête Riot en coulisses) : on lit le reste. */
function respectQuota(res: Response) {
  const remaining = Number(res.headers.get('x-ratelimit-remaining'));
  const reset = Number(res.headers.get('x-ratelimit-reset'));
  lastRemaining = Number.isFinite(remaining) ? remaining : 0;
  if (Number.isFinite(remaining) && Number.isFinite(reset) && remaining <= QUOTA_RESERVE) {
    nextAllowedAt = Math.max(nextAllowedAt, Date.now() + reset * 1000);
    console.warn(`HenrikDev : quota presque épuisé (${remaining} restants), pause de ${reset} s`);
  }
}

// --- Requête générique -----------------------------------------------------

async function request<T>(path: string, schema: z.ZodType<T>, priority: Priority, retries = 1): Promise<T> {
  const res = await schedule(
    () =>
      fetch(BASE_URL + path, {
        headers: { Authorization: config.HENRIK_API_KEY, Accept: 'application/json' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      }),
    priority,
  ).catch((err: unknown) => {
    const timeout = err instanceof Error && err.name === 'TimeoutError';
    throw new HenrikError(timeout ? 'API HenrikDev trop lente (timeout)' : 'API HenrikDev injoignable', 0);
  });

  if (res.status === 429 && retries > 0) {
    const seconds = Number(res.headers.get('retry-after') ?? res.headers.get('x-ratelimit-reset') ?? 60);
    console.warn(`HenrikDev : quota atteint, nouvel essai dans ${seconds} s`);
    nextAllowedAt = Math.max(nextAllowedAt, Date.now() + Math.min(seconds, 120) * 1000);
    return request(path, schema, priority, retries - 1);
  }

  const body: unknown = await res.json().catch(() => null);

  if (!res.ok) {
    const first = errorBody.safeParse(body).data?.errors[0];
    throw new HenrikError(first?.message ?? `HTTP ${res.status}`, res.status, first?.code);
  }

  const parsed = z.object({ data: schema }).safeParse(body);
  if (!parsed.success) {
    console.error(`HenrikDev : réponse inattendue pour ${path}`, z.prettifyError(parsed.error));
    throw new HenrikError("Format de réponse de l'API inattendu", res.status);
  }
  return parsed.data.data;
}

/** 404 → null (compte, MMR ou match introuvable) ; le reste remonte. */
async function orNull<T>(promise: Promise<T>): Promise<T | null> {
  try {
    return await promise;
  } catch (err) {
    if (err instanceof HenrikError && err.status === 404) return null;
    throw err;
  }
}

const enc = encodeURIComponent;
const named = z.object({ id: z.union([z.string(), z.number()]).optional(), name: z.string().nullish() });

// --- Comptes ---------------------------------------------------------------

const accountSchema = z.object({
  puuid: z.string(),
  region: z.string(),
  name: z.string(),
  tag: z.string(),
  account_level: z.number(),
  card: z.string().optional(),
});

export type RiotAccount = z.infer<typeof accountSchema>;

/** Cherche un compte par Riot ID. Renvoie null s'il n'existe pas. */
export function getAccount(name: string, tag: string, priority: Priority = 'high') {
  return orNull(request(`/valorant/v2/account/${enc(name)}/${enc(tag)}`, accountSchema, priority));
}

// --- Rang actuel (v3) ------------------------------------------------------

const tierSchema = z.object({ id: z.number(), name: z.string() });

const mmrSchema = z.object({
  account: z.object({ name: z.string(), tag: z.string(), puuid: z.string() }).optional(),
  current: z.object({
    tier: tierSchema,
    rr: z.number(),
    elo: z.number(),
    last_change: z.number().nullish(),
  }),
  // dernière mise à jour classée (null si le compte n'a jamais joué en classé)
  latest_update: z.object({ match_id: z.string(), last_change: z.number(), date: z.string() }).nullish(),
});

export type Mmr = z.infer<typeof mmrSchema>;

export function getMmr(region: string, puuid: string, priority: Priority = 'high') {
  return orNull(request(`/valorant/v3/by-puuid/mmr/${enc(region)}/${PLATFORM}/${enc(puuid)}`, mmrSchema, priority));
}

// --- Historique MMR (v2) : gain/perte de RR par match classé -----------------

const mmrHistorySchema = z.object({
  history: z.array(
    z.object({
      match_id: z.string(),
      last_change: z.number(),
      rr: z.number(),
      elo: z.number(),
      tier: tierSchema,
      date: z.string(),
    }),
  ),
});

export async function getMmrHistory(region: string, puuid: string, priority: Priority = 'high') {
  const data = await orNull(
    request(`/valorant/v2/by-puuid/mmr-history/${enc(region)}/${PLATFORM}/${enc(puuid)}`, mmrHistorySchema, priority),
  );
  return data?.history ?? [];
}

// --- Matchs (v4) -----------------------------------------------------------

const matchSchema = z.object({
  metadata: z.object({
    match_id: z.string(),
    map: named.nullish(),
    queue: z.object({ id: z.string().nullish(), name: z.string().nullish() }).nullish(),
    season: z.object({ id: z.string().nullish(), short: z.string().nullish() }).nullish(),
    started_at: z.string(),
    is_completed: z.boolean().nullish(),
  }),
  players: z.array(
    z.object({
      puuid: z.string(),
      team_id: z.string(),
      agent: named,
      stats: z.object({
        kills: z.number(),
        deaths: z.number(),
        assists: z.number(),
        headshots: z.number(),
        bodyshots: z.number(),
        legshots: z.number(),
      }),
    }),
  ),
  teams: z.array(z.object({ team_id: z.string(), won: z.boolean().nullish() })).nullish(),
});

export type Match = z.infer<typeof matchSchema>;

/** Derniers matchs classés (max 10), du plus récent au plus ancien. */
export async function getCompetitiveMatches(region: string, puuid: string, size: number, priority: Priority = 'high') {
  const path = `/valorant/v4/by-puuid/matches/${enc(region)}/${PLATFORM}/${enc(puuid)}?mode=competitive&size=${Math.min(size, 10)}`;
  return (await orNull(request(path, z.array(matchSchema), priority))) ?? [];
}
