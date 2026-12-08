import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { findOwnedAccount, setMainAccount } from '../accounts.ts';
import { formatRiotId } from '../lib/riot-id.ts';
import { autocompleteOwnAccounts } from './shared.ts';
import type { Command } from './types.ts';

export const main: Command = {
  data: new SlashCommandBuilder()
    .setName('main')
    .setDescription('Choisir ton compte principal')
    .addStringOption((o) =>
      o.setName('compte').setDescription('Le compte principal').setRequired(true).setAutocomplete(true),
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
    if (target.guest) {
      await interaction.reply({
        content: `❌ **${formatRiotId(target)}** est un compte invité (classement seulement) : il ne peut pas être principal.`,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }
    if (target.isMain) {
      await interaction.reply({ content: `ℹ️ **${formatRiotId(target)}** est déjà ton compte principal.`, flags: MessageFlags.Ephemeral });
      return;
    }
    await setMainAccount(interaction.user.id, target.puuid);
    await interaction.reply({
      content: `⭐ **${formatRiotId(target)}** est maintenant ton compte principal.`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
