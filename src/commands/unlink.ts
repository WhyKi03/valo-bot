import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { findOwnedAccount, unlinkAccount } from '../accounts.ts';
import { formatRiotId } from '../lib/riot-id.ts';
import { autocompleteOwnAccounts } from './shared.ts';
import type { Command } from './types.ts';

export const unlink: Command = {
  data: new SlashCommandBuilder()
    .setName('unlink')
    .setDescription('Retirer un de tes comptes Riot (et ses données)')
    .addStringOption((o) =>
      o.setName('compte').setDescription('Le compte à retirer').setRequired(true).setAutocomplete(true),
    ),

  autocomplete: autocompleteOwnAccounts,

  async execute(interaction) {
    const target = await findOwnedAccount(interaction.user.id, interaction.options.getString('compte', true));
    if (!target) {
      await interaction.reply({
        content: '❌ Ce compte n’est pas lié à ton compte Discord. Vois `/accounts`.',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const result = await unlinkAccount(interaction.user.id, target.puuid);
    let content = `🗑️ **${formatRiotId(target)}** a été retiré, avec ses matchs et RR enregistrés.`;
    if (result?.newMain) content += `\nTon compte principal est maintenant **${formatRiotId(result.newMain)}**.`;
    await interaction.reply({ content, flags: MessageFlags.Ephemeral });
  },
};
