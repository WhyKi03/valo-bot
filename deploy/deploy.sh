#!/usr/bin/env bash
# Déploie le DERNIER COMMIT sur la VM 202 (alias SSH "docker") : npm run deploy
# Le .env de la VM n'est pas touché (créé une seule fois à la main).
set -euo pipefail

HOST=docker
DIR=/srv/apps/valo-bot
cd "$(git rev-parse --show-toplevel)"

if [ -n "$(git status --porcelain)" ]; then
  echo "⚠️  Modifications non commitées : seul le dernier commit est déployé."
fi
REV=$(git rev-parse --short HEAD)
echo "→ Déploiement de $REV sur $HOST:$DIR"

ssh "$HOST" "mkdir -p $DIR/app && find $DIR/app -mindepth 1 -delete"
git archive HEAD | ssh "$HOST" "tar -x -C $DIR/app"
ssh "$HOST" "cp $DIR/app/deploy/docker-compose.yml $DIR/docker-compose.yml && echo $REV > $DIR/REVISION"
ssh "$HOST" "cd $DIR && docker compose build --pull bot && docker compose up -d && docker image prune -f >/dev/null"
sleep 8
ssh "$HOST" "cd $DIR && docker compose ps --format '{{.Service}} {{.Status}}' && docker compose logs --tail 5 bot"
