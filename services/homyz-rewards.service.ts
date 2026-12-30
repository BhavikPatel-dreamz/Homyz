import { Prisma } from "@/generated/prisma/client";
import { BookingStatus, PaymentStatus, PointsLedgerEntryType, Role, UserStatus } from "@/generated/prisma/enums";
import { AppError } from "@/lib/api/errors";
import type { AuthUser } from "@/lib/auth/types";
import { prisma } from "@/lib/db/prisma";
import { auditService } from "@/services/audit.service";
import {
  calculateCompletedNights,
  calculateRefundClawbackPoints,
  calculateStayPoints,
  COMMERCIAL_POLICY_GAPS,
  DEFAULT_HOMYZ_REWARDS_CONFIG,
  getExpirationDate,
  getLiabilityAssessment,
  getTierRules,
  HOMYZ_REWARDS_CONFIG_KEY,
  isBookingEligibleCurrencyAndFullyPaid,
  isCreditEligible,
  isPointsExpired,
  pointsToSar,
  resolveCheckoutTimestamp,
  resolveRewardsTier,
  type HomyzRewardsConfig,
  type RewardsTierCode,
} from "@/lib/rewards/rewards-config";

const BOOKING_EARN_SOURCE = "HOMYZ_REWARDS_BOOKING_EARN";
const REFUND_CLAWBACK_SOURCE = "HOMYZ_REWARDS_REFUND_CLAWBACK";
const CHECKOUT_RESERVE_SOURCE = "HOMYZ_REWARDS_CHECKOUT_RESERVE";
const CHECKOUT_REDEEM_SOURCE = "HOMYZ_REWARDS_CHECKOUT_REDEEM";
const CHECKOUT_RELEASE_SOURCE = "HOMYZ_REWARDS_CHECKOUT_RELEASE";
const EXPIRATION_SOURCE = "HOMYZ_REWARDS_EXPIRATION";
const ADMIN_ADJUST_SOURCE = "HOMYZ_REWARDS_ADMIN_ADJUST";
const REVERSAL_SOURCE = "HOMYZ_REWARDS_REVERSAL";

function parseStoredConfig(raw: string | null | undefined): HomyzRewardsConfig {
  if (!raw) return DEFAULT_HOMYZ_REWARDS_CONFIG;
  try {
    const parsed = JSON.parse(raw) as Partial<HomyzRewardsConfig>;
    return {
      ...DEFAULT_HOMYZ_REWARDS_CONFIG,
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : DEFAULT_HOMYZ_REWARDS_CONFIG.enabled,
      redemptionEnabled: typeof parsed.redemptionEnabled === "boolean" ? parsed.redemptionEnabled : DEFAULT_HOMYZ_REWARDS_CONFIG.redemptionEnabled,
      explorerMultiplier:
        typeof parsed.explorerMultiplier === "number" && parsed.explorerMultiplier >= 0 && parsed.explorerMultiplier <= 10
          ? parsed.explorerMultiplier
          : DEFAULT_HOMYZ_REWARDS_CONFIG.explorerMultiplier,
      voyagerMultiplier:
        typeof parsed.voyagerMultiplier === "number" && parsed.voyagerMultiplier >= 0 && parsed.voyagerMultiplier <= 10
          ? parsed.voyagerMultiplier
          : DEFAULT_HOMYZ_REWARDS_CONFIG.voyagerMultiplier,
      ambassadorMultiplier:
        typeof parsed.ambassadorMultiplier === "number" && parsed.ambassadorMultiplier >= 0 && parsed.ambassadorMultiplier <= 10
          ? parsed.ambassadorMultiplier
          : DEFAULT_HOMYZ_REWARDS_CONFIG.ambassadorMultiplier,
      pointsPerSarUnit:
        typeof parsed.pointsPerSarUnit === "number" && Number.isInteger(parsed.pointsPerSarUnit) && parsed.pointsPerSarUnit >= 1
          ? parsed.pointsPerSarUnit
          : DEFAULT_HOMYZ_REWARDS_CONFIG.pointsPerSarUnit,
      creditDelayHours:
        typeof parsed.creditDelayHours === "number" && Number.isInteger(parsed.creditDelayHours) && parsed.creditDelayHours >= 0
          ? parsed.creditDelayHours
          : DEFAULT_HOMYZ_REWARDS_CONFIG.creditDelayHours,
      expirationMonths:
        typeof parsed.expirationMonths === "number" && Number.isInteger(parsed.expirationMonths) && parsed.expirationMonths >= 1
          ? parsed.expirationMonths
          : DEFAULT_HOMYZ_REWARDS_CONFIG.expirationMonths,
      cashRedemptionAllowed: false,
      tiers: DEFAULT_HOMYZ_REWARDS_CONFIG.tiers,
    };
  } catch {
    return DEFAULT_HOMYZ_REWARDS_CONFIG;
  }
}

function calendarYearBounds(now: Date = new Date()): { start: Date; end: Date } {
  const year = now.getUTCFullYear();
  return {
    start: new Date(Date.UTC(year, 0, 1, 0, 0, 0, 0)),
    end: new Date(Date.UTC(year + 1, 0, 1, 0, 0, 0, 0)),
  };
}

function isBookingPaid(booking: {
  currency: string;
  totalPrice?: number | null;
  payments: Array<{ status: PaymentStatus; currency: string; amount: number; capturedAmount: number; refundedAmount: number }>;
}): boolean {
  const result = isBookingEligibleCurrencyAndFullyPaid(booking);
  // Nights & activity dates are currency-independent; only SAR-denominated point crediting blocks non-SAR stays.
  return result.eligible || result.reason === "NON_SAR_CURRENCY";
}

