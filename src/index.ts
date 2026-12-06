import { Client, Events, GatewayIntentBits, MessageFlags } from 'discord.js';
import { startRankAnnouncements } from './announce.ts';
import { startHeartbeat, stopHeartbeat } from './heartbeat.ts';
import { startCollector, stopCollector } from './collector/scheduler.ts';
import { commandsByName } from './commands/index.ts';
import { config } from './config.ts';
import { pool, runMigrations } from './db/client.ts';
import { loadEmojis } from './lib/emojis.ts';
import { startRecapLoop, stopRecapLoop } from './recap.ts';
import { roastEnabled } from './roast.ts';

await runMigrations();
console.log('Base à jour');

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once(Events.ClientReady, async (c) => {
  console.log(`Connecté en tant que ${c.user.tag}`);
  await loadEmojis(c);
  startRankAnnouncements(c);
  startCollector();
  startRecapLoop(c);
  console.log(roastEnabled() ? 'Piques du récap : activées (Claude)' : 'Piques du récap : désactivées (pas de ANTHROPIC_API_KEY)');
  startHeartbeat(c);
});

client.on(Events.InteractionCreate, async (interaction) => {
  if (interaction.isAutocomplete()) {
    const command = commandsByName.get(interaction.commandName);
    await command?.autocomplete?.(interaction).catch((err) => console.error('Autocomplétion :', err));
    return;
  }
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
    stopCollector();
    stopRecapLoop();
    stopHeartbeat();
    await client.destroy();
    await pool.end();
    process.exit(0);
  });
}

await client.login(config.DISCORD_TOKEN);
