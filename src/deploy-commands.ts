// Enregistre les commandes slash sur le serveur (instantané, contrairement aux commandes globales).
// À relancer à chaque ajout ou modification de commande : npm run deploy-commands
import { REST, Routes } from 'discord.js';
import { commands } from './commands/index.ts';
import { config } from './config.ts';

const rest = new REST().setToken(config.DISCORD_TOKEN);
const body = commands.map((c) => c.data.toJSON());

await rest.put(Routes.applicationGuildCommands(config.DISCORD_CLIENT_ID, config.DISCORD_GUILD_ID), {
  body,
});
console.log(`${body.length} commande(s) enregistrée(s) : ${body.map((c) => '/' + c.name).join(', ')}`);
process.exit(0);
