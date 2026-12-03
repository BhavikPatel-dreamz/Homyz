import { prisma } from "@/lib/db/prisma";
import { createHash } from "node:crypto";
import { NotificationType, BookingStatus, Role } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { AppError } from "@/lib/api/errors";
import { getCounter, getOrSetCache, incrCounter } from "@/lib/redis/cache";
import { CACHE_KEYS, hashFilters } from "@/lib/redis/keys";
import { CACHE_TTL } from "@/lib/redis/ttl";
import { bookingDateKey } from "@/lib/booking/booking-date";
import { resolveDisputeNotificationDestination } from "@/lib/notifications/dispute-destination";
import {
  resolveHostNotificationDestination,
  resolveNotificationRoute,
} from "@/lib/notifications/host-destination";
import {
  isAdminScopedNotification,
  resolveAdminNotificationDestination,
  type AdminNotificationCategory,
} from "@/lib/notifications/admin-destination";
import { enqueueTransactionalNotification } from "@/services/transactional-notification.service";

export type NotificationDTO = {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  readAt: string | null;
  entityId: string | null;
  entityType: string | null;
  link: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
};

export type AdminNotificationDTO = NotificationDTO & {
  adminCategory: AdminNotificationCategory;
  categoryLabel: string;
  targetUrl: string;
};

type NotificationInput = {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  entityId?: string | null;
  entityType?: string | null;
  link?: string | null;
  metadata?: Prisma.InputJsonValue;
  deduplicationKey?: string | null;
};

function isTransactionalEmailNotification(data: NotificationInput): boolean {
  // Promotions are optional marketing communications and must not silently
  // become email campaigns.  The product currently has no email-preference
  // model beyond signup consent, so only operational notification categories
  // are eligible here.
  if (data.type === NotificationType.PROMOTION) return false;
  // Outbox delivery creates the in-app counterpart through this service. Do
  // not enqueue another outbox record and create a delivery loop.
  return !data.entityType?.startsWith("outbox:");
}

async function enqueueNotificationEmail(
  tx: Prisma.TransactionClient,
  notification: { id: string; updatedAt: Date },
  data: NotificationInput,
) {
  if (!isTransactionalEmailNotification(data)) return;
  const eventName = (data.entityType || data.type)
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "") || "SYSTEM";
  const contentHash = createHash("sha256")
    .update(`${data.type}\u0000${data.title}\u0000${data.message}\u0000${data.link || ""}`)
    .digest("hex")
    .slice(0, 20);
  await enqueueTransactionalNotification(tx, {
    eventType: `NOTIFICATION_${eventName}`,
    entityType: data.entityType || "NOTIFICATION",
    entityId: data.entityId || notification.id,
    idempotencyKey: `notification-email:${notification.id}:${contentHash}`,
    recipients: [{
      userId: data.userId,
      title: data.title,
      message: data.message,
      link: data.link || null,
      type: data.type,
    }],
  });
}

export type NotificationFilter = {
  type?: NotificationType | "ALL";
  unreadOnly?: boolean;
  skip?: number;
  take?: number;
};

export type AdminNotificationInboxFilter = {
  status?: "all" | "unread" | "read";
  category?: AdminNotificationCategory | "ALL";
  search?: string;
  page?: number;
  limit?: number;
};

const ADMIN_EXCLUDED_ENTITY_TYPES = [
  "booking",
  "host_booking",
  "conversation",
  "host_conversation",
  "profile_completion",
  "referral_program",
  "host_campaign_invitation",
  "host_campaign_update",
  "superhost_evaluation",
  "guest_favorite_evaluation",
  "pricing_availability_alert",
  "pricing_observation",
  "comparable_price_change",
];

function buildAdminInboxWhere(userId: string): Prisma.NotificationWhereInput {
  return {
    userId,
    AND: [
      {
        OR: [
          { entityType: null },
          { entityType: { notIn: ADMIN_EXCLUDED_ENTITY_TYPES } },
        ],
      },
      {
        NOT: {
          OR: [
            { link: { startsWith: "/host/" } },
            { link: { startsWith: "/profile/" } },
            { link: { startsWith: "/bookings/" } },
            { link: { startsWith: "/messages" } },
          ],
        },
      },
    ],
  };
}

