// Récap de soirée : posté dans #tracker quand personne n'a fini de partie depuis 60 min, à partir de minuit
// (on joue surtout de 20h à minuit-2h), ou à 4h au plus tard. Un seul par « journée » (6h → 6h).
// Avec ANTHROPIC_API_KEY, une pique troll par joueur (Claude) accompagne la carte, avec ping.
import { EmbedBuilder, type Client } from 'discord.js';
import { eq, sql } from 'drizzle-orm';
import { postToTracker } from './announce.ts';
import { hourInBrussels } from './collector/scheduler.ts';
import { db } from './db/client.ts';
import { recaps } from './db/schema.ts';
import { dayKeySql, dayStartSql, formatDayKey } from './lib/day.ts';
import { rankEmoji } from './lib/emojis.ts';
import { displayNames } from './lib/members.ts';
import { renderRecapCard } from './render/recap-card.ts';
import { buildRoastMessage } from './roast.ts';

const IDLE_MS = 60 * 60_000; // assez long pour qu'une pause entre deux parties ne déclenche pas le récap
const CHECK_EVERY_MS = 5 * 60_000;
const VALORANT_RED = 0xff4655;

interface AccountDay {
  discordId: string;
  name: string;
  tag: string;
  tier: number | null;
  games: number;
  wins: number;
  rr: number;
  kills: number;
  deaths: number;
  assists: number;
  lastDetectedAt: Date;
}

export interface PlayerDay {
  discordId: string;
  accounts: AccountDay[];
  games: number;
  wins: number;
  rr: number;
  kills: number;
  deaths: number;
  assists: number;
}

export interface DayData {
  dayKey: string;
  players: PlayerDay[]; // triés par RR de la journée
  games: number;
  lastDetectedAt: Date | null;
}

export async function getDayData(): Promise<DayData> {
  const [{ key: dayKey } = { key: '' }] = (await db.execute<{ key: string }>(sql`select ${dayKeySql} as key`)).rows;
  const rows = (
    await db.execute<{
      discord_id: string;
      name: string;
      tag: string;
      tier: number | null;
      games: string;
      wins: string;
      rr: string;
      kills: string;
      deaths: string;
      assists: string;
      last_detected: Date;
    }>(sql`
      select a.discord_id, a.name, a.tag,
             (select tier from rr_snapshots s where s.puuid = a.puuid order by taken_at desc limit 1) as tier,
             count(*) as games,
             count(*) filter (where m.won) as wins,
             coalesce(sum(m.rr_change), 0) as rr,
             sum(m.kills) as kills,
             sum(m.deaths) as deaths,
             sum(m.assists) as assists,
             max(m.detected_at) as last_detected
      from matches m join accounts a using (puuid)
      where m.played_at >= ${dayStartSql} and not a.guest -- invités : ni dans le récap, ni dans son déclenchement
      group by a.puuid, a.discord_id, a.name, a.tag
    `)
  ).rows;

  const byPlayer = new Map<string, PlayerDay>();
  let lastDetectedAt: Date | null = null;
  for (const r of rows) {
    const acc: AccountDay = {
      discordId: r.discord_id,
      name: r.name,
      tag: r.tag,
      tier: r.tier,
      games: Number(r.games),
      wins: Number(r.wins),
      rr: Number(r.rr),
      kills: Number(r.kills),
      deaths: Number(r.deaths),
      assists: Number(r.assists),
      lastDetectedAt: new Date(r.last_detected),
    };
    if (!lastDetectedAt || acc.lastDetectedAt > lastDetectedAt) lastDetectedAt = acc.lastDetectedAt;
    const p = byPlayer.get(acc.discordId) ?? { discordId: acc.discordId, accounts: [], games: 0, wins: 0, rr: 0, kills: 0, deaths: 0, assists: 0 };
    p.accounts.push(acc);
    p.games += acc.games;
    p.wins += acc.wins;
    p.rr += acc.rr;
    p.kills += acc.kills;
    p.deaths += acc.deaths;
    p.assists += acc.assists;
    byPlayer.set(p.discordId, p);
  }
  const players = [...byPlayer.values()].sort((a, b) => b.rr - a.rr);
  for (const p of players) p.accounts.sort((a, b) => b.games - a.games);
  return { dayKey, players, games: players.reduce((n, p) => n + p.games, 0), lastDetectedAt };
}

const kd = (p: { kills: number; deaths: number }) => p.kills / Math.max(p.deaths, 1);
const kda = (p: { kills: number; deaths: number; assists: number }) => `${p.kills}/${p.deaths}/${p.assists}`;
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
const record = (x: { wins: number; games: number }) => `${x.wins}V ${x.games - x.wins}D`;

