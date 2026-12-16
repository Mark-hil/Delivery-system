# syntax=docker/dockerfile:1
# Monorepo root Dockerfile (used by Render when Root Directory is left blank)
FROM node:22-bookworm-slim

RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY swiftsend-backend/package.json swiftsend-backend/package-lock.json ./
RUN npm ci --no-audit --no-fund || npm install --no-audit --no-fund

COPY swiftsend-backend/prisma ./prisma
COPY swiftsend-backend/prisma7.config.ts ./
RUN npx prisma generate --config prisma7.config.ts

COPY swiftsend-backend/tsconfig.json swiftsend-backend/tsconfig.build.json swiftsend-backend/nest-cli.json ./
COPY swiftsend-backend/src ./src
RUN npm run build && mkdir -p uploads

ENV NODE_ENV=production
EXPOSE 4000

CMD ["sh", "-c", "npx prisma migrate deploy --config prisma7.config.ts && node dist/main"]

