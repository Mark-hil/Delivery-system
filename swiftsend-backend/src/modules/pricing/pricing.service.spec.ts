import { describe, it, expect, vi } from "vitest";
import { BadRequestException } from "@nestjs/common";
import { computeFareBreakdown, isSurgeActive, PricingService, VehicleTariffData } from "./pricing.service.js";

const DEFAULT_TARIFFS: Record<"bike" | "car" | "van" | "truck", VehicleTariffData> = {
  bike: { vehicleType: "bike", baseFee: 15, includedKm: 3, perKmRate: 2.5, minFee: 15, maxFee: 60 },
  car: { vehicleType: "car", baseFee: 25, includedKm: 3, perKmRate: 3.5, minFee: 25, maxFee: 120 },
  van: { vehicleType: "van", baseFee: 40, includedKm: 3, perKmRate: 5.0, minFee: 40, maxFee: 200 },
  truck: { vehicleType: "truck", baseFee: 80, includedKm: 5, perKmRate: 8.0, minFee: 80, maxFee: 300 },
};

const BASE_SETTINGS = {
  serviceFee: 2.0,
  riderCommissionPercent: 80,
  capDistanceKm: 50,
  surgeEnabled: false,
  surgeMultiplier: 1.5,
  peakHours: "07:00-09:00,17:00-19:00",
};

describe("Pricing Engine", () => {
  it("calculates standard intra-city bike trip (6.2 km) accurately", () => {
    const res = computeFareBreakdown({
      distanceKm: 6.2,
      tariff: DEFAULT_TARIFFS.bike,
      settings: BASE_SETTINGS,
    });

    expect(res.includedKm).toBe(3);
    expect(res.billableKm).toBe(3.2);
    expect(res.baseFee).toBe(15);
    expect(res.distanceFee).toBe(8);
    expect(res.deliveryFee).toBe(23);
    expect(res.serviceFee).toBe(2);
    expect(res.totalFee).toBe(25);
    expect(res.riderPayout).toBe(18.4);
    expect(res.platformFee).toBe(6.6);
    expect(res.capped).toBe(false);
    expect(res.surgeActive).toBe(false);
  });

  it("charges only base + service fee when distance is within includedKm (2 km)", () => {
    const res = computeFareBreakdown({
      distanceKm: 2,
      tariff: DEFAULT_TARIFFS.bike,
      settings: BASE_SETTINGS,
    });

    expect(res.billableKm).toBe(0);
    expect(res.distanceFee).toBe(0);
    expect(res.deliveryFee).toBe(15);
    expect(res.totalFee).toBe(17);
    expect(res.riderPayout).toBe(12);
    expect(res.platformFee).toBe(5);
  });

  it("applies vehicle maxFee cap for intra-city trips <= capDistanceKm (30 km bike)", () => {
    const res = computeFareBreakdown({
      distanceKm: 30,
      tariff: DEFAULT_TARIFFS.bike,
      settings: BASE_SETTINGS,
    });

    // 15 + 27 * 2.5 = 82.50 -> capped at 60.00
    expect(res.capped).toBe(true);
    expect(res.deliveryFee).toBe(60);
    expect(res.totalFee).toBe(62);
    expect(res.riderPayout).toBe(48);
    expect(res.platformFee).toBe(14);
  });

  it("does NOT cap long intercity trips beyond capDistanceKm (244 km car)", () => {
    const res = computeFareBreakdown({
      distanceKm: 244,
      tariff: DEFAULT_TARIFFS.car,
      settings: BASE_SETTINGS,
    });

    // 25 + 241 * 3.5 = 868.50
    expect(res.capped).toBe(false);
    expect(res.deliveryFee).toBe(868.5);
    expect(res.totalFee).toBe(870.5);
    expect(res.riderPayout).toBe(694.8);
    expect(res.platformFee).toBe(175.7);
  });

  it("applies minFee floor when baseFee + distanceFee is below minFee", () => {
    const res = computeFareBreakdown({
      distanceKm: 1,
      tariff: { ...DEFAULT_TARIFFS.bike, baseFee: 10, minFee: 15 },
      settings: BASE_SETTINGS,
    });

    expect(res.minApplied).toBe(true);
    expect(res.deliveryFee).toBe(15);
    expect(res.totalFee).toBe(17);
  });

  it("applies surge multiplier during peak hours when surgeEnabled is true", () => {
    const peakMorning = new Date("2026-12-07T08:00:00Z"); // 08:00 Africa/Accra
    const offPeakNoon = new Date("2026-12-07T12:00:00Z"); // 12:00 Africa/Accra
    const surgeSettings = { ...BASE_SETTINGS, surgeEnabled: true };

    expect(isSurgeActive(surgeSettings, peakMorning)).toBe(true);
    expect(isSurgeActive(surgeSettings, offPeakNoon)).toBe(false);

    const duringPeak = computeFareBreakdown({
      distanceKm: 6.2,
      tariff: DEFAULT_TARIFFS.bike,
      settings: surgeSettings,
      at: peakMorning,
    });
    expect(duringPeak.surgeActive).toBe(true);
    expect(duringPeak.surgeMultiplier).toBe(1.5);
    expect(duringPeak.surgeFee).toBe(11.5);
    expect(duringPeak.deliveryFee).toBe(34.5);
    expect(duringPeak.totalFee).toBe(36.5);
    expect(duringPeak.riderPayout).toBe(27.6);
    expect(duringPeak.platformFee).toBe(8.9);

    const outsidePeak = computeFareBreakdown({
      distanceKm: 6.2,
      tariff: DEFAULT_TARIFFS.bike,
      settings: surgeSettings,
      at: offPeakNoon,
    });
    expect(outsidePeak.surgeActive).toBe(false);
    expect(outsidePeak.totalFee).toBe(25);
  });

  it("ensures riderPayout + platformFee always equals totalFee", () => {
    const res = computeFareBreakdown({
      distanceKm: 7.77,
      tariff: DEFAULT_TARIFFS.van,
      settings: { ...BASE_SETTINGS, riderCommissionPercent: 75, surgeEnabled: true, peakHours: "00:00-23:59" },
      at: new Date("2026-12-07T10:00:00Z"),
    });

    expect(Math.round((res.riderPayout + res.platformFee) * 100) / 100).toBe(res.totalFee);
  });

  it("rejects tariff update when minFee > maxFee", async () => {
    const prismaMock: any = {
      vehicleTariff: {
        findUnique: vi.fn().mockResolvedValue(DEFAULT_TARIFFS.bike),
      },
    };
    const redisMock: any = { client: { get: vi.fn(), set: vi.fn(), del: vi.fn() } };
    const settingsMock: any = { getSettings: vi.fn() };
    const svc = new PricingService(prismaMock, redisMock, settingsMock);

    await expect(svc.updateTariff("bike", { minFee: 100, maxFee: 50 })).rejects.toThrow(
      BadRequestException
    );
  });
});

