import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Optional,
} from "@nestjs/common";
import * as bcrypt from "bcrypt";
import { PrismaService } from "../../database/prisma.service.js";
import { DispatchGateway } from "../dispatch/dispatch.gateway.js";
import { PaymentsService } from "../payments/payments.service.js";
import { CreateUserDto } from "./dto/create-user.dto.js";
import { UpdateUserStatusDto } from "./dto/update-user-status.dto.js";
import { UpdateUserDto } from "./dto/update-user.dto.js";
import { UpdateRiderApprovalDto } from "./dto/update-rider-approval.dto.js";
import { UpdateRiderDto } from "./dto/update-rider.dto.js";
import { UpdateDeliveryDto } from "./dto/update-delivery.dto.js";
import { UpdatePaymentDto } from "./dto/update-payment.dto.js";
import { InviteTeamDto } from "./dto/invite-team.dto.js";

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  phone: true,
  fullName: true,
  role: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dispatchGateway: DispatchGateway,
    @Optional() private readonly paymentsService?: PaymentsService
  ) {}

  // =========================================================
  // 1. OVERVIEW & ANALYTICS
  // =========================================================

  async getOverview() {
    const [
      totalRevenueResult,
      activeDeliveriesCount,
      totalDeliveriesCount,
      totalRidersCount,
      onlineRidersCount,
      totalCustomersCount,
      pendingRiderApprovalsCount,
      recentDeliveries,
    ] = await Promise.all([
      this.prisma.payment.aggregate({
        where: { status: "Paid" },
        _sum: { amount: true },
      }),
      this.prisma.delivery.count({
        where: {
          status: {
            in: ["searching", "accepted", "arriving", "pickedUp", "inTransit"],
          },
        },
      }),
      this.prisma.delivery.count(),
      this.prisma.riderProfile.count(),
      this.prisma.riderProfile.count({ where: { isOnline: true } }),
      this.prisma.customerProfile.count(),
      this.prisma.riderProfile.count({ where: { approvalStatus: "Pending" } }),
      this.prisma.delivery.findMany({
        take: 10,
        orderBy: { createdAt: "desc" },
        include: {
          customer: { include: { user: true } },
          rider: { include: { user: true } },
          payment: true,
        },
      }),
    ]);

    const totalRevenue = Number(totalRevenueResult._sum.amount || 0);

    return {
      kpis: {
        totalRevenue,
        activeDeliveries: activeDeliveriesCount,
        totalDeliveries: totalDeliveriesCount,
        totalRiders: totalRidersCount,
        onlineRiders: onlineRidersCount,
        totalCustomers: totalCustomersCount,
        pendingApprovals: pendingRiderApprovalsCount,
      },
      recentActivity: recentDeliveries.map((d) => ({
        id: d.id,
        trackingNumber: d.trackingNumber,
        customerName: d.customer.user.fullName,
        riderName: d.rider?.user.fullName || "Unassigned",
        route: `${d.pickupAddress.split(",")[0]} → ${d.dropoffAddress.split(",")[0]}`,
        status: d.status,
        amount: Number(d.totalFee),
        paymentStatus: d.payment?.status || "Pending",
        createdAt: d.createdAt.toISOString(),
      })),
    };
  }

  async updateRider(id: string, dto: UpdateRiderDto) {
    const current = await this.prisma.riderProfile.findUnique({
      where: { id },
      include: { user: true },
    });
    if (!current) throw new NotFoundException("Rider not found");

    const email = dto.email?.trim().toLowerCase();
    const phone = dto.phone?.trim();
    const fullName = dto.fullName?.trim();
    const plateNumber = dto.plateNumber?.trim();
    const userDuplicate = await this.prisma.user.findFirst({
      where: {
        id: { not: current.userId },
        OR: [
          ...(email ? [{ email }] : []),
          ...(phone ? [{ phone }] : []),
        ],
      },
      select: { id: true },
    });
    if (userDuplicate) {
      throw new ConflictException("Another user already uses this email or phone number");
    }
    if (
      plateNumber &&
      plateNumber !== current.plateNumber &&
      (await this.prisma.riderProfile.findUnique({ where: { plateNumber }, select: { id: true } }))
    ) {
      throw new ConflictException("Another rider already uses this plate number");
    }

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: current.userId },
        data: {
          ...(email ? { email } : {}),
          ...(phone ? { phone } : {}),
          ...(fullName ? { fullName } : {}),
        },
      });
      const rider = await tx.riderProfile.update({
        where: { id },
        data: {
          ...(plateNumber ? { plateNumber } : {}),
          ...(dto.vehicleType ? { vehicleType: dto.vehicleType } : {}),
        },
      });
      return {
        id: rider.id,
        userId: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        vehicleType: rider.vehicleType,
        plateNumber: rider.plateNumber,
        approvalStatus: rider.approvalStatus,
      };
    });
  }

  async getReports() {
    // 1. Deliveries by status
    const statusCounts = await this.prisma.delivery.groupBy({
      by: ["status"],
      _count: { id: true },
    });

    // 2. Deliveries by vehicle type
    const vehicleCounts = await this.prisma.delivery.groupBy({
      by: ["vehicleType"],
      _count: { id: true },
    });

    // 3. Top 5 riders
    const topRiders = await this.prisma.riderProfile.findMany({
      take: 5,
      orderBy: [{ rating: "desc" }, { trips: "desc" }],
      include: {
        user: true,
      },
    });

    // 4. Payments summary
    const paymentsSummary = await this.prisma.payment.groupBy({
      by: ["status"],
      _sum: { amount: true },
      _count: { id: true },
    });

    return {
      deliveriesByStatus: statusCounts.map((s) => ({
        status: s.status,
        count: s._count.id,
      })),
      deliveriesByVehicle: vehicleCounts.map((v) => ({
        vehicleType: v.vehicleType,
        count: v._count.id,
      })),
      topRiders: topRiders.map((r) => ({
        id: r.id,
        name: r.user.fullName,
        email: r.user.email,
        phone: r.user.phone,
        vehicleType: r.vehicleType,
        plateNumber: r.plateNumber,
        rating: Number(r.rating),
        trips: r.trips,
        approvalStatus: r.approvalStatus,
      })),
      paymentsSummary: paymentsSummary.map((p) => ({
        status: p.status,
        count: p._count.id,
        totalAmount: Number(p._sum.amount || 0),
      })),
    };
  }

  // =========================================================
  // 2. USERS MANAGEMENT
  // =========================================================

  async getUsers(role?: string, search?: string) {
    const where: any = {};
    if (role) {
      where.role = role;
    }
    if (search) {
      const term = search.trim();
      where.OR = [
        { fullName: { contains: term, mode: "insensitive" } },
        { email: { contains: term, mode: "insensitive" } },
        { phone: { contains: term } },
      ];
    }

    const users = await this.prisma.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        customerProfile: {
          include: { _count: { select: { deliveries: true } } },
        },
        riderProfile: {
          include: { documents: true },
        },
        adminProfile: true,
      },
    });

    return users.map((u) => ({
      id: u.id,
      email: u.email,
      phone: u.phone,
      fullName: u.fullName,
      role: u.role,
      status: u.status,
      createdAt: u.createdAt.toISOString(),
      details: u.riderProfile
        ? {
            riderId: u.riderProfile.id,
            vehicleType: u.riderProfile.vehicleType,
            plateNumber: u.riderProfile.plateNumber,
            approvalStatus: u.riderProfile.approvalStatus,
            rating: Number(u.riderProfile.rating),
            trips: u.riderProfile.trips,
            isOnline: u.riderProfile.isOnline,
          }
        : u.customerProfile
          ? {
              customerId: u.customerProfile.id,
              walletBalance: Number(u.customerProfile.walletBalance),
              trips: u.customerProfile._count.deliveries,
            }
          : null,
    }));
  }

  async createUser(dto: CreateUserDto) {
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: dto.email.toLowerCase().trim() }, { phone: dto.phone.trim() }],
      },
    });

    if (existing) {
      throw new ConflictException("User with this email or phone already exists");
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const user = await this.prisma.user.create({
      data: {
        email: dto.email.toLowerCase().trim(),
        phone: dto.phone.trim(),
        passwordHash,
        fullName: dto.fullName.trim(),
        role: dto.role,
        status: "Active",
      },
    });

    if (dto.role === "customer") {
      await this.prisma.customerProfile.create({
        data: {
          userId: user.id,
          avatarInitials: getInitials(user.fullName),
          walletBalance: 0,
        },
      });
    } else if (dto.role === "rider") {
      await this.prisma.riderProfile.create({
        data: {
          userId: user.id,
          vehicleType: dto.vehicleType || "bike",
          plateNumber: dto.plateNumber || `RIDER-${Math.floor(1000 + Math.random() * 9000)}`,
          approvalStatus: "Approved",
          isOnline: false,
        },
      });
    } else if (dto.role === "admin") {
      await this.prisma.adminProfile.create({
        data: {
          userId: user.id,
        },
      });
    }

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      status: user.status,
    };
  }

  async getUserById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        customerProfile: {
          include: {
            deliveries: { take: 5, orderBy: { createdAt: "desc" } },
            walletTxns: { take: 5, orderBy: { createdAt: "desc" } },
          },
        },
        riderProfile: {
          include: {
            documents: true,
            deliveries: { take: 5, orderBy: { createdAt: "desc" } },
            earnings: { take: 5, orderBy: { createdAt: "desc" } },
          },
        },
        adminProfile: true,
      },
    });

    if (!user) {
      throw new NotFoundException("User not found");
    }

    const { passwordHash: _, ...safeUser } = user;
    return safeUser;
  }

  async updateUser(id: string, dto: UpdateUserDto, currentAdminId?: string) {
    if (currentAdminId && id === currentAdminId && dto.status === "Suspended") {
      throw new BadRequestException("Cannot suspend your own admin account");
    }

    const email = dto.email?.trim().toLowerCase();
    const phone = dto.phone?.trim();
    const fullName = dto.fullName?.trim();
    const duplicate = await this.prisma.user.findFirst({
      where: {
        id: { not: id },
        OR: [
          ...(email ? [{ email }] : []),
          ...(phone ? [{ phone }] : []),
        ],
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException("Another user already uses this email or phone number");
    }

    const user = await this.prisma.user.update({
      where: { id },
      data: {
        ...(email ? { email } : {}),
        ...(phone ? { phone } : {}),
        ...(fullName ? { fullName } : {}),
        ...(dto.status ? { status: dto.status } : {}),
      },
    });

    if (dto.status === "Suspended") {
      await this.prisma.refreshToken.deleteMany({ where: { userId: id } });
    }

    return {
      id: user.id,
      email: user.email,
      phone: user.phone,
      fullName: user.fullName,
      status: user.status,
    };
  }

  async updateUserStatus(id: string, dto: UpdateUserStatusDto, currentAdminId?: string) {
    if (currentAdminId && id === currentAdminId && dto.status === "Suspended") {
      throw new BadRequestException("Cannot suspend your own admin account");
    }

    const user = await this.prisma.user.update({
      where: { id },
      data: { status: dto.status },
    });

    if (dto.status === "Suspended") {
      await this.prisma.refreshToken.deleteMany({ where: { userId: id } });
    }

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      status: user.status,
    };
  }

  async deleteUser(id: string, currentAdminId?: string) {
    if (currentAdminId && id === currentAdminId) {
      throw new BadRequestException("Cannot delete your own admin account");
    }

    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        customerProfile: {
          include: { _count: { select: { deliveries: true, walletTxns: true, payments: true } } },
        },
        riderProfile: {
          include: { _count: { select: { deliveries: true, earnings: true, withdrawals: true } } },
        },
      },
    });
    if (!user) throw new NotFoundException("User not found");

    const customerCounts = user.customerProfile?._count;
    const riderCounts = user.riderProfile?._count;
    const hasHistory = Boolean(
      customerCounts &&
        (customerCounts.deliveries > 0 || customerCounts.walletTxns > 0 || customerCounts.payments > 0) ||
      riderCounts &&
        (riderCounts.deliveries > 0 || riderCounts.earnings > 0 || riderCounts.withdrawals > 0)
    );
    if (hasHistory) {
      throw new BadRequestException(
        "This account has delivery or financial history and cannot be permanently deleted. Suspend the account instead."
      );
    }

    await this.prisma.user.delete({ where: { id } });

    return { success: true, message: "User deleted successfully" };
  }

  // =========================================================
  // 3. RIDERS MANAGEMENT & KYC APPROVAL
  // =========================================================

  async getRiders(approvalStatus?: string) {
    const where: any = {};
    if (approvalStatus) {
      where.approvalStatus = approvalStatus;
    }

    const riders = await this.prisma.riderProfile.findMany({
      where,
      orderBy: { user: { createdAt: "desc" } },
      include: {
        user: true,
        documents: true,
      },
    });

    return riders.map((r) => ({
      id: r.id,
      userId: r.userId,
      fullName: r.user.fullName,
      email: r.user.email,
      phone: r.user.phone,
      vehicleType: r.vehicleType,
      plateNumber: r.plateNumber,
      rating: Number(r.rating),
      trips: r.trips,
      isOnline: r.isOnline,
      approvalStatus: r.approvalStatus,
      facePhotoUri: r.facePhotoUri,
      documentsCount: r.documents.length,
      hasExpiredDoc: r.documents.some(
        (d) => d.required && d.expiresAt && new Date(d.expiresAt) <= new Date()
      ),
      documents: r.documents.map((d) => ({
        id: d.id,
        kind: d.kind,
        label: d.label,
        required: d.required,
        uri: d.uri,
        expiresAt: d.expiresAt?.toISOString() || null,
        isVerified: d.isVerified,
      })),
    }));
  }

  async getRiderById(id: string) {
    const rider = await this.prisma.riderProfile.findUnique({
      where: { id },
      include: {
        user: { select: SAFE_USER_SELECT },
        documents: true,
        deliveries: {
          take: 10,
          orderBy: { createdAt: "desc" },
        },
        earnings: {
          take: 10,
          orderBy: { createdAt: "desc" },
        },
      },
    });

    if (!rider) {
      throw new NotFoundException("Rider not found");
    }

    return rider;
  }

  async getRiderSosAlerts() {
    const alerts = await this.prisma.riderSosAlert.findMany({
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

    return alerts.map((alert) => ({
      id: alert.id,
      riderId: alert.riderId,
      riderName: alert.rider.user.fullName,
      riderPhone: alert.rider.user.phone,
      lat: alert.latitude,
      lng: alert.longitude,
      locationLabel: alert.locationLabel,
      createdAt: alert.createdAt.toISOString(),
    }));
  }

  async updateRiderApproval(id: string, dto: UpdateRiderApprovalDto) {
    const rider = await this.prisma.$transaction(async (tx) => {
      const current = await tx.riderProfile.findUnique({ where: { id }, select: { userId: true } });
      if (!current) throw new NotFoundException("Rider not found");

      const updated = await tx.riderProfile.update({
        where: { id },
        data: {
          approvalStatus: dto.status,
          ...(dto.status === "Approved" ? {} : { isOnline: false }),
        },
        include: { user: true },
      });
      await tx.user.update({
        where: { id: current.userId },
        data: { status: dto.status === "Approved" ? "Active" : "Suspended" },
      });
      if (dto.status !== "Approved") {
        await tx.refreshToken.deleteMany({ where: { userId: current.userId } });
      }
      return updated;
    });

    return {
      id: rider.id,
      fullName: rider.user.fullName,
      approvalStatus: rider.approvalStatus,
    };
  }

  async verifyRiderDocuments(id: string) {
    const rider = await this.prisma.riderProfile.findUnique({
      where: { id },
      include: { documents: true },
    });

    if (!rider) {
      throw new NotFoundException("Rider not found");
    }

    const nextYear = new Date();
    nextYear.setDate(nextYear.getDate() + 365);

    // Verify all rider compliance documents and renew validity for +365 days
    await this.prisma.riderDocument.updateMany({
      where: { riderId: id },
      data: {
        isVerified: true,
        verifiedAt: new Date(),
        expiresAt: nextYear,
      },
    });

    // Auto-approve rider
    const updated = await this.prisma.riderProfile.update({
      where: { id },
      data: { approvalStatus: "Approved" },
      include: { documents: true, user: true },
    });

    return {
      success: true,
      message: "Rider documents verified and account approved",
      rider: {
        id: updated.id,
        fullName: updated.user.fullName,
        approvalStatus: updated.approvalStatus,
        documents: updated.documents,
      },
    };
  }

  // =========================================================
  // 4. DELIVERIES MANAGEMENT & OVERRIDES
  // =========================================================

  async getDeliveries(status?: string, search?: string) {
    const where: any = {};
    if (status) {
      where.status = status;
    }
    if (search) {
      where.OR = [
        { trackingNumber: { contains: search.trim(), mode: "insensitive" } },
        { pickupAddress: { contains: search.trim(), mode: "insensitive" } },
        { dropoffAddress: { contains: search.trim(), mode: "insensitive" } },
      ];
    }

    const deliveries = await this.prisma.delivery.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        customer: { include: { user: true } },
        rider: { include: { user: true } },
        payment: true,
      },
    });

    return deliveries.map((d) => ({
      id: d.id,
      trackingNumber: d.trackingNumber,
      customer: {
        id: d.customer.id,
        name: d.customer.user.fullName,
        phone: d.customer.user.phone,
      },
      rider: d.rider
        ? {
            id: d.rider.id,
            name: d.rider.user.fullName,
            phone: d.rider.user.phone,
            plateNumber: d.rider.plateNumber,
          }
        : null,
      pickupAddress: d.pickupAddress,
      dropoffAddress: d.dropoffAddress,
      packageType: d.packageType,
      vehicleType: d.vehicleType,
      distanceKm: Number(d.distanceKm),
      totalFee: Number(d.totalFee),
      status: d.status,
      paymentStatus: d.payment?.status || "Pending",
      createdAt: d.createdAt.toISOString(),
      deliveredAt: d.deliveredAt ? d.deliveredAt.toISOString() : null,
    }));
  }

  async getDeliveryById(id: string) {
    const delivery = await this.prisma.delivery.findUnique({
      where: { id },
      include: {
        customer: { include: { user: { select: SAFE_USER_SELECT } } },
        rider: { include: { user: { select: SAFE_USER_SELECT } } },
        payment: true,
      },
    });

    if (!delivery) {
      throw new NotFoundException("Delivery not found");
    }

    return delivery;
  }

  async updateDelivery(id: string, dto: UpdateDeliveryDto) {
    const delivery = await this.prisma.delivery.findUnique({
      where: { id },
    });

    if (!delivery) {
      throw new NotFoundException("Delivery not found");
    }

    const data: any = {};
    if (dto.status) data.status = dto.status;
    if (dto.riderId !== undefined) data.riderId = dto.riderId;

    const updated = await this.prisma.delivery.update({
      where: { id },
      data,
      include: {
        rider: { include: { user: { select: SAFE_USER_SELECT } } },
        customer: { include: { user: { select: SAFE_USER_SELECT } } },
      },
    });

    // Broadcast status change via WebSocket
    if (dto.status) {
      this.dispatchGateway.broadcastStatusChange(id, dto.status, {
        updatedBy: "admin",
      });
    }

    return updated;
  }

  async cancelDelivery(id: string) {
    const result = await this.prisma.delivery.updateMany({
      where: { id, status: { notIn: ["delivered", "cancelled"] } },
      data: { status: "cancelled" },
    });
    if (result.count === 0) {
      const delivery = await this.prisma.delivery.findUnique({
        where: { id },
        select: { id: true },
      });
      if (!delivery) throw new NotFoundException("Delivery not found");
      throw new BadRequestException("A completed or cancelled delivery cannot be cancelled");
    }

    this.dispatchGateway.broadcastStatusChange(id, "cancelled", {
      reason: "Cancelled by Admin",
    });

    return { success: true, message: "Delivery cancelled by admin" };
  }

  // =========================================================
  // 5. PAYMENTS MANAGEMENT
  // =========================================================

  async getPayments(status?: string) {
    const where: any = {};
    if (status) {
      where.status = status;
    }

    const [payments, withdrawals] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        orderBy: { createdAt: "desc" },
        include: {
          customer: {
            include: { user: true },
          },
          delivery: {
            include: {
              customer: { include: { user: true } },
              rider: { include: { user: true } },
            },
          },
        },
      }),
      this.prisma.riderWithdrawal?.findMany
        ? this.prisma.riderWithdrawal.findMany({
            where: status ? { status: status as any } : {},
            orderBy: { createdAt: "desc" },
            include: {
              rider: {
                include: { user: true },
              },
            },
          })
        : Promise.resolve([]),
    ]);

    const mappedPayments = payments.map((p) => ({
      id: p.id,
      purpose: p.purpose || (p.deliveryId ? "delivery_fee" : "wallet_topup"),
      deliveryId: p.deliveryId,
      trackingNumber: p.delivery?.trackingNumber || "N/A (Wallet Top-up)",
      customerName:
        p.customer?.user.fullName ||
        p.delivery?.customer.user.fullName ||
        "Customer",
      riderName: p.delivery?.rider?.user.fullName || "N/A",
      amount: Number(p.amount),
      fee: 0,
      netAmount: Number(p.amount),
      destination: null as string | null,
      paymentMethod: p.paymentMethod,
      status: p.status as string,
      transactionRef: p.transactionRef,
      failureReason: null as string | null,
      createdAt: p.createdAt.toISOString(),
    }));

    const mappedWithdrawals = (withdrawals ?? []).map((w) => ({
      id: w.id,
      withdrawalId: w.id,
      purpose: "rider_payout",
      deliveryId: null,
      trackingNumber: w.reference,
      customerName: w.rider?.user?.fullName || "Rider",
      riderName: w.rider?.user?.fullName || "Rider",
      amount: Number(w.amount),
      fee: Number(w.fee),
      netAmount: Number(w.netAmount),
      destination: `${w.providerName} · ${w.accountNumber} (${w.accountName})`,
      paymentMethod: w.providerName,
      status: w.status as string,
      transactionRef: w.reference,
      failureReason: w.failureReason,
      createdAt: w.createdAt.toISOString(),
    }));

    return [...mappedPayments, ...mappedWithdrawals].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  async approveRiderWithdrawal(withdrawalId: string, adminUserId: string) {
    if (!this.paymentsService) {
      throw new BadRequestException("Payments service is unavailable");
    }
    return this.paymentsService.disburseRiderWithdrawal(withdrawalId, adminUserId);
  }

  async rejectRiderWithdrawal(withdrawalId: string, adminUserId: string, reason?: string) {
    if (!this.paymentsService) {
      throw new BadRequestException("Payments service is unavailable");
    }
    return this.paymentsService.rejectRiderWithdrawal(withdrawalId, adminUserId, reason);
  }

  async getPaymentById(id: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id },
      include: {
        delivery: {
          include: {
            customer: { include: { user: { select: SAFE_USER_SELECT } } },
            rider: { include: { user: { select: SAFE_USER_SELECT } } },
          },
        },
      },
    });

    if (!payment) {
      throw new NotFoundException("Payment not found");
    }

    return payment;
  }

  async updatePayment(id: string, dto: UpdatePaymentDto) {
    const payment = await this.prisma.payment.update({
      where: { id },
      data: { status: dto.status },
    });

    return payment;
  }

  // =========================================================
  // 6. TEAM MANAGEMENT
  // =========================================================

  async getTeam() {
    const admins = await this.prisma.user.findMany({
      where: { role: "admin" },
      orderBy: { createdAt: "asc" },
      include: {
        adminProfile: true,
      },
    });

    return admins.map((a) => ({
      id: a.id,
      fullName: a.fullName,
      email: a.email,
      phone: a.phone,
      status: a.status,
      createdAt: a.createdAt.toISOString(),
    }));
  }

  async inviteTeamMember(dto: InviteTeamDto) {
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: dto.email.toLowerCase().trim() }, { phone: dto.phone.trim() }],
      },
    });

    if (existing) {
      throw new ConflictException("User with this email or phone already exists");
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const user = await this.prisma.user.create({
      data: {
        email: dto.email.toLowerCase().trim(),
        phone: dto.phone.trim(),
        passwordHash,
        fullName: dto.fullName.trim(),
        role: "admin",
        status: "Active",
        adminProfile: {
          create: {},
        },
      },
    });

    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      status: user.status,
    };
  }

  async removeTeamMember(id: string, currentAdminId?: string) {
    if (currentAdminId && id === currentAdminId) {
      throw new BadRequestException("Cannot remove your own admin account");
    }

    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target || target.role !== "admin") {
      throw new NotFoundException("Admin team member not found");
    }

    const count = await this.prisma.user.count({ where: { role: "admin" } });
    if (count <= 1) {
      throw new BadRequestException("Cannot remove the last remaining admin account");
    }

    await this.prisma.user.delete({ where: { id } });

    return { success: true, message: "Admin removed successfully" };
  }
}
