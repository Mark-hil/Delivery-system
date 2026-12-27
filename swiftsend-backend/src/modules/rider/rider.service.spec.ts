import { describe, it, expect, vi } from "vitest";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { RiderService } from "./rider.service.js";

function makeRider(overrides: Record<string, any> = {}) {
  return {
    id: "rider-accra",
    userId: "user-accra",
    vehicleType: "bike",
    approvalStatus: "Approved",
    lastLatitude: 5.556, // Osu, Accra
    lastLongitude: -0.1826,
    documents: [
      {
        kind: "drivingLicense",
        required: true,
        isVerified: true,
        expiresAt: new Date(Date.now() + 86400_000 * 30),
      },
    ],
    ...overrides,
  };
}

function makeDelivery(overrides: Record<string, any> = {}) {
  return {
    id: "del-1",
    trackingNumber: "SW-100001",
    pickupAddress: "12 Oxford Street, Osu, Accra",
    pickupLatitude: 5.556,
    pickupLongitude: -0.1826,
    dropoffAddress: "East Legon, Accra",
    dropoffLatitude: 5.6358,
    dropoffLongitude: -0.1614,
    packageType: "Documents",
    packageDescription: "Envelope",
    vehicleType: "bike",
    distanceKm: 9.5,
    totalFee: 30,
    serviceFee: 2,
    riderPayout: 22.4,
    status: "searching",
    createdAt: new Date(Date.now() - 120_000), // 120s old (outer ring: 25 km)
    customer: { user: { fullName: "Ama Owusu", phone: "0248125567" } },
    ...overrides,
  };
}

