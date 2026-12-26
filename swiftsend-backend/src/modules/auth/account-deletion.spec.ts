import { describe, it, expect, vi } from "vitest";
import { BadRequestException } from "@nestjs/common";
import { AuthService } from "./auth.service.js";
import { NotificationsService } from "../notifications/notifications.service.js";

function createAuthService(prismaOverrides: any = {}) {
  const prismaMock: any = {
    user: {
      findUnique: vi.fn(),
      delete: vi.fn().mockResolvedValue({}),
      update: vi.fn().mockResolvedValue({}),
    },
    delivery: {
      findFirst: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0),
    },
    payment: { count: vi.fn().mockResolvedValue(0) },
    walletTxn: { count: vi.fn().mockResolvedValue(0) },
    riderEarning: { count: vi.fn().mockResolvedValue(0) },
    riderWithdrawal: {
      findFirst: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0),
    },
    refreshToken: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
    deviceToken: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
    riderDocument: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
    riderProfile: { update: vi.fn().mockResolvedValue({}) },
    customerProfile: { update: vi.fn().mockResolvedValue({}) },
    $transaction: vi.fn().mockImplementation(async (cb: any) => cb(prismaMock)),
    ...prismaOverrides,
  };

  const redisMock: any = {
    removeRiderLocation: vi.fn().mockResolvedValue(undefined),
  };

  const configMock: any = {
    get: vi.fn((key: string) => {
      if (key === "JWT_ACCESS_SECRET") return "test-access-secret-32-chars-minimum-ok";
      if (key === "JWT_REFRESH_SECRET") return "test-refresh-secret-32-chars-minimum-ok";
      return undefined;
    }),
  };

  const service = new AuthService(
    prismaMock,
    redisMock,
    {} as any,
    configMock,
    {} as any
  );

  return { service, prismaMock, redisMock };
}

describe("Account Deletion & Mobile Push Notifications", () => {
  it("blocks deletion when customer has an active delivery", async () => {
    const { service, prismaMock } = createAuthService();
    prismaMock.user.findUnique.mockResolvedValue({
      id: "u1",
      role: "customer",
      customerProfile: { id: "c1" },
      riderProfile: null,
    });
    prismaMock.delivery.findFirst.mockResolvedValue({ id: "del-active" });

    await expect(service.deleteAccount("u1")).rejects.toThrow(BadRequestException);
  });

  it("blocks rider deletion when a payout withdrawal is pending", async () => {
    const { service, prismaMock } = createAuthService();
    prismaMock.user.findUnique.mockResolvedValue({
      id: "u2",
      role: "rider",
      customerProfile: null,
      riderProfile: { id: "r1" },
    });
    prismaMock.riderWithdrawal.findFirst.mockResolvedValue({ id: "wdr-pending" });

    await expect(service.deleteAccount("u2")).rejects.toThrow(BadRequestException);
  });

  it("permanently deletes accounts with zero historical deliveries or payments", async () => {
    const { service, prismaMock } = createAuthService();
    prismaMock.user.findUnique.mockResolvedValue({
      id: "u3",
      role: "customer",
      customerProfile: { id: "c3" },
      riderProfile: null,
    });

    const res = await service.deleteAccount("u3");
    expect(res.deleted).toBe(true);
    expect(prismaMock.user.delete).toHaveBeenCalledWith({ where: { id: "u3" } });
  });

  it("anonymizes PII and revokes tokens/docs when account has historical orders", async () => {
    const { service, prismaMock, redisMock } = createAuthService();
    prismaMock.user.findUnique.mockResolvedValue({
      id: "u4",
      role: "rider",
      customerProfile: null,
      riderProfile: { id: "r4" },
    });
    prismaMock.delivery.count.mockResolvedValue(4);

    const res = await service.deleteAccount("u4");
    expect(res.deleted).toBe(true);
    expect(res.anonymized).toBe(true);
    expect(redisMock.removeRiderLocation).toHaveBeenCalledWith("r4");
    expect(prismaMock.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { userId: "u4" } });
    expect(prismaMock.deviceToken.deleteMany).toHaveBeenCalledWith({ where: { userId: "u4" } });
    expect(prismaMock.riderDocument.deleteMany).toHaveBeenCalledWith({ where: { riderId: "r4" } });
    expect(prismaMock.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "u4" },
        data: expect.objectContaining({
          email: "deleted_u4@deleted.swiftsend.app",
          fullName: "Deleted User",
          status: "Suspended",
        }),
      })
    );
  });

  it("registers device tokens and respects pushEnabled=false cleanly", async () => {
    const prismaMock: any = {
      deviceToken: {
        upsert: vi.fn().mockResolvedValue({ id: "dt-1", platform: "android" }),
        findMany: vi.fn().mockResolvedValue([{ id: "dt-1", token: "fcm-tok-1" }]),
      },
    };
    const settingsMock: any = {
      getSettings: vi.fn().mockResolvedValue({ pushEnabled: false }),
    };

    const svc = new NotificationsService(prismaMock, { get: vi.fn() } as any, settingsMock);
    const reg = await svc.registerDeviceToken("u1", "fcm-tok-1", "android");
    expect(reg.success).toBe(true);

    const pushRes = await svc.sendToUsers(["u1"], { title: "Hi", body: "Test" });
    expect(pushRes.sent).toBe(0);
  });
});

