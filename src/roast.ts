// Piques de fin de soirée : Claude (Opus 5.5) écrit une pique (ou des félicitations) par joueur à partir de ses stats de la soirée.
// Seules les stats de jeu partent chez Anthropic : ni pseudo Discord, ni Riot ID (les joueurs sont « J1 », « J2 »…).
// Optionnel : sans ANTHROPIC_API_KEY, ou si l'API échoue, le récap part sans piques.
import Anthropic from '@anthropic-ai/sdk';
import { sql } from 'drizzle-orm';
import { z } from 'zod';
import { config } from './config.ts';
import { db } from './db/client.ts';
import { formatTime } from './lib/day.ts';
import { tierName } from './lib/tiers.ts';

const MODEL = 'claude-opus-5-5';
const MAX_CHARS = 280; // une pique trop longue est coupée (la consigne en demande 220 max)

const client = config.ANTHROPIC_API_KEY
  ? new Anthropic({ apiKey: config.ANTHROPIC_API_KEY, timeout: 90_000, maxRetries: 2 })
  : null;

export const roastEnabled = () => client !== null;

const SYSTEM = `Tu es le commentateur d'un serveur Discord entre potes qui jouent à Valorant.
Chaque nuit, après la session, tu écris UN petit message par joueur (la « pique »), taillé sur mesure à partir de ses stats de la soirée.
Le ton dépend de sa soirée : on chambre gentiment quand c'était mauvais, on félicite quand c'était bon. Chacun doit avoir le sourire en lisant et l'envie de relancer demain.

D'abord, juge la soirée du joueur :
- Bonne soirée (K/D d'au moins 1,1, ou plus de victoires que de défaites avec des RR gagnés) : félicite-le sincèrement, chiffres à l'appui. Une petite vanne affectueuse est permise, mais le compliment reste le message principal : ne le retourne pas contre lui.
- Soirée moyenne, ou mauvaise avec au moins une très bonne partie (K/D d'au moins 1,3) : salue d'abord ce qu'il a réussi, puis chambre-le un peu.
- Mauvaise soirée sans rien à sauver : chambre-le avec humour, sans l'écraser, et finis sur une note qui remonte le moral.

Règles :
- Appuie-toi sur un détail précis de SA soirée : % de headshots, série de victoires ou de défaites, sa meilleure ou sa pire partie, l'agent ou la map, les RR, un rank up ou un derank, le K/D, les assists…
- Chambrage léger entre potes : « tocard », « clown », « bot » ou « sac à dos » passent, mais pas d'insulte crue ni rien d'humiliant. Ne rabaisse pas un joueur en le comparant aux autres.
- 1 ou 2 phrases courtes, 220 caractères maximum. Français familier, argot gaming, 1 emoji maximum.
- Pas de nom ni de mention dans la phrase : le bot met lui-même la mention du joueur devant.
- N'invente aucune stat : utilise seulement les données fournies.
- Jamais rien sur le physique, l'origine, la religion, le genre, la sexualité, la santé, la famille ou l'argent, et aucune insulte raciste, sexiste ou homophobe.
- Change d'angle d'un joueur à l'autre.`;

const MODES: Record<string, string> = { competitive: 'classée', unrated: 'non classée', swiftplay: 'swiftplay', premier: 'premier' };

type MatchRow = {
  discord_id: string;
  puuid: string;
  mode: string | null;
  map: string | null;
  agent: string;
  kills: number;
  deaths: number;
  assists: number;
  headshots: number;
  bodyshots: number;
  legshots: number;
  won: boolean;
  rr_change: number | null;
  played_at: Date;
};

type AccountRow = {
  puuid: string;
  discord_id: string;
  is_main: boolean;
  tier_before: number | null;
  tier_after: number | null;
};

const pct = (part: number, total: number) => `${Math.round((100 * part) / Math.max(total, 1))} %`;
const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);

/** Données de la soirée envoyées au modèle, joueur par joueur (J1, J2… dans l'ordre du récap). */
export interface RoastInput {
  text: string;
  keys: string[]; // J1, J2…
  players: Map<string, string>; // clé → ID Discord
}

