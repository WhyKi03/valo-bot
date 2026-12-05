// Annonces automatiques dans le salon #tracker (TRACKER_CHANNEL_ID).
import { EmbedBuilder, type Client, type MessageCreateOptions } from 'discord.js';
import { collectEvents } from './collector/collect.ts';
import { config } from './config.ts';
import { rankEmoji, rankIconUrl } from './lib/emojis.ts';
import { tierName } from './lib/tiers.ts';

const GREEN = 0x3ba55c;

/** « <emoji> texte », ou le texte seul si l'emoji manque */
const withIcon = (tier: number, text: string) => [rankEmoji(tier), text].filter(Boolean).join(' ');
const RED = 0xed4245;

/** Poste dans #tracker. Renvoie l'ID du message, ou null si impossible (salon absent, permissions…). */
export async function postToTracker(client: Client, message: MessageCreateOptions): Promise<string | null> {
  if (!config.TRACKER_CHANNEL_ID) {
    console.warn('TRACKER_CHANNEL_ID absent : annonce non postée');
    return null;
  }
  try {
    const channel = await client.channels.fetch(config.TRACKER_CHANNEL_ID);
    if (!channel?.isSendable()) {
      console.warn('Salon #tracker introuvable ou sans droit d’écriture');
      return null;
    }
    // jamais de ping : les mentions affichent le pseudo sans notifier
    const sent = await channel.send({ ...message, allowedMentions: { parse: [] } });
    return sent.id;
  } catch (err) {
    console.error('Annonce dans #tracker impossible :', err);
    return null;
  }
}

/** Rank up / derank : un message par changement de rang détecté, quel que soit le compte. */
export function startRankAnnouncements(client: Client) {
  collectEvents.on('rankChange', (acc, change) => {
    const up = change.toTier > change.fromTier;
    const embed = new EmbedBuilder()
      .setColor(up ? GREEN : RED)
      .setTitle(up ? '📈 Rank up !' : '📉 Derank…')
      .setDescription(
        `<@${acc.discordId}> passe ${withIcon(change.toTier, `**${tierName(change.toTier)}**`)}\n` +
          `-# ${acc.name}#${acc.tag} · avant : ${withIcon(change.fromTier, tierName(change.fromTier))}`,
      );
    const icon = rankIconUrl(change.toTier);
    if (icon) embed.setThumbnail(icon);
    void postToTracker(client, { embeds: [embed] });
  });
}
