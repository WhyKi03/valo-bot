// Collecte pour UN compte : le bot n'est pas prévenu des parties, il compare l'API avec la base.
import { and, desc, eq } from 'drizzle-orm';
import type { Account } from '../accounts.ts';
import { db } from '../db/client.ts';
import { accounts, matches, rrSnapshots } from '../db/schema.ts';
import { getCompetitiveMatches, getMmr, getMmrHistory, type Match } from '../henrik/client.ts';

export interface CollectResult {
  newMatches: number;
  /** changement de rang depuis le relevé précédent (montée si toTier > fromTier) */
  rankChange: { fromTier: number; toTier: number; toName: string } | null;
}

const NOTHING: CollectResult = { newMatches: 0, rankChange: null };

export async function collectAccount(acc: Account): Promise<CollectResult> {
  // 1. Un appel léger : rang actuel + identifiant du dernier match classé
  const mmr = await getMmr(acc.region, acc.puuid, 'low');
  if (!mmr) return NOTHING; // jamais joué en classé

  // pseudo ou tag changé côté Riot : on suit
  if (mmr.account && (mmr.account.name !== acc.name || mmr.account.tag !== acc.tag)) {
    await db.update(accounts).set({ name: mmr.account.name, tag: mmr.account.tag }).where(eq(accounts.puuid, acc.puuid));
  }

  // 2. Snapshot de RR seulement si quelque chose a bougé
  const rankChange = await saveSnapshotIfChanged(acc.puuid, mmr.current);

  // 3. Le dernier match classé est-il déjà en base ? Si oui, rien de nouveau.
  const latestId = mmr.latest_update?.match_id;
  if (!latestId) return { newMatches: 0, rankChange };
  const [known] = await db
    .select({ id: matches.matchId })
    .from(matches)
    .where(and(eq(matches.matchId, latestId), eq(matches.puuid, acc.puuid)))
    .limit(1);
  if (known) return { newMatches: 0, rankChange };

  // 4. Du nouveau : RR par match (historique MMR) + stats des derniers matchs classés
  const [hasAny] = await db.select({ id: matches.matchId }).from(matches).where(eq(matches.puuid, acc.puuid)).limit(1);
  const history = await getMmrHistory(acc.region, acc.puuid, 'low');
  const recent = await getCompetitiveMatches(acc.region, acc.puuid, hasAny ? 5 : 10, 'low');

  const rrByMatch = new Map(history.map((h) => [h.match_id, h.last_change]));
  const rows = recent.flatMap((m) => toRow(m, acc.puuid, rrByMatch));
  if (rows.length === 0) return { newMatches: 0, rankChange };

  // la clé (match_id, puuid) empêche de compter deux fois le même match
  const inserted = await db.insert(matches).values(rows).onConflictDoNothing().returning({ id: matches.matchId });
  return { newMatches: inserted.length, rankChange };
}

async function saveSnapshotIfChanged(puuid: string, current: { tier: { id: number; name: string }; rr: number; elo: number }) {
  const [last] = await db
    .select()
    .from(rrSnapshots)
    .where(eq(rrSnapshots.puuid, puuid))
    .orderBy(desc(rrSnapshots.takenAt))
    .limit(1);

  if (last && last.tier === current.tier.id && last.rr === current.rr && last.elo === current.elo) return null;

  await db.insert(rrSnapshots).values({ puuid, tier: current.tier.id, rr: current.rr, elo: current.elo });
  // changement de rang (pas au tout premier relevé)
  return last && last.tier !== current.tier.id
    ? { fromTier: last.tier, toTier: current.tier.id, toName: current.tier.name }
    : null;
}

function toRow(m: Match, puuid: string, rrByMatch: Map<string, number>): (typeof matches.$inferInsert)[] {
  if (m.metadata.is_completed === false) return [];
  const p = m.players.find((pl) => pl.puuid === puuid);
  if (!p) return [];
  const team = m.teams?.find((t) => t.team_id === p.team_id); // par team_id, pas par position
  return [
    {
      matchId: m.metadata.match_id,
      puuid,
      map: m.metadata.map?.name ?? null,
      mode: m.metadata.queue?.id ?? null,
      seasonId: m.metadata.season?.short ?? m.metadata.season?.id ?? null,
      agent: p.agent.name ?? 'Inconnu',
      kills: p.stats.kills,
      deaths: p.stats.deaths,
      assists: p.stats.assists,
      headshots: p.stats.headshots,
      bodyshots: p.stats.bodyshots,
      legshots: p.stats.legshots,
      won: team?.won ?? false,
      rrChange: rrByMatch.get(m.metadata.match_id) ?? null,
      playedAt: new Date(m.metadata.started_at),
    },
  ];
}
