import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from "@nestjs/common";
import { Prisma, PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import type { PoolConfig } from "pg";

/**
 * Normalizes a PostgreSQL / Neon connection string and returns pg.Pool options tuned
 * for both local PostgreSQL and Neon serverless Postgres (PgBouncer pooler + auto-suspend).
 */
export function buildPgPoolConfig(
  rawUrl = process.env.DATABASE_URL,
  nodeEnv = process.env.NODE_ENV
): PoolConfig {
  let connectionString = rawUrl?.trim();

  if (connectionString) {
    try {
      const parsed = new URL(connectionString);
      const isLocalHost =
        parsed.hostname === "localhost" ||
        parsed.hostname === "127.0.0.1" ||
        parsed.hostname === "::1";
      const isNeonHost = parsed.hostname.endsWith(".neon.tech");
      const sslMode = parsed.searchParams.get("sslmode");
      const hasLibpqCompat = parsed.searchParams.get("uselibpqcompat") === "true";

      if (!hasLibpqCompat) {
        if (sslMode === "require") {
          // pg v8+ recommends verify-full (identical behavior to current require, avoids deprecation warning)
          parsed.searchParams.set("sslmode", "verify-full");
          connectionString = parsed.toString();
        } else if (!sslMode && (isNeonHost || (nodeEnv === "production" && !isLocalHost))) {
          parsed.searchParams.set("sslmode", "verify-full");
          connectionString = parsed.toString();
        }
      }
    } catch {
      // Keep raw connectionString if URL parsing fails
    }
  }

  const max = Number(process.env.DB_POOL_MAX ?? 10);
  const idleTimeoutMillis = Number(process.env.DB_IDLE_TIMEOUT_MS ?? 30_000);
  const connectionTimeoutMillis = Number(process.env.DB_CONNECT_TIMEOUT_MS ?? 15_000);

  return {
    connectionString,
    max: Number.isFinite(max) && max > 0 ? max : 10,
    idleTimeoutMillis:
      Number.isFinite(idleTimeoutMillis) && idleTimeoutMillis >= 1000 ? idleTimeoutMillis : 30_000,
    connectionTimeoutMillis:
      Number.isFinite(connectionTimeoutMillis) && connectionTimeoutMillis >= 1000
        ? connectionTimeoutMillis
        : 15_000,
    keepAlive: true,
  };
}

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    const poolConfig = buildPgPoolConfig();
    const adapter = new PrismaPg(poolConfig, {
      onPoolError: (err) => {
        // Neon suspends idle compute after inactivity; log instead of crashing Node on idle socket reset
        this.logger.warn(`Idle PostgreSQL pool client notice: ${err.message}`);
      },
      onConnectionError: (err) => {
        this.logger.warn(`PostgreSQL connection error: ${err.message}`);
      },
    });
    super({ adapter });
  }

  async onModuleInit() {
    const isProd = process.env.NODE_ENV === "production";
    if (isProd && !process.env.DATABASE_URL?.trim()) {
      throw new Error("CRITICAL: DATABASE_URL is required in production (e.g. your Neon pooled URL).");
    }

    try {
      await this.$connect();
      let hostLabel = "PostgreSQL";
      try {
        if (process.env.DATABASE_URL) {
          const parsed = new URL(process.env.DATABASE_URL);
          hostLabel = parsed.hostname.endsWith(".neon.tech")
            ? `Neon PostgreSQL (${parsed.hostname})`
            : `PostgreSQL (${parsed.hostname})`;
        }
      } catch {
        // Fallback label
      }
      this.logger.log(`🐘 Connected to ${hostLabel}`);
    } catch (err) {
      const msg = (err as Error).message;
      if (isProd) {
        this.logger.error(`❌ Failed to connect to production database: ${msg}`);
        throw err;
      }
      this.logger.warn(
        `⚠️ Could not connect to PostgreSQL on startup (${msg}). Ensure PostgreSQL / Neon is reachable and DATABASE_URL is set.`
      );
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /**
   * Executes a database operation inside a transaction with PostgreSQL Row-Level Security (RLS)
   * session variables (`app.current_user_id` and `app.current_user_role`) scoped locally.
   * Uses `set_config(..., true)` (transaction-local), which is compatible with Neon PgBouncer pooling.
   */
  async withRlsContext<T>(
    actor: { userId: string; role: "customer" | "rider" | "admin" },
    fn: (tx: Prisma.TransactionClient) => Promise<T>
  ): Promise<T> {
    return this.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_user_id', ${actor.userId}, true), set_config('app.current_user_role', ${actor.role}, true)`;
      return fn(tx);
    });
  }
}
