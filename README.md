# valo-bot

Valorant Discord bot for a server among friends: linked Riot accounts, RR leaderboard, end-of-night recap.
Specification: `homelab/bots-discord/bot-valorant.md`.

## Stack
- Node 26 (TypeScript run natively, no build step), discord.js 14
- PostgreSQL 18 + Drizzle ORM (migrations in `drizzle/`, applied on startup)
- Data: HenrikDev API (unofficial), images: valorant-api.com

## Local development
```sh
cp .env.example .env        # then fill in the tokens (never committed)
npm install
npm run db:up               # Postgres in Docker on 127.0.0.1:5433
npm run deploy-commands     # registers the slash commands on the server
npm run dev                 # starts the bot (restarts on every change)
```

Changing the schema: edit `src/db/schema.ts`, then `npm run db:generate -- --name <name>`.

## Guest accounts
A linked account can be marked as a **guest** (e.g. a pro player the group follows): it shows up in `/leaderboard` under its own Riot ID, but never in the recap, the roasts or the rank announcements, it can't be a main account and it doesn't count towards the 3-account limit. There is no command for it on purpose (otherwise anyone could hide a smurf from the roasts); set it in SQL:
```sql
update accounts set guest = true, is_main = false where name = '<name>' and tag = '<tag>';
```

## Production (homelab VM 202)
- `/srv/apps/valo-bot/`: `docker-compose.yml` (copied from `deploy/`), `.env` (secrets, chmod 600), `app/` (code), `pgdata/` (database), `REVISION` (deployed commit)
- Deploy the latest commit: `npm run deploy` (copies the code over SSH, rebuilds the image, restarts)
- Logs: `ssh docker 'cd /srv/apps/valo-bot && docker compose logs -f bot'`
- ⚠️ Don't run `npm run dev` with the same token while production is running (two bots at once). For development, use a second Discord application "Valo Bot Dev" with its own token
- Monitoring: **Push** monitor "Valo Bot" in Uptime Kuma (60 s interval, 2 retries). The bot sends a heartbeat every 60 s if it is connected to Discord and the database responds (`KUMA_PUSH_TOKEN` in the VM's `.env`, Kuma reached through the `proxy` Docker network)