function toDTO(n: {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  readAt: Date | null;
  entityId: string | null;
  entityType: string | null;
  link: string | null;
  metadata: Prisma.JsonValue | null;
  createdAt: Date;
  updatedAt: Date;
}): NotificationDTO {
  const metadata = (n.metadata as Record<string, unknown>) || null;
  const isAdminScoped = isAdminScopedNotification({
    entityType: n.entityType,
    link: n.link,
    metadata,
  });

  if (isAdminScoped) {
    const resolved = resolveAdminNotificationDestination({
      id: n.id,
      type: n.type,
      title: n.title,
      message: n.message,
      entityId: n.entityId,
      entityType: n.entityType,
      link: n.link,
      metadata,
    });

    return {
      id: n.id,
      userId: n.userId,
      type: n.type,
      title: n.title,
      message: n.message,
      isRead: n.isRead,
      readAt: n.readAt ? n.readAt.toISOString() : null,
      entityId: n.entityId,
      entityType: n.entityType,
      link: resolved.targetUrl,
      metadata,
      createdAt: n.createdAt.toISOString(),
      updatedAt: n.updatedAt.toISOString(),
    };
  }

  const isLicenseOrRegulation =
    Boolean(
      n.entityType?.toLowerCase().includes("license") ||
      n.entityType?.toLowerCase().includes("regulation") ||
      n.title?.toLowerCase().includes("license") ||
      n.title?.toLowerCase().includes("regulation")
    );

  const route = resolveNotificationRoute({
    id: n.id,
    type: n.type,
    title: n.title,
    message: n.message,
    entityId: n.entityId,
    entityType: n.entityType,
    link: n.link,
    metadata,
  });

  const isHostScoped =
    route.context === "HOST" ||
    n.entityType === "host_booking" ||
    metadata?.role === "host" ||
    n.entityType?.startsWith("listing") ||
    isLicenseOrRegulation ||
    n.entityType === "superhost_evaluation" ||
    n.entityType === "guest_favorite_evaluation" ||
    n.entityType === "pricing_availability_alert";

  let link = n.link;
  const needsResolution =
    isHostScoped &&
    (!link ||
      !link.startsWith("/host/") ||
      (isLicenseOrRegulation && !link.includes("/regulations")));

  if (needsResolution) {
    link = resolveHostNotificationDestination({
      id: n.id,
      type: n.type,
      title: n.title,
      message: n.message,
      entityId: n.entityId,
      entityType: n.entityType,
      link: n.link,
      metadata,
    });
  } else if (!link && route.targetUrl) {
    link = route.targetUrl;
  }

  return {
    id: n.id,
    userId: n.userId,
    type: n.type,
    title: n.title,
    message: n.message,
    isRead: n.isRead,
    readAt: n.readAt ? n.readAt.toISOString() : null,
    entityId: n.entityId,
    entityType: n.entityType,
    link,
    metadata,
    createdAt: n.createdAt.toISOString(),
    updatedAt: n.updatedAt.toISOString(),
  };
}

async function invalidateUserNotifications(userId: string): Promise<void> {
  await incrCounter(CACHE_KEYS.NOTIFICATIONS_VER(userId));
}

const historicalDisputeRepairAttempted = new Set<string>();

type HistoricalDisputeNotification = {
  id: string;
  entityId: string | null;
  metadata: Prisma.JsonValue | null;
  link: string | null;
};

type HistoricalDisputeCase = {
  id: string;
  bookingId: string | null;
  reportedById: string | null;
  metadata: Prisma.JsonValue | null;
};

/**
 * Old dispute notifications were created before role-specific case routes
 * existed. Repair only rows whose case relationship can be proved for the
 * notification recipient; unrelated or deleted references remain untouched.
 */
async function repairHistoricalDisputeLinks(userId: string): Promise<void> {
  if (historicalDisputeRepairAttempted.has(userId)) return;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (!user || ![Role.HOST, Role.USER, Role.ADMIN].includes(user.role)) {
    historicalDisputeRepairAttempted.add(userId);
    return;
  }

  const notifications = await prisma.notification.findMany({
    where: {
      userId,
      entityType: { startsWith: "dispute-" },
    },
    select: { id: true, entityId: true, metadata: true, link: true },
    take: 100,
  });
  const candidateIds = [...new Set(notifications.map((notification: HistoricalDisputeNotification) => {
    const metadata = notification.metadata as Record<string, unknown> | null;
    return typeof metadata?.disputeId === "string" ? metadata.disputeId : notification.entityId;
  }).filter((id: unknown): id is string => Boolean(id)))];
  if (!candidateIds.length) {
    historicalDisputeRepairAttempted.add(userId);
    return;
  }

  const candidateCases = await prisma.listingQualityIncident.findMany({
    where: {
      id: { in: candidateIds },
      ...(user.role === Role.HOST
        ? { listing: { hostId: userId } }
        : user.role === Role.USER
          ? { booking: { userId } }
          : {}),
    },
    select: { id: true, bookingId: true, reportedById: true, metadata: true },
  });
  const visibleCases = user.role === Role.HOST
    ? candidateCases.filter((incident: HistoricalDisputeCase) => {
        const metadata = incident.metadata as Record<string, unknown> | null;
        const participation = metadata?.hostParticipation as Record<string, unknown> | undefined;
        const requests = Array.isArray(metadata?.infoRequests) ? metadata.infoRequests : [];
        return incident.reportedById === userId
          || participation?.hostId === userId
          || requests.some((request) => (
            typeof request === "object"
            && request !== null
            && (request as Record<string, unknown>).target === "HOST"
          ));
      })
    : candidateCases;
  const casesById = new Map<string, { id: string; bookingId: string | null }>(
    visibleCases.map((incident: { id: string; bookingId: string | null }) => [incident.id, incident]),
  );
  const candidateHostCaseIds = new Set(candidateCases.map((incident: HistoricalDisputeCase) => incident.id));
  const recipient = user.role === Role.HOST ? "HOST" : user.role === Role.ADMIN ? "ADMIN" : "GUEST";
  const repairs = notifications.flatMap((notification: HistoricalDisputeNotification) => {
    const metadata = notification.metadata as Record<string, unknown> | null;
    const disputeId = typeof metadata?.disputeId === "string" ? metadata.disputeId : notification.entityId;
    const incident = disputeId ? casesById.get(disputeId) : undefined;
    const link = incident
      ? resolveDisputeNotificationDestination({ disputeId: incident.id, bookingId: incident.bookingId, recipient })
      : null;
    if (link && notification.link !== link) {
      return [prisma.notification.update({ where: { id: notification.id }, data: { link } })];
    }
    // Preserve premature notifications as audit history, but remove their deep
    // link until an Admin has actually shared the case with this Host.
    if (recipient === "HOST" && disputeId && candidateHostCaseIds.has(disputeId) && notification.link) {
      return [prisma.notification.update({ where: { id: notification.id }, data: { link: null } })];
    }
    return [];
  });
  if (repairs.length) {
    await Promise.all(repairs);
    await invalidateUserNotifications(userId);
  }
  historicalDisputeRepairAttempted.add(userId);
}

