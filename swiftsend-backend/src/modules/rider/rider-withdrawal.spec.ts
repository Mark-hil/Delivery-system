import { describe, it, expect, vi } from "vitest";
import { BadRequestException, ForbiddenException } from "@nestjs/common";
import crypto from "crypto";
import { RiderService } from "./rider.service.js";
import { PaymentsService } from "../payments/payments.service.js";

function createMockRiderService(overrides: {
  walletBalance?: number;
  approvalStatus?: string;
  updateManyCount?: number;
}) {
  const walletBalance = overrides.walletBalance ?? 120.0;
  const approvalStatus = overrides.approvalStatus ?? "Approved";
  const updateManyCount = overrides.updateManyCount ?? 1;

  const txMock = {
    riderProfile: {
      updateMany: vi.fn().mockResolvedValue({ count: updateManyCount }),
      findUnique: vi.fn().mockImplementation(async () => ({
        walletBalance: walletBalance - 50,
      })),
    },
    riderWithdrawal: {
      create: vi.fn().mockImplementation(async ({ data }: any) => ({
        id: "wdr-1",
        ...data,
        createdAt: new Date("2026-12-07T12:00:00Z"),
      })),
    },
  };

  const prismaMock: any = {
    riderProfile: {
      findUnique: vi.fn().mockResolvedValue({
        id: "rider-profile-1",
        userId: "user-rider-1",
        approvalStatus,
        walletBalance,
        user: {
          id: "user-rider-1",
          fullName: "Kwame Mensah",
          phone: "0204451198",
          status: "Active",
        },
      }),
    },
    $transaction: vi.fn().mockImplementation(async (cb: any) => cb(txMock)),
  };

  const settingsMock: any = {
    getSettings: vi.fn().mockResolvedValue({
      minWithdrawalAmount: 20.0,
      withdrawalFee: 1.0,
      riderCommissionPercent: 80,
      coverageRadiusKm: 25,
    }),
  };

  const service = new RiderService(
    prismaMock,
    { client: {} } as any,
    {} as any,
    settingsMock
  );

  return { service, prismaMock, txMock };
}

