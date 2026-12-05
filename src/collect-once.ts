// Lance un cycle de collecte à la main (tous les comptes, inactifs compris) : npm run collect-once
import { runCycle } from './collector/scheduler.ts';
import { pool, runMigrations } from './db/client.ts';

await runMigrations();
const started = Date.now();
const s = await runCycle({ force: true });
console.log(`Terminé en ${Math.round((Date.now() - started) / 1000)} s :`, s);
await pool.end();
