import { customAlphabet } from "nanoid";

import { AppError } from "@/lib/api/errors";
import type { AuthUser } from "@/lib/auth/types";
import { prisma } from "@/lib/db/prisma";
import {
  BookingStatus,
  HostReferralRewardStatus,
  HostReferralStatus,
  ListingStatus,
  Role,
  UserStatus,
} from "@/generated/prisma/enums";
import { getHostReferralProgramConfig } from "./app-settings.service";
import { auditService } from "./audit.service";

const HOST_REFERRAL_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const makeSuffix = customAlphabet(HOST_REFERRAL_ALPHABET, 10);
const CODE_PATTERN = /^HST-[A-Z0-9]{10}$/;

type DashboardItem = {
  id: string;
  hostName: string;
  status: HostReferralStatus;
  rewardStatus: HostReferralRewardStatus;
  rewardAmountCents: number | null;
  currency: string;
  createdAt: Date;
  listingPublishedAt: Date | null;
  qualifiedAt: Date | null;
  reviewedAt: Date | null;
  paidAt: Date | null;
  rejectionReason: string | null;
};

export type HostReferralDashboard = {
  referralCode: string;
  program: { rewardAmountCents: number; currency: string; attributionDeadlineDays: number } | null;
  totals: Record<HostReferralRewardStatus, number>;
  activity: DashboardItem[];
};

type HostReferralListOptions = {
  skip?: number;
  take?: number;
  rewardStatus?: HostReferralRewardStatus;
  search?: string;
};

function normalizeCode(value: string) {
  return value.trim().toUpperCase();
}

async function ensureHostReferralCode(hostId: string) {
  const user = await prisma.user.findUnique({
    where: { id: hostId },
    select: { hostReferralCode: true, role: true, status: true },
  });
  if (!user) throw AppError.notFound("Host account not found");
  if (user.status !== UserStatus.ACTIVE || (user.role !== Role.HOST && user.role !== Role.ADMIN)) {
    throw AppError.forbidden("Only active host accounts can create host referral links");
  }
  if (user.hostReferralCode) return user.hostReferralCode;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = `HST-${makeSuffix()}`;
    try {
      const claimed = await prisma.user.updateMany({
        where: { id: hostId, hostReferralCode: null },
        data: { hostReferralCode: candidate },
      });
      if (claimed.count === 1) return candidate;
      const latest = await prisma.user.findUnique({ where: { id: hostId }, select: { hostReferralCode: true } });
      if (latest?.hostReferralCode) return latest.hostReferralCode;
    } catch (error) {
      if ((error as { code?: string }).code !== "P2002") throw error;
    }
  }
  throw AppError.internal("Unable to create a host referral link. Please try again.");
}

async function attribute(userId: string, rawCode: string) {
  const code = normalizeCode(rawCode);
  if (!CODE_PATTERN.test(code)) throw AppError.badRequest("This host referral link is invalid.");
  const [invitee, inviter, program] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true, status: true } }),
    prisma.user.findUnique({ where: { hostReferralCode: code }, select: { id: true, role: true, status: true } }),
    getHostReferralProgramConfig(),
  ]);
  if (!invitee) throw AppError.notFound("Account not found");
  if (!inviter || inviter.status !== UserStatus.ACTIVE || (inviter.role !== Role.HOST && inviter.role !== Role.ADMIN)) {
    throw AppError.badRequest("This host referral link is invalid.");
  }
  if (inviter.id === invitee.id) throw AppError.badRequest("You cannot use your own host referral link.");
  if (invitee.role === Role.HOST || invitee.role === Role.ADMIN) {
    throw AppError.conflict("Existing hosts are not eligible for a host referral.");
  }
  const existing = await prisma.hostReferral.findUnique({ where: { referredUserId: userId } });
  if (existing) {
    if (existing.inviterHostId === inviter.id) return existing;
    throw AppError.conflict("This account already has a host referral attribution.");
  }
  const deadline = program
    ? new Date(Date.now() + program.attributionDeadlineDays * 24 * 60 * 60 * 1000)
    : null;
  try {
    return await prisma.hostReferral.create({
      data: {
        inviterHostId: inviter.id,
        referredUserId: userId,
        attributionDeadlineAt: deadline,
      },
    });
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") {
      throw AppError.conflict("This account already has a host referral attribution.");
    }
    throw error;
  }
}

