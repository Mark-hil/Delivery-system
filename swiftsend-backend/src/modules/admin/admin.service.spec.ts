import { BadRequestException } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import { AdminService } from "./admin.service.js";

describe("AdminService user and rider actions", () => {
  it("normalizes and persists edited user contact details", async () => {
    const updatedUser = {
      id: "user-1",
      email: "customer@example.com",
      phone: "+233241234567",
      fullName: "Ama Owusu",
      status: "Active",
    };
    const prisma = {
      user: {
        findFirst: vi.fn().mockResolvedValue(null),
        update: vi.fn().mockResolvedValue(updatedUser),
      },
    };
    const service = new AdminService(prisma as never, {} as never);

    await expect(
      service.updateUser("user-1", {
        fullName: " Ama Owusu ",
        email: " CUSTOMER@EXAMPLE.COM ",
        phone: " +233241234567 ",
      })
    ).resolves.toMatchObject(updatedUser);
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: {
        fullName: "Ama Owusu",
        email: "customer@example.com",
        phone: "+233241234567",
      },
    });
  });

  describe("AdminService delivery cancellation", () => {
    it("cancels a non-final delivery and broadcasts the status change", async () => {
      const dispatchGateway = { broadcastStatusChange: vi.fn() };
      const prisma = {
        delivery: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      };
      const service = new AdminService(prisma as never, dispatchGateway as never);

      await expect(service.cancelDelivery("delivery-1")).resolves.toEqual({
        success: true,
        message: "Delivery cancelled by admin",
      });
      expect(prisma.delivery.updateMany).toHaveBeenCalledWith({
        where: { id: "delivery-1", status: { notIn: ["delivered", "cancelled"] } },
        data: { status: "cancelled" },
      });
      expect(dispatchGateway.broadcastStatusChange).toHaveBeenCalledWith("delivery-1", "cancelled", {
        reason: "Cancelled by Admin",
      });
    });

    it("refuses to cancel a final delivery", async () => {
      const dispatchGateway = { broadcastStatusChange: vi.fn() };
      const prisma = {
        delivery: {
          updateMany: vi.fn().mockResolvedValue({ count: 0 }),
          findUnique: vi.fn().mockResolvedValue({ id: "delivery-1" }),
        },
      };
      const service = new AdminService(prisma as never, dispatchGateway as never);

      await expect(service.cancelDelivery("delivery-1")).rejects.toThrow(BadRequestException);
      expect(dispatchGateway.broadcastStatusChange).not.toHaveBeenCalled();
    });
  });

  it("prevents permanent deletion of accounts with delivery or financial history", async () => {
    const prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue({
          customerProfile: {
            _count: { deliveries: 2, walletTxns: 0, payments: 2 },
          },
          riderProfile: null,
        }),
        delete: vi.fn(),
      },
    };
    const service = new AdminService(prisma as never, {} as never);

    await expect(service.deleteUser("user-1")).rejects.toThrow(BadRequestException);
    expect(prisma.user.delete).not.toHaveBeenCalled();
  });

  it("suspends rider access and takes the rider offline atomically", async () => {
    const updatedRider = {
      id: "rider-1",
      approvalStatus: "Suspended",
      user: { fullName: "Kwame Mensah" },
    };
    const tx = {
      riderProfile: {
        findUnique: vi.fn().mockResolvedValue({ userId: "user-1" }),
        update: vi.fn().mockResolvedValue(updatedRider),
      },
      user: { update: vi.fn().mockResolvedValue({ id: "user-1" }) },
      refreshToken: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
    };
    const prisma = { $transaction: vi.fn((work: (client: typeof tx) => unknown) => work(tx)) };
    const service = new AdminService(prisma as never, {} as never);

    await service.updateRiderApproval("rider-1", { status: "Suspended" });

    expect(tx.riderProfile.update).toHaveBeenCalledWith({
      where: { id: "rider-1" },
      data: { approvalStatus: "Suspended", isOnline: false },
      include: { user: true },
    });
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { status: "Suspended" },
    });
    expect(tx.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { userId: "user-1" } });
  });

  it("returns recent SOS alerts with server-owned rider details", async () => {
    const createdAt = new Date("2026-12-27T01:00:00.000Z");
    const prisma = {
      riderSosAlert: {
        findMany: vi.fn().mockResolvedValue([
          {
            id: "sos-alert-1",
            riderId: "rider-1",
            latitude: 5.556,
            longitude: -0.1826,
            locationLabel: "Osu",
            createdAt,
            rider: {
              user: { fullName: "Ama Rider", phone: "0248125567" },
            },
          },
        ]),
      },
    };
    const service = new AdminService(prisma as never, {} as never);

    await expect(service.getRiderSosAlerts()).resolves.toEqual([
      {
        id: "sos-alert-1",
        riderId: "rider-1",
        riderName: "Ama Rider",
        riderPhone: "0248125567",
        lat: 5.556,
        lng: -0.1826,
        locationLabel: "Osu",
        createdAt: createdAt.toISOString(),
      },
    ]);
    expect(prisma.riderSosAlert.findMany).toHaveBeenCalledWith({
      take: 100,
      orderBy: { createdAt: "desc" },
      include: {
        rider: {
          include: {
            user: { select: { fullName: true, phone: true } },
          },
        },
      },
    });
  });
});