export function buildRecapEmbed(data: DayData, { preview = false } = {}): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setColor(VALORANT_RED)
    .setTitle(`${preview ? '👀 Récap en cours' : '📊 Récap de la soirée'} · ${formatDayKey(data.dayKey)}`);

  if (data.players.length === 0) return embed.setDescription('Aucune partie classée aujourd’hui.');

  const lines = data.players.map((p) => {
    const arrow = p.rr > 0 ? '▲' : p.rr < 0 ? '▼' : '=';
    const detail = p.accounts
      .map((a) => [rankEmoji(a.tier), `${a.name}#${a.tag} ${signed(a.rr)} (${record(a)})`].filter(Boolean).join(' '))
      .join(' · ');
    return `${arrow} **${signed(p.rr)} RR** · ${record(p)} · ${kda(p)} — <@${p.discordId}>\n-# ${detail}`;
  });
  embed.setDescription(lines.join('\n\n'));

  if (data.players.length >= 2) {
    const byKd = [...data.players].sort((a, b) => kd(b) - kd(a));
    const best = byKd[0]!;
    const worst = byKd.at(-1)!;
    embed.addFields(
      { name: '🎯 Meilleur K/D', value: `<@${best.discordId}> · ${kd(best).toFixed(2)} (${kda(best)})`, inline: true },
      { name: '🪦 Pire K/D', value: `<@${worst.discordId}> · ${kd(worst).toFixed(2)} (${kda(worst)})`, inline: true },
    );
  }
  return embed.setFooter({
    text: `${data.games} partie${data.games > 1 ? 's' : ''} classée${data.games > 1 ? 's' : ''} · journée de 6h à 6h`,
  });
}

/** Message du récap : carte image, ou embed texte si le rendu échoue. */
export async function buildRecapMessage(client: Client, data: DayData, { preview = false } = {}) {
  try {
    const names = await displayNames(client, data.players.map((p) => p.discordId));
    const png = await renderRecapCard({
      title: preview ? 'RÉCAP EN COURS' : 'RÉCAP DE LA SOIRÉE',
      dateLabel: formatDayKey(data.dayKey),
      players: data.players.map((p) => ({
        displayName: names.get(p.discordId) ?? 'Joueur',
        rr: p.rr,
        wins: p.wins,
        games: p.games,
        kills: p.kills,
        deaths: p.deaths,
        assists: p.assists,
        accounts: p.accounts.map((a) => ({ riotId: `${a.name}#${a.tag}`, tier: a.tier, rr: a.rr, wins: a.wins, games: a.games })),
      })),
    });
    return { files: [{ attachment: png, name: 'recap.png' }] };
  } catch (err) {
    console.error('Récap : rendu de l’image impossible, repli sur le texte', err);
    return { embeds: [buildRecapEmbed(data, { preview })] };
  }
}

/** Faut-il poster maintenant ? (fonction pure, testable) */
export function shouldPostRecap(data: DayData, alreadyPosted: boolean, now = new Date()): boolean {
  if (alreadyPosted || data.games === 0 || !data.lastDetectedAt) return false;
  const h = hourInBrussels(now);
  if (h >= 4 && h < 6) return true; // filet de sécurité
  const allowed = h < 6; // pas de récap avant minuit
  return allowed && now.getTime() - data.lastDetectedAt.getTime() >= IDLE_MS;
}

async function checkRecap(client: Client) {
  const data = await getDayData();
  const [posted] = await db.select().from(recaps).where(eq(recaps.day, data.dayKey));
  if (!shouldPostRecap(data, !!posted)) return;

  // on réserve la journée AVANT de poster : jamais deux récaps, même en cas de redémarrage
  const [reserved] = await db.insert(recaps).values({ day: data.dayKey }).onConflictDoNothing().returning();
  if (!reserved) return;
  const message = await buildRecapMessage(client, data);
  const roast = await buildRoastMessage(data.dayKey, data.players.map((p) => p.discordId));
  const messageId = await postToTracker(
    client,
    roast ? { ...message, content: roast.content, allowedMentions: { parse: [], users: roast.users } } : message,
  );
  if (messageId) {
    await db.update(recaps).set({ messageId }).where(eq(recaps.day, data.dayKey));
    console.log(`Récap du ${data.dayKey} posté (${data.games} parties${roast ? ', avec piques' : ''})`);
  } else {
    await db.delete(recaps).where(eq(recaps.day, data.dayKey)); // échec : on réessaiera au prochain passage
  }
}

let timer: NodeJS.Timeout | undefined;

export function startRecapLoop(client: Client) {
  const run = () => checkRecap(client).catch((err) => console.error('Récap : erreur', err));
  setTimeout(run, 30_000);
  timer = setInterval(run, CHECK_EVERY_MS);
}

export function stopRecapLoop() {
  clearInterval(timer);
}