async function validateCode(rawCode?: string) {
  if (!rawCode) return null;
  const code = normalizeCode(rawCode);
  if (!CODE_PATTERN.test(code)) throw AppError.badRequest("This host referral link is invalid.");
  const inviter = await prisma.user.findUnique({
    where: { hostReferralCode: code },
    select: { id: true, role: true, status: true },
  });
  if (!inviter || inviter.status !== UserStatus.ACTIVE || (inviter.role !== Role.HOST && inviter.role !== Role.ADMIN)) {
    throw AppError.badRequest("This host referral link is invalid.");
  }
  return inviter.id;
}

/** Attribute a logged-in eligible account and record that they started hosting. */
async function attributeAndStartOnboarding(userId: string, rawCode: string) {
  const referral = await attribute(userId, rawCode);
  return prisma.hostReferral.update({
    where: { id: referral.id },
    data: {
      status: HostReferralStatus.ONBOARDING_STARTED,
      onboardingStartedAt: referral.onboardingStartedAt ?? new Date(),
    },
  });
}

/** Called by account creation after the user exists; guest referral data is untouched. */
async function attributeOnRegistration(userId: string, rawCode?: string) {
  if (!rawCode) return null;
  return attribute(userId, rawCode);
}

async function refreshLifecycle(inviterHostId?: string) {
  const now = new Date();
  const program = await getHostReferralProgramConfig();
  const referrals = await prisma.hostReferral.findMany({
    where: inviterHostId ? { inviterHostId } : undefined,
    include: {
      referredUser: {
        select: {
          role: true,
          listings: {
            where: { deletedAt: null, published: true, status: ListingStatus.ACTIVE },
            select: {
              id: true,
              approvedAt: true,
              createdAt: true,
              bookings: {
                where: { status: BookingStatus.CONFIRMED, endDate: { lte: now } },
                orderBy: [{ endDate: "asc" }, { id: "asc" }],
                take: 1,
                select: { id: true, endDate: true },
              },
            },
            orderBy: { createdAt: "asc" },
          },
        },
      },
    },
  });

  await Promise.all(referrals.map(async (referral) => {
    if (referral.rewardStatus === HostReferralRewardStatus.PAID || referral.rewardStatus === HostReferralRewardStatus.REJECTED) return;
    const update: Record<string, unknown> = {};
    if (referral.attributionDeadlineAt && referral.attributionDeadlineAt < now && !referral.qualifyingBookingId) {
      update.status = HostReferralStatus.CLOSED;
      await prisma.hostReferral.update({ where: { id: referral.id }, data: update });
      return;
    }
    if (referral.referredUser.role === Role.HOST && !referral.onboardingStartedAt) {
      update.onboardingStartedAt = now;
      update.status = HostReferralStatus.ONBOARDING_STARTED;
    }
    const published = referral.referredUser.listings[0];
    if (!published) {
      if (Object.keys(update).length) await prisma.hostReferral.update({ where: { id: referral.id }, data: update });
      return;
    }
    update.listingPublishedAt = referral.listingPublishedAt ?? published.approvedAt ?? published.createdAt;
    update.status = HostReferralStatus.LISTING_PUBLISHED;
    const booking = published.bookings[0];
    if (!booking) {
      await prisma.hostReferral.update({ where: { id: referral.id }, data: update });
      return;
    }
    update.status = HostReferralStatus.QUALIFYING_STAY_COMPLETED;
    update.qualifyingBookingId = referral.qualifyingBookingId ?? booking.id;
    update.qualifiedAt = referral.qualifiedAt ?? booking.endDate;
    if (program && (!referral.attributionDeadlineAt || booking.endDate <= referral.attributionDeadlineAt)) {
      update.rewardStatus = HostReferralRewardStatus.QUALIFIED;
      update.rewardAmountCents = referral.rewardAmountCents ?? program.rewardAmountCents;
      update.currency = referral.rewardAmountCents ? referral.currency : program.currency;
    }
    await prisma.hostReferral.update({ where: { id: referral.id }, data: update });
  }));
}

