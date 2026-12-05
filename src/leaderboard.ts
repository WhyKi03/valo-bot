// Classement : comptes principaux, par rang puis RR (= elo). Lecture en base + rafraîchissement à la demande.
import { eq, sql } from 'drizzle-orm';
import { collectAccount } from './collector/collect.ts';
import { db } from './db/client.ts';
import { accounts } from './db/schema.ts';
import { HenrikError } from './henrik/client.ts';
import { dayStartSql } from './lib/day.ts';

const CACHE_MS = 90_000; // anti-spam : pas de nouvel appel à l'API pendant 90 s

export interface LeaderboardRow {
  discordId: string;
  name: string;
  tag: string;
  tier: number | null;
  rr: number | null;
  elo: number | null;
  todayRr: number; // RR gagnés/perdus depuis 6h
  todayGames: number;
}

let lastRefreshAt = 0;
let refreshing: Promise<RefreshResult> | null = null;

export interface RefreshResult {
  /** false si l'API n'a pas pu être interrogée (panne) : les données sont les dernières connues */
  fresh: boolean;
  checkedAt: Date | null;
}

/** Relève les comptes principaux (priorité haute), sauf si c'est déjà fait il y a moins de 90 s. */
export function refreshMainAccounts(): Promise<RefreshResult> {
  if (Date.now() - lastRefreshAt < CACHE_MS) return Promise.resolve({ fresh: true, checkedAt: new Date(lastRefreshAt) });
  refreshing ??= doRefresh().finally(() => (refreshing = null));
  return refreshing;
}

async function doRefresh(): Promise<RefreshResult> {
  const mains = await db.select().from(accounts).where(eq(accounts.isMain, true));
  let failures = 0;
  for (const acc of mains) {
    try {
      await collectAccount(acc, 'high');
    } catch (err) {
      failures++;
      if (err instanceof HenrikError && err.isUnavailable) break; // panne : inutile d'insister
      console.error(`/leaderboard : relevé de ${acc.name}#${acc.tag} impossible`, err);
    }
  }
  if (failures === 0) {
    lastRefreshAt = Date.now();
    return { fresh: true, checkedAt: new Date(lastRefreshAt) };
  }
  // dernier relevé réussi connu (snapshot le plus récent ou dernier rafraîchissement complet)
  const [row] = await db.execute<{ at: Date | null }>(sql`select max(taken_at) as at from rr_snapshots`).then((r) => r.rows);
  const lastKnown = Math.max(lastRefreshAt, row?.at ? new Date(row.at).getTime() : 0);
  return { fresh: false, checkedAt: lastKnown ? new Date(lastKnown) : null };
}

export async function getLeaderboard(): Promise<LeaderboardRow[]> {
  const res = await db.execute<{
    discord_id: string;
    name: string;
    tag: string;
    tier: number | null;
    rr: number | null;
    elo: number | null;
    today_rr: string | null;
    today_games: string;
  }>(sql`
    select a.discord_id, a.name, a.tag, s.tier, s.rr, s.elo,
           t.today_rr, t.today_games
    from accounts a
    left join lateral (
      select tier, rr, elo from rr_snapshots
      where puuid = a.puuid order by taken_at desc limit 1
    ) s on true
    left join lateral (
      select sum(rr_change) as today_rr, count(*) as today_games from matches
      where puuid = a.puuid and played_at >= ${dayStartSql}
    ) t on true
    where a.is_main
    order by s.elo desc nulls last, lower(a.name)
  `);
  return res.rows.map((r) => ({
    discordId: r.discord_id,
    name: r.name,
    tag: r.tag,
    tier: r.tier,
    rr: r.rr,
    elo: r.elo,
    todayRr: Number(r.today_rr ?? 0),
    todayGames: Number(r.today_games ?? 0),
  }));
}
