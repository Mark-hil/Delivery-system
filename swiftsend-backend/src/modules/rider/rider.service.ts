import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
  BadRequestException,
  Optional,
} from "@nestjs/common";
import { randomInt } from "crypto";
import { PrismaService } from "../../database/prisma.service.js";
import { RedisService } from "../../database/redis.service.js";
import { DispatchGateway } from "../dispatch/dispatch.gateway.js";
import { SettingsService } from "../settings/settings.service.js";
import { NotificationsService } from "../notifications/notifications.service.js";
import { ResubmitDocumentsDto } from "./dto/resubmit-documents.dto.js";
import { RequestWithdrawalDto } from "./dto/request-withdrawal.dto.js";
import { CreateSosAlertDto } from "./dto/create-sos-alert.dto.js";

function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function allowedPickupRingKm(ageSeconds: number, maxRadiusKm: number): number {
  if (ageSeconds < 30) return Math.min(5, maxRadiusKm);
  if (ageSeconds < 90) return Math.min(15, maxRadiusKm);
  return maxRadiusKm;
}

@Injectable()
export class RiderService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly dispatchGateway: DispatchGateway,
    @Optional() private readonly settingsService?: SettingsService,
    @Optional() private readonly notificationsService?: NotificationsService
  ) {}

  private async resolveRiderCoords(rider: {
    id: string;
    lastLatitude?: number | null;
    lastLongitude?: number | null;
  }): Promise<{ lat: number; lng: number } | null> {
    try {
      const raw = await this.redis?.client?.get?.(`rider:pos:${rider.id}`);
      if (raw) {
        const parsed = JSON.parse(raw) as { lat?: number; lng?: number };
        if (typeof parsed.lat === "number" && typeof parsed.lng === "number") {
          return { lat: parsed.lat, lng: parsed.lng };
        }
      }
    } catch {
      // Fall back to database coordinates
    }
    if (typeof rider.lastLatitude === "number" && typeof rider.lastLongitude === "number") {
      return { lat: rider.lastLatitude, lng: rider.lastLongitude };
    }
    return null;
  }

  private async resolveRiderPayout(delivery: {
    totalFee: any;
    serviceFee: any;
    riderPayout?: any;
  }): Promise<number> {
    if (delivery.riderPayout != null) {
      return Math.round(Number(delivery.riderPayout) * 100) / 100;
    }
    const settings = this.settingsService ? await this.settingsService.getSettings() : null;
    const commissionPercent = settings?.riderCommissionPercent ?? 80;
    const deliveryFee = Math.max(0, Number(delivery.totalFee) - Number(delivery.serviceFee));
    return Math.round(((deliveryFee * commissionPercent) / 100) * 100) / 100;
  }

  // ---------------------------------------------------------
  // 1. ATOMIC JOB ACCEPTANCE (Race Condition Proof)
  // ---------------------------------------------------------
  async acceptJob(userId: string, deliveryId: string) {
    const rider = await this.prisma.riderProfile.findUnique({
      where: { userId },
      include: {
        documents: true,
        user: true,
      },
    });

    if (!rider) {
      throw new NotFoundException("Rider profile not found");
    }

    if (rider.approvalStatus !== "Approved") {
      throw new ForbiddenException(
        `Cannot accept jobs: Your rider account is currently ${rider.approvalStatus}.`
      );
    }

    // Document Validation Compliance Check
    const hasInvalidRequiredDoc = rider.documents.some((d) => {
      if (!d.required) return false;
      if (!d.isVerified) return true;
      if (d.expiresAt && new Date(d.expiresAt) <= new Date()) return true;
      return false;
    });

    if (hasInvalidRequiredDoc) {
      throw new ForbiddenException(
        "Cannot accept jobs: Required documents are unverified or have expired. Please complete document validation."
      );
    }

    // Verify vehicle type & pickup proximity before claiming the job
    const candidate = await this.prisma.delivery.findUnique?.({
      where: { id: deliveryId },
      select: {
        vehicleType: true,
        pickupLatitude: true,
        pickupLongitude: true,
      },
    });
    if (candidate) {
      if (
        rider.vehicleType &&
        candidate.vehicleType &&
        candidate.vehicleType !== rider.vehicleType
      ) {
        throw new ForbiddenException(
          `This delivery requires a ${candidate.vehicleType}, not a ${rider.vehicleType}.`
        );
      }
      const riderCoords = await this.resolveRiderCoords(rider);
      if (
        riderCoords &&
        typeof candidate.pickupLatitude === "number" &&
        typeof candidate.pickupLongitude === "number"
      ) {
        const settings = this.settingsService ? await this.settingsService.getSettings() : null;
        const maxRadiusKm = settings?.coverageRadiusKm ?? 25;
        const pickupDist = haversineDistanceKm(
          riderCoords.lat,
          riderCoords.lng,
          candidate.pickupLatitude,
          candidate.pickupLongitude
        );
        if (pickupDist > maxRadiusKm) {
          throw new ForbiddenException(
            `Pickup is ${pickupDist} km away, outside your ${maxRadiusKm} km service area.`
          );
        }
      }
    }

    // Atomic conditional update to prevent race conditions
    const result = await this.prisma.delivery.updateMany({
      where: {
        id: deliveryId,
        status: "searching",
      },
      data: {
        status: "accepted",
        riderId: rider.id,
        acceptedAt: new Date(),
      },
    });

    if (result.count === 0) {
      throw new ConflictException(
        "This delivery has already been accepted by another rider or is no longer available"
      );
    }

    const delivery = await this.prisma.delivery.findUnique({
      where: { id: deliveryId },
      include: {
        customer: { select: { userId: true } },
        rider: {
          include: {
            user: true,
          },
        },
      },
    });

    const formatted = this.formatDelivery(delivery);
    this.dispatchGateway.broadcastStatusChange(deliveryId, "accepted", {
      riderId: rider.id,
      riderName: rider.user.fullName,
    });

    if (this.notificationsService && (delivery as any)?.customer?.userId) {
      this.notificationsService
        .sendToUsers([(delivery as any).customer.userId], {
          title: "Rider assigned!",
          body: `${rider.user.fullName} accepted your delivery and is heading to pickup.`,
          data: { type: "delivery_accepted", deliveryId },
        })
        .catch(() => null);
    }

    return formatted;
  }

  // ---------------------------------------------------------
  // 2. CONFIRM PICKUP
  // ---------------------------------------------------------
  async confirmPickup(userId: string, deliveryId: string) {
    const rider = await this.prisma.riderProfile.findUnique({
      where: { userId },
    });

    if (!rider) {
      throw new NotFoundException("Rider profile not found");
    }

    const delivery = await this.prisma.delivery.findUnique({
      where: { id: deliveryId },
    });

    if (!delivery) {
      throw new NotFoundException("Delivery not found");
    }

    if (delivery.riderId !== rider.id) {
      throw new ForbiddenException("This delivery is not assigned to you");
    }

    if (delivery.status === "pickedUp" || delivery.status === "inTransit") {
      const existing = await this.prisma.delivery.findUnique({
        where: { id: deliveryId },
        include: { rider: { include: { user: true } } },
      });
      return this.formatDelivery(existing);
    }

    if (delivery.status !== "accepted" && delivery.status !== "arriving") {
      throw new BadRequestException(
        `Cannot confirm pickup for delivery in '${delivery.status}' state`
      );
    }

    const pickupUpdate = await this.prisma.delivery.updateMany({
      where: {
        id: deliveryId,
        riderId: rider.id,
        status: { in: ["accepted", "arriving"] },
      },
      data: {
        status: "pickedUp",
        pickedUpAt: new Date(),
      },
    });

    if (pickupUpdate.count === 0) {
      throw new ConflictException("Delivery pickup was already confirmed or state changed");
    }

    const updated = await this.prisma.delivery.findUnique({
      where: { id: deliveryId },
      include: {
        customer: { select: { userId: true } },
        rider: {
          include: {
            user: true,
          },
        },
      },
    });

    const formatted = this.formatDelivery(updated);
    this.dispatchGateway.broadcastStatusChange(deliveryId, "pickedUp", {
      riderId: rider.id,
    });

    if (this.notificationsService && (updated as any)?.customer?.userId) {
      this.notificationsService
        .sendToUsers([(updated as any).customer.userId], {
          title: "Package picked up",
          body: "Your rider has collected your package and is en route to drop-off.",
          data: { type: "delivery_picked_up", deliveryId },
        })
        .catch(() => null);
    }

    return formatted;
  }

  // ---------------------------------------------------------
  // 3. COMPLETE DELIVERY WITH OTP
  // ---------------------------------------------------------
  async completeDelivery(userId: string, deliveryId: string, otp: string) {
    const rider = await this.prisma.riderProfile.findUnique({
      where: { userId },
    });

    if (!rider) {
      throw new NotFoundException("Rider profile not found");
    }

    const delivery = await this.prisma.delivery.findUnique({
      where: { id: deliveryId },
      include: {
        customer: true,
        payment: true,
      },
    });

    if (!delivery) {
      throw new NotFoundException("Delivery not found");
    }

    if (delivery.status === "delivered") {
      throw new BadRequestException("Delivery is already completed");
    }

    if (
      delivery.status !== "inTransit" &&
      delivery.status !== "pickedUp" &&
      delivery.status !== "arriving"
    ) {
      throw new BadRequestException("Delivery is not in an active in-transit state");
    }

    if (delivery.riderId !== rider.id) {
      throw new ForbiddenException("This delivery is not assigned to you");
    }

    // Brute-force protection on delivery OTP (max 5 failed attempts per delivery)
    const attemptsKey = `delivery:otp:attempts:${deliveryId}`;
    const currentAttempts = Number((await this.redis.client.get(attemptsKey)) || 0);
    if (currentAttempts >= 5) {
      throw new ForbiddenException(
        "Maximum delivery OTP verification attempts exceeded. Please contact support."
      );
    }

    if (delivery.deliveryOtp.trim() !== otp.trim()) {
      const nextAttempts = await this.redis.client.incr(attemptsKey);
      if (nextAttempts === 1) {
        await this.redis.client.expire(attemptsKey, 3600);
      }
      throw new BadRequestException("Invalid delivery completion code");
    }

    await this.redis.client.del(attemptsKey);

    // Payout uses the snapshotted riderPayout stored on the delivery (or commission fallback for legacy rows)
    const payout = await this.resolveRiderPayout(delivery);
    const totalFeeNum = Number(delivery.totalFee);
    const newCustomerBalance = Math.max(
      0,
      Math.round((Number(delivery.customer.walletBalance) - totalFeeNum) * 100) / 100
    );

    // Execute atomic transaction for delivery completion, earnings, customer wallet deduction, and payment ledger
    await this.prisma.$transaction(async (tx) => {
      const statusResult = await tx.delivery.updateMany({
        where: {
          id: deliveryId,
          riderId: rider.id,
          status: { in: ["arriving", "pickedUp", "inTransit"] },
        },
        data: {
          status: "delivered",
          deliveredAt: new Date(),
        },
      });

      if (statusResult.count === 0) {
        throw new BadRequestException("Delivery is already completed");
      }

      await tx.riderEarning.create({
        data: {
          riderId: rider.id,
          deliveryId: delivery.id,
          amount: payout,
        },
      });

      await tx.riderProfile.update({
        where: { id: rider.id },
        data: {
          trips: { increment: 1 },
          walletBalance: { increment: payout },
        },
      });

      const alreadyPaidDirectly =
        delivery.payment && delivery.payment.status === "Paid";

      if (!alreadyPaidDirectly) {
        await tx.customerProfile.update({
          where: { id: delivery.customer.id },
          data: {
            walletBalance: { decrement: totalFeeNum },
          },
        });

        await tx.walletTxn.create({
          data: {
            customerId: delivery.customer.id,
            label: `Delivery fee (${delivery.trackingNumber})`,
            amount: -totalFeeNum,
            balance: newCustomerBalance,
          },
        });

        if (delivery.payment) {
          await tx.payment.update({
            where: { id: delivery.payment.id },
            data: {
              status: "Paid",
              paidAt: new Date(),
            },
          });
        } else {
          await tx.payment.create({
            data: {
              deliveryId: delivery.id,
              customerId: delivery.customer.id,
              amount: delivery.totalFee,
              status: "Paid",
              paymentMethod: "wallet",
              transactionRef: `TXN-${randomInt(100000, 1000000)}`,
            },
          });
        }
      }
    });

    this.dispatchGateway.broadcastDeliveryCompleted(deliveryId, {
      deliveryId,
      riderId: rider.id,
      payout,
    });

    if (this.notificationsService && delivery.customer?.userId) {
      this.notificationsService
        .sendToUsers([delivery.customer.userId], {
          title: "Delivery completed!",
          body: `Order #${delivery.trackingNumber} has been delivered successfully.`,
          data: { type: "delivery_completed", deliveryId },
        })
        .catch(() => null);
    }

    return {
      success: true,
      message: "Delivery marked as complete and earnings credited",
    };
  }

  // ---------------------------------------------------------
  // 4. RIDER EARNINGS SUMMARY & WITHDRAWALS
  // ---------------------------------------------------------
  private normalizePayoutAccount(method: "mobile_money" | "bank", rawAccount: string): string {
    const digitsOnly = rawAccount.trim().replace(/[\s\-()]/g, "");
    if (method === "mobile_money") {
      let cleaned = digitsOnly.startsWith("+") ? digitsOnly.slice(1) : digitsOnly;
      if (cleaned.startsWith("233") && cleaned.length === 12) {
        cleaned = "0" + cleaned.slice(3);
      }
      if (!/^0\d{9}$/.test(cleaned)) {
        throw new BadRequestException(
          "Enter a valid 10-digit Ghana Mobile Money number (e.g. 0241234567)"
        );
      }
      return cleaned;
    }

    const bankClean = digitsOnly.replace(/^\+/, "");
    if (!/^\d{8,20}$/.test(bankClean)) {
      throw new BadRequestException("Enter a valid bank account number (8–20 digits)");
    }
    return bankClean;
  }

  async requestWithdrawal(userId: string, dto: RequestWithdrawalDto) {
    const rider = await this.prisma.riderProfile.findUnique({
      where: { userId },
      include: { user: true },
    });

    if (!rider) {
      throw new NotFoundException("Rider profile not found");
    }

    if (rider.approvalStatus !== "Approved" || rider.user?.status === "Suspended") {
      throw new ForbiddenException(
        "Withdrawals are only available for active, approved rider accounts"
      );
    }

    const settings = this.settingsService ? await this.settingsService.getSettings() : null;
    const minWithdrawalAmount = settings?.minWithdrawalAmount ?? 20;
    const withdrawalFee = settings?.withdrawalFee ?? 1;

    const amount = Math.round(Number(dto.amount) * 100) / 100;
    if (!Number.isFinite(amount) || amount < minWithdrawalAmount) {
      throw new BadRequestException(
        `Minimum withdrawal amount is GH₵ ${minWithdrawalAmount.toFixed(2)}`
      );
    }
    if (amount <= withdrawalFee) {
      throw new BadRequestException(
        `Withdrawal amount must exceed the GH₵ ${withdrawalFee.toFixed(2)} transfer fee`
      );
    }

    const accountNumber = this.normalizePayoutAccount(dto.method, dto.accountNumber);
    const accountName = dto.accountName.trim();
    const providerCode = dto.providerCode.trim();
    const providerName = dto.providerName.trim();

    if (accountName.length < 2) {
      throw new BadRequestException("Account holder name is required");
    }

    const fee = Math.round(withdrawalFee * 100) / 100;
    const netAmount = Math.round((amount - fee) * 100) / 100;
    const reference = `WDR-${Date.now()}-${randomInt(1000, 9999)}`;

    const created = await this.prisma.$transaction(async (tx) => {
      const claim = await tx.riderProfile.updateMany({
        where: {
          id: rider.id,
          walletBalance: { gte: amount },
        },
        data: {
          walletBalance: { decrement: amount },
          payoutMethod: dto.method,
          payoutProviderCode: providerCode,
          payoutProviderName: providerName,
          payoutAccountNumber: accountNumber,
          payoutAccountName: accountName,
        },
      });

      if (claim.count === 0) {
        throw new BadRequestException(
          `Insufficient withdrawable balance (available: GH₵ ${Number(rider.walletBalance ?? 0).toFixed(2)})`
        );
      }

      const withdrawal = await tx.riderWithdrawal.create({
        data: {
          reference,
          riderId: rider.id,
          amount,
          fee,
          netAmount,
          method: dto.method,
          providerCode,
          providerName,
          accountNumber,
          accountName,
          status: "Pending",
        },
      });

      const refreshed = await tx.riderProfile.findUnique?.({
        where: { id: rider.id },
        select: { walletBalance: true },
      });

      const nextBalance =
        refreshed?.walletBalance !== undefined
          ? Number(refreshed.walletBalance)
          : Math.max(0, Math.round((Number(rider.walletBalance ?? 0) - amount) * 100) / 100);

      return { withdrawal, availableBalance: Number(nextBalance.toFixed(2)) };
    });

    return {
      id: created.withdrawal.id,
      reference: created.withdrawal.reference,
      amount: Number(created.withdrawal.amount),
      fee: Number(created.withdrawal.fee),
      netAmount: Number(created.withdrawal.netAmount),
      method: created.withdrawal.method,
      providerCode: created.withdrawal.providerCode,
      providerName: created.withdrawal.providerName,
      accountNumber: created.withdrawal.accountNumber,
      accountName: created.withdrawal.accountName,
      status: created.withdrawal.status,
      createdAt: created.withdrawal.createdAt.toISOString(),
      availableBalance: created.availableBalance,
    };
  }

  async getWithdrawals(userId: string) {
    const rider = await this.prisma.riderProfile.findUnique({
      where: { userId },
    });

    if (!rider) {
      throw new NotFoundException("Rider profile not found");
    }

    const rows = await this.prisma.riderWithdrawal.findMany({
      where: { riderId: rider.id },
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return rows.map((w) => ({
      id: w.id,
      reference: w.reference,
      amount: Number(w.amount),
      fee: Number(w.fee),
      netAmount: Number(w.netAmount),
      method: w.method,
      providerCode: w.providerCode,
      providerName: w.providerName,
      accountNumber: w.accountNumber,
      accountName: w.accountName,
      status: w.status,
      failureReason: w.failureReason,
      processedAt: w.processedAt ? w.processedAt.toISOString() : null,
      createdAt: w.createdAt.toISOString(),
    }));
  }

  private shortenStopLabel(address?: string | null): string {
    if (!address) return "";
    return address.split(",")[0].trim();
  }

  async getEarnings(userId: string) {
    const rider = await this.prisma.riderProfile.findUnique({
      where: { userId },
      include: {
        user: true,
        earnings: {
          orderBy: { createdAt: "desc" },
          take: 100,
        },
        withdrawals: {
          orderBy: { createdAt: "desc" },
          take: 50,
        },
      },
    });

    if (!rider) {
      throw new NotFoundException("Rider profile not found");
    }

    const settings = this.settingsService ? await this.settingsService.getSettings() : null;
    const minWithdrawalAmount = settings?.minWithdrawalAmount ?? 20;
    const withdrawalFee = settings?.withdrawalFee ?? 1;

    const now = new Date();
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);

    const startOfWeek = new Date(startOfToday);
    startOfWeek.setDate(startOfWeek.getDate() - 6);

    const startOfMonth = new Date(startOfToday);
    startOfMonth.setDate(startOfMonth.getDate() - 29);

    const earningsList = rider.earnings ?? [];
    const withdrawalsList = (rider as any).withdrawals ?? [];

    const sumSince = (cutoff: Date) => {
      const matching = earningsList.filter((e) => new Date(e.createdAt) >= cutoff);
      const total = matching.reduce((sum, e) => sum + Number(e.amount), 0);
      return {
        amount: Number(total.toFixed(2)),
        trips: matching.length,
      };
    };

    const daily = sumSince(startOfToday);
    const weekly = sumSince(startOfWeek);
    const monthly = sumSince(startOfMonth);

    // Lookup delivery route labels for recent earnings
    const deliveryIds = Array.from(
      new Set(earningsList.slice(0, 30).map((e) => e.deliveryId).filter(Boolean))
    );
    const deliveryMap = new Map<
      string,
      { trackingNumber: string; pickupAddress: string; dropoffAddress: string }
    >();
    if (deliveryIds.length > 0 && this.prisma.delivery?.findMany) {
      try {
        const deliveries = await this.prisma.delivery.findMany({
          where: { id: { in: deliveryIds } },
          select: {
            id: true,
            trackingNumber: true,
            pickupAddress: true,
            dropoffAddress: true,
          },
        });
        for (const d of deliveries ?? []) {
          deliveryMap.set(d.id, d);
        }
      } catch {
        // Fallback cleanly if mocked
      }
    }

    const earningHistory = earningsList.slice(0, 30).map((e) => {
      const del = deliveryMap.get(e.deliveryId);
      const fromShort = this.shortenStopLabel(del?.pickupAddress);
      const toShort = this.shortenStopLabel(del?.dropoffAddress);
      const routeSnippet =
        fromShort && toShort ? `${fromShort} → ${toShort}` : del?.trackingNumber || "Completed delivery";
      const label = del?.trackingNumber
        ? `${routeSnippet} (${del.trackingNumber})`
        : routeSnippet;

      return {
        id: e.id,
        kind: "earning" as const,
        label,
        when: new Date(e.createdAt).toISOString(),
        date: new Date(e.createdAt).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
        amount: Number(Number(e.amount).toFixed(2)),
        status: "Credited" as const,
      };
    });

    const withdrawalHistory = withdrawalsList.slice(0, 30).map((w: any) => ({
      id: w.id,
      kind: "withdrawal" as const,
      reference: w.reference,
      label: `Payout · ${w.providerName} (${w.accountNumber})`,
      when: new Date(w.createdAt).toISOString(),
      date: new Date(w.createdAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
      amount: -Number(Number(w.amount).toFixed(2)),
      grossAmount: Number(Number(w.amount).toFixed(2)),
      fee: Number(Number(w.fee).toFixed(2)),
      netAmount: Number(Number(w.netAmount).toFixed(2)),
      status: w.status as string,
      failureReason: w.failureReason ?? null,
    }));

    const history = [...earningHistory, ...withdrawalHistory]
      .sort((a, b) => new Date(b.when).getTime() - new Date(a.when).getTime())
      .slice(0, 40);

    const pendingRows = withdrawalsList.filter(
      (w: any) => w.status === "Pending" || w.status === "Processing"
    );
    const pendingWithdrawals = Number(
      pendingRows.reduce((sum: number, w: any) => sum + Number(w.amount), 0).toFixed(2)
    );

    const availableBalance = Number(Number((rider as any).walletBalance ?? 0).toFixed(2));

    const savedAccount = (rider as any).payoutAccountNumber
      ? {
          method: ((rider as any).payoutMethod || "mobile_money") as "mobile_money" | "bank",
          providerCode: (rider as any).payoutProviderCode || "MTN",
          providerName: (rider as any).payoutProviderName || "MTN Mobile Money",
          accountNumber: (rider as any).payoutAccountNumber,
          accountName: (rider as any).payoutAccountName || (rider as any).user?.fullName || "",
        }
      : {
          method: "mobile_money" as const,
          providerCode: "MTN",
          providerName: "MTN Mobile Money",
          accountNumber: (rider as any).user?.phone || "",
          accountName: (rider as any).user?.fullName || "",
        };

    return {
      availableBalance,
      pendingWithdrawals,
      pendingWithdrawalCount: pendingRows.length,
      minWithdrawalAmount,
      withdrawalFee,
      today: daily.amount,
      completedToday: daily.trips,
      pendingToday: pendingRows.length,
      totalTrips: rider.trips ?? 0,
      rating: Number(rider.rating ?? 5),
      onlineHours: 4.5,
      periods: {
        daily,
        weekly,
        monthly,
      },
      savedAccount,
      history,
    };
  }

  // ---------------------------------------------------------
  // 5. TOGGLE ONLINE STATUS
  // ---------------------------------------------------------
  async toggleOnlineStatus(userId: string, isOnline: boolean) {
    const rider = await this.prisma.riderProfile.update({
      where: { userId },
      data: { isOnline },
    });

    if (!isOnline) {
      await this.redis.removeRiderLocation(rider.id);
    }

    return {
      isOnline: rider.isOnline,
    };
  }

  /**
   * Updates the rider's live GPS or hub coordinates in PostgreSQL, Redis Geo,
   * and broadcasts to any active delivery room.
   */
  async updateLocation(userId: string, lat: number, lng: number, deliveryId?: string) {
    const rider = await this.prisma.riderProfile.findUnique({
      where: { userId },
    });

    if (!rider) {
      throw new NotFoundException("Rider profile not found");
    }

    const updated = await this.prisma.riderProfile.update({
      where: { id: rider.id },
      data: {
        lastLatitude: lat,
        lastLongitude: lng,
        lastLocationAt: new Date(),
      },
    });

    if (updated.isOnline) {
      await this.redis.updateRiderLocation(rider.id, lat, lng);
    }

    // Broadcast live position to the active delivery tracking room if assigned
    try {
      const activeDelivery = deliveryId
        ? await this.prisma.delivery.findFirst({
            where: { id: deliveryId, riderId: rider.id },
            select: { id: true },
          })
        : await this.prisma.delivery.findFirst({
            where: {
              riderId: rider.id,
              status: { in: ["accepted", "arriving", "pickedUp", "inTransit"] },
            },
            select: { id: true },
          });

      const locationEvent = {
        riderId: rider.id,
        lat,
        lng,
        timestamp: Date.now(),
      };
      if (activeDelivery && this.dispatchGateway?.server) {
        this.dispatchGateway.server
          .to(`delivery:${activeDelivery.id}`)
          .emit("rider:location_changed", locationEvent);
      }
      if (this.dispatchGateway?.server) {
        this.dispatchGateway.server
          .to("admin:monitoring")
          .emit("rider:location_changed", locationEvent);
      }
    } catch {
      // Non-fatal if socket broadcast fails
    }

    return {
      lat: updated.lastLatitude,
      lng: updated.lastLongitude,
      updatedAt: updated.lastLocationAt?.toISOString(),
    };
  }

  async createSosAlert(userId: string, dto: CreateSosAlertDto) {
    const rider = await this.prisma.riderProfile.findUnique({
      where: { userId },
      include: { user: true },
    });

    if (!rider) {
      throw new NotFoundException("Rider profile not found");
    }

    const alert = await this.prisma.riderSosAlert.create({
      data: {
        riderId: rider.id,
        latitude: dto.lat ?? null,
        longitude: dto.lng ?? null,
        locationLabel: dto.locationLabel?.trim() || null,
      },
    });

    return {
      id: alert.id,
      riderId: rider.id,
      riderName: rider.user.fullName,
      riderPhone: rider.user.phone,
      lat: alert.latitude,
      lng: alert.longitude,
      locationLabel: alert.locationLabel,
      createdAt: alert.createdAt.toISOString(),
    };
  }

  // ---------------------------------------------------------
  // 6. RESUBMIT COMPLIANCE DOCUMENTS
  // ---------------------------------------------------------
  async resubmitDocuments(userId: string, dto: ResubmitDocumentsDto) {
    const rider = await this.prisma.riderProfile.findUnique({
      where: { userId },
      include: {
        user: true,
        documents: true,
      },
    });

    if (!rider) {
      throw new NotFoundException("Rider profile not found");
    }

    const defaultNextExpiry = new Date();
    defaultNextExpiry.setDate(defaultNextExpiry.getDate() + 365);

    for (const doc of dto.documents) {
      const nextExpiresAt = doc.expiresAt
        ? new Date(doc.expiresAt)
        : doc.required
        ? defaultNextExpiry
        : null;
      // Ensure renewed required documents always receive a future expiry date so the rider isn't locked on the expiry gate
      const effectiveExpiresAt =
        doc.required && (!nextExpiresAt || nextExpiresAt <= new Date())
          ? defaultNextExpiry
          : nextExpiresAt;

      await this.prisma.riderDocument.upsert({
        where: {
          riderId_kind: {
            riderId: rider.id,
            kind: doc.kind as any,
          },
        },
        update: {
          uri: doc.uri,
          uploadedAt: new Date(),
          expiresAt: effectiveExpiresAt,
          isVerified: Boolean(doc.uri),
          verifiedAt: doc.uri ? new Date() : null,
        },
        create: {
          riderId: rider.id,
          kind: doc.kind as any,
          label: doc.label,
          required: doc.required,
          uri: doc.uri,
          uploadedAt: new Date(),
          expiresAt: effectiveExpiresAt,
          isVerified: Boolean(doc.uri),
          verifiedAt: doc.uri ? new Date() : null,
        },
      });
    }

    // Restore rider to Approved once all required compliance documents are uploaded and valid
    const refreshedDocs = await this.prisma.riderDocument.findMany({
      where: { riderId: rider.id },
    });
    const allRequiredValid = refreshedDocs
      .filter((d) => d.required)
      .every((d) => Boolean(d.uri) && d.isVerified && (!d.expiresAt || d.expiresAt > new Date()));

    const nextApprovalStatus =
      rider.user.status === "Suspended"
        ? "Suspended"
        : allRequiredValid
        ? "Approved"
        : "Pending";

    await this.prisma.riderProfile.update({
      where: { id: rider.id },
      data: { approvalStatus: nextApprovalStatus },
    });

    const updated = await this.prisma.riderProfile.findUnique({
      where: { id: rider.id },
      include: {
        user: true,
        documents: true,
      },
    });

    return {
      id: updated!.id,
      role: "rider" as const,
      fullName: updated!.user.fullName,
      phone: updated!.user.phone,
      email: updated!.user.email,
      vehicleType: updated!.vehicleType,
      plateNumber: updated!.plateNumber,
      rating: Number(updated!.rating),
      trips: updated!.trips,
      isOnline: updated!.isOnline,
      facePhotoUri: updated!.facePhotoUri,
      documents: updated!.documents.map((d) => ({
        kind: d.kind,
        label: d.label,
        required: d.required,
        uri: d.uri,
        uploadedAt: d.uploadedAt ? d.uploadedAt.toISOString() : null,
        expiresAt: d.expiresAt ? d.expiresAt.toISOString() : null,
      })),
    };
  }

  // ---------------------------------------------------------
  // 6. AVAILABLE JOBS (Real Dispatch Queue for Online Riders)
  // ---------------------------------------------------------
  async getAvailableJobs(userId: string) {
    const rider = await this.prisma.riderProfile.findUnique({
      where: { userId },
      include: { documents: true },
    });

    if (!rider) {
      throw new NotFoundException("Rider profile not found");
    }

    // Do not push incoming job popups to riders who cannot currently accept jobs
    if (rider.approvalStatus !== "Approved") {
      return [];
    }
    const hasInvalidRequiredDoc = rider.documents.some((d) => {
      if (!d.required) return false;
      if (!d.isVerified) return true;
      if (d.expiresAt && new Date(d.expiresAt) <= new Date()) return true;
      return false;
    });
    if (hasInvalidRequiredDoc) {
      return [];
    }

    // Location-aware dispatch: rider must have a known GPS or city-hub position
    const riderCoords = await this.resolveRiderCoords(rider);
    if (!riderCoords) {
      return [];
    }

    const settings = this.settingsService ? await this.settingsService.getSettings() : null;
    const maxRadiusKm = settings?.coverageRadiusKm ?? 25;

    // Auto-expire abandoned "searching" requests older than 30 minutes so old ghosts never pop up
    const maxSearchingAgeMs = 30 * 60 * 1000;
    const freshnessCutoff = new Date(Date.now() - maxSearchingAgeMs);
    await this.prisma.delivery.updateMany?.({
      where: {
        status: "searching",
        createdAt: { lt: freshnessCutoff },
      },
      data: {
        status: "cancelled",
        cancelledAt: new Date(),
      },
    });

    const available = await this.prisma.delivery.findMany({
      where: {
        status: "searching",
        vehicleType: rider.vehicleType,
        createdAt: { gte: freshnessCutoff },
      },
      include: {
        customer: {
          include: { user: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    });

    const nowMs = Date.now();
    const nearbyJobs = available
      .filter((d) => new Date(d.createdAt).getTime() >= freshnessCutoff.getTime())
      .map((d) => {
        const pickupDistanceKm = haversineDistanceKm(
          riderCoords.lat,
          riderCoords.lng,
          d.pickupLatitude,
          d.pickupLongitude
        );
        const ageSeconds = Math.max(0, (nowMs - new Date(d.createdAt).getTime()) / 1000);
        const allowedKm = allowedPickupRingKm(ageSeconds, maxRadiusKm);
        return { delivery: d, pickupDistanceKm, allowedKm };
      })
      .filter((item) => item.pickupDistanceKm <= item.allowedKm)
      .sort((a, b) => a.pickupDistanceKm - b.pickupDistanceKm)
      .slice(0, 10);

    return Promise.all(
      nearbyJobs.map(async ({ delivery: d, pickupDistanceKm }) => {
        const payout = await this.resolveRiderPayout(d);
        return {
          id: d.id,
          trackingNumber: d.trackingNumber,
          pickupAddress: d.pickupAddress,
          dropoffAddress: d.dropoffAddress,
          packageType: d.packageType,
          packageDescription: d.packageDescription,
          distanceKm: Number(d.distanceKm),
          pickupDistanceKm,
          payout,
          totalFee: Number(d.totalFee),
          customerName: d.customer?.user?.fullName ?? "Customer",
          customerPhone: d.customer?.user?.phone ?? "",
          createdAt: d.createdAt.toISOString(),
        };
      })
    );
  }

  // ---------------------------------------------------------
  // 7. CURRENT ACTIVE JOB (For Assigned Rider)
  // ---------------------------------------------------------
  async getCurrentJob(userId: string) {
    const rider = await this.prisma.riderProfile.findUnique({
      where: { userId },
    });

    if (!rider) {
      throw new NotFoundException("Rider profile not found");
    }

    const active = await this.prisma.delivery.findFirst({
      where: {
        riderId: rider.id,
        status: { in: ["accepted", "arriving", "pickedUp"] },
      },
      include: {
        customer: {
          include: { user: true },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    if (!active) return null;

    const payout = await this.resolveRiderPayout(active);

    return {
      id: active.id,
      trackingNumber: active.trackingNumber,
      pickupAddress: active.pickupAddress,
      dropoffAddress: active.dropoffAddress,
      packageType: active.packageType,
      packageDescription: active.packageDescription,
      status: active.status,
      distanceKm: Number(active.distanceKm),
      payout,
      totalFee: Number(active.totalFee),
      customerName: active.customer?.user?.fullName ?? "Customer",
      customerPhone: active.customer?.user?.phone ?? "",
      createdAt: active.createdAt.toISOString(),
    };
  }

  private formatDelivery(delivery: any) {
    return {
      id: delivery.id,
      trackingNumber: delivery.trackingNumber,
      pickupAddress: delivery.pickupAddress,
      dropoffAddress: delivery.dropoffAddress,
      packageType: delivery.packageType,
      packageDescription: delivery.packageDescription,
      weight: delivery.weight,
      instructions: delivery.instructions || "",
      deliveryType: delivery.deliveryType,
      vehicleType: delivery.vehicleType,
      distanceKm: Number(delivery.distanceKm),
      etaMinutes: delivery.etaMinutes,
      baseFee: Number(delivery.baseFee),
      distanceFee: Number(delivery.distanceFee),
      serviceFee: Number(delivery.serviceFee),
      totalFee: Number(delivery.totalFee),
      status: delivery.status,
      riderId: delivery.riderId || undefined,
      riderName: delivery.rider?.user?.fullName || undefined,
      createdAt: delivery.createdAt.toISOString(),
      // Security: Never expose deliveryOtp to riders
    };
  }
}