describe("Rider Withdrawal & Payout System", () => {
  it("rejects withdrawals below the GH₵ 20.00 minimum", async () => {
    const { service } = createMockRiderService({ walletBalance: 100 });

    await expect(
      service.requestWithdrawal("user-rider-1", {
        amount: 15,
        method: "mobile_money",
        providerCode: "MTN",
        providerName: "MTN Mobile Money",
        accountNumber: "0204451198",
        accountName: "Kwame Mensah",
      })
    ).rejects.toThrow(BadRequestException);
  });

  it("blocks withdrawals for unapproved riders", async () => {
    const { service } = createMockRiderService({
      walletBalance: 100,
      approvalStatus: "Pending",
    });

    await expect(
      service.requestWithdrawal("user-rider-1", {
        amount: 40,
        method: "mobile_money",
        providerCode: "MTN",
        providerName: "MTN Mobile Money",
        accountNumber: "0204451198",
        accountName: "Kwame Mensah",
      })
    ).rejects.toThrow(ForbiddenException);
  });

  it("prevents overdraft or concurrent double-spend when conditional updateMany returns count 0", async () => {
    const { service } = createMockRiderService({
      walletBalance: 30,
      updateManyCount: 0,
    });

    await expect(
      service.requestWithdrawal("user-rider-1", {
        amount: 50,
        method: "mobile_money",
        providerCode: "MTN",
        providerName: "MTN Mobile Money",
        accountNumber: "0204451198",
        accountName: "Kwame Mensah",
      })
    ).rejects.toThrow(BadRequestException);
  });

  it("normalizes +233 Ghana MoMo numbers, deducts gross amount, and records GH₵ 1.00 fee + netAmount", async () => {
    const { service, txMock } = createMockRiderService({ walletBalance: 120 });

    const res = await service.requestWithdrawal("user-rider-1", {
      amount: 50,
      method: "mobile_money",
      providerCode: "MTN",
      providerName: "MTN Mobile Money",
      accountNumber: "+233 20 445 1198",
      accountName: "Kwame Mensah",
    });

    expect(txMock.riderProfile.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "rider-profile-1", walletBalance: { gte: 50 } },
        data: expect.objectContaining({
          walletBalance: { decrement: 50 },
          payoutAccountNumber: "0204451198",
        }),
      })
    );
    expect(res.amount).toBe(50);
    expect(res.fee).toBe(1);
    expect(res.netAmount).toBe(49);
    expect(res.accountNumber).toBe("0204451198");
    expect(res.status).toBe("Pending");
    expect(res.availableBalance).toBe(70);
  });

  it("settles Approved payout via Paystack Transfer and dispatches Arkesel SMS confirmation", async () => {
    const prismaMock: any = {
      riderWithdrawal: {
        findUnique: vi.fn().mockResolvedValue({
          id: "wdr-1",
          reference: "WDR-1001",
          riderId: "rider-1",
          amount: 50,
          fee: 1,
          netAmount: 49,
          method: "mobile_money",
          providerCode: "MTN",
          providerName: "MTN Mobile Money",
          accountNumber: "0204451198",
          accountName: "Kwame Mensah",
          status: "Pending",
          rider: { user: { phone: "0204451198", fullName: "Kwame Mensah" } },
        }),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        update: vi.fn().mockImplementation(async ({ data }: any) => ({
          id: "wdr-1",
          reference: "WDR-1001",
          amount: 50,
          fee: 1,
          netAmount: 49,
          ...data,
        })),
      },
    };

    const configMock: any = {
      get: vi.fn((key: string) => {
        if (key === "PAYSTACK_MOCK") return "true";
        if (key === "PAYSTACK_WEBHOOK_SECRET") return "whsec_test";
        return "";
      }),
    };

    const smsMock: any = {
      sendRiderPayoutAlert: vi.fn().mockResolvedValue(true),
    };

    const payments = new PaymentsService(prismaMock, configMock, smsMock);
    const settled = await payments.disburseRiderWithdrawal("wdr-1", "admin-user-1");

    expect(settled.status).toBe("Paid");
    expect(settled.netAmount).toBe(49);
    expect(settled.transferCode).toBe("TRF_mock_WDR-1001");
    expect(smsMock.sendRiderPayoutAlert).toHaveBeenCalledWith(
      "0204451198",
      49,
      "MTN Mobile Money",
      "0204451198",
      "WDR-1001"
    );
  });

  it("refunds full gross amount (including GH₵ 1.00 fee) on Admin rejection and failed transfer webhook", async () => {
    const txMock = {
      riderWithdrawal: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      riderProfile: {
        update: vi.fn().mockResolvedValue({ id: "rider-1", walletBalance: 120 }),
      },
    };

    const prismaMock: any = {
      riderWithdrawal: {
        findUnique: vi.fn().mockResolvedValue({
          id: "wdr-2",
          reference: "WDR-1002",
          riderId: "rider-1",
          amount: 50,
          fee: 1,
          netAmount: 49,
          status: "Pending",
          rider: { user: { phone: "0204451198" } },
        }),
      },
      paymentWebhookEvent: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: "evt-1" }),
      },
      $transaction: vi.fn().mockImplementation(async (cb: any) => cb(txMock)),
    };

    const secret = "whsec_test_secret";
    const configMock: any = {
      get: vi.fn((key: string) => {
        if (key === "PAYSTACK_MOCK") return "true";
        if (key === "PAYSTACK_WEBHOOK_SECRET") return secret;
        return "";
      }),
    };

    const smsMock: any = {
      sendRiderPayoutRejectedAlert: vi.fn().mockResolvedValue(true),
    };

    const payments = new PaymentsService(prismaMock, configMock, smsMock);

    // 1. Admin rejection refunds full GH₵ 50.00 (not 49.00)
    const rejected = await payments.rejectRiderWithdrawal(
      "wdr-2",
      "admin-user-1",
      "Invalid MoMo account holder"
    );
    expect(rejected.status).toBe("Rejected");
    expect(rejected.refundedAmount).toBe(50);
    expect(txMock.riderProfile.update).toHaveBeenCalledWith({
      where: { id: "rider-1" },
      data: { walletBalance: { increment: 50 } },
    });

    // 2. Paystack transfer.failed webhook also refunds full GH₵ 50.00
    txMock.riderProfile.update.mockClear();
    const webhookBody = JSON.stringify({
      event: "transfer.failed",
      data: { reference: "WDR-1002", reason: "Recipient wallet inactive" },
    });
    const signature = crypto
      .createHmac("sha512", secret)
      .update(webhookBody)
      .digest("hex");

    await payments.processWebhook(signature, webhookBody);
    expect(txMock.riderProfile.update).toHaveBeenCalledWith({
      where: { id: "rider-1" },
      data: { walletBalance: { increment: 50 } },
    });
  });
});

