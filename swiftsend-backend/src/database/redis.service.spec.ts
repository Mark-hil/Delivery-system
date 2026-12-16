import { describe, it, expect, vi } from "vitest";
import { RedisService } from "./redis.service.js";

function createConfigMock(values: Record<string, string | undefined>) {
  return {
    get: vi.fn((key: string) => values[key]),
  } as any;
}

describe("RedisService In-Memory Fallback", () => {
  it("falls back to in-memory mode when no Redis host or URL is configured", async () => {
    const svc = new RedisService(createConfigMock({}));
    svc.onModuleInit();

    expect(svc.getMode()).toBe("memory");

    await svc.setOtp("0248125567", "login", "1234", 300);
    expect(await svc.getOtp("0248125567", "login")).toBe("1234");
    expect(await svc.verifyAndDeleteOtp("0248125567", "login", "9999")).toBe(false);
    expect(await svc.verifyAndDeleteOtp("0248125567", "login", "1234")).toBe(true);
    expect(await svc.getOtp("0248125567", "login")).toBeNull();

    svc.onModuleDestroy();
  });

  it("supports geospatial rider updates and radius searches in memory mode", async () => {
    const svc = new RedisService(createConfigMock({ REDIS_ENABLED: "false" }));
    svc.onModuleInit();

    await svc.updateRiderLocation("rider-accra", 5.6037, -0.187);
    await svc.updateRiderLocation("rider-kumasi", 6.6885, -1.6244);

    const nearAccra = await svc.findNearbyRiders(5.61, -0.19, 25);
    expect(nearAccra.map((r) => r.riderId)).toEqual(["rider-accra"]);

    const cachedRaw = await svc.client.get("rider:pos:rider-accra");
    expect(cachedRaw).toContain("5.6037");

    await svc.removeRiderLocation("rider-accra");
    expect(await svc.getRiderLocation("rider-accra")).toBeNull();

    svc.onModuleDestroy();
  });
});

