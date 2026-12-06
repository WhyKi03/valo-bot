// Essai des piques sur une soirée passée, SANS rien poster sur Discord.
//   npm run roast-preview -- 2026-12-05          → appelle Claude (~2 centimes)
//   npm run roast-preview -- 2026-12-05 --dry    → affiche seulement les données envoyées
// Sur la VM : ssh docker 'cd /srv/apps/valo-bot && docker compose exec bot node --disable-warning=ExperimentalWarning src/roast-preview.ts 2026-12-05'
import { sql } from 'drizzle-orm';
import { db, pool } from './db/client.ts';
import { currentDayKey } from './lib/day.ts';
import { generateRoasts, roastEnabled, roastInput } from './roast.ts';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const dayKey = args.find((a) => /^\d{4}-\d{2}-\d{2}$/.test(a)) ?? currentDayKey();

// joueurs de cette soirée, triés par RR comme dans le récap (+ nom du compte principal, affiché ici seulement)
const players = (
  await db.execute<{ discord_id: string; name: string }>(sql`
    select a.discord_id,
           (select b.name from accounts b where b.discord_id = a.discord_id order by b.is_main desc limit 1) as name
    from matches m join accounts a using (puuid)
    where m.played_at >= ((${dayKey}::date + interval '6 hours') at time zone 'Europe/Brussels')
      and m.played_at < ((${dayKey}::date + interval '30 hours') at time zone 'Europe/Brussels')
    group by a.discord_id
    order by coalesce(sum(m.rr_change), 0) desc
  `)
).rows;

const input = await roastInput(
  dayKey,
  players.map((p) => p.discord_id),
);
if (!input) {
  console.log(`Aucune partie le ${dayKey}`);
} else {
  console.log(`===== Données envoyées (${dayKey}) =====\n${input.text}\n`);
  if (dry) {
    console.log('(--dry : pas d’appel à Claude)');
  } else if (!roastEnabled()) {
    console.log('ANTHROPIC_API_KEY absent : pas d’appel à Claude');
  } else {
    const roasts = await generateRoasts(input);
    console.log('===== Piques =====');
    for (const key of input.keys) {
      const name = players.find((p) => p.discord_id === input.players.get(key))?.name ?? '?';
      console.log(`${key} (${name}) : ${roasts?.get(key) ?? '— (aucune)'}`);
    }
  }
}
await pool.end();
