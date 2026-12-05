import { Client, Events, GatewayIntentBits, MessageFlags } from 'discord.js';
import { commandsByName } from './commands/index.ts';
import { config } from './config.ts';
import { pool, runMigrations } from './db/client.ts';

await runMigrations();
console.log('Base à jour');

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, (c) => {
  console.log(`Connecté en tant que ${c.user.tag}`);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const command = commandsByName.get(interaction.commandName);
  if (!command) return;

  try {
    await command.execute(interaction);
  } catch (err) {
    console.error(`Erreur dans /${interaction.commandName} :`, err);
    const msg = { content: '❌ Une erreur est survenue.', flags: MessageFlags.Ephemeral } as const;
    if (interaction.deferred || interaction.replied) await interaction.followUp(msg);
    else await interaction.reply(msg);
  }
});

// Arrêt propre (docker stop envoie SIGTERM)
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    console.log(`${signal} reçu, arrêt…`);
    await client.destroy();
    await pool.end();
    process.exit(0);
  });
}

await client.login(config.DISCORD_TOKEN);
