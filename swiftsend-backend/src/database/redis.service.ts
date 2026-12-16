import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Redis } from "ioredis";

export interface RedisLikeClient {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, mode?: string, ttlSeconds?: number): Promise<"OK" | null>;
  del(key: string): Promise<number>;
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
}

interface MemoryEntry {
  value: string;
  expiresAt?: number;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Lightweight single-instance in-memory store used when no external Redis server is configured.
 * Supports key/TTL operations, atomic counters, OTP verification, and geospatial rider queries.
 */
class InMemoryRedisStore implements RedisLikeClient {
  private readonly store = new Map<string, MemoryEntry>();
  private readonly geo = new Map<string, { lat: number; lng: number }>();

  private readEntry(key: string): MemoryEntry | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt !== undefined && Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry;
  }

  async get(key: string): Promise<string | null> {
    return this.readEntry(key)?.value ?? null;
  }

  async set(key: string, value: string, mode?: string, ttlSeconds?: number): Promise<"OK"> {
    const expiresAt =
      mode?.toUpperCase() === "EX" && typeof ttlSeconds === "number" && ttlSeconds > 0
        ? Date.now() + ttlSeconds * 1000
        : undefined;
    this.store.set(key, { value, expiresAt });
    return "OK";
  }

  async del(key: string): Promise<number> {
    return this.store.delete(key) ? 1 : 0;
  }

  async incr(key: string): Promise<number> {
    const existing = this.readEntry(key);
    const current = existing ? Number(existing.value) || 0 : 0;
    const next = current + 1;
    this.store.set(key, { value: String(next), expiresAt: existing?.expiresAt });
    return next;
  }

  async expire(key: string, seconds: number): Promise<number> {
    const existing = this.readEntry(key);
    if (!existing) return 0;
    existing.expiresAt = Date.now() + seconds * 1000;
    return 1;
  }

  setGeo(riderId: string, lat: number, lng: number) {
    this.geo.set(riderId, { lat, lng });
  }

  removeGeo(riderId: string) {
    this.geo.delete(riderId);
  }

  getGeo(riderId: string): { lat: number; lng: number } | null {
    return this.geo.get(riderId) ?? null;
  }

