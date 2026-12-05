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
