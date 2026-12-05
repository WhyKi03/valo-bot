// Planification de la collecte : toutes les 5 min le soir (18h-3h), à chaque heure pile sinon.
import { max } from 'drizzle-orm';
import { listAllAccounts } from '../accounts.ts';
import { db } from '../db/client.ts';
import { matches } from '../db/schema.ts';
import { HenrikError } from '../henrik/client.ts';
import { collectAccount, collectEvents } from './collect.ts';

const TIME_ZONE = 'Europe/Brussels';
const EVENING_INTERVAL_MS = 5 * 60_000;
const INACTIVE_AFTER_MS = 7 * 24 * 3_600_000; // pas joué depuis 7 jours = compte inactif (smurf…)
const INACTIVE_EVERY_MS = 30 * 60_000; // relevé au plus toutes les 30 min
const MAX_CONSECUTIVE_FAILURES = 2; // API en panne : on arrête le cycle au lieu de gaspiller le quota

const lastPolledAt = new Map<string, number>();
let timer: NodeJS.Timeout | undefined;
let stopped = false;

const hourFormat = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: TIME_ZONE });

export function hourInBrussels(d = new Date()) {
  // formatToParts : seulement le nombre (format() peut donner « 17 h » selon la langue)
  return Number(hourFormat.formatToParts(d).find((p) => p.type === 'hour')?.value);
}

export function isEvening(d = new Date()) {
  const h = hourInBrussels(d);
  return h >= 18 || h < 3;
}

/** Délai avant le prochain cycle : 5 min le soir, sinon jusqu'à la prochaine heure pile (donc 18h00 pile). */
export function nextDelayMs(now = new Date()) {
  if (isEvening(now)) return EVENING_INTERVAL_MS;
  return 3_600_000 - (now.getTime() % 3_600_000); // Bruxelles est décalé d'heures entières par rapport à UTC
}

export interface CycleSummary {
  polled: number;
  skipped: number;
  newMatches: number;
  rankChanges: number;
  failed: number;
  aborted: boolean;
}

/** Un cycle : chaque compte est relevé une fois (les inactifs moins souvent). */
export async function runCycle({ force = false } = {}): Promise<CycleSummary> {
  const summary: CycleSummary = { polled: 0, skipped: 0, newMatches: 0, rankChanges: 0, failed: 0, aborted: false };
  const all = await listAllAccounts();
  const lastPlayed = new Map(
    (await db.select({ puuid: matches.puuid, at: max(matches.playedAt) }).from(matches).groupBy(matches.puuid)).map(
      (r) => [r.puuid, r.at?.getTime() ?? 0],
    ),
  );

  let consecutiveFailures = 0;
  for (const acc of all) {
    if (stopped) break;
    const now = Date.now();
    const lastActivity = lastPlayed.get(acc.puuid) ?? acc.linkedAt.getTime();
    const inactive = now - lastActivity > INACTIVE_AFTER_MS;
    if (!force && inactive && now - (lastPolledAt.get(acc.puuid) ?? 0) < INACTIVE_EVERY_MS) {
      summary.skipped++;
      continue;
    }

    try {
      const res = await collectAccount(acc);
      lastPolledAt.set(acc.puuid, Date.now());
      consecutiveFailures = 0;
      summary.polled++;
      summary.newMatches += res.newMatches;
      if (res.rankChange) summary.rankChanges++;
    } catch (err) {
      summary.failed++;
      if (err instanceof HenrikError && err.isUnavailable) {
        if (++consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
          summary.aborted = true;
          console.warn(`Collecte interrompue : API HenrikDev indisponible (${err.status} ${err.message})`);
          break;
        }
      } else {
        console.error(`  ${acc.name}#${acc.tag} : erreur de collecte`, err);
      }
    }
  }
  return summary;
}

async function tick() {
  const started = Date.now();
  try {
    const s = await runCycle();
    if (s.polled || s.failed) {
      const secs = Math.round((Date.now() - started) / 1000);
      console.log(
        `Collecte (${secs} s) : ${s.polled} compte(s) relevé(s), ${s.skipped} inactif(s) sauté(s), ` +
          `${s.newMatches} nouveau(x) match(s)${s.failed ? `, ${s.failed} échec(s)` : ''}`,
      );
    }
  } catch (err) {
    console.error('Collecte : erreur inattendue', err);
  }
  if (!stopped) timer = setTimeout(tick, nextDelayMs());
}

// Journal des événements, d'où qu'ils viennent (cycle ou /leaderboard)
collectEvents.on('newMatches', (acc, n) => console.log(`  ${acc.name}#${acc.tag} : ${n} nouveau(x) match(s)`));
collectEvents.on('rankChange', (acc, c) =>
  console.log(`  ${acc.name}#${acc.tag} ${c.toTier > c.fromTier ? 'monte' : 'descend'} : ${c.toName}`),
);

export function startCollector() {
  stopped = false;
  console.log(`Collecte démarrée (${isEvening() ? 'mode soirée 18h-3h, toutes les 5 min' : 'mode journée, à chaque heure pile'})`);
  timer = setTimeout(tick, 5_000); // premier cycle peu après le démarrage
}

export function stopCollector() {
  stopped = true;
  clearTimeout(timer);
}
