import { sql } from 'drizzle-orm';
import {
  boolean,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// Plusieurs comptes Riot par membre Discord, un seul principal.
export const accounts = pgTable(
  'accounts',
  {
    puuid: text('puuid').primaryKey(),
    discordId: text('discord_id').notNull(),
    name: text('name').notNull(),
    tag: text('tag').notNull(),
    region: text('region').notNull(),
    isMain: boolean('is_main').notNull().default(false),
    // compte « invité » (ex. un pro qu'on suit) : au classement seulement, jamais dans le récap, les piques
    // ni les annonces de rang. Jamais principal, ne compte pas dans la limite. Réglé à la main en SQL.
    guest: boolean('guest').notNull().default(false),
    linkedAt: timestamp('linked_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('accounts_discord_id_idx').on(t.discordId),
    // la base garantit qu'il n'y a qu'un seul compte principal par membre
    uniqueIndex('accounts_one_main_per_user').on(t.discordId).where(sql`${t.isMain}`),
  ],
);

export const rrSnapshots = pgTable(
  'rr_snapshots',
  {
    id: serial('id').primaryKey(),
    puuid: text('puuid')
      .notNull()
      .references(() => accounts.puuid, { onDelete: 'cascade' }),
    tier: integer('tier').notNull(),
    rr: integer('rr').notNull(),
    elo: integer('elo').notNull(),
    takenAt: timestamp('taken_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('rr_snapshots_puuid_taken_at_idx').on(t.puuid, t.takenAt)],
);

export const matches = pgTable(
  'matches',
  {
    matchId: text('match_id').notNull(),
    puuid: text('puuid')
      .notNull()
      .references(() => accounts.puuid, { onDelete: 'cascade' }),
    map: text('map'),
    mode: text('mode'), // ex. competitive, unrated : seuls les matchs classés changent les RR
    seasonId: text('season_id'),
    agent: text('agent').notNull(),
    kills: integer('kills').notNull(),
    deaths: integer('deaths').notNull(),
    assists: integer('assists').notNull(),
    headshots: integer('headshots').notNull(),
    bodyshots: integer('bodyshots').notNull(),
    legshots: integer('legshots').notNull(),
    won: boolean('won').notNull(),
    rrChange: integer('rr_change'), // null hors compétitif
    playedAt: timestamp('played_at', { withTimezone: true }).notNull(),
    // moment où le bot a vu le match (≈ fin de partie, à 5 min près le soir) : sert au récap
    detectedAt: timestamp('detected_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // un match n'est jamais compté deux fois pour le même compte
    primaryKey({ columns: [t.matchId, t.puuid] }),
    index('matches_puuid_played_at_idx').on(t.puuid, t.playedAt),
  ],
);

// Un seul récap posté par « journée » (6h → 6h, Bruxelles), même après un redémarrage.
export const recaps = pgTable('recaps', {
  day: date('day', { mode: 'string' }).primaryKey(),
  postedAt: timestamp('posted_at', { withTimezone: true }).notNull().defaultNow(),
  messageId: text('message_id'),
});
