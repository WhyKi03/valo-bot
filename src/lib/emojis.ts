// Emojis d'application du bot (icônes de rang), chargés au démarrage.
// S'ils manquent (sync-emojis pas lancé, Discord indisponible), on affiche le texte seul.
import type { Client } from 'discord.js';

export const rankEmojiName = (tier: number) => `rank_${tier}`;

const emojis = new Map<string, { id: string; name: string }>();

export async function loadEmojis(client: Client<true>) {
  try {
    const list = await client.application.emojis.fetch();
    emojis.clear();
    for (const e of list.values()) if (e.name) emojis.set(e.name, { id: e.id, name: e.name });
    console.log(`${emojis.size} emoji(s) d'application chargé(s)`);
  } catch (err) {
    console.warn('Emojis d’application non chargés (affichage sans icônes) :', err);
  }
}

/** « <:rank_20:123…> » ou chaîne vide si l'emoji n'existe pas */
export function rankEmoji(tier: number | null | undefined): string {
  const e = emojis.get(rankEmojiName(tier != null && tier >= 3 ? tier : 0));
  return e ? `<:${e.name}:${e.id}>` : '';
}

/** URL de l'image (pour une vignette d'embed), ou null */
export function rankIconUrl(tier: number | null | undefined): string | null {
  const e = emojis.get(rankEmojiName(tier != null && tier >= 3 ? tier : 0));
  return e ? `https://cdn.discordapp.com/emojis/${e.id}.png?size=128` : null;
}
