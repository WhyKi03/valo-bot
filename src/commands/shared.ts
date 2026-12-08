import type { AutocompleteInteraction } from 'discord.js';
import { listAccounts } from '../accounts.ts';

/** Autocomplétion : propose les comptes liés du membre (valeur envoyée = puuid). */
export async function autocompleteOwnAccounts(interaction: AutocompleteInteraction) {
  const typed = interaction.options.getFocused().toLowerCase();
  const owned = await listAccounts(interaction.user.id);
  await interaction.respond(
    owned
      .map((a) => ({ label: `${a.name}#${a.tag}`, puuid: a.puuid, isMain: a.isMain, guest: a.guest }))
      .filter((a) => a.label.toLowerCase().includes(typed))
      .slice(0, 25)
      .map((a) => ({ name: a.isMain ? `${a.label} (principal)` : a.guest ? `${a.label} (invité)` : a.label, value: a.puuid })),
  );
}
