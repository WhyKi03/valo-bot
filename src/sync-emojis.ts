// Envoie les icônes de rang (valorant-api.com) comme emojis d'application du bot : npm run sync-emojis
// --force : remplace les emojis existants (à faire si Riot change les icônes à un nouvel épisode).
import { REST, Routes } from 'discord.js';
import { config } from './config.ts';
import { rankEmojiName } from './lib/emojis.ts';

interface Tier {
  tier: number;
  tierName: string;
  largeIcon: string | null;
}
interface AppEmoji {
  id: string;
  name: string;
}

const force = process.argv.includes('--force');
const rest = new REST().setToken(config.DISCORD_TOKEN);
const appId = config.DISCORD_CLIENT_ID;

const res = await fetch('https://valorant-api.com/v1/competitivetiers', { signal: AbortSignal.timeout(15_000) });
const episodes = ((await res.json()) as { data: { tiers: Tier[] }[] }).data;
const tiers = (episodes.at(-1)?.tiers ?? []).filter((t) => t.largeIcon && (t.tier === 0 || t.tier >= 3));

const existing = ((await rest.get(Routes.applicationEmojis(appId))) as { items: AppEmoji[] }).items;
const byName = new Map(existing.map((e) => [e.name, e]));

let created = 0;
let skipped = 0;
for (const t of tiers) {
  const name = rankEmojiName(t.tier);
  const current = byName.get(name);
  if (current && !force) {
    skipped++;
    continue;
  }
  if (current) await rest.delete(Routes.applicationEmoji(appId, current.id));

  const png = Buffer.from(await (await fetch(t.largeIcon!, { signal: AbortSignal.timeout(15_000) })).arrayBuffer());
  await rest.post(Routes.applicationEmojis(appId), {
    body: { name, image: `data:image/png;base64,${png.toString('base64')}` },
  });
  created++;
  console.log(`  ${name} (${t.tierName})`);
}
console.log(`${created} emoji(s) envoyé(s), ${skipped} déjà présent(s). Redémarre le bot pour les charger.`);
