import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';
import { config } from '../config.ts';
import * as schema from './schema.ts';

export const pool = new pg.Pool({ connectionString: config.DATABASE_URL, max: 5 });
export const db = drizzle(pool, { schema });

// Applique les migrations du dossier drizzle/ au démarrage (idempotent).
export async function runMigrations() {
  await migrate(db, { migrationsFolder: new URL('../../drizzle', import.meta.url).pathname });
}
