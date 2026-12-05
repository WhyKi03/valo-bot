# valo-bot

Bot Discord Valorant pour un serveur entre amis : comptes Riot liés, classement en RR, récap de soirée.
Spécification : `homelab/bots-discord/bot-valorant.md`.

## Stack
- Node 26 (TypeScript exécuté nativement, sans build), discord.js 14
- PostgreSQL 18 + Drizzle ORM (migrations dans `drizzle/`, appliquées au démarrage)
- Données : API HenrikDev (non officielle), images : valorant-api.com

## Dev local
```sh
cp .env.example .env        # puis remplir les tokens (jamais commités)
npm install
npm run db:up               # Postgres en Docker sur 127.0.0.1:5433
npm run deploy-commands     # enregistre les commandes slash sur le serveur
npm run dev                 # lance le bot (redémarre à chaque modification)
```

Modifier le schéma : éditer `src/db/schema.ts`, puis `npm run db:generate -- --name <nom>`.

## Production (VM 202 du homelab)
- `/srv/apps/valo-bot/` : `docker-compose.yml` (copié depuis `deploy/`), `.env` (secrets, chmod 600), `app/` (code), `pgdata/` (base), `REVISION` (commit déployé)
- Déployer le dernier commit : `npm run deploy` (copie le code via SSH, reconstruit l'image, redémarre)
- Logs : `ssh docker 'cd /srv/apps/valo-bot && docker compose logs -f bot'`
- ⚠️ Ne pas lancer `npm run dev` avec le même token pendant que la prod tourne (double bot). Pour développer : une 2ᵉ application Discord « Valo Bot Dev » avec son propre token
- Supervision : moniteur **Push** « Valo Bot » dans Uptime Kuma (intervalle 60 s, 2 essais). Le bot envoie un signal toutes les 60 s s'il est connecté à Discord et que la base répond (jeton `KUMA_PUSH_TOKEN` dans le `.env` de la VM, Kuma joint par le réseau Docker `proxy`)