async function getDashboard(hostId: string): Promise<HostReferralDashboard> {
  const [referralCode, program] = await Promise.all([ensureHostReferralCode(hostId), getHostReferralProgramConfig()]);
  await refreshLifecycle(hostId);
  const referrals = await prisma.hostReferral.findMany({
    where: { inviterHostId: hostId },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { referredUser: { select: { name: true } } },
  });
  const totals = Object.values(HostReferralRewardStatus).reduce((result, status) => {
    result[status] = 0;
    return result;
  }, {} as Record<HostReferralRewardStatus, number>);
  for (const referral of referrals) totals[referral.rewardStatus] += 1;
  return {
    referralCode,
    program: program ? {
      rewardAmountCents: program.rewardAmountCents,
      currency: program.currency,
      attributionDeadlineDays: program.attributionDeadlineDays,
    } : null,
    totals,
    activity: referrals.map((referral) => ({
      id: referral.id,
      hostName: referral.referredUser.name?.trim() || "Invited host",
      status: referral.status,
      rewardStatus: referral.rewardStatus,
      rewardAmountCents: referral.rewardAmountCents,
      currency: referral.currency,
      createdAt: referral.createdAt,
      listingPublishedAt: referral.listingPublishedAt,
      qualifiedAt: referral.qualifiedAt,
      reviewedAt: referral.reviewedAt,
      paidAt: referral.paidAt,
      rejectionReason: referral.rejectionReason,
    })),
  };
}

/** Administrative review queue. Payment remains an externally settled action. */
async function list(options: HostReferralListOptions = {}) {
  const search = options.search?.trim();
  const where = {
    ...(options.rewardStatus ? { rewardStatus: options.rewardStatus } : {}),
    ...(search ? {
      OR: [
        { inviterHost: { name: { contains: search, mode: "insensitive" as const } } },
        { inviterHost: { email: { contains: search, mode: "insensitive" as const } } },
        { referredUser: { name: { contains: search, mode: "insensitive" as const } } },
        { referredUser: { email: { contains: search, mode: "insensitive" as const } } },
      ],
    } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.hostReferral.findMany({
      where,
      skip: options.skip ?? 0,
      take: options.take ?? 20,
      orderBy: { createdAt: "desc" },
      select: {
        id: true, status: true, rewardStatus: true, rewardAmountCents: true, currency: true,
        createdAt: true, qualifiedAt: true, reviewedAt: true, paidAt: true, rejectionReason: true,
        inviterHost: { select: { id: true, name: true, email: true } },
        referredUser: { select: { id: true, name: true, email: true } },
        qualifyingBooking: { select: { id: true, endDate: true, status: true } },
        reviewedBy: { select: { id: true, name: true, email: true } },
      },
    }),
    prisma.hostReferral.count({ where }),
  ]);
  return { items, total };
}

async function review(actor: AuthUser, referralId: string, action: "APPROVE" | "REJECT" | "MARK_PAID", reason?: string) {
  const referral = await prisma.$transaction(async (tx) => {
    const current = await tx.hostReferral.findUnique({ where: { id: referralId } });
    if (!current) throw AppError.notFound("Host referral not found");
    if (action === "APPROVE" && current.rewardStatus !== HostReferralRewardStatus.QUALIFIED) {
      throw AppError.conflict("Only qualified host referral rewards can be approved.");
    }
    if (action === "REJECT" && current.rewardStatus !== HostReferralRewardStatus.PENDING && current.rewardStatus !== HostReferralRewardStatus.QUALIFIED) {
      throw AppError.conflict("This host referral reward can no longer be rejected.");
    }
    if (action === "MARK_PAID" && current.rewardStatus !== HostReferralRewardStatus.APPROVED) {
      throw AppError.conflict("Only approved rewards can be recorded as paid.");
    }
    return tx.hostReferral.update({
      where: { id: referralId },
      data: action === "APPROVE"
        ? { rewardStatus: HostReferralRewardStatus.APPROVED, reviewedById: actor.id, reviewedAt: new Date() }
        : action === "REJECT"
          ? { rewardStatus: HostReferralRewardStatus.REJECTED, reviewedById: actor.id, reviewedAt: new Date(), rejectionReason: reason?.trim() || "Not approved" }
          : { rewardStatus: HostReferralRewardStatus.PAID, paidAt: new Date() },
    });
  });
  await auditService.record({
    actorId: actor.id,
    actorEmail: actor.email,
    action: `HOST_REFERRAL_${action}`,
    resourceType: "HOST_REFERRAL",
    resourceId: referral.id,
    description: `Host referral reward marked ${action.toLowerCase()}.`,
    metadata: { inviterHostId: referral.inviterHostId, referredUserId: referral.referredUserId },
  });
  return referral;
}

export const hostReferralService = {
  attributeAndStartOnboarding,
  attributeOnRegistration,
  validateCode,
  ensureHostReferralCode,
  getDashboard,
  list,
  refreshLifecycle,
  review,
};
