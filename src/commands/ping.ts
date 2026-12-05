import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { sql } from 'drizzle-orm';
import { db } from '../db/client.ts';
import type { Command } from './types.ts';

// Commande de test : vérifie que Discord et la base répondent.
export const ping: Command = {
  data: new SlashCommandBuilder().setName('ping').setDescription('Vérifie que le bot répond'),
  async execute(interaction) {
    const start = performance.now();
    await db.execute(sql`select 1`);
    const dbMs = Math.round(performance.now() - start);
    await interaction.reply({
      content: `🏓 Pong ! Discord : ${interaction.client.ws.ping} ms · base : ${dbMs} ms`,
      flags: MessageFlags.Ephemeral,
    });
  },
};