describe("RiderService Location-Aware Dispatch", () => {
  it("hides Kumasi pickups from an Accra rider even after 90+ seconds", async () => {
    const kumasiPickup = makeDelivery({
      id: "del-kumasi",
      pickupAddress: "Kejetia Market, Kumasi",
      pickupLatitude: 6.698,
      pickupLongitude: -1.6231,
      createdAt: new Date(Date.now() - 600_000),
    });

    const prismaMock: any = {
      riderProfile: { findUnique: vi.fn().mockResolvedValue(makeRider()) },
      delivery: { findMany: vi.fn().mockResolvedValue([kumasiPickup]) },
    };
    const svc = new RiderService(prismaMock, {} as any, {} as any, {
      getSettings: vi.fn().mockResolvedValue({ coverageRadiusKm: 25, riderCommissionPercent: 80 }),
    } as any);

    const jobs = await svc.getAvailableJobs("user-accra");
    expect(jobs).toEqual([]);
  });

  it("shows an Accra pickup whose drop-off is in Kumasi to an Accra rider", async () => {
    const accraToKumasi = makeDelivery({
      id: "del-intercity",
      pickupAddress: "Osu, Accra",
      pickupLatitude: 5.556,
      pickupLongitude: -0.1826,
      dropoffAddress: "Kejetia Market, Kumasi",
      dropoffLatitude: 6.698,
      dropoffLongitude: -1.6231,
      distanceKm: 245,
      totalFee: 800,
      riderPayout: 638.4,
    });

    const prismaMock: any = {
      riderProfile: { findUnique: vi.fn().mockResolvedValue(makeRider()) },
      delivery: { findMany: vi.fn().mockResolvedValue([accraToKumasi]) },
    };
    const svc = new RiderService(prismaMock, {} as any, {} as any, {
      getSettings: vi.fn().mockResolvedValue({ coverageRadiusKm: 25, riderCommissionPercent: 80 }),
    } as any);

    const jobs = await svc.getAvailableJobs("user-accra");
    expect(jobs).toHaveLength(1);
    expect(jobs[0].id).toBe("del-intercity");
    expect(jobs[0].pickupDistanceKm).toBe(0);
    expect(jobs[0].payout).toBe(638.4);
  });

  it("applies expanding rings (5 km -> 15 km -> 25 km) based on request age", async () => {
    // Madina (~13.7 km from Osu)
    const madinaFresh = makeDelivery({
      id: "del-fresh",
      pickupLatitude: 5.6784,
      pickupLongitude: -0.167,
      createdAt: new Date(Date.now() - 10_000), // 10s old -> 5 km ring
    });
    const madinaMid = makeDelivery({
      id: "del-mid",
      pickupLatitude: 5.6784,
      pickupLongitude: -0.167,
      createdAt: new Date(Date.now() - 45_000), // 45s old -> 15 km ring
    });
    // Tema (~22.3 km from Osu)
    const temaOld = makeDelivery({
      id: "del-tema",
      pickupLatitude: 5.6698,
      pickupLongitude: -0.0166,
      createdAt: new Date(Date.now() - 120_000), // 120s old -> 25 km ring
    });

    const prismaMock: any = {
      riderProfile: { findUnique: vi.fn().mockResolvedValue(makeRider()) },
      delivery: { findMany: vi.fn().mockResolvedValue([madinaFresh, madinaMid, temaOld]) },
    };
    const svc = new RiderService(prismaMock, {} as any, {} as any, {
      getSettings: vi.fn().mockResolvedValue({ coverageRadiusKm: 25, riderCommissionPercent: 80 }),
    } as any);

    const jobs = await svc.getAvailableJobs("user-accra");
    const ids = jobs.map((j) => j.id);
    expect(ids).not.toContain("del-fresh");
    expect(ids).toEqual(["del-mid", "del-tema"]); // Sorted closest first
  });

  it("filters by rider vehicleType and returns [] when rider has no location", async () => {
    const prismaNoLoc: any = {
      riderProfile: {
        findUnique: vi.fn().mockResolvedValue(
          makeRider({ lastLatitude: null, lastLongitude: null })
        ),
      },
      delivery: { findMany: vi.fn() },
    };
    const svcNoLoc = new RiderService(prismaNoLoc, {} as any, {} as any);
    expect(await svcNoLoc.getAvailableJobs("user-accra")).toEqual([]);
    expect(prismaNoLoc.delivery.findMany).not.toHaveBeenCalled();

    const prismaVehicle: any = {
      riderProfile: { findUnique: vi.fn().mockResolvedValue(makeRider({ vehicleType: "car" })) },
      delivery: { findMany: vi.fn().mockResolvedValue([]) },
    };
    const svcVeh = new RiderService(prismaVehicle, {} as any, {} as any);
    await svcVeh.getAvailableJobs("user-accra");
    expect(prismaVehicle.delivery.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: "searching", vehicleType: "car" }),
      })
    );
  });

  it("ignores stale searching requests older than 30 minutes", async () => {
    const staleJob = makeDelivery({
      id: "del-stale",
      createdAt: new Date(Date.now() - 45 * 60 * 1000), // 45 minutes old
    });
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const prismaMock: any = {
      riderProfile: { findUnique: vi.fn().mockResolvedValue(makeRider()) },
      delivery: {
        updateMany,
        findMany: vi.fn().mockResolvedValue([staleJob]),
      },
    };
    const svc = new RiderService(prismaMock, {} as any, {} as any);
    const jobs = await svc.getAvailableJobs("user-accra");
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(jobs).toEqual([]);
  });

  it("blocks acceptJob when pickup is outside coverageRadiusKm or vehicleType mismatches", async () => {
    const prismaFar: any = {
      riderProfile: { findUnique: vi.fn().mockResolvedValue(makeRider()) },
      delivery: {
        findUnique: vi.fn().mockResolvedValue({
          vehicleType: "bike",
          pickupLatitude: 6.698,
          pickupLongitude: -1.6231,
        }),
      },
    };
    const svcFar = new RiderService(prismaFar, {} as any, {} as any, {
      getSettings: vi.fn().mockResolvedValue({ coverageRadiusKm: 25 }),
    } as any);
    await expect(svcFar.acceptJob("user-accra", "del-kumasi")).rejects.toThrow(
      ForbiddenException
    );

    const prismaMismatch: any = {
      riderProfile: { findUnique: vi.fn().mockResolvedValue(makeRider({ vehicleType: "bike" })) },
      delivery: {
        findUnique: vi.fn().mockResolvedValue({
          vehicleType: "truck",
          pickupLatitude: 5.556,
          pickupLongitude: -0.1826,
        }),
      },
    };
    const svcMismatch = new RiderService(prismaMismatch, {} as any, {} as any);
    await expect(svcMismatch.acceptJob("user-accra", "del-truck")).rejects.toThrow(
      ForbiddenException
    );
  });

  it("records SOS alerts using the authenticated rider profile", async () => {
    const createdAt = new Date("2026-12-27T01:00:00.000Z");
    const rider = {
      id: "rider-accra",
      userId: "user-accra",
      user: { fullName: "Ama Rider", phone: "0248125567" },
    };
    const createdAlert = {
      id: "sos-alert-1",
      riderId: rider.id,
      latitude: 5.556,
      longitude: -0.1826,
      locationLabel: "Osu",
      createdAt,
    };
    const prismaMock: any = {
      riderProfile: { findUnique: vi.fn().mockResolvedValue(rider) },
      riderSosAlert: { create: vi.fn().mockResolvedValue(createdAlert) },
    };
    const svc = new RiderService(prismaMock, {} as any, {} as any);

    await expect(
      svc.createSosAlert("user-accra", {
        lat: 5.556,
        lng: -0.1826,
        locationLabel: " Osu ",
      })
    ).resolves.toEqual({
      id: "sos-alert-1",
      riderId: "rider-accra",
      riderName: "Ama Rider",
      riderPhone: "0248125567",
      lat: 5.556,
      lng: -0.1826,
      locationLabel: "Osu",
      createdAt: createdAt.toISOString(),
    });
    expect(prismaMock.riderSosAlert.create).toHaveBeenCalledWith({
      data: {
        riderId: "rider-accra",
        latitude: 5.556,
        longitude: -0.1826,
        locationLabel: "Osu",
      },
    });
  });

  it("rejects SOS creation when the authenticated user has no rider profile", async () => {
    const prismaMock: any = {
      riderProfile: { findUnique: vi.fn().mockResolvedValue(null) },
      riderSosAlert: { create: vi.fn() },
    };
    const svc = new RiderService(prismaMock, {} as any, {} as any);

    await expect(svc.createSosAlert("user-without-rider", {})).rejects.toThrow(
      NotFoundException
    );
    expect(prismaMock.riderSosAlert.create).not.toHaveBeenCalled();
  });
});

