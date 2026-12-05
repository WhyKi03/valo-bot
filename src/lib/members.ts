// Pseudos Discord (surnom sur le serveur, sinon nom global), pour les cartes images.
// Un membre à la fois via l'API REST : pas besoin de l'intent privilégié « Server Members ».
import type { Client } from 'discord.js';
import { config } from '../config.ts';

const TTL_MS = 10 * 60_000;
const cache = new Map<string, { name: string; at: number }>();

async function fetchName(client: Client, id: string): Promise<string> {
  try {
    const guild = client.guilds.cache.get(config.DISCORD_GUILD_ID) ?? (await client.guilds.fetch(config.DISCORD_GUILD_ID));
    const member = await guild.members.fetch(id);
    return member.displayName;
  } catch {
    try {
      const user = await client.users.fetch(id); // a quitté le serveur ?
      return user.globalName ?? user.username;
    } catch {
      return 'Joueur';
    }
  }
}

export async function displayName(client: Client, id: string): Promise<string> {
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.name;
  const name = await fetchName(client, id);
  cache.set(id, { name, at: Date.now() });
  return name;
}

export async function displayNames(client: Client, ids: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids)];
  const names = await Promise.all(unique.map((id) => displayName(client, id)));
  return new Map(unique.map((id, i) => [id, names[i]!]));
}
