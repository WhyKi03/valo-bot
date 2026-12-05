import { MessageFlags, SlashCommandBuilder, time, TimestampStyles } from 'discord.js';
import { listAccounts } from '../accounts.ts';
import { formatRiotId } from '../lib/riot-id.ts';
import type { Command } from './types.ts';

export const accountsCommand: Command = {
  data: new SlashCommandBuilder().setName('accounts').setDescription('Lister tes comptes Riot liés'),

  async execute(interaction) {
    const owned = await listAccounts(interaction.user.id);
    const content = owned.length
      ? owned
          .map(
            (a) =>
              `${a.isMain ? '⭐' : '•'} **${formatRiotId(a)}** (${a.region.toUpperCase()}) · lié ${time(a.linkedAt, TimestampStyles.RelativeTime)}`,
          )
          .join('\n') + '\n\n⭐ = compte principal (classement). Change-le avec `/main`.'
      : 'Aucun compte lié. Utilise `/link Pseudo#TAG`.';
    await interaction.reply({ content, flags: MessageFlags.Ephemeral });
  },
};
