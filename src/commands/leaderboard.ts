import { EmbedBuilder, SlashCommandBuilder } from 'discord.js';
import { getLeaderboard, refreshMainAccounts, type LeaderboardRow } from '../leaderboard.ts';
import { formatTime } from '../lib/day.ts';
import { tierName } from '../lib/tiers.ts';
import type { Command } from './types.ts';

const MEDALS = ['🥇', '🥈', '🥉'];
const VALORANT_RED = 0xff4655;

function formatRow(r: LeaderboardRow, i: number): string {
  const place = MEDALS[i] ?? `\`${i + 1}.\``;
  const rank = r.tier != null && r.tier >= 3 ? `**${tierName(r.tier)}** · ${r.rr} RR` : '*Non classé*';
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

    const embed = new EmbedBuilder().setColor(VALORANT_RED).setTitle('🏆 Classement Valorant');

    if (rows.length === 0) {
      embed.setDescription('Personne n’a encore lié de compte. Utilise `/link Pseudo#TAG` !');
    } else {
      embed.setDescription(rows.map(formatRow).join('\n\n'));
    }

    const when = refresh.checkedAt ? formatTime(refresh.checkedAt) : '?';
    embed.setFooter({
      text: refresh.fresh
        ? `Comptes principaux · à jour (${when}) · « aujourd'hui » = depuis 6h`
        : `⚠️ API Valorant indisponible : données du dernier relevé (${when})`,
    });

    await interaction.editReply({ embeds: [embed], allowedMentions: { parse: [] } });
  },
};
