import { sql } from 'drizzle-orm';

/** Début de la « journée » Valorant en SQL : 6h du matin à Bruxelles (avant 6h, c'est encore la veille). */
export const dayStartSql = sql`((date_trunc('day', (now() at time zone 'Europe/Brussels') - interval '6 hours') + interval '6 hours') at time zone 'Europe/Brussels')`;

const timeFormat = new Intl.DateTimeFormat('fr-BE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Brussels' });

/** « 14:20 » à l'heure de Bruxelles */
export const formatTime = (d: Date) => timeFormat.format(d);

/** Clé de la « journée » en cours (date du début, à 6h) : '2026-12-05' */
export const dayKeySql = sql`to_char((now() at time zone 'Europe/Brussels') - interval '6 hours', 'YYYY-MM-DD')`;

const dayLabelFormat = new Intl.DateTimeFormat('fr-BE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** '2026-12-05' → « vendredi 5 décembre » */
export const formatDayKey = (key: string) => dayLabelFormat.format(new Date(`${key}T12:00:00Z`));

const keyFormat = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Brussels' });

/** Clé de la « journée » en cours, calculée côté Node (avant 6h = la veille) */
export const currentDayKey = (now = new Date()) => keyFormat.format(new Date(now.getTime() - 6 * 3_600_000));