// In-flight synchronization mutex to avoid concurrent duplicate creation
const activeSyncs = new Map<string, Promise<void>>();

/**
 * Creates a notification record strictly for a specific user with idempotency protection.
 */
async function create(data: NotificationInput): Promise<NotificationDTO> {
  if (!data.userId) {
    throw AppError.badRequest("Cannot create notification without target userId");
  }

  // Durable idempotency for new producers. Legacy producers continue using the
  // prior entity-based compatibility path until they are migrated.
  if (data.deduplicationKey) {
    const existing = await prisma.notification.findUnique({ where: { deduplicationKey: data.deduplicationKey } });
    if (existing) return toDTO(existing);
    try {
      const created = await prisma.$transaction(async (tx) => {
        const notification = await tx.notification.create({ data: { userId: data.userId, type: data.type, title: data.title, message: data.message, entityId: data.entityId || null, entityType: data.entityType || null, link: data.link || null, metadata: data.metadata ?? undefined, deduplicationKey: data.deduplicationKey } });
        await enqueueNotificationEmail(tx, notification, data);
        return notification;
      });
      await invalidateUserNotifications(data.userId);
      return toDTO(created);
    } catch (error: unknown) {
      if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
        const raced = await prisma.notification.findUnique({ where: { deduplicationKey: data.deduplicationKey } });
        if (raced) return toDTO(raced);
      }
      throw error;
    }
  }

  // Compatibility idempotency for older notification producers.
  if (data.entityId) {
    const existing = await prisma.notification.findFirst({
      where: {
        userId: data.userId,
        type: data.type,
        entityId: data.entityId,
        ...(data.entityType ? { entityType: data.entityType } : {}),
      },
    });

    if (existing) {
      if (existing.title !== data.title || existing.message !== data.message) {
        const updated = await prisma.$transaction(async (tx) => {
          const notification = await tx.notification.update({
            where: { id: existing.id },
            data: {
              title: data.title,
              message: data.message,
              link: data.link || existing.link,
              metadata: data.metadata ?? undefined,
              isRead: false,
              readAt: null,
            },
          });
          await enqueueNotificationEmail(tx, notification, {
            ...data,
            link: data.link || existing.link,
          });
          return notification;
        });
        await invalidateUserNotifications(data.userId);
        return toDTO(updated);
      }
      return toDTO(existing);
    }
  } else if (data.entityType) {
    const existing = await prisma.notification.findFirst({
      where: {
        userId: data.userId,
        type: data.type,
        entityType: data.entityType,
      },
    });

    if (existing) {
      return toDTO(existing);
    }
  }

  const created = await prisma.$transaction(async (tx) => {
    const notification = await tx.notification.create({
      data: {
        userId: data.userId,
        type: data.type,
        title: data.title,
        message: data.message,
        entityId: data.entityId || null,
        entityType: data.entityType || null,
        link: data.link || null,
        metadata: data.metadata ?? undefined,
      },
    });
    await enqueueNotificationEmail(tx, notification, data);
    return notification;
  });

  await invalidateUserNotifications(data.userId);

  return toDTO(created);
}

/**
 * Ensures existing real bookings and events belonging strictly to the user have notifications.
 * Deduplicates and guarantees no cross-user pollution.
 */