export async function roastInput(dayKey: string, discordIds: string[]): Promise<RoastInput | null> {
  const start = sql`((${dayKey}::date + interval '6 hours') at time zone 'Europe/Brussels')`;
  const end = sql`((${dayKey}::date + interval '30 hours') at time zone 'Europe/Brussels')`;
  const matches = (
    await db.execute<MatchRow>(sql`
      select a.discord_id, a.puuid, m.mode, m.map, m.agent, m.kills, m.deaths, m.assists,
             m.headshots, m.bodyshots, m.legshots, m.won, m.rr_change, m.played_at
      from matches m join accounts a using (puuid)
      where m.played_at >= ${start} and m.played_at < ${end} and not a.guest
      order by m.played_at
    `)
  ).rows;
  const accounts = (
    await db.execute<AccountRow>(sql`
      select a.puuid, a.discord_id, a.is_main,
             (select tier from rr_snapshots s where s.puuid = a.puuid and s.taken_at < ${start} order by taken_at desc limit 1) as tier_before,
             coalesce(
               (select tier from rr_snapshots s where s.puuid = a.puuid and s.taken_at < ${end} order by taken_at desc limit 1),
               (select tier from rr_snapshots s where s.puuid = a.puuid and s.taken_at >= ${end} order by taken_at limit 1)
             ) as tier_after
      from accounts a
      where not a.guest
      order by a.is_main desc, a.linked_at
    `)
  ).rows;

  const blocks: string[] = [];
  const keys: string[] = [];
  const players = new Map<string, string>();
  for (const discordId of discordIds) {
    const own = matches.filter((m) => m.discord_id === discordId);
    if (own.length === 0) continue;
    const key = `J${keys.length + 1}`;
    keys.push(key);
    players.set(key, discordId);

    // « compte principal », « smurf 1 », « smurf 2 »… : jamais le Riot ID
    const label = new Map<string, string>();
    let smurfs = 0;
    for (const a of accounts.filter((a) => a.discord_id === discordId)) {
      label.set(a.puuid, a.is_main ? 'compte principal' : `smurf ${++smurfs}`);
    }
    const played = new Set(own.map((m) => m.puuid));
    const ranks = accounts
      .filter((a) => played.has(a.puuid))
      .filter((a) => a.tier_after != null) // rang jamais relevé : on n'en parle pas (sinon « Non classé » à tort)
      .map((a) => {
        const after = tierName(a.tier_after);
        const before = a.tier_before == null ? after : tierName(a.tier_before);
        return `${label.get(a.puuid)} : ${before === after ? after : `${before} → ${after}`}`;
      });

    const wins = own.filter((m) => m.won).length;
    const rr = own.reduce((n, m) => n + (m.rr_change ?? 0), 0);
    const k = own.reduce((n, m) => n + m.kills, 0);
    const d = own.reduce((n, m) => n + m.deaths, 0);
    const as = own.reduce((n, m) => n + m.assists, 0);
    const hs = own.reduce((n, m) => n + m.headshots, 0);
    const shots = own.reduce((n, m) => n + m.headshots + m.bodyshots + m.legshots, 0);
    const legs = own.reduce((n, m) => n + m.legshots, 0);

    const lines = own.map((m) => {
      const mShots = m.headshots + m.bodyshots + m.legshots;
      return [
        formatTime(new Date(m.played_at)),
        label.get(m.puuid) ?? 'compte',
        MODES[m.mode ?? ''] ?? m.mode ?? '?',
        m.map ?? '?',
        m.agent,
        m.won ? 'VICTOIRE' : 'défaite',
        `${m.kills}/${m.deaths}/${m.assists}`,
        `HS ${pct(m.headshots, mShots)}`,
        m.rr_change == null ? null : `${signed(m.rr_change)} RR`,
      ]
        .filter(Boolean)
        .join(' · ');
    });

    blocks.push(
      [
        `## ${key}`,
        ranks.length ? `Rang (début → fin de soirée) : ${ranks.join(' ; ')}` : null,
        `Total : ${own.length} parties, ${wins}V ${own.length - wins}D, ${signed(rr)} RR, K/D/A ${k}/${d}/${as} (K/D ${(k / Math.max(d, 1)).toFixed(2)}), HS ${pct(hs, shots)}, jambes ${pct(legs, shots)}`,
        `Parties (heure · compte · mode · map · agent · résultat · K/D/A · HS · RR) :`,
        ...lines.map((l) => `- ${l}`),
      ]
        .filter(Boolean)
        .join('\n'),
    );
  }
  if (keys.length === 0) return null;
  return { text: blocks.join('\n\n'), keys, players };
}

