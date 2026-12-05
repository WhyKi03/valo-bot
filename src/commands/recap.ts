import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { buildRecapEmbed, buildRecapMessage, getDayData } from '../recap.ts';
import type { Command } from './types.ts';

// Aperçu privé du récap de la journée en cours (le vrai est posté automatiquement dans #tracker).
export const recap: Command = {
  data: new SlashCommandBuilder().setName('recap').setDescription('Aperçu du récap de la journée en cours (visible par toi seul)'),

  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral }); // le rendu de l'image peut dépasser 3 s
    const data = await getDayData();
    if (data.games === 0) {
      await interaction.editReply({ embeds: [buildRecapEmbed(data, { preview: true })] });
      return;
    }
    await interaction.editReply({ ...(await buildRecapMessage(interaction.client, data, { preview: true })), allowedMentions: { parse: [] } });
  },
};
