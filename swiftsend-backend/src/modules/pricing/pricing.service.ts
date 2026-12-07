import { BadRequestException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { VehicleType } from "@prisma/client";
import { PrismaService } from "../../database/prisma.service.js";
import { RedisService } from "../../database/redis.service.js";
import { SettingsService, PlatformSettingsData } from "../settings/settings.service.js";
import { UpdateTariffDto } from "./dto/update-tariff.dto.js";

export interface VehicleTariffData {
  vehicleType: VehicleType;
  baseFee: number;
  includedKm: number;
  perKmRate: number;
  minFee: number;
  maxFee: number;
}

export interface FareBreakdown {
  distanceKm: number;
  includedKm: number;
  billableKm: number;
  baseFee: number;
  distanceFee: number;
  surgeMultiplier: number;
  surgeFee: number;
  deliveryFee: number;
  serviceFee: number;
  totalFee: number;
  riderPayout: number;
  platformFee: number;
  capped: boolean;
  minApplied: boolean;
  surgeActive: boolean;
}

const TARIFFS_CACHE_KEY = "platform:vehicle_tariffs";

const DEFAULT_TARIFFS: Record<VehicleType, VehicleTariffData> = {
  bike: { vehicleType: "bike", baseFee: 15, includedKm: 3, perKmRate: 2.5, minFee: 15, maxFee: 60 },
  car: { vehicleType: "car", baseFee: 25, includedKm: 3, perKmRate: 3.5, minFee: 25, maxFee: 120 },
  van: { vehicleType: "van", baseFee: 40, includedKm: 3, perKmRate: 5.0, minFee: 40, maxFee: 200 },
  truck: { vehicleType: "truck", baseFee: 80, includedKm: 5, perKmRate: 8.0, minFee: 80, maxFee: 300 },
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Returns true if surge pricing is enabled and `at` falls inside any configured peak-hour window
 * in Africa/Accra local time.
 */
export function isSurgeActive(
  settings: Pick<PlatformSettingsData, "surgeEnabled" | "peakHours">,
  at: Date = new Date()
): boolean {
  if (!settings.surgeEnabled) return false;
  const raw = (settings.peakHours || "").trim();
  if (!raw) return false;

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Accra",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(at);
  const hh = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const mm = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const nowMinutes = (hh === 24 ? 0 : hh) * 60 + mm;

  for (const windowStr of raw.split(",")) {
    const match = windowStr.trim().match(/^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/);
    if (!match) continue;
    const startMin = Number(match[1]) * 60 + Number(match[2]);
    const endMin = Number(match[3]) * 60 + Number(match[4]);
    if (startMin <= endMin) {
      if (nowMinutes >= startMin && nowMinutes < endMin) return true;
    } else {
      // Overnight window e.g. 22:00-02:00
      if (nowMinutes >= startMin || nowMinutes < endMin) return true;
    }
  }

  return false;
}

/**
 * Pure, deterministic fare calculation given a vehicle tariff, platform settings, distance, and timestamp.
 */
export function computeFareBreakdown(input: {
  distanceKm: number;
  tariff: VehicleTariffData;
  settings: Pick<
    PlatformSettingsData,
    "serviceFee" | "riderCommissionPercent" | "capDistanceKm" | "surgeEnabled" | "surgeMultiplier" | "peakHours"
  >;
  at?: Date;
}): FareBreakdown {
  const distanceKm = Math.max(0, round2(input.distanceKm));
  const { tariff, settings } = input;
  const includedKm = round2(tariff.includedKm);
  const billableKm = Math.max(0, round2(distanceKm - includedKm));
  const baseFee = round2(tariff.baseFee);
  const distanceFee = round2(billableKm * tariff.perKmRate);
  const preSurgeDeliveryFee = round2(baseFee + distanceFee);

  const surgeActive = isSurgeActive(settings, input.at);
  const surgeMultiplier = surgeActive ? round2(Math.max(1, settings.surgeMultiplier)) : 1.0;
  const surgedDeliveryFee = round2(preSurgeDeliveryFee * surgeMultiplier);
  const surgeFee = round2(surgedDeliveryFee - preSurgeDeliveryFee);

  let deliveryFee = surgedDeliveryFee;
  let minApplied = false;
  if (deliveryFee < tariff.minFee) {
    deliveryFee = round2(tariff.minFee);
    minApplied = true;
  }

  let capped = false;
  if (distanceKm <= settings.capDistanceKm && deliveryFee > tariff.maxFee) {
    deliveryFee = round2(tariff.maxFee);
    capped = true;
  }

  const serviceFee = round2(settings.serviceFee);
  const totalFee = round2(deliveryFee + serviceFee);
  const riderPayout = round2((deliveryFee * settings.riderCommissionPercent) / 100);
  const platformFee = round2(totalFee - riderPayout);

  return {
    distanceKm,
    includedKm,
    billableKm,
    baseFee,
    distanceFee,
    surgeMultiplier,
    surgeFee,
    deliveryFee,
    serviceFee,
    totalFee,
    riderPayout,
    platformFee,
    capped,
    minApplied,
    surgeActive,
  };
}

@Injectable()
export class PricingService {
  private readonly logger = new Logger(PricingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly settingsService: SettingsService
  ) {}

  /**
   * Returns all vehicle tariffs ordered consistently (bike, car, van, truck),
   * seeding defaults if the table is empty.
   */
  async getTariffs(): Promise<VehicleTariffData[]> {
    try {
      const cached = await this.redis.client.get(TARIFFS_CACHE_KEY);
      if (cached) {
        return JSON.parse(cached);
      }
    } catch (err) {
      this.logger.warn("Redis tariff cache read failed, falling back to DB", err);
    }

    let rows = await this.prisma.vehicleTariff.findMany();
    if (rows.length < 4) {
      for (const def of Object.values(DEFAULT_TARIFFS)) {
        await this.prisma.vehicleTariff.upsert({
          where: { vehicleType: def.vehicleType },
          update: {},
          create: def,
        });
      }
      rows = await this.prisma.vehicleTariff.findMany();
    }

    const order: VehicleType[] = ["bike", "car", "van", "truck"];
    const result: VehicleTariffData[] = order
      .map((vt) => {
        const row = rows.find((r) => r.vehicleType === vt);
        if (!row) return DEFAULT_TARIFFS[vt];
        return {
          vehicleType: row.vehicleType,
          baseFee: Number(row.baseFee),
          includedKm: Number(row.includedKm),
          perKmRate: Number(row.perKmRate),
          minFee: Number(row.minFee),
          maxFee: Number(row.maxFee),
        };
      });

    try {
      await this.redis.client.set(TARIFFS_CACHE_KEY, JSON.stringify(result), "EX", 600);
    } catch {
      // Ignore cache write errors
    }

    return result;
  }

  /**
   * Updates a single vehicle's tariff and invalidates the Redis cache.
   */
  async updateTariff(vehicleType: VehicleType, patch: UpdateTariffDto): Promise<VehicleTariffData> {
    const existing = await this.prisma.vehicleTariff.findUnique({
      where: { vehicleType },
    });
    if (!existing) {
      throw new NotFoundException(`Tariff not found for vehicle type: ${vehicleType}`);
    }

    const nextMin = patch.minFee ?? Number(existing.minFee);
    const nextMax = patch.maxFee ?? Number(existing.maxFee);
    if (nextMin > nextMax) {
      throw new BadRequestException("minFee cannot be greater than maxFee");
    }

    const updated = await this.prisma.vehicleTariff.update({
      where: { vehicleType },
      data: {
        ...(patch.baseFee !== undefined && { baseFee: patch.baseFee }),
        ...(patch.includedKm !== undefined && { includedKm: patch.includedKm }),
        ...(patch.perKmRate !== undefined && { perKmRate: patch.perKmRate }),
        ...(patch.minFee !== undefined && { minFee: patch.minFee }),
        ...(patch.maxFee !== undefined && { maxFee: patch.maxFee }),
      },
    });

    try {
      await this.redis.client.del(TARIFFS_CACHE_KEY);
    } catch {
      // Ignore cache delete errors
    }

    return {
      vehicleType: updated.vehicleType,
      baseFee: Number(updated.baseFee),
      includedKm: Number(updated.includedKm),
      perKmRate: Number(updated.perKmRate),
      minFee: Number(updated.minFee),
      maxFee: Number(updated.maxFee),
    };
  }

  /**
   * Calculates the full fare breakdown for a delivery using live vehicle tariffs and platform settings.
   */
  async calculateFare(input: {
    distanceKm: number;
    vehicleType: VehicleType;
    at?: Date;
  }): Promise<FareBreakdown> {
    const [tariffs, settings] = await Promise.all([
      this.getTariffs(),
      this.settingsService.getSettings(),
    ]);

    const tariff = tariffs.find((t) => t.vehicleType === input.vehicleType) ?? DEFAULT_TARIFFS.bike;

    return computeFareBreakdown({
      distanceKm: input.distanceKm,
      tariff,
      settings,
      at: input.at,
    });
  }
}

