// Classement : TOUS les comptes liés (smurfs compris), par rang puis RR (= elo). Lecture en base + rafraîchissement à la demande.
import { sql } from 'drizzle-orm';
import { collectAccount, lastCheckedAt } from './collector/collect.ts';
import { db } from './db/client.ts';
import { accounts } from './db/schema.ts';
import { HenrikError } from './henrik/client.ts';
import { dayStartSql } from './lib/day.ts';

// Un compte relevé il y a moins de 10 min n'est pas redemandé à l'API : le soir, la collecte
// (toutes les 5 min) suffit et le classement répond tout de suite. Sert aussi d'anti-spam.
const MAX_AGE_MS = 10 * 60_000;

export interface LeaderboardRow {
  discordId: string;
  name: string;
  tag: string;
  tier: number | null;
  rr: number | null;
  elo: number | null;
  todayRr: number; // RR gagnés/perdus depuis 6h
  todayGames: number;
  guest: boolean; // compte invité : affiché sous son Riot ID, pas sous le pseudo du membre qui l'a ajouté
}

let refreshing: Promise<RefreshResult> | null = null;

export interface RefreshResult {
  /** false si l'API n'a pas pu être interrogée (panne) : les données sont les dernières connues */
  fresh: boolean;
  checkedAt: Date | null;
}

/** Relève les comptes trop anciens (priorité haute). */
export function refreshAccounts(): Promise<RefreshResult> {
  refreshing ??= doRefresh().finally(() => (refreshing = null));
  return refreshing;
}

async function doRefresh(): Promise<RefreshResult> {
  const all = await db.select().from(accounts);
  const stale = all.filter((a) => Date.now() - (lastCheckedAt.get(a.puuid) ?? 0) > MAX_AGE_MS);
  let failures = 0;
  for (const acc of stale) {
    try {
      await collectAccount(acc, 'high');
    } catch (err) {
      failures++;
      if (err instanceof HenrikError && err.isUnavailable) break; // panne : inutile d'insister
      console.error(`/leaderboard : relevé de ${acc.name}#${acc.tag} impossible`, err);
    }
  }
  // fraîcheur affichée = relevé le plus ancien parmi les comptes
  const times = all.map((a) => lastCheckedAt.get(a.puuid) ?? 0);
  const oldest = times.length ? Math.min(...times) : Date.now();
  if (failures === 0) return { fresh: true, checkedAt: new Date(oldest || Date.now()) };
  if (oldest) return { fresh: false, checkedAt: new Date(oldest) };
  // aucun relevé depuis le démarrage du bot : snapshot le plus récent en base
  const [row] = await db.execute<{ at: Date | null }>(sql`select max(taken_at) as at from rr_snapshots`).then((r) => r.rows);
  return { fresh: false, checkedAt: row?.at ? new Date(row.at) : null };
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
    guest: boolean;
  }>(sql`
    select a.discord_id, a.name, a.tag, a.guest, s.tier, s.rr, s.elo,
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
    guest: r.guest,
  }));
}
