// Logique des comptes liés (base de données uniquement, pas d'appel à l'API).
import { and, asc, eq, sql } from 'drizzle-orm';
import { db } from './db/client.ts';
import { accounts } from './db/schema.ts';
import type { RiotAccount } from './henrik/client.ts';

export const MAX_ACCOUNTS_PER_USER = 3;

export type Account = typeof accounts.$inferSelect;

export function listAccounts(discordId: string): Promise<Account[]> {
  return db
    .select()
    .from(accounts)
    .where(eq(accounts.discordId, discordId))
    .orderBy(sql`${accounts.isMain} desc`, asc(accounts.linkedAt));
}

export function listAllAccounts(): Promise<Account[]> {
  return db.select().from(accounts).orderBy(asc(accounts.linkedAt));
}

export type LinkResult =
  | { status: 'linked'; isMain: boolean }
  | { status: 'already-yours' }
  | { status: 'taken' }
  | { status: 'limit' };

export function linkAccount(discordId: string, riot: RiotAccount): Promise<LinkResult> {
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(accounts).where(eq(accounts.puuid, riot.puuid));
    if (existing) return { status: existing.discordId === discordId ? 'already-yours' : 'taken' };

    // les comptes invités ne comptent pas dans la limite
    const owned = await tx
      .select({ puuid: accounts.puuid })
      .from(accounts)
      .where(and(eq(accounts.discordId, discordId), eq(accounts.guest, false)));
    if (owned.length >= MAX_ACCOUNTS_PER_USER) return { status: 'limit' };

    const isMain = owned.length === 0; // le premier compte devient le principal
    await tx.insert(accounts).values({
      puuid: riot.puuid,
      discordId,
      name: riot.name,
      tag: riot.tag,
      region: riot.region.toLowerCase(),
      isMain,
    });
    return { status: 'linked', isMain };
  });
}

/** Retire un compte (ses matchs et RR partent avec, par cascade). Renvoie null s'il n'est pas à ce membre. */
export function unlinkAccount(
  discordId: string,
  puuid: string,
): Promise<{ removed: Account; newMain: Account | null } | null> {
  return db.transaction(async (tx) => {
    const [removed] = await tx
      .delete(accounts)
      .where(and(eq(accounts.puuid, puuid), eq(accounts.discordId, discordId)))
      .returning();
    if (!removed) return null;

    let newMain: Account | null = null;
    if (removed.isMain) {
      // le plus ancien compte restant (hors invités) devient le principal
      const [next] = await tx
        .select()
        .from(accounts)
        .where(and(eq(accounts.discordId, discordId), eq(accounts.guest, false)))
        .orderBy(asc(accounts.linkedAt))
        .limit(1);
      if (next) {
        await tx.update(accounts).set({ isMain: true }).where(eq(accounts.puuid, next.puuid));
        newMain = { ...next, isMain: true };
      }
    }
    return { removed, newMain };
  });
}

/** Change le compte principal. Renvoie false si le compte n'est pas à ce membre ou est un invité. */
export function setMainAccount(discordId: string, puuid: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [target] = await tx
      .select()
      .from(accounts)
      .where(and(eq(accounts.puuid, puuid), eq(accounts.discordId, discordId)));
    if (!target || target.guest) return false;
    // d'abord retirer l'ancien principal (index unique : un seul principal par membre)
    await tx.update(accounts).set({ isMain: false }).where(eq(accounts.discordId, discordId));
    await tx.update(accounts).set({ isMain: true }).where(eq(accounts.puuid, puuid));
    return true;
  });
}

/**
 * Retrouve un compte du membre à partir de ce qu'il a saisi : soit le puuid choisi
 * dans l'autocomplétion, soit un "Pseudo#TAG" tapé à la main (casse ignorée).
 */
export async function findOwnedAccount(discordId: string, input: string): Promise<Account | null> {
  const owned = await listAccounts(discordId);
  const needle = input.trim().toLowerCase();
  return (
    owned.find((a) => a.puuid === input) ??
    owned.find((a) => `${a.name}#${a.tag}`.toLowerCase() === needle) ??
    null
  );
}
