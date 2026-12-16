# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim

# OpenSSL & CA certificates required by Prisma 7 and Neon TLS (verify-full)
RUN apt-get update -y && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install dependencies first for layer caching
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund || npm install --no-audit --no-fund

# Generate Prisma Client cleanly at build time
COPY prisma ./prisma
COPY prisma7.config.ts ./
RUN npx prisma generate --config prisma7.config.ts

# Copy TypeScript source and build production NestJS bundle
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN npm run build && mkdir -p uploads

ENV NODE_ENV=production
EXPOSE 4000

# Apply pending Prisma migrations on Neon (uses DIRECT_URL if set) and start NestJS
CMD ["sh", "-c", "npx prisma migrate deploy --config prisma7.config.ts && node dist/main"]

