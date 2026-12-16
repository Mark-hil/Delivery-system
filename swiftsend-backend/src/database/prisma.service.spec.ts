import { describe, it, expect } from "vitest";
import { buildPgPoolConfig } from "./prisma.service.js";

describe("PrismaService Neon / PostgreSQL Pool Configuration", () => {
  it("upgrades Neon sslmode=require to verify-full and applies serverless pool timeouts", () => {
    const cfg = buildPgPoolConfig(
      "postgresql://neondb_owner:secret@ep-cool-sky-123456-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require",
      "production"
    );

    expect(cfg.connectionString).toContain("sslmode=verify-full");
    expect(cfg.connectionString).toContain("channel_binding=require");
    expect(cfg.max).toBe(10);
    expect(cfg.idleTimeoutMillis).toBe(30_000);
    expect(cfg.connectionTimeoutMillis).toBe(15_000);
    expect(cfg.keepAlive).toBe(true);
  });

  it("auto-enables sslmode=verify-full for Neon URLs missing sslmode", () => {
    const cfg = buildPgPoolConfig(
      "postgresql://neondb_owner:secret@ep-cool-sky-123456-pooler.us-east-2.aws.neon.tech/neondb",
      "development"
    );

    expect(cfg.connectionString).toContain("sslmode=verify-full");
  });

  it("preserves local development PostgreSQL URLs without forcing SSL", () => {
    const localUrl =
      "postgresql://swiftsend:swiftsend_secret_password@localhost:5432/swiftsend_db?schema=public";
    const cfg = buildPgPoolConfig(localUrl, "development");

    expect(cfg.connectionString).toBe(localUrl);
  });

  it("respects uselibpqcompat=true without rewriting sslmode", () => {
    const url =
      "postgresql://neondb_owner:secret@ep-cool-sky-123456-pooler.us-east-2.aws.neon.tech/neondb?uselibpqcompat=true&sslmode=require";
    const cfg = buildPgPoolConfig(url, "production");

    expect(cfg.connectionString).toBe(url);
  });
});