const Output = z.object({ piques: z.array(z.object({ joueur: z.string(), pique: z.string() })) });

/** Retire toute mention que le modèle aurait écrite (le bot ajoute lui-même celle du joueur). */
const clean = (s: string) => {
  const t = s.replace(/<@[!&]?\d+>/g, '').replace(/@(everyone|here)/g, '$1').replace(/\s+/g, ' ').trim();
  return t.length > MAX_CHARS ? `${t.slice(0, MAX_CHARS - 1)}…` : t;
};

/** Une pique par joueur (clé J1, J2…), ou null si désactivé, refusé ou en erreur. */
export async function generateRoasts(input: RoastInput): Promise<Map<string, string> | null> {
  if (!client) return null;
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 8000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default', // si Opus refuse, l'API relance sur le modèle de repli recommandé
    system: SYSTEM,
    output_config: {
      effort: 'medium',
      format: {
        type: 'json_schema',
        schema: {
          type: 'object',
          properties: {
            piques: {
              type: 'array',
              items: {
                type: 'object',
                properties: { joueur: { type: 'string', enum: input.keys }, pique: { type: 'string' } },
                required: ['joueur', 'pique'],
                additionalProperties: false,
              },
            },
          },
          required: ['piques'],
          additionalProperties: false,
        },
      },
    },
    messages: [{ role: 'user', content: `Stats de la soirée :\n\n${input.text}\n\nUne pique pour chacun : ${input.keys.join(', ')}.` }],
  });

  if (response.stop_reason === 'refusal') {
    console.warn('Piques : refus du modèle', response.stop_details?.category ?? '');
    return null;
  }
  if (response.stop_reason === 'max_tokens') {
    console.warn('Piques : réponse coupée (max_tokens)');
    return null;
  }
  const text = response.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
  const parsed = Output.safeParse(JSON.parse(text));
  if (!parsed.success) {
    console.warn('Piques : réponse au mauvais format');
    return null;
  }
  const u = response.usage;
  console.log(`Piques générées par ${response.model} (${u.input_tokens} tokens en entrée, ${u.output_tokens} en sortie)`);
  const out = new Map<string, string>();
  for (const { joueur, pique } of parsed.data.piques) {
    if (input.keys.includes(joueur) && !out.has(joueur) && pique.trim()) out.set(joueur, clean(pique));
  }
  return out.size > 0 ? out : null;
}

/** Texte à poster avec le récap (mentions comprises) et les membres à pinger, ou null. */
export async function buildRoastMessage(dayKey: string, discordIds: string[]): Promise<{ content: string; users: string[] } | null> {
  if (!client) return null;
  try {
    const input = await roastInput(dayKey, discordIds);
    if (!input) return null;
    const roasts = await generateRoasts(input);
    if (!roasts) return null;
    const lines: string[] = [];
    const users: string[] = [];
    for (const key of input.keys) {
      const id = input.players.get(key)!;
      const pique = roasts.get(key);
      if (!pique) continue;
      lines.push(`<@${id}> ${pique}`);
      users.push(id);
    }
    if (lines.length === 0) return null;
    return { content: `🔥 **Les piques de la soirée**\n${lines.join('\n')}`, users };
  } catch (err) {
    console.error('Piques : génération impossible, récap posté sans', err instanceof Error ? err.message : err);
    return null;
  }
}
