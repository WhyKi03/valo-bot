import { z } from 'zod';

const schema = z.object({
  DISCORD_TOKEN: z.string().min(1, 'manquant dans .env'),
  DISCORD_CLIENT_ID: z.string().min(1, 'manquant dans .env'),
  DISCORD_GUILD_ID: z.string().min(1, 'manquant dans .env'),
  HENRIK_API_KEY: z.string().min(1, 'manquant dans .env'),
  TRACKER_CHANNEL_ID: z.string().optional(), // salon des annonces (rank up/derank, récap)
  KUMA_PUSH_TOKEN: z.string().optional(), // jeton du moniteur Push d'Uptime Kuma (fin de l'URL /api/push/…)
  KUMA_URL: z.url().default('http://uptime-kuma:3001'), // joint via le réseau Docker « proxy »
  ANTHROPIC_API_KEY: z.string().optional(), // piques de fin de soirée (Claude) : sans clé, le récap part sans
  DATABASE_URL: z.url(),
  TZ: z.string().default('Europe/Brussels'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // n'affiche que les noms des variables, jamais leurs valeurs
  console.error('Configuration invalide :', z.flattenError(parsed.error).fieldErrors);
  process.exit(1);
}

export const config = parsed.data;
