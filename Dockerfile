# Node exécute le TypeScript directement : pas d'étape de build.
FROM node:26-alpine

ENV NODE_ENV=production TZ=Europe/Brussels
RUN apk add --no-cache tzdata
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src
COPY drizzle ./drizzle
COPY assets/fonts ./assets/fonts

USER node
CMD ["node", "--disable-warning=ExperimentalWarning", "src/index.ts"]
