import { sql } from 'drizzle-orm';

/** Début de la « journée » Valorant en SQL : 6h du matin à Bruxelles (avant 6h, c'est encore la veille). */
export const dayStartSql = sql`((date_trunc('day', (now() at time zone 'Europe/Brussels') - interval '6 hours') + interval '6 hours') at time zone 'Europe/Brussels')`;

const timeFormat = new Intl.DateTimeFormat('fr-BE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Brussels' });

/** « 14:20 » à l'heure de Bruxelles */
export const formatTime = (d: Date) => timeFormat.format(d);
