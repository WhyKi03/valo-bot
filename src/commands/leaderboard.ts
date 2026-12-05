import { EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { getLeaderboard, refreshMainAccounts, type LeaderboardRow } from '../leaderboard.ts';
import { currentDayKey, formatDayKey, formatTime } from '../lib/day.ts';
import { rankEmoji, rankIconUrl } from '../lib/emojis.ts';
import { displayNames } from '../lib/members.ts';
import { renderLeaderboardCard } from '../render/leaderboard-card.ts';
import { tierName } from '../lib/tiers.ts';
import type { Command } from './types.ts';

const MEDALS = ['🥇', '🥈', '🥉'];
const VALORANT_RED = 0xff4655;

function formatRow(r: LeaderboardRow, i: number): string {
  const place = MEDALS[i] ?? `\`${i + 1}.\``;
  const icon = rankEmoji(r.tier);
  const rank = r.tier != null && r.tier >= 3 ? `${icon} **${tierName(r.tier)}** · ${r.rr} RR` : `${icon} *Non classé*`;
  let today = '';
  if (r.todayGames > 0) {
    const sign = r.todayRr > 0 ? '▲ +' : r.todayRr < 0 ? '▼ ' : '= ';
    today = ` · ${sign}${r.todayRr} aujourd'hui (${r.todayGames} partie${r.todayGames > 1 ? 's' : ''})`;
  }
  // une mention dans un embed affiche le pseudo sans notifier la personne
  return `${place} ${rank} — <@${r.discordId}>\n-# ${r.name}#${r.tag}${today}`;
}

export const leaderboard: Command = {
  data: new SlashCommandBuilder().setName('leaderboard').setDescription('Classement des comptes principaux (rang puis RR)'),

  async execute(interaction) {
    // l'actualisation peut prendre ~2 s par joueur : Discord exige une 1re réponse en 3 s
    await interaction.deferReply();

    const refresh = await refreshMainAccounts();
    const rows = await getLeaderboard();
    const when = refresh.checkedAt ? formatTime(refresh.checkedAt) : '?';

    // 1. Carte image
    try {
      const names = await displayNames(interaction.client, rows.map((r) => r.discordId));
      const png = await renderLeaderboardCard({
        dateLabel: formatDayKey(currentDayKey()),
        timeLabel: when,
        stale: !refresh.fresh,
        rows: rows.map((r) => ({
          displayName: names.get(r.discordId) ?? r.name,
          riotId: `${r.name}#${r.tag}`,
          tier: r.tier,
          rr: r.rr,
          todayRr: r.todayRr,
          todayGames: r.todayGames,
        })),
      });
      await interaction.editReply({ files: [{ attachment: png, name: 'classement.png' }] });
      return;
    } catch (err) {
      console.error('/leaderboard : rendu de l’image impossible, repli sur le texte', err);
    }

    // 2. Repli : embed texte
    const embed = new EmbedBuilder().setColor(VALORANT_RED).setTitle('🏆 Classement Valorant');

    if (rows.length === 0) {
      embed.setDescription('Personne n’a encore lié de compte. Utilise `/link Pseudo#TAG` !');
    } else {
      embed.setDescription(rows.map(formatRow).join('\n\n'));
      // vignette : icône de rang du premier
      const top = rankIconUrl(rows[0]?.tier);
      if (top) embed.setThumbnail(top);
    }

    embed.setFooter({
      text: refresh.fresh
        ? `Comptes principaux · à jour (${when}) · « aujourd'hui » = depuis 6h`
        : `⚠️ API Valorant indisponible : données du dernier relevé (${when})`,
    });

    await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
  },
};