function paymentTotalsSar(booking: { payments: Array<{ status: PaymentStatus; capturedAmount: number; refundedAmount: number }> }) {
  let capturedMinor = 0;
  let refundedMinor = 0;
  for (const p of booking.payments) {
    if (
      p.status === PaymentStatus.CAPTURED ||
      p.status === PaymentStatus.PARTIALLY_REFUNDED ||
      p.status === PaymentStatus.REFUNDED
    ) {
      capturedMinor += Math.max(0, p.capturedAmount);
      refundedMinor += Math.max(0, p.refundedAmount);
    }
  }
  return {
    capturedSar: capturedMinor / 100,
    refundedSar: refundedMinor / 100,
    netPaidSar: Math.max(0, capturedMinor - refundedMinor) / 100,
  };
}

async function computeAllTimeLastActivityMap(userIds: string[], now: Date = new Date()) {
  const map = new Map<string, Date>();
  if (!userIds.length) return map;
  const bookings = await prisma.booking.findMany({
    where: {
      userId: { in: userIds },
      status: BookingStatus.CONFIRMED,
      endDate: { lte: now },
    },
    select: {
      userId: true,
      currency: true,
      totalPrice: true,
      endDate: true,
      scheduledCheckOutAt: true,
      payments: { select: { status: true, currency: true, amount: true, capturedAmount: true, refundedAmount: true } },
    },
  });
  for (const b of bookings) {
    if (!isBookingPaid(b)) continue;
    const checkoutAt = resolveCheckoutTimestamp(b);
    const prev = map.get(b.userId);
    if (!prev || checkoutAt > prev) map.set(b.userId, checkoutAt);
  }
  return map;
}

async function computeNightsByUser(userIds: string[], now: Date = new Date()) {
  const { start, end } = calendarYearBounds(now);
  const bookings = userIds.length
    ? await prisma.booking.findMany({
        where: {
          userId: { in: userIds },
          status: BookingStatus.CONFIRMED,
          endDate: { gte: start, lt: end, lte: now },
        },
        select: {
          id: true,
          userId: true,
          currency: true,
          totalPrice: true,
          startDate: true,
          endDate: true,
          payments: { select: { status: true, currency: true, amount: true, capturedAmount: true, refundedAmount: true } },
        },
      })
    : [];

  const nightsMap = new Map<string, number>();
  for (const b of bookings) {
    if (!isBookingPaid(b)) continue;
    const nights = calculateCompletedNights(b.startDate, b.endDate);
    nightsMap.set(b.userId, (nightsMap.get(b.userId) ?? 0) + nights);
  }
  const lastActivityMap = await computeAllTimeLastActivityMap(userIds, now);
  return { nightsMap, lastActivityMap };
}

