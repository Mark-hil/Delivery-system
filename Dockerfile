# syntax=docker/dockerfile:1
# Unified Single-Service Dockerfile: builds React Frontend + NestJS Backend into ONE Render Web Service

# ---------------------------------------------------------
# Stage 1: Build React + Vite Frontend (same-origin /api)
# ---------------------------------------------------------
FROM node:22-bookworm-slim AS frontend-builder

WORKDIR /frontend

COPY swiftsend-frontend/package.json swiftsend-frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund || npm install --no-audit --no-fund

COPY swiftsend-frontend/ ./

# Same-origin defaults work automatically on any Render / custom domain without CORS issues
ARG VITE_API_BASE_URL=/api
ARG VITE_WS_URL=/dispatch
ARG VITE_GOOGLE_MAPS_API_KEY=
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_WS_URL=$VITE_WS_URL
ENV VITE_GOOGLE_MAPS_API_KEY=$VITE_GOOGLE_MAPS_API_KEY

RUN npm run build

# ---------------------------------------------------------
# Stage 2: Build NestJS Backend & Bundle Frontend Static Assets
# ---------------------------------------------------------
FROM node:22-bookworm-slim

# OpenSSL & CA certificates required by Prisma 7 and Neon TLS (verify-full)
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
RUN npm run build && mkdir -p uploads public

# Copy compiled frontend SPA into /app/public so NestJS serves both UI and /api/*
COPY --from=frontend-builder /frontend/dist ./public

ENV NODE_ENV=production
EXPOSE 4000

CMD ["sh", "-c", "npx prisma migrate deploy --config prisma7.config.ts && node dist/main"]