async function syncRealEventsForUser(userId: string): Promise<void> {
  if (!userId) return;

  const existingSync = activeSyncs.get(userId);
  if (existingSync) {
    return existingSync;
  }

  const syncPromise = (async () => {
    try {
      // 1. Check existing bookings owned by this guest
      const userBookings = await prisma.booking.findMany({
        where: { userId }, // strictly for this user
        include: {
          listing: {
            select: {
              id: true,
              title: true,
              city: true,
              country: true,
              hostId: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 10,
      });

      for (const b of userBookings) {
        const existingNotif = await prisma.notification.findFirst({
          where: {
            userId,
            entityId: b.id,
            type: NotificationType.BOOKING,
          },
          select: { id: true },
        });

        if (!existingNotif) {
          const listingTitle = b.listing?.title || "Property";
          const startStr = bookingDateKey(b.startDate);
          const isConfirmed = b.status === BookingStatus.CONFIRMED;
          const isCancelled = b.status === BookingStatus.CANCELLED;

          let title = `Reservation Confirmed: ${listingTitle}`;
          let message = `Your reservation from ${startStr} has been confirmed. View your trip details and arrival instructions.`;
          let link = "/profile/tab/upcoming";

          if (isCancelled) {
            title = `Reservation Cancelled: ${listingTitle}`;
            message = `Your reservation for ${listingTitle} has been cancelled.`;
            link = "/profile/tab/past";
          } else if (!isConfirmed) {
            title = `Booking Request: ${listingTitle}`;
            message = `Your booking request for ${listingTitle} is being reviewed.`;
            link = "/profile/tab/upcoming";
          }

          await prisma.notification.create({
            data: {
              userId,
              type: NotificationType.BOOKING,
              title,
              message,
              entityId: b.id,
              entityType: "booking",
              link,
              createdAt: b.createdAt,
              metadata: {
                bookingId: b.id,
                listingId: b.listingId,
                status: b.status,
                role: "guest",
                recipientRole: "guest",
              },
            },
          });
        }
      }

      // 1b. Check existing reservations on listings owned by this host
      const hostListings = await prisma.listing.findMany({
        where: { hostId: userId },
        select: { id: true },
      });

      if (hostListings.length > 0) {
        const hostListingIds = hostListings.map((l: { id: string }) => l.id);
        const hostBookings = await prisma.booking.findMany({
          where: {
            listingId: { in: hostListingIds },
          },
          include: {
            user: {
              select: {
                id: true,
                name: true,
              },
            },
            listing: {
              select: {
                id: true,
                title: true,
                city: true,
                country: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
          take: 15,
        });

        for (const hb of hostBookings) {
          if (hb.userId === userId) continue;

          const existingHostNotif = await prisma.notification.findFirst({
            where: {
              userId,
              entityId: hb.id,
              entityType: "host_booking",
              type: NotificationType.BOOKING,
            },
            select: { id: true },
          });

          if (!existingHostNotif) {
            const listingTitle = hb.listing?.title || "Property";
            const guestName = hb.user?.name || "A guest";
            const startStr = bookingDateKey(hb.startDate);
            const endStr = bookingDateKey(hb.endDate);
            const isConfirmed = hb.status === BookingStatus.CONFIRMED;
            const isCancelled = hb.status === BookingStatus.CANCELLED;

            let title = `New Reservation: ${listingTitle}`;
            let message = `${guestName} booked ${listingTitle} from ${startStr} to ${endStr}.`;
            const link = `/host/bookings/${hb.id}`;

            if (isCancelled) {
              title = `Reservation Cancelled: ${listingTitle}`;
              message = `${guestName} cancelled their reservation for ${listingTitle}.`;
            } else if (!isConfirmed) {
              title = `Booking Request: ${listingTitle}`;
              message = `${guestName} requested to book ${listingTitle} from ${startStr} to ${endStr}.`;
            }

            await prisma.notification.create({
              data: {
                userId,
                type: NotificationType.BOOKING,
                title,
                message,
                entityId: hb.id,
                entityType: "host_booking",
                link,
                createdAt: hb.createdAt,
                metadata: {
                  bookingId: hb.id,
                  listingId: hb.listingId,
                  guestId: hb.userId,
                  guestName,
                  status: hb.status,
                  role: "host",
                  recipientRole: "host",
                },
              },
            });
          }
        }
      }

      // 2. Check profile completion alert for this user
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          birthDate: true,
          phone: true,
          referralCode: true,
          role: true,
        },
      });

      if (user && user.role !== Role.ADMIN && (!user.birthDate || !user.phone)) {
        const existingSystemNotif = await prisma.notification.findFirst({
          where: {
            userId,
            type: NotificationType.SYSTEM,
            entityType: "profile_completion",
          },
          select: { id: true },
        });

        if (!existingSystemNotif) {
          await prisma.notification.create({
            data: {
              userId,
              type: NotificationType.SYSTEM,
              title: "Complete your profile information",
              message: "Please add your birth date and contact number to complete your account setup and unlock full guest access.",
              link: user?.role === Role.HOST
                ? "/host/account-settings"
                : "/profile/tab/profile_management/profile_information",
              entityType: "profile_completion",
            },
          });
        }
      }

      // 3. User's own referral code promo (never another user's code)
      if (user?.referralCode && user.role !== Role.ADMIN) {
        const existingPromo = await prisma.notification.findFirst({
          where: {
            userId,
            type: NotificationType.PROMOTION,
            entityType: "referral_program",
          },
          select: { id: true },
        });

        if (!existingPromo) {
          await prisma.notification.create({
            data: {
              userId,
              type: NotificationType.PROMOTION,
              title: "Invite Friends & Earn Rewards",
              message: `Share your referral code ${user.referralCode} with friends to earn points toward your next getaway!`,
              link: user?.role === Role.HOST
                ? "/host/refer"
                : "/profile/tab/invite",
              entityType: "referral_program",
            },
          });
        }
      }
    } finally {
      activeSyncs.delete(userId);
    }
  })();

  activeSyncs.set(userId, syncPromise);
  return syncPromise;
}

/**
 * Fetches notifications strictly for the given user, sorted newest-first.
 * Guaranteed never to return notifications belonging to another user.
 */
async function listForUser(
  userId: string,
  filter?: NotificationFilter,
): Promise<{ items: NotificationDTO[]; total: number; unreadCount: number }> {
  if (!userId) {
    throw AppError.unauthorized("Authentication required to list notifications");
  }

  await repairHistoricalDisputeLinks(userId);

  // STRICT query clause: only notifications where userId equals the authenticated user's ID
  const whereClause: Prisma.NotificationWhereInput = {
    userId,
  };

  if (filter?.type && filter.type !== "ALL") {
    whereClause.type = filter.type;
  }

  if (filter?.unreadOnly) {
    whereClause.isRead = false;
  }

  const skip = Math.max(0, Math.trunc(filter?.skip ?? 0));
  const take = Math.min(50, Math.max(1, Math.trunc(filter?.take ?? 20)));
  const version = await getCounter(CACHE_KEYS.NOTIFICATIONS_VER(userId));
  const cacheKey = CACHE_KEYS.NOTIFICATIONS_PAGE(
    userId,
    version,
    hashFilters({ type: filter?.type, unreadOnly: filter?.unreadOnly, skip, take }),
  );

  return getOrSetCache(
    cacheKey,
    async () => {
      const [rawItems, total, unreadCount] = await Promise.all([
        prisma.notification.findMany({
          where: whereClause,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          skip,
          take,
        }),
        prisma.notification.count({ where: whereClause }),
        prisma.notification.count({ where: { userId, isRead: false } }),
      ]);

      return {
        items: rawItems.map(toDTO),
        total,
        unreadCount,
      };
    },
    { ttl: CACHE_TTL.SHORT_LIVED },
  );
}

/**
 * Gets count of unread notifications strictly for a user.
 */
async function getUnreadCount(userId: string): Promise<number> {
  if (!userId) return 0;
  return prisma.notification.count({
    where: { userId, isRead: false },
  });
}

/**
 * Marks a specific notification as read.
 * Enforces ownership: only the notification owner can mark it.
 */
async function markAsRead(
  userId: string,
  notificationId: string,
): Promise<NotificationDTO> {
  const existing = await prisma.notification.findUnique({
    where: { id: notificationId },
  });

  if (!existing) {
    throw AppError.notFound("Notification not found");
  }

  if (existing.userId !== userId) {
    throw AppError.forbidden("You cannot modify another user's notification");
  }

  if (existing.isRead) {
    return toDTO(existing);
  }

  const updated = await prisma.notification.update({
    where: { id: notificationId },
    data: {
      isRead: true,
      readAt: new Date(),
    },
  });

  await invalidateUserNotifications(userId);

  return toDTO(updated);
}

/**
 * Toggles or marks a notification as unread.
 * Enforces ownership: only the notification owner can mark it.
 */
async function markAsUnread(
  userId: string,
  notificationId: string,
): Promise<NotificationDTO> {
  const existing = await prisma.notification.findUnique({
    where: { id: notificationId },
  });

  if (!existing) {
    throw AppError.notFound("Notification not found");
  }

  if (existing.userId !== userId) {
    throw AppError.forbidden("You cannot modify another user's notification");
  }

  const updated = await prisma.notification.update({
    where: { id: notificationId },
    data: {
      isRead: false,
      readAt: null,
    },
  });

  await invalidateUserNotifications(userId);

  return toDTO(updated);
}

/**
 * Marks all notifications as read for a user.
 * Strictly scoped to the authenticated user.
 */
async function markAllAsRead(userId: string): Promise<{ count: number }> {
  if (!userId) {
    throw AppError.unauthorized("Authentication required");
  }

  const res = await prisma.notification.updateMany({
    where: {
      userId,
      isRead: false,
    },
    data: {
      isRead: true,
      readAt: new Date(),
    },
  });

  if (res.count > 0) await invalidateUserNotifications(userId);

  return { count: res.count };
}

/**
 * Deletes a notification (enforcing ownership).
 */
async function deleteNotification(
  userId: string,
  notificationId: string,
): Promise<void> {
  const existing = await prisma.notification.findUnique({
    where: { id: notificationId },
  });

  if (!existing) {
    throw AppError.notFound("Notification not found");
  }

  if (existing.userId !== userId) {
    throw AppError.forbidden("You cannot delete another user's notification");
  }

  await prisma.notification.delete({
    where: { id: notificationId },
  });
  await invalidateUserNotifications(userId);
}

/**
 * Helper to dispatch a targeted message notification to a specific participant.
 */
async function sendHostMessageNotification(params: {
  recipientUserId: string;
  senderName: string;
  messagePreview: string;
  conversationId: string;
}): Promise<NotificationDTO> {
  return create({
    userId: params.recipientUserId,
    type: NotificationType.MESSAGE,
    title: `Message from ${params.senderName}`,
    message: params.messagePreview,
    entityId: params.conversationId,
    entityType: "host_conversation",
    link: `/host/messages?id=${params.conversationId}`,
    metadata: {
      conversationId: params.conversationId,
      senderName: params.senderName,
      role: "host",
      recipientRole: "host",
    },
  });
}

async function sendMessageNotification(params: {
  recipientUserId: string;
  senderName: string;
  messagePreview: string;
  conversationId: string;
  isHostRecipient: boolean;
}): Promise<NotificationDTO> {
  const role = params.isHostRecipient ? "host" : "guest";
  return create({
    userId: params.recipientUserId,
    type: NotificationType.MESSAGE,
    title: `Message from ${params.senderName}`,
    message: params.messagePreview,
    entityId: params.conversationId,
    entityType: params.isHostRecipient ? "host_conversation" : "conversation",
    link: params.isHostRecipient ? `/host/messages?id=${params.conversationId}` : `/messages?id=${params.conversationId}`,
    metadata: {
      conversationId: params.conversationId,
      senderName: params.senderName,
      role,
      recipientRole: role,
    },
  });
}

export type CampaignNotificationEvent =
  | "NEW_INVITATION"
  | "TERMS_UPDATED"
  | "REMINDER"
  | "PARTICIPATION_ACCEPTED"
  | "CAMPAIGN_ACTIVATED"
  | "CAMPAIGN_PAUSED"
  | "CAMPAIGN_ENDED";

/**
 * Delivers (or re-opens) the single durable bell notification for a host
 * campaign invitation.  The revision is part of the key so changed financial
 * terms create a fresh actionable notification, while repeated publishing of
 * the same revision cannot create duplicates.
 */
async function sendCampaignInvitationNotification(params: {
  hostId: string;
  campaignId: string;
  campaignVersionId: string;
  remind?: boolean;
  reason?: "NEW_INVITATION" | "TERMS_UPDATED" | "REMINDER";
  invitationId?: string;
  campaignName?: string;
}): Promise<NotificationDTO> {
  const hostUser = await prisma.user.findUnique({
    where: { id: params.hostId },
    select: { id: true, role: true, roles: true },
  });
  const isEligibleHost = Boolean(
    hostUser &&
      (hostUser.role === "HOST" ||
        hostUser.role === "ADMIN" ||
        hostUser.roles?.includes("HOST") ||
        hostUser.roles?.includes("ADMIN")),
  );
  if (!isEligibleHost) {
    throw new Error(`Recipient ${params.hostId} is not an eligible host account.`);
  }

  const invitationRef = params.invitationId || `${params.campaignId}:${params.hostId}`;
  const reason = params.reason || (params.remind ? "REMINDER" : "NEW_INVITATION");
  const campaignLabel = params.campaignName ? ` ("${params.campaignName}")` : "";
  const isTermsUpdated = reason === "TERMS_UPDATED";
  const isReminder = reason === "REMINDER" || Boolean(params.remind && !isTermsUpdated);

  const title = isTermsUpdated
    ? "Campaign Terms Updated"
    : isReminder
    ? "Campaign Approval Required"
    : "New Campaign Invitation";
  const message = isTermsUpdated
    ? `The campaign terms have changed${campaignLabel}. Please review and approve the updated conditions.`
    : isReminder
    ? `Your approval is still required for one or more properties in this campaign${campaignLabel}. Review the campaign to complete your participation.`
    : `You have been invited to participate in a promotional campaign${campaignLabel}. Review the campaign details and approve your participating properties.`;

  const link = `/host/promotions?campaignId=${encodeURIComponent(params.campaignId)}&invitationId=${encodeURIComponent(invitationRef)}`;
  const deduplicationKey = `campaign-invitation:${params.campaignId}:${params.campaignVersionId}:${params.hostId}`;

  if (params.remind || isTermsUpdated) {
    const reopened = await prisma.notification.updateMany({
      where: { deduplicationKey },
      data: {
        isRead: false,
        readAt: null,
        title,
        message,
        link,
      },
    });
    if (reopened.count > 0) {
      await invalidateUserNotifications(params.hostId);
      const existing = await prisma.notification.findUnique({ where: { deduplicationKey } });
      if (existing) return toDTO(existing);
    }
  }

  return create({
    userId: params.hostId,
    type: NotificationType.PROMOTION,
    title,
    message,
    entityId: params.campaignId,
    entityType: "host_campaign_invitation",
    link,
    metadata: {
      role: "host",
      recipientRole: "host",
      campaignId: params.campaignId,
      campaignVersionId: params.campaignVersionId,
      invitationId: invitationRef,
      campaignEvent: reason,
      actionLabel: isTermsUpdated
        ? "Review Updated Terms"
        : isReminder
        ? "Approve Properties"
        : "View Campaign Invitation",
    },
    deduplicationKey,
  });
}

async function sendCampaignLifecycleNotification(params: {
  hostId: string;
  campaignId: string;
  campaignName?: string;
  event: "PARTICIPATION_ACCEPTED" | "CAMPAIGN_ACTIVATED" | "CAMPAIGN_PAUSED" | "CAMPAIGN_ENDED";
  invitationId?: string;
  eventScopeKey?: string;
}): Promise<NotificationDTO | null> {
  const userExists = await prisma.user.findUnique({
    where: { id: params.hostId },
    select: { id: true },
  });
  if (!userExists) return null;

  const campaignLabel = params.campaignName ? `"${params.campaignName}"` : "promotional campaign";
  const invitationRef = params.invitationId || `${params.campaignId}:${params.hostId}`;
  const scopeKey = params.eventScopeKey || new Date().toISOString().slice(0, 13);
  const deduplicationKey = `campaign-lifecycle:${params.event}:${params.campaignId}:${params.hostId}:${scopeKey}`;

  let title = "Campaign Update";
  let message = `There is an update on ${campaignLabel}.`;
  let actionLabel = "View Campaign";

  switch (params.event) {
    case "PARTICIPATION_ACCEPTED":
      title = "Participation Accepted";
      message = `Your properties are now authorized to participate in ${campaignLabel}.`;
      actionLabel = "View Active Participation";
      break;
    case "CAMPAIGN_ACTIVATED":
      title = "Campaign Activated";
      message = `${campaignLabel} has been resumed and is now active for participating properties.`;
      actionLabel = "View Campaign";
      break;
    case "CAMPAIGN_PAUSED":
      title = "Campaign Paused";
      message = `${campaignLabel} has been paused by Homyz. Participating properties will not receive new campaign bookings until resumed.`;
      actionLabel = "View Campaign";
      break;
    case "CAMPAIGN_ENDED":
      title = "Campaign Ended";
      message = `${campaignLabel} has ended and is now in your participation history.`;
      actionLabel = "View History";
      break;
  }

  return create({
    userId: params.hostId,
    type: NotificationType.PROMOTION,
    title,
    message,
    entityId: params.campaignId,
    entityType: "host_campaign_update",
    link: `/host/promotions?campaignId=${encodeURIComponent(params.campaignId)}`,
    metadata: {
      role: "host",
      recipientRole: "host",
      campaignId: params.campaignId,
      invitationId: invitationRef,
      campaignEvent: params.event,
      actionLabel,
    },
    deduplicationKey,
  });
}

async function getAdminInboxUnreadCount(userId: string): Promise<number> {
  if (!userId) return 0;
  return prisma.notification.count({
    where: {
      ...buildAdminInboxWhere(userId),
      isRead: false,
    },
  });
}

async function listForAdminInbox(
  userId: string,
  filter?: AdminNotificationInboxFilter,
): Promise<{
  items: AdminNotificationDTO[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  unreadCount: number;
}> {
  if (!userId) {
    throw AppError.unauthorized("Authentication required to list admin notifications");
  }

  await repairHistoricalDisputeLinks(userId);

  const page = Math.max(1, Math.trunc(filter?.page ?? 1));
  const limit = Math.min(50, Math.max(1, Math.trunc(filter?.limit ?? 20)));
  const status = filter?.status || "all";
  const category = filter?.category || "ALL";
  const searchTerm = filter?.search?.trim() || "";

  const baseWhere = buildAdminInboxWhere(userId);
  const existingAnd = Array.isArray(baseWhere.AND) ? baseWhere.AND : [];
  const filteredWhere: Prisma.NotificationWhereInput = {
    ...baseWhere,
    ...(status === "unread" ? { isRead: false } : status === "read" ? { isRead: true } : {}),
    ...(searchTerm
      ? {
          AND: [
            ...existingAnd,
            {
              OR: [
                { title: { contains: searchTerm, mode: "insensitive" } },
                { message: { contains: searchTerm, mode: "insensitive" } },
                { entityId: { contains: searchTerm, mode: "insensitive" } },
                { entityType: { contains: searchTerm, mode: "insensitive" } },
              ],
            },
          ],
        }
      : {}),
  };

  const toAdminDTO = (raw: {
    id: string;
    userId: string;
    type: NotificationType;
    title: string;
    message: string;
    isRead: boolean;
    readAt: Date | null;
    entityId: string | null;
    entityType: string | null;
    link: string | null;
    metadata: Prisma.JsonValue | null;
    createdAt: Date;
    updatedAt: Date;
  }): AdminNotificationDTO | null => {
    const metadata = (raw.metadata as Record<string, unknown>) || null;
    if (!isAdminScopedNotification({ entityType: raw.entityType, link: raw.link, metadata })) {
      return null;
    }
    const dto = toDTO(raw);
    const resolved = resolveAdminNotificationDestination({
      id: raw.id,
      type: raw.type,
      title: raw.title,
      message: raw.message,
      entityId: raw.entityId,
      entityType: raw.entityType,
      link: raw.link,
      metadata,
    });
    return {
      ...dto,
      link: resolved.targetUrl,
      targetUrl: resolved.targetUrl,
      adminCategory: resolved.category,
      categoryLabel: resolved.categoryLabel,
    };
  };

  if (category === "ALL") {
    const skip = (page - 1) * limit;
    const [rawItems, total, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: filteredWhere,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: limit,
      }),
      prisma.notification.count({ where: filteredWhere }),
      getAdminInboxUnreadCount(userId),
    ]);

    const items = rawItems
      .map(toAdminDTO)
      .filter((item: AdminNotificationDTO | null): item is AdminNotificationDTO => item !== null);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      unreadCount,
    };
  }

  const [rawCandidates, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: filteredWhere,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 500,
    }),
    getAdminInboxUnreadCount(userId),
  ]);

  const matching = rawCandidates
    .map(toAdminDTO)
    .filter(
      (item: AdminNotificationDTO | null): item is AdminNotificationDTO =>
        item !== null && item.adminCategory === category,
    );

  const total = matching.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * limit;

  return {
    items: matching.slice(start, start + limit),
    total,
    page: safePage,
    limit,
    totalPages,
    unreadCount,
  };
}