export const homyzRewardsService = {
  async getConfig(): Promise<HomyzRewardsConfig> {
    const row = await prisma.appSettings.findUnique({
      where: { key: HOMYZ_REWARDS_CONFIG_KEY },
      select: { value: true },
    });
    return parseStoredConfig(row?.value);
  },

  async updateConfig(
    actor: AuthUser,
    input: {
      enabled?: boolean;
      redemptionEnabled?: boolean;
      explorerMultiplier?: number;
      voyagerMultiplier?: number;
      ambassadorMultiplier?: number;
      pointsPerSarUnit?: number;
      creditDelayHours?: number;
      expirationMonths?: number;
      reason: string;
    },
  ): Promise<HomyzRewardsConfig> {
    const current = await this.getConfig();
    const next: HomyzRewardsConfig = {
      ...current,
      enabled: input.enabled ?? current.enabled,
      redemptionEnabled: input.redemptionEnabled ?? current.redemptionEnabled,
      explorerMultiplier: input.explorerMultiplier ?? current.explorerMultiplier,
      voyagerMultiplier: input.voyagerMultiplier ?? current.voyagerMultiplier,
      ambassadorMultiplier: input.ambassadorMultiplier ?? current.ambassadorMultiplier,
      pointsPerSarUnit: input.pointsPerSarUnit ?? current.pointsPerSarUnit,
      creditDelayHours: input.creditDelayHours ?? current.creditDelayHours,
      expirationMonths: input.expirationMonths ?? current.expirationMonths,
      cashRedemptionAllowed: false,
      tiers: DEFAULT_HOMYZ_REWARDS_CONFIG.tiers,
    };

    await prisma.appSettings.upsert({
      where: { key: HOMYZ_REWARDS_CONFIG_KEY },
      create: {
        key: HOMYZ_REWARDS_CONFIG_KEY,
        value: JSON.stringify(next),
        description: "Centralized Homyz Rewards configuration (does not retroactively alter ledger entries).",
        dataType: "JSON",
        category: "REWARDS",
        isPublic: false,
        updatedBy: actor.id,
      },
      update: {
        value: JSON.stringify(next),
        updatedBy: actor.id,
      },
    });

    await auditService.record({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "REWARDS_CONFIG_UPDATED",
      resourceType: "AppSettings",
      resourceId: HOMYZ_REWARDS_CONFIG_KEY,
      description: `Updated Homyz Rewards configuration: ${input.reason}`,
      metadata: { previous: current, next, liability: getLiabilityAssessment(next), reason: input.reason },
    });

    return next;
  },

  async getOverview() {
    const now = new Date();
    const config = await this.getConfig();
    const [guests, accounts, ledgerTotals, recentTransactions] = await Promise.all([
      prisma.user.findMany({
        where: { roles: { has: Role.USER }, status: UserStatus.ACTIVE },
        select: { id: true },
      }),
      prisma.pointsAccount.findMany({
        select: { userId: true, availableBalance: true, pendingBalance: true, reservedBalance: true },
      }),
      prisma.pointsLedgerEntry.groupBy({
        by: ["type"],
        _sum: { amount: true },
      }),
      prisma.pointsLedgerEntry.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
        include: {
          user: { select: { id: true, name: true, email: true } },
        },
      }),
    ]);

    const guestIds = guests.map((g) => g.id);
    const { nightsMap, lastActivityMap } = await computeNightsByUser(guestIds, now);

    const tierCounts: Record<RewardsTierCode, number> = { EXPLORER: 0, VOYAGER: 0, AMBASSADOR: 0 };
    for (const id of guestIds) {
      tierCounts[resolveRewardsTier(nightsMap.get(id) ?? 0, config)] += 1;
    }

    const totalOutstandingPoints = accounts.reduce((sum, a) => sum + a.availableBalance, 0);
    const totalPendingPoints = accounts.reduce((sum, a) => sum + a.pendingBalance, 0);
    const totalReservedPoints = accounts.reduce((sum, a) => sum + a.reservedBalance, 0);
    const pointsEarned = ledgerTotals.find((t) => t.type === PointsLedgerEntryType.EARN)?._sum.amount ?? 0;
    const pointsRedeemed = ledgerTotals.find((t) => t.type === PointsLedgerEntryType.REDEEM_COMMIT)?._sum.amount ?? 0;
    const pointsExpired = ledgerTotals.find((t) => t.type === PointsLedgerEntryType.EXPIRE)?._sum.amount ?? 0;

    const soonThreshold = now.getTime() + 30 * 24 * 60 * 60 * 1000;
    let pointsExpiringSoon = 0;
    for (const acc of accounts) {
      if (acc.availableBalance <= 0) continue;
      const lastAct = lastActivityMap.get(acc.userId);
      if (!lastAct) continue;
      const exp = getExpirationDate(lastAct, config).getTime();
      if (exp > now.getTime() && exp <= soonThreshold) {
        pointsExpiringSoon += acc.availableBalance;
      }
    }

    return {
      totalEnrolledGuests: guests.length,
      tiers: tierCounts,
      tierRules: getTierRules(config),
      liability: getLiabilityAssessment(config),
      policyGaps: COMMERCIAL_POLICY_GAPS,
      totalOutstandingPoints,
      totalOutstandingSar: pointsToSar(totalOutstandingPoints, config),
      totalPendingPoints,
      totalReservedPoints,
      pointsEarned,
      pointsRedeemed,
      pointsExpired,
      pointsExpiringSoon,
      config,
      recentTransactions: recentTransactions.map((tx) => ({
        id: tx.id,
        userId: tx.userId,
        guestName: tx.user.name || tx.user.email,
        guestEmail: tx.user.email,
        type: tx.type,
        amount: tx.amount,
        availableDelta: tx.availableDelta,
        sourceType: tx.sourceType,
        sourceReference: tx.sourceReference,
        reason: tx.reason,
        createdAt: tx.createdAt.toISOString(),
      })),
    };
  },

  async listGuests(opts: { q?: string; tier?: string; page?: number; limit?: number }) {
    const page = Math.max(1, opts.page ?? 1);
    const limit = Math.min(50, Math.max(1, opts.limit ?? 20));
    const q = opts.q?.trim();
    const config = await this.getConfig();
    const now = new Date();

    const users = await prisma.user.findMany({
      where: {
        roles: { has: Role.USER },
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { email: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
        pointsAccount: {
          select: { availableBalance: true, pendingBalance: true, reservedBalance: true, updatedAt: true },
        },
      },
    });

    const userIds = users.map((u) => u.id);
    const [{ nightsMap, lastActivityMap }, earnedByUser, redeemedByUser] = await Promise.all([
      computeNightsByUser(userIds, now),
      userIds.length
        ? prisma.pointsLedgerEntry.groupBy({
            by: ["userId"],
            where: { userId: { in: userIds }, type: PointsLedgerEntryType.EARN },
            _sum: { amount: true },
          })
        : Promise.resolve([]),
      userIds.length
        ? prisma.pointsLedgerEntry.groupBy({
            by: ["userId"],
            where: { userId: { in: userIds }, type: PointsLedgerEntryType.REDEEM_COMMIT },
            _sum: { amount: true },
          })
        : Promise.resolve([]),
    ]);

    const earnedMap = new Map(earnedByUser.map((e) => [e.userId, e._sum.amount ?? 0]));
    const redeemedMap = new Map(redeemedByUser.map((r) => [r.userId, r._sum.amount ?? 0]));

    const all = users
      .map((u) => {
        const completedNights = nightsMap.get(u.id) ?? 0;
        const tier = resolveRewardsTier(completedNights, config);
        const lastActivity = lastActivityMap.get(u.id) ?? null;
        return {
          userId: u.id,
          name: u.name || "Unnamed guest",
          email: u.email,
          tier,
          completedNights,
          availableBalance: u.pointsAccount?.availableBalance ?? 0,
          pendingBalance: u.pointsAccount?.pendingBalance ?? 0,
          reservedBalance: u.pointsAccount?.reservedBalance ?? 0,
          lifetimeEarned: earnedMap.get(u.id) ?? 0,
          lifetimeRedeemed: redeemedMap.get(u.id) ?? 0,
          enrolledAt: u.createdAt.toISOString(),
          lastActivityAt: lastActivity ? lastActivity.toISOString() : null,
          expiresAt: lastActivity ? getExpirationDate(lastActivity, config).toISOString() : null,
        };
      })
      .filter((row) => !opts.tier || opts.tier === "ALL" || row.tier === opts.tier);

    const total = all.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return { items: all.slice((page - 1) * limit, page * limit), total, page, limit, totalPages };
  },

  async getGuestProfile(userId: string) {
    const config = await this.getConfig();
    const now = new Date();
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, status: true, createdAt: true, pointsAccount: true },
    });
    if (!user) throw AppError.notFound("Guest not found.");

    const [{ nightsMap, lastActivityMap }, ledgerEntries, bookings] = await Promise.all([
      computeNightsByUser([userId], now),
      prisma.pointsLedgerEntry.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        take: 100,
        include: { createdBy: { select: { name: true, email: true } } },
      }),
      prisma.booking.findMany({
        where: { userId },
        orderBy: { endDate: "desc" },
        take: 25,
        select: {
          id: true,
          status: true,
          currency: true,
          totalPrice: true,
          startDate: true,
          endDate: true,
          scheduledCheckOutAt: true,
          payments: { select: { status: true, currency: true, amount: true, capturedAmount: true, refundedAmount: true } },
        },
      }),
    ]);

    const completedNights = nightsMap.get(userId) ?? 0;
    const tier = resolveRewardsTier(completedNights, config);
    const tierRules = getTierRules(config);
    const activeTierRule = tierRules.find((r) => r.code === tier) ?? tierRules[0];
    const lastActivity = lastActivityMap.get(userId) ?? null;

    return {
      guest: {
        userId: user.id,
        name: user.name || user.email,
        email: user.email,
        status: user.status,
        enrolledAt: user.createdAt.toISOString(),
        tier,
        tierName: activeTierRule.name,
        benefits: activeTierRule.benefits,
        completedNights,
        nextTier: tier === "EXPLORER" ? "VOYAGER" : tier === "VOYAGER" ? "AMBASSADOR" : null,
        nightsToNextTier:
          tier === "EXPLORER"
            ? Math.max(0, config.tiers.voyager.minNights - completedNights)
            : tier === "VOYAGER"
              ? Math.max(0, config.tiers.ambassador.minNights - completedNights)
              : 0,
        availableBalance: user.pointsAccount?.availableBalance ?? 0,
        availableBalanceSar: pointsToSar(user.pointsAccount?.availableBalance ?? 0, config),
        pendingBalance: user.pointsAccount?.pendingBalance ?? 0,
        reservedBalance: user.pointsAccount?.reservedBalance ?? 0,
        lastActivityAt: lastActivity ? lastActivity.toISOString() : null,
        expiresAt: lastActivity ? getExpirationDate(lastActivity, config).toISOString() : null,
        pointsPerSarUnit: config.pointsPerSarUnit,
        expirationMonths: config.expirationMonths,
      },
      qualifyingBookings: bookings.map((b) => {
        const pay = paymentTotalsSar(b);
        return {
          id: b.id,
          status: b.status,
          startDate: b.startDate.toISOString().slice(0, 10),
          endDate: b.endDate.toISOString().slice(0, 10),
          nights: calculateCompletedNights(b.startDate, b.endDate),
          paid: isBookingPaid(b),
          paidAmountSar: pay.netPaidSar,
          refundedAmountSar: pay.refundedSar,
        };
      }),
      transactions: ledgerEntries.map((e) => ({
        id: e.id,
        type: e.type,
        amount: e.amount,
        availableDelta: e.availableDelta,
        sourceType: e.sourceType,
        sourceReference: e.sourceReference,
        reason: e.reason,
        reversalOfEntryId: e.reversalOfEntryId,
        actor: e.createdBy?.name || e.createdBy?.email || "System",
        createdAt: e.createdAt.toISOString(),
      })),
    };
  },

  async adjustPoints(
    actor: AuthUser,
    input: { userId: string; delta: number; reason: string; idempotencyKey?: string },
  ) {
    if (!Number.isSafeInteger(input.delta) || input.delta === 0) {
      throw AppError.badRequest("Point adjustment must be a non-zero whole integer.");
    }
    const reason = input.reason.trim();
    if (reason.length < 5) {
      throw AppError.badRequest("A mandatory reason (at least 5 characters) is required for wallet adjustments.");
    }
    const config = await this.getConfig();
    const idempotencyKey =
      input.idempotencyKey?.trim() || `rewards:admin-adj:${input.userId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;

    const entry = await prisma.$transaction(async (tx) => {
      const existing = await tx.pointsLedgerEntry.findUnique({ where: { idempotencyKey } });
      if (existing) return existing;

      const user = await tx.user.findUnique({ where: { id: input.userId }, select: { id: true } });
      if (!user) throw AppError.notFound("Guest not found.");

      const account = await tx.pointsAccount.upsert({
        where: { userId: input.userId },
        create: { userId: input.userId },
        update: {},
      });

      // Atomic conditional balance mutation prevents concurrent double-spend / negative balances.
      if (input.delta < 0) {
        const debit = Math.abs(input.delta);
        const updated = await tx.pointsAccount.updateMany({
          where: { id: account.id, availableBalance: { gte: debit } },
          data: { availableBalance: { decrement: debit }, version: { increment: 1 } },
        });
        if (updated.count === 0) {
          throw AppError.conflict("Insufficient balance or concurrent wallet update detected.");
        }
      } else {
        await tx.pointsAccount.update({
          where: { id: account.id },
          data: { availableBalance: { increment: input.delta }, version: { increment: 1 } },
        });
      }

      return tx.pointsLedgerEntry.create({
        data: {
          accountId: account.id,
          userId: input.userId,
          type: PointsLedgerEntryType.ADMIN_ADJUSTMENT,
          amount: Math.abs(input.delta),
          availableDelta: input.delta,
          sourceType: ADMIN_ADJUST_SOURCE,
          sourceReference: actor.id,
          idempotencyKey,
          policyVersion: config.policyVersion,
          reason,
          createdById: actor.id,
        },
      });
    });

    await auditService.record({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "REWARDS_POINTS_ADJUSTED",
      resourceType: "PointsAccount",
      resourceId: input.userId,
      description: `Adjusted guest wallet by ${input.delta > 0 ? `+${input.delta}` : input.delta} pts: ${reason}`,
      metadata: { entryId: entry.id, delta: input.delta, reason },
    });

    return entry;
  },

  async reverseTransaction(actor: AuthUser, input: { entryId: string; reason: string }) {
    const reason = input.reason.trim();
    if (reason.length < 5) {
      throw AppError.badRequest("A mandatory reason (at least 5 characters) is required to reverse a transaction.");
    }
    const config = await this.getConfig();

    const reversal = await prisma.$transaction(async (tx) => {
      const original = await tx.pointsLedgerEntry.findUnique({ where: { id: input.entryId } });
      if (!original) throw AppError.notFound("Original rewards transaction not found.");
      const alreadyReversed = await tx.pointsLedgerEntry.findUnique({ where: { reversalOfEntryId: original.id } });
      if (alreadyReversed) throw AppError.conflict("This transaction has already been reversed.");

      const reverseDelta = -original.availableDelta;
      if (reverseDelta < 0) {
        const debit = Math.abs(reverseDelta);
        const updated = await tx.pointsAccount.updateMany({
          where: { id: original.accountId, availableBalance: { gte: debit } },
          data: { availableBalance: { decrement: debit }, version: { increment: 1 } },
        });
        if (updated.count === 0) {
          throw AppError.conflict("Reversing this entry would create a negative wallet balance.");
        }
      } else if (reverseDelta > 0) {
        await tx.pointsAccount.update({
          where: { id: original.accountId },
          data: { availableBalance: { increment: reverseDelta }, version: { increment: 1 } },
        });
      }

      return tx.pointsLedgerEntry.create({
        data: {
          accountId: original.accountId,
          userId: original.userId,
          type: PointsLedgerEntryType.REVERSE,
          amount: Math.abs(reverseDelta || original.amount),
          availableDelta: reverseDelta,
          sourceType: REVERSAL_SOURCE,
          sourceReference: original.id,
          idempotencyKey: `rewards:reverse:${original.id}`,
          policyVersion: config.policyVersion,
          reason,
          reversalOfEntryId: original.id,
          createdById: actor.id,
        },
      });
    });

    await auditService.record({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "REWARDS_TRANSACTION_REVERSED",
      resourceType: "PointsLedgerEntry",
      resourceId: input.entryId,
      description: `Reversed points entry ${input.entryId}: ${reason}`,
      metadata: { reversalId: reversal.id, reason },
    });

    return reversal;
  },

  async listTransactions(opts: {
    q?: string;
    userId?: string;
    type?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, opts.page ?? 1);
    const limit = Math.min(100, Math.max(1, opts.limit ?? 25));
    const q = opts.q?.trim();

    const where: Prisma.PointsLedgerEntryWhereInput = {};
    if (opts.userId) where.userId = opts.userId;
    if (opts.type && opts.type !== "ALL" && Object.values(PointsLedgerEntryType).includes(opts.type as PointsLedgerEntryType)) {
      where.type = opts.type as PointsLedgerEntryType;
    }
    if (q) {
      where.OR = [
        { user: { name: { contains: q, mode: "insensitive" } } },
        { user: { email: { contains: q, mode: "insensitive" } } },
        { sourceReference: { contains: q, mode: "insensitive" } },
        { reason: { contains: q, mode: "insensitive" } },
      ];
    }
    if (opts.startDate || opts.endDate) {
      where.createdAt = {};
      if (opts.startDate) where.createdAt.gte = new Date(opts.startDate);
      if (opts.endDate) where.createdAt.lte = new Date(opts.endDate);
    }

    const [items, total] = await Promise.all([
      prisma.pointsLedgerEntry.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: { select: { id: true, name: true, email: true } },
          createdBy: { select: { id: true, name: true, email: true } },
        },
      }),
      prisma.pointsLedgerEntry.count({ where }),
    ]);

    return {
      items: items.map((e) => ({
        id: e.id,
        userId: e.userId,
        guestName: e.user.name || e.user.email,
        guestEmail: e.user.email,
        type: e.type,
        amount: e.amount,
        availableDelta: e.availableDelta,
        sourceType: e.sourceType,
        sourceReference: e.sourceReference,
        reason: e.reason,
        reversalOfEntryId: e.reversalOfEntryId,
        actor: e.createdBy?.name || e.createdBy?.email || "System",
        createdAt: e.createdAt.toISOString(),
      })),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  },

  /** Step 1 of safe checkout redemption: atomically reserve points before payment capture. */
  async reservePointsForCheckout(
    actor: AuthUser,
    input: { userId: string; bookingId: string; points: number; idempotencyKey: string },
  ) {
    const config = await this.getConfig();
    if (!config.enabled || !config.redemptionEnabled) {
      throw AppError.conflict("Homyz Rewards points redemption is pending commercial policy approval.");
    }
    if (!Number.isSafeInteger(input.points) || input.points <= 0) {
      throw AppError.badRequest("Points to reserve must be a positive whole integer.");
    }
    const idempotencyKey = input.idempotencyKey.trim();
    if (!idempotencyKey) throw AppError.badRequest("Idempotency key is required.");

    const discountSar = pointsToSar(input.points, config);
    const entry = await prisma.$transaction(async (tx) => {
      const existing = await tx.pointsLedgerEntry.findUnique({ where: { idempotencyKey } });
      if (existing) return existing;

      const booking = await tx.booking.findFirst({
        where: { id: input.bookingId, userId: input.userId },
        select: { id: true, status: true },
      });
      if (!booking || booking.status === BookingStatus.CANCELLED) {
        throw AppError.conflict("Booking is not eligible for points redemption.");
      }

      const account = await tx.pointsAccount.findUnique({ where: { userId: input.userId } });
      if (!account) throw AppError.conflict("Insufficient Homyz Points balance.");

      const debited = await tx.pointsAccount.updateMany({
        where: { id: account.id, availableBalance: { gte: input.points } },
        data: {
          availableBalance: { decrement: input.points },
          reservedBalance: { increment: input.points },
          version: { increment: 1 },
        },
      });
      if (debited.count === 0) throw AppError.conflict("Insufficient Homyz Points balance.");

      return tx.pointsLedgerEntry.create({
        data: {
          accountId: account.id,
          userId: input.userId,
          type: PointsLedgerEntryType.REDEEM_RESERVE,
          amount: input.points,
          availableDelta: -input.points,
          reservedDelta: input.points,
          sourceType: CHECKOUT_RESERVE_SOURCE,
          sourceReference: booking.id,
          idempotencyKey,
          policyVersion: config.policyVersion,
          reason: `Checkout hold (${input.points} Points = SAR ${discountSar.toFixed(2)})`,
          metadata: { discountSar, pointsPerSarUnit: config.pointsPerSarUnit },
          createdById: actor.id,
        },
      });
    });

    return { entryId: entry.id, pointsReserved: input.points, discountSar };
  },

  /** Step 2a: Commit previously reserved points after payment capture succeeds. */
  async commitReservedPoints(actor: AuthUser, input: { reserveEntryId: string }) {
    const idempotencyKey = `rewards:commit:${input.reserveEntryId}`;
    return prisma.$transaction(async (tx) => {
      const existing = await tx.pointsLedgerEntry.findUnique({ where: { idempotencyKey } });
      if (existing) return existing;

      const reserve = await tx.pointsLedgerEntry.findUnique({ where: { id: input.reserveEntryId } });
      if (!reserve || reserve.type !== PointsLedgerEntryType.REDEEM_RESERVE) {
        throw AppError.notFound("Reservation hold entry not found.");
      }

      const updated = await tx.pointsAccount.updateMany({
        where: { id: reserve.accountId, reservedBalance: { gte: reserve.amount } },
        data: { reservedBalance: { decrement: reserve.amount }, version: { increment: 1 } },
      });
      if (updated.count === 0) {
        throw AppError.conflict("Reserved points already committed or released.");
      }

      return tx.pointsLedgerEntry.create({
        data: {
          accountId: reserve.accountId,
          userId: reserve.userId,
          type: PointsLedgerEntryType.REDEEM_COMMIT,
          amount: reserve.amount,
          availableDelta: 0,
          reservedDelta: -reserve.amount,
          sourceType: CHECKOUT_REDEEM_SOURCE,
          sourceReference: reserve.sourceReference,
          idempotencyKey,
          policyVersion: reserve.policyVersion,
          reason: `Confirmed checkout redemption for booking ${reserve.sourceReference}`,
          metadata: reserve.metadata ?? Prisma.JsonNull,
          createdById: actor.id,
        },
      });
    });
  },

  /** Step 2b: Release reserved points back to availableBalance when payment fails or is abandoned. */
  async releaseReservedPoints(actor: AuthUser, input: { reserveEntryId: string; reason: string }) {
    const idempotencyKey = `rewards:release:${input.reserveEntryId}`;
    return prisma.$transaction(async (tx) => {
      const existing = await tx.pointsLedgerEntry.findUnique({ where: { idempotencyKey } });
      if (existing) return existing;

      const reserve = await tx.pointsLedgerEntry.findUnique({ where: { id: input.reserveEntryId } });
      if (!reserve || reserve.type !== PointsLedgerEntryType.REDEEM_RESERVE) {
        throw AppError.notFound("Reservation hold entry not found.");
      }

      const updated = await tx.pointsAccount.updateMany({
        where: { id: reserve.accountId, reservedBalance: { gte: reserve.amount } },
        data: {
          reservedBalance: { decrement: reserve.amount },
          availableBalance: { increment: reserve.amount },
          version: { increment: 1 },
        },
      });
      if (updated.count === 0) {
        throw AppError.conflict("Reserved points already committed or released.");
      }

      return tx.pointsLedgerEntry.create({
        data: {
          accountId: reserve.accountId,
          userId: reserve.userId,
          type: PointsLedgerEntryType.REDEEM_RELEASE,
          amount: reserve.amount,
          availableDelta: reserve.amount,
          reservedDelta: -reserve.amount,
          sourceType: CHECKOUT_RELEASE_SOURCE,
          sourceReference: reserve.sourceReference,
          idempotencyKey,
          policyVersion: reserve.policyVersion,
          reason: input.reason || `Released hold for booking ${reserve.sourceReference}`,
          createdById: actor.id,
        },
      });
    });
  },

  /** Reconciles previously earned points against cancellations, full refunds, and partial refunds. */
  async reconcileRefundedBookingRewards(actor: AuthUser, bookingId: string) {
    const config = await this.getConfig();
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        userId: true,
        status: true,
        payments: { select: { status: true, capturedAmount: true, refundedAmount: true } },
      },
    });
    if (!booking) throw AppError.notFound("Booking not found.");

    const earnEntry = await prisma.pointsLedgerEntry.findUnique({
      where: { idempotencyKey: `rewards:booking-earn:${bookingId}` },
    });
    if (!earnEntry) return { bookingId, adjusted: 0, shortfall: 0, reason: "No earn credit exists" };

    const pay = paymentTotalsSar(booking);
    const targetClawback = booking.status === BookingStatus.CANCELLED
      ? earnEntry.amount
      : calculateRefundClawbackPoints(earnEntry.amount, pay.capturedSar, pay.refundedSar);
    if (targetClawback <= 0) return { bookingId, adjusted: 0, shortfall: 0, reason: "No refund clawback due" };

    const existingClawbacks = await prisma.pointsLedgerEntry.aggregate({
      where: { sourceType: REFUND_CLAWBACK_SOURCE, sourceReference: bookingId },
      _sum: { amount: true },
    });
    const alreadyClawed = existingClawbacks._sum.amount ?? 0;
    const dueNow = Math.max(0, targetClawback - alreadyClawed);
    if (dueNow <= 0) return { bookingId, adjusted: 0, shortfall: 0, reason: "Already reconciled" };

    const idempotencyKey = `rewards:refund-clawback:${bookingId}:${targetClawback}`;
    const result = await prisma.$transaction(async (tx) => {
      const dup = await tx.pointsLedgerEntry.findUnique({ where: { idempotencyKey } });
      if (dup) return { bookingId, adjusted: 0, shortfall: 0, reason: "Idempotent skip", wroteAudit: false };

      const account = await tx.pointsAccount.findUnique({ where: { id: earnEntry.accountId } });
      if (!account) return { bookingId, adjusted: 0, shortfall: dueNow, reason: "Account missing", wroteAudit: true };

      const deductible = Math.min(account.availableBalance, dueNow);
      const shortfall = dueNow - deductible;

      if (deductible > 0) {
        const updated = await tx.pointsAccount.updateMany({
          where: { id: account.id, availableBalance: { gte: deductible } },
          data: { availableBalance: { decrement: deductible }, version: { increment: 1 } },
        });
        if (updated.count === 0) {
          throw AppError.conflict("Concurrent wallet update detected during refund reconciliation.");
        }
        await tx.pointsLedgerEntry.create({
          data: {
            accountId: account.id,
            userId: booking.userId,
            type: PointsLedgerEntryType.REVERSE,
            amount: deductible,
            availableDelta: -deductible,
            sourceType: REFUND_CLAWBACK_SOURCE,
            sourceReference: bookingId,
            idempotencyKey,
            policyVersion: config.policyVersion,
            reason: `Refund/cancellation reconciliation (clawback ${deductible}/${dueNow} pts${shortfall ? `, shortfall ${shortfall} pts` : ""})`,
            metadata: { bookingId, targetClawback, deductible, shortfall },
            createdById: actor.id,
          },
        });
      }

      return { bookingId, adjusted: deductible, shortfall, reason: shortfall ? "Partial recovery logged" : "Reconciled", wroteAudit: true };
    });

    if (result.wroteAudit) {
      await auditService.record({
        actorId: actor.id,
        actorEmail: actor.email,
        action: result.shortfall > 0 ? "REWARDS_REFUND_CLAWBACK_SHORTFALL" : "REWARDS_REFUND_RECONCILED",
        resourceType: "Booking",
        resourceId: bookingId,
        description: `Refund/cancellation reconciliation for ${bookingId}: clawed back ${result.adjusted} pts (shortfall ${result.shortfall} pts).`,
        metadata: { bookingId, adjusted: result.adjusted, shortfall: result.shortfall, reason: result.reason },
      });
    }

    return { bookingId: result.bookingId, adjusted: result.adjusted, shortfall: result.shortfall, reason: result.reason };
  },

  async creditEligibleBookings(actor: AuthUser, now: Date = new Date()) {
    const config = await this.getConfig();
    if (!config.enabled) return { credited: 0, skipped: 0, skippedNonSar: 0, totalPointsCredited: 0 };

    const candidates = await prisma.booking.findMany({
      where: { status: BookingStatus.CONFIRMED, endDate: { lte: now } },
      select: {
        id: true,
        userId: true,
        currency: true,
        totalPrice: true,
        startDate: true,
        endDate: true,
        scheduledCheckOutAt: true,
        payments: { select: { status: true, currency: true, amount: true, capturedAmount: true, refundedAmount: true } },
      },
    });

    const userIds = [...new Set(candidates.map((b) => b.userId))];
    const { nightsMap } = await computeNightsByUser(userIds, now);

    let credited = 0;
    let skipped = 0;
    let skippedNonSar = 0;
    let totalPointsCredited = 0;

    for (const booking of candidates) {
      const checkoutAt = resolveCheckoutTimestamp(booking);
      const eligibility = isBookingEligibleCurrencyAndFullyPaid(booking);
      if (!eligibility.eligible) {
        if (eligibility.reason === "NON_SAR_CURRENCY") skippedNonSar += 1;
        skipped += 1;
        continue;
      }
      if (!isCreditEligible(checkoutAt, now, config)) {
        skipped += 1;
        continue;
      }
      const idempotencyKey = `rewards:booking-earn:${booking.id}`;
      const existing = await prisma.pointsLedgerEntry.findUnique({ where: { idempotencyKey } });
      if (existing) {
        skipped += 1;
        continue;
      }

      const tier = resolveRewardsTier(nightsMap.get(booking.userId) ?? 0, config);
      const { netPaidSar } = paymentTotalsSar(booking);
      const points = calculateStayPoints(netPaidSar, tier, config);
      if (points <= 0) {
        skipped += 1;
        continue;
      }

      const didCredit = await prisma.$transaction(async (tx) => {
        const dup = await tx.pointsLedgerEntry.findUnique({ where: { idempotencyKey } });
        if (dup) return false;

        const account = await tx.pointsAccount.upsert({
          where: { userId: booking.userId },
          create: { userId: booking.userId },
          update: {},
        });

        await tx.pointsLedgerEntry.create({
          data: {
            accountId: account.id,
            userId: booking.userId,
            type: PointsLedgerEntryType.EARN,
            amount: points,
            availableDelta: points,
            sourceType: BOOKING_EARN_SOURCE,
            sourceReference: booking.id,
            idempotencyKey,
            policyVersion: config.policyVersion,
            reason: `Stay completed (${tier}, ${netPaidSar.toFixed(2)} SAR)`,
            metadata: { tier, paidSar: netPaidSar, currency: "SAR", bookingId: booking.id, checkoutAt: checkoutAt.toISOString() },
            createdById: actor.id,
          },
        });

        await tx.pointsAccount.update({
          where: { id: account.id },
          data: { availableBalance: { increment: points }, version: { increment: 1 } },
        });
        return true;
      });

      if (didCredit) {
        credited += 1;
        totalPointsCredited += points;
      } else {
        skipped += 1;
      }
    }

    await auditService.record({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "REWARDS_CREDIT_BATCH_RUN",
      resourceType: "PointsLedgerEntry",
      description: `Processed eligible bookings: ${credited} credited (${totalPointsCredited} pts), ${skipped} skipped (${skippedNonSar} non-SAR).`,
      metadata: { credited, skipped, skippedNonSar, totalPointsCredited },
    });

    return { credited, skipped, skippedNonSar, totalPointsCredited };
  },

  async expireInactivePoints(actor: AuthUser, now: Date = new Date()) {
    const config = await this.getConfig();
    const accounts = await prisma.pointsAccount.findMany({
      where: { availableBalance: { gt: 0 } },
      select: { id: true, userId: true, availableBalance: true },
    });

    const userIds = accounts.map((a) => a.userId);
    const { lastActivityMap } = await computeNightsByUser(userIds, now);

    let expiredAccounts = 0;
    let totalPointsExpired = 0;

    for (const acc of accounts) {
      const lastActivity = lastActivityMap.get(acc.userId);
      if (!lastActivity || !isPointsExpired(lastActivity, now, config)) continue;
      const periodKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
      const idempotencyKey = `rewards:expire:${acc.userId}:${periodKey}`;

      const expiredAmount = await prisma.$transaction(async (tx) => {
        const dup = await tx.pointsLedgerEntry.findUnique({ where: { idempotencyKey } });
        if (dup) return 0;

        const current = await tx.pointsAccount.findUnique({ where: { id: acc.id } });
        if (!current || current.availableBalance <= 0) return 0;

        const updated = await tx.pointsAccount.updateMany({
          where: { id: current.id, availableBalance: current.availableBalance },
          data: { availableBalance: 0, version: { increment: 1 } },
        });
        if (updated.count === 0) return 0;

        await tx.pointsLedgerEntry.create({
          data: {
            accountId: current.id,
            userId: current.userId,
            type: PointsLedgerEntryType.EXPIRE,
            amount: current.availableBalance,
            availableDelta: -current.availableBalance,
            sourceType: EXPIRATION_SOURCE,
            sourceReference: periodKey,
            idempotencyKey,
            policyVersion: config.policyVersion,
            reason: `Expired after ${config.expirationMonths} months of inactivity`,
            createdById: actor.id,
          },
        });

        return current.availableBalance;
      });

      if (expiredAmount > 0) {
        expiredAccounts += 1;
        totalPointsExpired += expiredAmount;
      }
    }

    await auditService.record({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "REWARDS_EXPIRATION_BATCH_RUN",
      resourceType: "PointsLedgerEntry",
      description: `Expired inactive points: ${expiredAccounts} accounts (${totalPointsExpired} pts).`,
      metadata: { expiredAccounts, totalPointsExpired },
    });

    return { expiredAccounts, totalPointsExpired };
  },
};
