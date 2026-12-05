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

## Production (homelab VM 202)
- `/srv/apps/valo-bot/`: `docker-compose.yml` (copied from `deploy/`), `.env` (secrets, chmod 600), `app/` (code), `pgdata/` (database), `REVISION` (deployed commit)
- Deploy the latest commit: `npm run deploy` (copies the code over SSH, rebuilds the image, restarts)
- Logs: `ssh docker 'cd /srv/apps/valo-bot && docker compose logs -f bot'`
- ⚠️ Don't run `npm run dev` with the same token while production is running (two bots at once). For development, use a second Discord application "Valo Bot Dev" with its own token
- Monitoring: **Push** monitor "Valo Bot" in Uptime Kuma (60 s interval, 2 retries). The bot sends a heartbeat every 60 s if it is connected to Discord and the database responds (`KUMA_PUSH_TOKEN` in the VM's `.env`, Kuma reached through the `proxy` Docker network)