  findNearbyGeo(lat: number, lng: number, radiusKm: number): { riderId: string; distanceKm: number }[] {
    const matches: { riderId: string; distanceKm: number }[] = [];
    for (const [riderId, pos] of this.geo.entries()) {
      const distanceKm = haversineKm(lat, lng, pos.lat, pos.lng);
      if (distanceKm <= radiusKm) {
        matches.push({ riderId, distanceKm: Math.round(distanceKm * 100) / 100 });
      }
    }
    return matches.sort((a, b) => a.distanceKm - b.distanceKm);
  }
}

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private redisClient: Redis | null = null;
  private readonly memoryStore = new InMemoryRedisStore();
  public client: RedisLikeClient = this.memoryStore;
  private mode: "redis" | "memory" = "memory";

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    const enabledFlag = this.config.get<string>("REDIS_ENABLED");
    const redisUrl = this.config.get<string>("REDIS_URL")?.trim();
    const host = this.config.get<string>("REDIS_HOST")?.trim();
    const port = Number(this.config.get<string>("REDIS_PORT") || 6379);
    const password = this.config.get<string>("REDIS_PASSWORD")?.trim();

    if (enabledFlag === "false" || (!redisUrl && !host)) {
      this.mode = "memory";
      this.client = this.memoryStore;
      this.logger.warn(
        "🧠 Redis not configured (or REDIS_ENABLED=false); using single-instance in-memory store for OTP, cache, and rider geolocation."
      );
      return;
    }

    if (redisUrl) {
      const useTls = redisUrl.startsWith("rediss://");
      this.redisClient = new Redis(redisUrl, {
        maxRetriesPerRequest: 3,
        ...(useTls ? { tls: { rejectUnauthorized: true } } : {}),
      });
    } else {
      this.redisClient = new Redis({
        host,
        port: Number.isFinite(port) && port > 0 ? port : 6379,
        ...(password ? { password } : {}),
        maxRetriesPerRequest: 3,
      });
    }

    this.mode = "redis";
    this.client = this.redisClient as unknown as RedisLikeClient;

    this.redisClient.on("connect", () => {
      this.logger.log(
        redisUrl ? "⚡ Connected to Redis via REDIS_URL" : `⚡ Connected to Redis at ${host}:${port}`
      );
    });

    this.redisClient.on("error", (err) => {
      this.logger.error("Redis connection error:", err.message || err);
    });
  }

  onModuleDestroy() {
    if (this.redisClient) {
      this.redisClient.disconnect();
      this.redisClient = null;
    }
  }

  getMode(): "redis" | "memory" {
    return this.mode;
  }

  // --- OTP Helper Methods ---

  async setOtp(destination: string, purpose: string, code: string, ttlSeconds = 300): Promise<void> {
    const key = `otp:${purpose}:${destination.toLowerCase().trim()}`;
    await this.client.set(key, code, "EX", ttlSeconds);
  }

  async getOtp(destination: string, purpose: string): Promise<string | null> {
    const key = `otp:${purpose}:${destination.toLowerCase().trim()}`;
    return await this.client.get(key);
  }

  async verifyAndDeleteOtp(destination: string, purpose: string, code: string): Promise<boolean> {
    const normDest = destination.toLowerCase().trim();
    const key = `otp:${purpose}:${normDest}`;
    const attemptsKey = `otp:attempts:${purpose}:${normDest}`;

    // 1. Check max failed attempts (Max 5 attempts allowed)
    const attempts = await this.client.incr(attemptsKey);
    if (attempts === 1) {
      await this.client.expire(attemptsKey, 300);
    }
    if (attempts > 5) {
      this.logger.warn(`Max OTP verification attempts exceeded for ${normDest} (${purpose})`);
      await this.client.del(key);
      await this.client.del(attemptsKey);
      return false;
    }

    const stored = await this.client.get(key);
    if (!stored || stored !== code.trim()) {
      return false;
    }

    // Success: clear OTP and attempts
    await this.client.del(key);
    await this.client.del(attemptsKey);
    return true;
  }

  // --- Geospatial Rider Tracking Methods ---

  async updateRiderLocation(riderId: string, lat: number, lng: number): Promise<void> {
    if (this.redisClient) {
      await this.redisClient.geoadd("riders:online", lng, lat, riderId);
    } else {
      this.memoryStore.setGeo(riderId, lat, lng);
    }

    await this.client.set(
      `rider:pos:${riderId}`,
      JSON.stringify({ lat, lng, updatedAt: Date.now() }),
      "EX",
      3600
    );
  }

  async removeRiderLocation(riderId: string): Promise<void> {
    if (this.redisClient) {
      await this.redisClient.zrem("riders:online", riderId);
    } else {
      this.memoryStore.removeGeo(riderId);
    }
    await this.client.del(`rider:pos:${riderId}`);
  }

  async findNearbyRiders(
    lat: number,
    lng: number,
    radiusKm = 25
  ): Promise<{ riderId: string; distanceKm: number }[]> {
    if (!this.redisClient) {
      return this.memoryStore.findNearbyGeo(lat, lng, radiusKm);
    }

    try {
      const results = (await (this.redisClient as any).geosearch(
        "riders:online",
        "FROMLONLAT",
        lng,
        lat,
        "BYRADIUS",
        radiusKm,
        "km",
        "WITHDIST",
        "ASC"
      )) as [string, string][];

      if (!results || !Array.isArray(results)) {
        return [];
      }

      return results.map(([riderId, dist]) => ({
        riderId,
        distanceKm: parseFloat(dist),
      }));
    } catch (err) {
      this.logger.error("Error searching nearby riders in Redis:", err);
      return [];
    }
  }

  async getRiderLocation(riderId: string): Promise<{ lat: number; lng: number } | null> {
    if (!this.redisClient) {
      return this.memoryStore.getGeo(riderId);
    }

    const pos = await this.redisClient.geopos("riders:online", riderId);
    if (pos && pos[0]) {
      const [lngStr, latStr] = pos[0];
      return {
        lat: parseFloat(latStr),
        lng: parseFloat(lngStr),
      };
    }
    return null;
  }
}
