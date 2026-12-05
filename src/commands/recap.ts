import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { buildRecapEmbed, getDayData } from '../recap.ts';
import type { Command } from './types.ts';

// Aperçu privé du récap de la journée en cours (le vrai est posté automatiquement dans #tracker).
export const recap: Command = {
  data: new SlashCommandBuilder().setName('recap').setDescription('Aperçu du récap de la journée en cours (visible par toi seul)'),

  async execute(interaction) {
    const data = await getDayData();
    await interaction.reply({
      embeds: [buildRecapEmbed(data, { preview: true })],
      flags: MessageFlags.Ephemeral,
      allowedMentions: { parse: [] },
    });
  },
};