async function markAdminAllAsRead(userId: string): Promise<{ count: number; unreadCount: number }> {
  if (!userId) {
    throw AppError.unauthorized("Authentication required");
  }

  const res = await prisma.notification.updateMany({
    where: {
      ...buildAdminInboxWhere(userId),
      isRead: false,
    },
    data: {
      isRead: true,
      readAt: new Date(),
    },
  });

  if (res.count > 0) await invalidateUserNotifications(userId);
  const unreadCount = await getAdminInboxUnreadCount(userId);

  return { count: res.count, unreadCount };
}

/**
 * Fans out an actionable administrative notification to active ADMIN accounts
 * with deterministic per-admin deduplication keys and strict /admin/* destinations.
 */
async function notifyAdmins(params: {
  eventKey: string;
  type: NotificationType;
  title: string;
  message: string;
  entityId?: string | null;
  entityType: string;
  link: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const admins = await prisma.user.findMany({
    where: {
      status: "ACTIVE",
      OR: [{ role: Role.ADMIN }, { adminRoleId: { not: null } }],
    },
    select: { id: true },
    take: 50,
  });

  if (!admins.length) return;

  const mergedMetadata: Record<string, unknown> = {
    ...(params.metadata || {}),
    role: "admin",
    recipientRole: "ADMIN",
  };
  const resolved = resolveAdminNotificationDestination({
    type: params.type,
    title: params.title,
    message: params.message,
    entityId: params.entityId,
    entityType: params.entityType,
    link: params.link,
    metadata: mergedMetadata,
  });

  await Promise.all(
    admins.map((admin: { id: string }) =>
      create({
        userId: admin.id,
        type: params.type,
        title: params.title,
        message: params.message,
        entityId: params.entityId,
        entityType: params.entityType,
        link: resolved.targetUrl,
        metadata: mergedMetadata as Prisma.InputJsonValue,
        deduplicationKey: `admin:${params.eventKey}:${admin.id}`,
      }).catch((err: unknown) => {
        console.warn("[notificationService.notifyAdmins] Failed to notify admin:", err);
      }),
    ),
  );
}

export const notificationService = {
  create,
  listForUser,
  listForAdminInbox,
  getUnreadCount,
  getAdminInboxUnreadCount,
  markAsRead,
  markAsUnread,
  markAllAsRead,
  markAdminAllAsRead,
  deleteNotification,
  syncRealEventsForUser,
  notifyAdmins,
  sendHostMessageNotification,
  sendMessageNotification,
  sendCampaignInvitationNotification,
  sendCampaignLifecycleNotification,
};
