import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { linkAccount, MAX_ACCOUNTS_PER_USER } from '../accounts.ts';
import { getAccount, HenrikError } from '../henrik/client.ts';
import { formatRiotId, parseRiotId } from '../lib/riot-id.ts';
import type { Command } from './types.ts';

export const link: Command = {
  data: new SlashCommandBuilder()
    .setName('link')
    .setDescription('Lier un compte Riot à ton compte Discord')
    .addStringOption((o) =>
      o.setName('riot_id').setDescription('Ton Riot ID, ex. Pseudo#EUW').setRequired(true).setMaxLength(22),
    ),

  async execute(interaction) {
    const riotId = parseRiotId(interaction.options.getString('riot_id', true));
    if (!riotId) {
      await interaction.reply({
        content: '❌ Format attendu : `Pseudo#TAG` (ex. `WhyRoX#EUW`).',
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    // l'API peut mettre plusieurs secondes : Discord exige une première réponse en 3 s
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    let account;
    try {
      account = await getAccount(riotId.name, riotId.tag);
    } catch (err) {
      // panne, timeout ou quota : ce n'est pas la faute du pseudo (le 404 est géré par getAccount)
      console.error('/link :', err instanceof HenrikError ? `${err.status} ${err.message}` : err);
      await interaction.editReply(
        '⚠️ L’API Valorant (HenrikDev) ne répond pas pour le moment, réessaie plus tard. État : https://status.henrikdev.xyz',
      );
      return;
    }

    if (!account) {
      await interaction.editReply(`❌ Compte \`${formatRiotId(riotId)}\` introuvable. Vérifie l'orthographe et le tag.`);
      return;
    }

    const result = await linkAccount(interaction.user.id, account);
    const label = `**${formatRiotId(account)}**`;
    const messages = {
      linked: `✅ ${label} est lié à ton compte${'isMain' in result && result.isMain ? ' (compte principal, utilisé pour le classement)' : ''}.`,
      'already-yours': `ℹ️ ${label} est déjà lié à ton compte.`,
      taken: `❌ ${label} est déjà lié par un autre membre.`,
      limit: `❌ Tu as déjà ${MAX_ACCOUNTS_PER_USER} comptes liés. Retire-en un avec \`/unlink\`.`,
    } as const;
    await interaction.editReply(messages[result.status]);
  },
};
