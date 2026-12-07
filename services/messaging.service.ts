import path from "node:path";
import crypto from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import {
  calculateHostResponseMetricsFromConversations,
  type HostResponseMetrics,
} from "@/lib/messaging/response-metrics";
import {
  ConversationType,
  ConversationStatus,
  MessageType,
  SpecialOfferStatus,
  BookingStatus,
  ListingStatus,
  Role,
  ListingCoHostStatus,
  CoHostPermissionLevel,
} from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import { AppError } from "@/lib/api/errors";
import type { AuthUser } from "@/lib/auth/types";
import { notificationService } from "./notification.service";
import {
  savePrivateMedia,
  readPrivateMedia,
  deletePrivateMedia,
} from "@/lib/storage/media";
import { HOST_MESSAGE_MAX_LENGTH } from "@/lib/booking/host-message";
import { bookingDateKey, parseBookingDate } from "@/lib/booking/booking-date";
import { moderationService } from "./moderation.service";
import { recordInquiryAnalyticsEvent } from "./listing-analytics.service";
import {
  publishConversationRead,
  publishConversationUpdated,
  publishMessageCreated,
} from "@/lib/messaging/realtime";

export type MessageAttachmentDTO = {
  id: string;
  conversationId: string;
  messageId: string | null;
  fileName: string;
  fileType: "IMAGE" | "DOCUMENT";
  mimeType: string;
  fileSize: number;
  fileUrl: string;
  createdAt: string;
};

export type MessageDTO = {
  id: string;
  conversationId: string;
  senderId: string | null;
  type: MessageType;
  content: string;
  readAt: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  sender?: {
    id: string;
    name: string | null;
    image: string | null;
    role: string;
  } | null;
  isOwn: boolean;
  attachments?: MessageAttachmentDTO[];
};

export type SpecialOfferDTO = {
  id: string;
  conversationId: string;
  hostId: string;
  guestId: string;
  listingId: string;
  startDate: string;
  endDate: string;
  guests: number;
  subtotalPrice: number;
  currency: string;
  status: SpecialOfferStatus;
  expiresAt: string | null;
  createdAt: string;
};

export type ConversationBookingDTO = {
  id: string;
  status: BookingStatus;
  startDate: string;
  endDate: string;
  guests: number;
  totalPrice: number | null;
  nightlyPrice: number | null;
  currency: string;
  cancellationPolicy: string | null;
  isNonRefundable?: boolean;
  priceBreakdown?: any;
  createdAt?: string;
};

/**
 * A host-visible status derived from confirmed reservations for this exact
 * guest/listing conversation. Upcoming confirmed bookings are intentionally
 * considered active reservation context; cancelled and pending bookings remain
 * inquiries until they are confirmed.
 */
export type ReservationContextDTO = {
  kind: "ACTIVE_RESERVATION" | "PAST_STAY" | "INQUIRY";
  booking: ConversationBookingDTO | null;
};

export type ConversationDTO = {
  id: string;
  guestId: string;
  hostId: string;
  listingId: string;
  bookingId: string | null;
  type: ConversationType;
  status: ConversationStatus;
  lastMessageAt: string;
  createdAt: string;
  updatedAt: string;
  unreadCount: number;
  guest: {
    id: string;
    name: string | null;
    image: string | null;
    email: string | null;
    createdAt: string;
    phone?: string | null;
    isSuperhost?: boolean;
    identityVerified?: boolean;
    emailVerified?: boolean;
  };
  host: {
    id: string;
    name: string | null;
    image: string | null;
    email: string | null;
    createdAt: string;
    isSuperhost?: boolean;
  };
  listing: {
    id: string;
    title: string;
    photos: string[];
    city: string | null;
    district?: string | null;
    country: string | null;
    price: number;
    propertyType: string | null;
    roomType?: string | null;
    checkInStart?: string | null;
    checkOutTime?: string | null;
    cancellationPolicy?: string | null;
  };
  booking?: ConversationBookingDTO | null;
  reservationContext: ReservationContextDTO;
  lastMessage?: MessageDTO | null;
  activeSpecialOffer?: SpecialOfferDTO | null;
  specialOffers?: SpecialOfferDTO[];
};

function toMessageDTO(m: any, currentUserId: string): MessageDTO {
  const metadata = (m.metadata as Record<string, unknown>) || null;
  let content = m.content;
  if (metadata?.isModerated) {
    if (metadata.moderatedAction === "REMOVE") {
      content =
        "[This message was removed by Trust & Safety for violating community guidelines]";
    } else if (metadata.moderatedAction === "HIDE") {
      content =
        "[This message has been hidden pending moderation investigation]";
    }
  }

  return {
    id: m.id,
    conversationId: m.conversationId,
    senderId: m.senderId,
    type: m.type,
    content,
    readAt: m.readAt ? m.readAt.toISOString() : null,
    metadata,
    createdAt: m.createdAt.toISOString(),
    sender: m.sender
      ? {
          id: m.sender.id,
          name: m.sender.name,
          image: m.sender.image,
          role: m.sender.role,
        }
      : null,
    isOwn: m.senderId === currentUserId,
    attachments: Array.isArray(m.attachments)
      ? m.attachments.map((a: any) => ({
          id: a.id,
          conversationId: a.conversationId,
          messageId: a.messageId || null,
          fileName: a.fileName,
          fileType: a.fileType as "IMAGE" | "DOCUMENT",
          mimeType: a.mimeType,
          fileSize: a.fileSize,
          fileUrl: a.fileUrl || `/api/v1/messages/attachments/${a.id}`,
          createdAt:
            a.createdAt instanceof Date
              ? a.createdAt.toISOString()
              : a.createdAt,
        }))
      : [],
  };
}

function toSpecialOfferDTO(o: any): SpecialOfferDTO {
  return {
    id: o.id,
    conversationId: o.conversationId,
    hostId: o.hostId,
    guestId: o.guestId,
    listingId: o.listingId,
    startDate: bookingDateKey(o.startDate),
    endDate: bookingDateKey(o.endDate),
    guests: o.guests,
    subtotalPrice: o.subtotalPrice,
    currency: o.currency,
    status: o.status,
    expiresAt: o.expiresAt ? o.expiresAt.toISOString() : null,
    createdAt: o.createdAt.toISOString(),
  };
}

function toConversationBookingDTO(booking: any): ConversationBookingDTO {
  return {
    id: booking.id,
    status: booking.status,
    startDate: bookingDateKey(booking.startDate),
    endDate: bookingDateKey(booking.endDate),
    guests: booking.guests,
    totalPrice: booking.totalPrice ?? null,
    nightlyPrice: booking.nightlyPrice ?? null,
    currency: booking.currency ?? "SAR",
    cancellationPolicy: booking.cancellationPolicy ?? null,
    isNonRefundable: Boolean(booking.isNonRefundable),
    priceBreakdown: booking.priceBreakdown ?? null,
    createdAt: booking.createdAt ? booking.createdAt.toISOString() : undefined,
  };
}

/**
 * Precedence: a current or upcoming confirmed reservation wins; otherwise the
 * most recently checked-out confirmed reservation is a past stay; all other
 * states (pending, cancelled, expired inquiry) are an inquiry.
 */
export function classifyReservationContext(
  bookings: Array<ConversationBookingDTO | null | undefined>,
  today = bookingDateKey(new Date()),
): ReservationContextDTO {
  const confirmed = bookings.filter(
    (booking): booking is ConversationBookingDTO =>
      Boolean(booking && booking.status === BookingStatus.CONFIRMED),
  );
  const active = confirmed
    .filter((booking) => booking.endDate >= today)
    .sort((left, right) => {
      const leftIsCurrent = left.startDate <= today;
      const rightIsCurrent = right.startDate <= today;
      if (leftIsCurrent !== rightIsCurrent) return leftIsCurrent ? -1 : 1;
      return left.startDate.localeCompare(right.startDate);
    })[0];
  if (active) return { kind: "ACTIVE_RESERVATION", booking: active };

  const past = confirmed
    .filter((booking) => booking.endDate < today)
    .sort((left, right) => right.endDate.localeCompare(left.endDate))[0];
  if (past) return { kind: "PAST_STAY", booking: past };

  return { kind: "INQUIRY", booking: null };
}

function toConversationDTO(
  c: any,
  currentUserId: string,
  unreadCount = 0,
  reservationContext?: ReservationContextDTO,
): ConversationDTO {
  const latestMessage =
    Array.isArray(c.messages) && c.messages.length > 0 ? c.messages[0] : null;
  const isAlreadyBooked = Boolean(
    c.booking && c.booking.status === BookingStatus.CONFIRMED,
  );
  const activeOffer =
    !isAlreadyBooked &&
    Array.isArray(c.specialOffers) &&
    c.specialOffers.length > 0
      ? c.specialOffers.find(
          (so: any) =>
            (so.status === SpecialOfferStatus.PENDING ||
              so.status === SpecialOfferStatus.ACCEPTED) &&
            (!so.expiresAt || new Date(so.expiresAt) > new Date()),
        )
      : null;
  const specialOffersList = Array.isArray(c.specialOffers)
    ? c.specialOffers.map(toSpecialOfferDTO)
    : [];

  return {
    id: c.id,
    guestId: c.guestId,
    hostId: c.hostId,
    listingId: c.listingId,
    bookingId: c.bookingId,
    type: c.type,
    status: c.status,
    lastMessageAt: c.lastMessageAt
      ? c.lastMessageAt.toISOString()
      : c.createdAt.toISOString(),
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    unreadCount,
    guest: {
      id: c.guest.id,
      name: c.guest.name,
      image: c.guest.image,
      email: c.guest.email ?? null,
      createdAt: c.guest.createdAt
        ? c.guest.createdAt.toISOString()
        : new Date().toISOString(),
      phone: c.guest.phone || null,
      emailVerified: Boolean(c.guest.emailVerified),
      identityVerified: Boolean(
        c.guest.personalInfo?.identityStatus === "VERIFIED" ||
          c.guest.personalInfo?.identityVerified,
      ),
    },
    host: {
      id: c.host.id,
      name: c.host.name,
      image: c.host.image,
      email: c.host.email ?? null,
      createdAt: c.host.createdAt
        ? c.host.createdAt.toISOString()
        : new Date().toISOString(),
    },
    listing: {
      id: c.listing.id,
      title: c.listing.title,
      photos: Array.isArray(c.listing.photos) ? c.listing.photos : [],
      city: c.listing.city || null,
      district: c.listing.district || null,
      country: c.listing.country || null,
      price: c.listing.price || 0,
      propertyType: c.listing.propertyType || null,
      roomType: c.listing.listingType || null,
      checkInStart: c.listing.checkInStart || null,
      checkOutTime: c.listing.checkOutTime || null,
      cancellationPolicy: c.listing.cancellationPolicy || null,
    },
    booking: c.booking ? toConversationBookingDTO(c.booking) : null,
    reservationContext:
      reservationContext ??
      classifyReservationContext(
        c.booking ? [toConversationBookingDTO(c.booking)] : [],
      ),
    lastMessage: latestMessage
      ? toMessageDTO(latestMessage, currentUserId)
      : null,
    activeSpecialOffer: activeOffer ? toSpecialOfferDTO(activeOffer) : null,
    specialOffers: specialOffersList,
  };
}

function emitMessageCreated(
  conversation: { id: string; guestId: string; hostId: string },
  message: any,
): void {
  publishMessageCreated({
    conversationId: conversation.id,
    guestId: conversation.guestId,
    hostId: conversation.hostId,
    guestMessage: toMessageDTO(message, conversation.guestId),
    hostMessage: toMessageDTO(message, conversation.hostId),
    senderId: message.senderId ?? null,
  });
}

async function hasCoHostMessagingAccess(actor: AuthUser, listingId: string): Promise<boolean> {
  if (actor.role === Role.ADMIN) return true;
  const assignment = await prisma.listingCoHost.findFirst({
    where: {
      listingId,
      userId: actor.id,
      status: ListingCoHostStatus.ACCEPTED,
      permissionLevel: { in: [CoHostPermissionLevel.FULL_ACCESS, CoHostPermissionLevel.CALENDAR_AND_MESSAGING] },
    },
    select: { id: true },
  });
  return Boolean(assignment);
}

async function hasFullCoHostReservationAccess(actor: AuthUser, listingId: string): Promise<boolean> {
  if (actor.role === Role.ADMIN) return true;
  const assignment = await prisma.listingCoHost.findFirst({
    where: { listingId, userId: actor.id, status: ListingCoHostStatus.ACCEPTED, permissionLevel: CoHostPermissionLevel.FULL_ACCESS },
    select: { id: true },
  });
  return Boolean(assignment);
}

/**
 * List conversations for the authenticated user with filters and search.
 */
async function listConversationsForUser(
  actor: AuthUser,
  params: {
    role?: "guest" | "host" | "all";
    filter?: "all" | "unread";
    search?: string;
    skip?: number;
    take?: number;
  } = {},
): Promise<{
  conversations: ConversationDTO[];
  total: number;
  unreadTotal: number;
}> {
  const roleFilter = params.role || "all";
  const userCondition: Prisma.ConversationWhereInput =
    roleFilter === "guest"
      ? { guestId: actor.id }
      : roleFilter === "host"
        ? { OR: [{ hostId: actor.id }, { listing: { coHosts: { some: { userId: actor.id, status: ListingCoHostStatus.ACCEPTED, permissionLevel: { in: [CoHostPermissionLevel.FULL_ACCESS, CoHostPermissionLevel.CALENDAR_AND_MESSAGING] } } } } }] }
        : { OR: [{ guestId: actor.id }, { hostId: actor.id }, { listing: { coHosts: { some: { userId: actor.id, status: ListingCoHostStatus.ACCEPTED, permissionLevel: { in: [CoHostPermissionLevel.FULL_ACCESS, CoHostPermissionLevel.CALENDAR_AND_MESSAGING] } } } } }] };

  let searchCondition: Prisma.ConversationWhereInput = {};
  if (params.search && params.search.trim()) {
    const q = params.search.trim();
    searchCondition = {
      OR: [
        { listing: { title: { contains: q, mode: "insensitive" } } },
        { guest: { name: { contains: q, mode: "insensitive" } } },
        { host: { name: { contains: q, mode: "insensitive" } } },
      ],
    };
  }

  let unreadCondition: Prisma.ConversationWhereInput = {};
  if (params.filter === "unread") {
    unreadCondition = {
      messages: {
        some: {
          readAt: null,
          senderId: { not: actor.id },
        },
      },
    };
  }

  const where: Prisma.ConversationWhereInput = {
    AND: [userCondition, searchCondition, unreadCondition],
  };

  const skip = Math.max(0, Math.trunc(params.skip ?? 0));
  const take = Math.min(50, Math.max(1, Math.trunc(params.take ?? 25)));
  const now = new Date();

  const [conversations, total] = await Promise.all([
    prisma.conversation.findMany({
      where,
      orderBy: [{ lastMessageAt: "desc" }, { id: "desc" }],
      skip,
      take,
      include: {
        // A list row needs identity, title, reservation state, and a preview only.
        // The full participant/listing/offer payload remains available through the
        // single-conversation endpoint when its detail pane is opened.
        guest: {
          select: { id: true, name: true, image: true, createdAt: true },
        },
        host: {
          select: { id: true, name: true, image: true, createdAt: true },
        },
        listing: {
          select: {
            id: true,
            title: true,
          },
        },
        booking: {
          select: {
            id: true,
            status: true,
            startDate: true,
            endDate: true,
            guests: true,
          },
        },
        messages: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: {
            id: true,
            conversationId: true,
            senderId: true,
            type: true,
            content: true,
            readAt: true,
            metadata: true,
            createdAt: true,
            attachments: {
              select: {
                id: true,
                conversationId: true,
                messageId: true,
                fileName: true,
                fileType: true,
                mimeType: true,
                fileSize: true,
                fileUrl: true,
                createdAt: true,
              },
            },
          },
        },
        specialOffers: {
          where: {
            status: {
              in: [SpecialOfferStatus.PENDING, SpecialOfferStatus.ACCEPTED],
            },
            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    }),
    prisma.conversation.count({ where }),
  ]);

  // Compute unread counts per conversation in batch
  const conversationIds = conversations.map((c: any) => c.id);
  const unreadCounts =
    conversationIds.length > 0
      ? await prisma.message.groupBy({
          by: ["conversationId"],
          where: {
            conversationId: { in: conversationIds },
            readAt: null,
            // Null senderIds are booking/system events, not participant messages.
            senderId: { not: actor.id },
          },
          _count: { id: true },
        })
      : [];

  const unreadMap = new Map<string, number>();
  unreadCounts.forEach((u: any) =>
    unreadMap.set(u.conversationId, u._count.id),
  );

  // Inquiry conversations do not always have a bookingId. Resolve reservation
  // context in one scoped query using the exact guest/listing pairs shown to the
  // authenticated host, rather than looking at unrelated guest reservations.
  const unlinkedConversationPairs = conversations
    .filter((conversation: any) => !conversation.bookingId)
    .map((conversation: any) => ({
      userId: conversation.guestId,
      listingId: conversation.listingId,
    }));
  const uniqueUnlinkedConversationPairs = [
    ...new Map(
      unlinkedConversationPairs.map((pair) => [
        `${pair.userId}:${pair.listingId}`,
        pair,
      ]),
    ).values(),
  ];
  const contextBookings =
    uniqueUnlinkedConversationPairs.length > 0
      ? await prisma.booking.findMany({
          where: {
            status: BookingStatus.CONFIRMED,
            OR: uniqueUnlinkedConversationPairs,
          },
          select: {
            id: true,
            status: true,
            startDate: true,
            endDate: true,
            guests: true,
            userId: true,
            listingId: true,
          },
        })
      : [];
  const contextBookingsByPair = new Map<string, ConversationBookingDTO[]>();
  for (const booking of contextBookings) {
    const key = `${booking.userId}:${booking.listingId}`;
    const current = contextBookingsByPair.get(key) ?? [];
    current.push(toConversationBookingDTO(booking));
    contextBookingsByPair.set(key, current);
  }

  // Compute total unread conversations across all conversations for this user
  const unreadTotal = await prisma.conversation.count({
    where: {
      AND: [
        userCondition,
        {
          messages: {
            some: {
              readAt: null,
              senderId: { not: actor.id },
            },
          },
        },
      ],
    },
  });

  return {
    conversations: conversations.map((c: any) => {
      const context = c.booking
        ? classifyReservationContext([toConversationBookingDTO(c.booking)])
        : classifyReservationContext(
            contextBookingsByPair.get(`${c.guestId}:${c.listingId}`) ?? [],
          );
      return toConversationDTO(c, actor.id, unreadMap.get(c.id) || 0, context);
    }),
    total,
    unreadTotal,
  };
}

/**
 * Get a single conversation by ID with full details and authorization check.
 */
async function getConversationById(
  actor: AuthUser,
  conversationId: string,
): Promise<ConversationDTO> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      guest: {
        select: {
          id: true,
          name: true,
          image: true,
          email: true,
          emailVerified: true,
          personalInfo: true,
          createdAt: true,
          phone: true,
        },
      },
      host: {
        select: {
          id: true,
          name: true,
          image: true,
          email: true,
          createdAt: true,
        },
      },
      listing: {
        select: {
          id: true,
          title: true,
          photos: true,
          city: true,
          district: true,
          country: true,
          price: true,
          propertyType: true,
          listingType: true,
          checkInStart: true,
          checkOutTime: true,
          cancellationPolicy: true,
        },
      },
      booking: {
        select: {
          id: true,
          status: true,
          startDate: true,
          endDate: true,
          guests: true,
          totalPrice: true,
          nightlyPrice: true,
          currency: true,
          cancellationPolicy: true,
          isNonRefundable: true,
          priceBreakdown: true,
          createdAt: true,
        },
      },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
        include: {
          sender: { select: { id: true, name: true, image: true, role: true } },
          attachments: true,
        },
      },
      specialOffers: {
        orderBy: { createdAt: "desc" },
        take: 10,
      },
    },
  });

  if (!conversation) {
    throw AppError.notFound("Conversation not found");
  }

  // Strict authorization: participant check
  const isParticipant =
    conversation.guestId === actor.id ||
    conversation.hostId === actor.id ||
    actor.role === Role.ADMIN;

  if (!isParticipant && !(await hasCoHostMessagingAccess(actor, conversation.listingId))) {
    throw AppError.forbidden(
      "You do not have permission to access this conversation",
    );
  }

  const unreadCount = await prisma.message.count({
    where: {
      conversationId,
      readAt: null,
      senderId: { not: actor.id },
    },
  });

  const contextBookings = conversation.booking
    ? [toConversationBookingDTO(conversation.booking)]
    : (
        await prisma.booking.findMany({
          where: {
            userId: conversation.guestId,
            listingId: conversation.listingId,
            status: BookingStatus.CONFIRMED,
          },
          select: {
            id: true,
            status: true,
            startDate: true,
            endDate: true,
            guests: true,
            totalPrice: true,
            nightlyPrice: true,
            currency: true,
            cancellationPolicy: true,
            isNonRefundable: true,
            priceBreakdown: true,
            createdAt: true,
          },
        })
      ).map(toConversationBookingDTO);

  return toConversationDTO(
    conversation,
    actor.id,
    unreadCount,
    classifyReservationContext(contextBookings),
  );
}

/**
 * Get messages for a conversation.
 */
async function getConversationMessages(
  actor: AuthUser,
  conversationId: string,
  params: {
    cursor?: string;
    skip?: number;
    take?: number;
    includeTotal?: boolean;
  } = {},
): Promise<{
  messages: MessageDTO[];
  total?: number;
  nextCursor: string | null;
  hasMore: boolean;
}> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { id: true, guestId: true, hostId: true, listingId: true },
  });

  if (!conversation) {
    throw AppError.notFound("Conversation not found");
  }

  if (
    conversation.guestId !== actor.id &&
    conversation.hostId !== actor.id &&
    actor.role !== Role.ADMIN &&
    !(await hasCoHostMessagingAccess(actor, conversation.listingId))
  ) {
    throw AppError.forbidden(
      "You do not have permission to view messages in this conversation",
    );
  }

  const take = Math.min(100, Math.max(1, Math.trunc(params.take ?? 40)));
  const include = {
    sender: {
      select: { id: true, name: true, image: true, role: true },
    },
    attachments: true,
  } as const;

  // `skip` is retained for existing API consumers. New clients receive the
  // newest page first and use a stable timestamp/id cursor for older history.
  if (params.skip !== undefined && !params.cursor) {
    const [messages, total] = await Promise.all([
      prisma.message.findMany({
        where: { conversationId },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        skip: Math.max(0, Math.trunc(params.skip)),
        take,
        include,
      }),
      prisma.message.count({ where: { conversationId } }),
    ]);
    return {
      messages: messages.map((m: any) => toMessageDTO(m, actor.id)),
      total,
      nextCursor: null,
      hasMore: false,
    };
  }

  let cursorWhere: Prisma.MessageWhereInput = {};
  if (params.cursor) {
    const separator = params.cursor.indexOf("::");
    const createdAt =
      separator > 0 ? new Date(params.cursor.slice(0, separator)) : null;
    const id = separator > 0 ? params.cursor.slice(separator + 2) : "";
    if (!createdAt || Number.isNaN(createdAt.getTime()) || !id) {
      throw AppError.badRequest("Invalid message cursor");
    }
    cursorWhere = {
      OR: [{ createdAt: { lt: createdAt } }, { createdAt, id: { lt: id } }],
    };
  }

  const query = prisma.message.findMany({
    where: { conversationId, ...cursorWhere },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: take + 1,
    include,
  });
  const [newestFirst, total] = await Promise.all([
    query,
    params.includeTotal === false
      ? Promise.resolve(undefined)
      : prisma.message.count({ where: { conversationId } }),
  ]);
  const hasMore = newestFirst.length > take;
  const page = hasMore ? newestFirst.slice(0, take) : newestFirst;
  const oldest = page[page.length - 1];

  return {
    // The database reads newest-first efficiently; the UI renders the returned
    // page chronologically so its existing message layout remains unchanged.
    messages: [...page].reverse().map((m: any) => toMessageDTO(m, actor.id)),
    ...(total === undefined ? {} : { total }),
    nextCursor:
      hasMore && oldest
        ? `${oldest.createdAt.toISOString()}::${oldest.id}`
        : null,
    hasMore,
  };
}

const ALLOWED_ATTACHMENT_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".pdf",
]);
const ALLOWED_ATTACHMENT_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);
const MAX_ATTACHMENT_SIZE = 15 * 1024 * 1024; // 15MB

function validateAttachmentBuffer(
  buffer: Buffer,
  clientMime: string,
  originalName: string,
): {
  fileType: "IMAGE" | "DOCUMENT";
  mimeType: string;
  cleanExt: string;
} {
  if (!buffer || buffer.length === 0) {
    throw AppError.badRequest("Attachment file cannot be empty");
  }

  if (buffer.length > MAX_ATTACHMENT_SIZE) {
    throw AppError.badRequest(
      "Attachment exceeds the maximum allowed size of 15MB",
    );
  }

  const rawExt = path.extname(originalName).toLowerCase();
  if (!ALLOWED_ATTACHMENT_EXTENSIONS.has(rawExt)) {
    throw AppError.badRequest(
      "Unsupported file format. Only JPG, JPEG, PNG, WEBP images and PDF documents are allowed.",
    );
  }

  if (clientMime && !ALLOWED_ATTACHMENT_MIMES.has(clientMime)) {
    throw AppError.badRequest(
      "Unsupported file type. Only JPG, JPEG, PNG, WEBP images and PDF documents are allowed.",
    );
  }

  // Magic bytes inspection
  const isJpeg =
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff;
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  const isWebp =
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP";
  const isPdf =
    buffer.length >= 5 && buffer.toString("ascii", 0, 5) === "%PDF-";

  if (isJpeg) {
    return {
      fileType: "IMAGE",
      mimeType: "image/jpeg",
      cleanExt: rawExt === ".jpeg" ? ".jpeg" : ".jpg",
    };
  }
  if (isPng) {
    return { fileType: "IMAGE", mimeType: "image/png", cleanExt: ".png" };
  }
  if (isWebp) {
    return { fileType: "IMAGE", mimeType: "image/webp", cleanExt: ".webp" };
  }
  if (isPdf) {
    return {
      fileType: "DOCUMENT",
      mimeType: "application/pdf",
      cleanExt: ".pdf",
    };
  }

  throw AppError.badRequest(
    "File content does not match allowed image (JPG, PNG, WEBP) or document (PDF) formats.",
  );
}

/**
 * Upload and stage an attachment for a conversation.
 */
async function uploadAttachment(
  actor: AuthUser,
  conversationId: string,
  file: {
    fileName: string;
    mimeType: string;
    buffer: Buffer;
  },
): Promise<MessageAttachmentDTO> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { id: true, guestId: true, hostId: true, listingId: true },
  });

  if (!conversation) {
    throw AppError.notFound("Conversation not found");
  }

  const isParticipant =
    conversation.guestId === actor.id ||
    conversation.hostId === actor.id ||
    actor.role === Role.ADMIN;

  if (!isParticipant && !(await hasCoHostMessagingAccess(actor, conversation.listingId))) {
    throw AppError.forbidden(
      "You do not have permission to upload attachments to this conversation",
    );
  }

  const validated = validateAttachmentBuffer(
    file.buffer,
    file.mimeType,
    file.fileName,
  );

  // Sanitize original filename for display
  const baseRaw = path.basename(file.fileName, path.extname(file.fileName));
  const safeName =
    (baseRaw.replace(/[^a-zA-Z0-9._\- ]/g, "_").slice(0, 80) || "file") +
    validated.cleanExt;

  // Server-controlled random storage filename
  const storageFileName = `att_${conversationId}_${Date.now()}_${crypto.randomBytes(8).toString("hex")}${validated.cleanExt}`;

  const saved = await savePrivateMedia({
    kind: "message-attachments",
    fileName: storageFileName,
    body: file.buffer,
    contentType: validated.mimeType,
  });

  let updated;
  try {
    updated = await prisma.$transaction(async (tx) => {
      const attachment = await tx.messageAttachment.create({
        data: {
          conversationId,
          messageId: null,
          fileName: safeName,
          fileType: validated.fileType,
          mimeType: validated.mimeType,
          fileSize: file.buffer.length,
          storagePath: saved.storagePath,
          fileUrl: "",
        },
      });
      return tx.messageAttachment.update({
        where: { id: attachment.id },
        data: { fileUrl: `/api/v1/messages/attachments/${attachment.id}` },
      });
    });
  } catch (error) {
    await deletePrivateMedia({
      kind: "message-attachments",
      fileName: saved.storagePath,
    }).catch(() => undefined);
    throw error;
  }

  return {
    id: updated.id,
    conversationId: updated.conversationId,
    messageId: updated.messageId,
    fileName: updated.fileName,
    fileType: updated.fileType as "IMAGE" | "DOCUMENT",
    mimeType: updated.mimeType,
    fileSize: updated.fileSize,
    fileUrl: updated.fileUrl,
    createdAt: updated.createdAt.toISOString(),
  };
}

/**
 * Remove a staged (unattached) attachment.
 */
async function removeStagedAttachment(
  actor: AuthUser,
  conversationId: string,
  attachmentId: string,
): Promise<{ success: boolean }> {
  const attachment = await prisma.messageAttachment.findUnique({
    where: { id: attachmentId },
    include: {
      conversation: { select: { id: true, guestId: true, hostId: true } },
    },
  });

  if (!attachment || attachment.conversationId !== conversationId) {
    throw AppError.notFound("Attachment not found");
  }

  const isParticipant =
    attachment.conversation.guestId === actor.id ||
    attachment.conversation.hostId === actor.id ||
    actor.role === Role.ADMIN;

  if (!isParticipant) {
    throw AppError.forbidden(
      "You do not have permission to remove this attachment",
    );
  }

  if (attachment.messageId) {
    throw AppError.badRequest(
      "Cannot remove an attachment that has already been sent",
    );
  }

  try {
    await deletePrivateMedia({
      kind: "message-attachments",
      fileName: attachment.storagePath,
    });
  } catch (err) {
    console.warn("Failed to delete private media file:", err);
  }

  await prisma.messageAttachment.delete({
    where: { id: attachmentId },
  });

  return { success: true };
}

/**
 * Get an attachment file buffer with authorization check.
 */
async function getAttachmentFile(
  actor: AuthUser,
  attachmentId: string,
): Promise<{
  attachment: {
    id: string;
    conversationId: string;
    fileName: string;
    fileType: string;
    mimeType: string;
    fileSize: number;
    storagePath: string;
  };
  buffer: Buffer;
}> {
  const attachment = await prisma.messageAttachment.findUnique({
    where: { id: attachmentId },
    include: {
      conversation: { select: { id: true, guestId: true, hostId: true } },
    },
  });

  if (!attachment) {
    throw AppError.notFound("Attachment not found");
  }

  const isParticipant =
    attachment.conversation.guestId === actor.id ||
    attachment.conversation.hostId === actor.id ||
    actor.role === Role.ADMIN;

  if (!isParticipant) {
    throw AppError.forbidden(
      "You do not have permission to access this attachment",
    );
  }

  let buffer: Buffer;
  try {
    buffer = await readPrivateMedia(
      "message-attachments",
      attachment.storagePath,
    );
  } catch {
    throw AppError.notFound("Attachment file not found in storage");
  }

  return {
    attachment: {
      id: attachment.id,
      conversationId: attachment.conversationId,
      fileName: attachment.fileName,
      fileType: attachment.fileType,
      mimeType: attachment.mimeType,
      fileSize: attachment.fileSize,
      storagePath: attachment.storagePath,
    },
    buffer,
  };
}

/**
 * Send a message within an existing conversation.
 */
async function sendMessage(
  actor: AuthUser,
  conversationId: string,
  input: {
    content?: string;
    type?: MessageType;
    metadata?: Record<string, unknown>;
    attachmentIds?: string[];
  },
): Promise<MessageDTO> {
  const trimmed = input.content ? input.content.trim() : "";
  const hasAttachments =
    Array.isArray(input.attachmentIds) && input.attachmentIds.length > 0;

  if (
    !trimmed &&
    !hasAttachments &&
    input.type !== MessageType.PRE_APPROVAL &&
    input.type !== MessageType.DECLINE
  ) {
    throw AppError.badRequest(
      "Message must contain either text or an attachment",
    );
  }

  await moderationService.assertUserNotRestricted(
    actor.id,
    "RESTRICT_MESSAGING",
  );

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      guest: { select: { id: true, name: true } },
      host: { select: { id: true, name: true } },
    },
  });

  if (!conversation) {
    throw AppError.notFound("Conversation not found");
  }

  const isGuest = conversation.guestId === actor.id;
  const isHost = conversation.hostId === actor.id;
  const isCoHost = !isGuest && !isHost && actor.role !== Role.ADMIN && await hasCoHostMessagingAccess(actor, conversation.listingId);

  if (!isGuest && !isHost && !isCoHost && actor.role !== Role.ADMIN) {
    throw AppError.forbidden(
      "You do not have permission to send messages in this conversation",
    );
  }

  // If attachments are provided, verify they are staged and belong to this conversation
  let verifiedAttachments: Array<{
    id: string;
    fileType: string;
    fileName: string;
  }> = [];
  if (hasAttachments) {
    verifiedAttachments = await prisma.messageAttachment.findMany({
      where: {
        id: { in: input.attachmentIds },
        conversationId,
        messageId: null,
      },
      select: { id: true, fileType: true, fileName: true },
    });

    if (verifiedAttachments.length !== input.attachmentIds!.length) {
      throw AppError.badRequest(
        "One or more attachments are invalid, already sent, or not found",
      );
    }
  }

  const now = new Date();
  const message = await prisma.message.create({
    data: {
      conversationId,
      senderId: actor.id,
      type: input.type || MessageType.TEXT,
      content: trimmed,
      metadata: (input.metadata as Prisma.InputJsonValue) || undefined,
      createdAt: now,
    },
    include: {
      sender: {
        select: { id: true, name: true, image: true, role: true },
      },
    },
  });

  // Link attachments to the new message
  if (hasAttachments) {
    await prisma.messageAttachment.updateMany({
      where: { id: { in: input.attachmentIds } },
      data: { messageId: message.id },
    });
  }

  // Update conversation lastMessageAt
  await prisma.conversation.update({
    where: { id: conversationId },
    data: { lastMessageAt: now },
  });

  // Calculate notification & preview text
  let messagePreview = trimmed.slice(0, 120);
  if (!messagePreview && hasAttachments) {
    const hasImage = verifiedAttachments.some((a) => a.fileType === "IMAGE");
    if (hasImage) {
      messagePreview =
        verifiedAttachments.length > 1 ? "Sent photos" : "Sent a photo";
    } else {
      messagePreview =
        verifiedAttachments.length > 1 ? "Sent files" : "Sent a file";
    }
  }

  // Notify recipient
  const recipientId = isGuest ? conversation.hostId : conversation.guestId;
  const senderName = actor.name || (isGuest ? "Guest" : "Host");
  try {
    await notificationService.sendMessageNotification({
      recipientUserId: recipientId,
      senderName,
      messagePreview,
      conversationId,
      isHostRecipient: recipientId === conversation.hostId,
    });
  } catch (err) {
    console.error("Failed to dispatch message notification:", err);
  }

  const messageWithAttachments = await prisma.message.findUnique({
    where: { id: message.id },
    include: {
      sender: {
        select: { id: true, name: true, image: true, role: true },
      },
      attachments: true,
    },
  });

  const persistedMessage = messageWithAttachments || message;
  emitMessageCreated(conversation, persistedMessage);
  return toMessageDTO(persistedMessage, actor.id);
}

/**
 * Mark all incoming messages in a conversation as read.
 */
async function markConversationRead(
  actor: AuthUser,
  conversationId: string,
): Promise<{ markedRead: number }> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { id: true, guestId: true, hostId: true, listingId: true },
  });

  if (!conversation) {
    throw AppError.notFound("Conversation not found");
  }

  if (
    conversation.guestId !== actor.id &&
    conversation.hostId !== actor.id &&
    actor.role !== Role.ADMIN &&
    !(await hasCoHostMessagingAccess(actor, conversation.listingId))
  ) {
    throw AppError.forbidden(
      "You do not have permission to modify this conversation",
    );
  }

  const now = new Date();
  const updateResult = await prisma.message.updateMany({
    where: {
      conversationId,
      senderId: { not: actor.id },
      readAt: null,
    },
    data: {
      readAt: now,
    },
  });

  // Also mark message notifications for this conversation as read
  try {
    await prisma.notification.updateMany({
      where: {
        userId: actor.id,
        entityId: conversationId,
        isRead: false,
      },
      data: {
        isRead: true,
        readAt: now,
      },
    });
  } catch (err) {
    console.error("Failed to mark notifications read for conversation:", err);
  }

  if (updateResult.count > 0) {
    const otherParticipantId = conversation.guestId === actor.id
      ? conversation.hostId
      : conversation.guestId;
    publishConversationRead({
      conversationId,
      readerId: actor.id,
      otherParticipantId,
      readAt: now.toISOString(),
    });
  }

  return { markedRead: updateResult.count };
}

/**
 * Create a guest -> host pre-booking inquiry conversation.
 */
async function createInquiryConversation(
  actor: AuthUser,
  input: {
    listingId: string;
    message: string;
    startDate?: string;
    endDate?: string;
    guests?: number;
  },
): Promise<{ conversation: ConversationDTO; message: MessageDTO }> {
  const trimmed = input.message.trim();
  if (!trimmed) {
    throw AppError.badRequest("Inquiry message cannot be empty");
  }

  const listing = await prisma.listing.findUnique({
    where: { id: input.listingId },
    select: {
      id: true,
      hostId: true,
      title: true,
      status: true,
      published: true,
    },
  });

  if (
    !listing ||
    !listing.published ||
    listing.status !== ListingStatus.ACTIVE
  ) {
    throw AppError.notFound("Listing is not available or does not exist");
  }

  if (listing.hostId === actor.id) {
    throw AppError.badRequest(
      "Hosts cannot message themselves regarding their own listing",
    );
  }

  const now = new Date();

  // Find or create conversation for guest + host + listing
  let conversation = await prisma.conversation.findFirst({
    where: {
      guestId: actor.id,
      hostId: listing.hostId,
      listingId: listing.id,
      bookingId: null,
    },
  });
  let createdInquiryConversation = false;

  if (!conversation) {
    conversation = await prisma.conversation.create({
      data: {
        guestId: actor.id,
        hostId: listing.hostId,
        listingId: listing.id,
        type: ConversationType.INQUIRY,
        status: ConversationStatus.ACTIVE,
        lastMessageAt: now,
      },
    });
    createdInquiryConversation = true;
  } else {
    await prisma.conversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: now },
    });
  }

  // Create message
  const message = await prisma.message.create({
    data: {
      conversationId: conversation.id,
      senderId: actor.id,
      type: MessageType.TEXT,
      content: trimmed,
      metadata: {
        inquiry: true,
        startDate: input.startDate || null,
        endDate: input.endDate || null,
        guests: input.guests || null,
      },
      createdAt: now,
    },
    include: {
      sender: { select: { id: true, name: true, image: true, role: true } },
    },
  });

  // Notify host
  try {
    const senderName = actor.name || "A guest";
    await notificationService.sendHostMessageNotification({
      recipientUserId: listing.hostId,
      senderName,
      messagePreview: `New inquiry for ${listing.title}: "${trimmed.slice(0, 100)}"`,
      conversationId: conversation.id,
    });
  } catch (err) {
    console.error("Failed to notify host for new inquiry:", err);
  }

  if (createdInquiryConversation) {
    void recordInquiryAnalyticsEvent({
      conversationId: conversation.id,
      listingId: listing.id,
      hostId: listing.hostId,
      guestId: actor.id,
    }).catch(() => undefined);
  }

  const fullConversation = await getConversationById(actor, conversation.id);
  emitMessageCreated(conversation, message);
  return {
    conversation: fullConversation,
    message: toMessageDTO(message, actor.id),
  };
}

/**
 * Get or create a conversation linked to a booking (e.g. from Request to Book or instant booking).
 */
async function getOrCreateBookingConversation(params: {
  guestId: string;
  hostId: string;
  listingId: string;
  bookingId: string;
  messageContent?: string;
  isConfirmed?: boolean;
  guestName?: string;
  startDate?: Date | string;
  endDate?: Date | string;
  guests?: number;
  db?: Prisma.TransactionClient;
}): Promise<{ conversationId: string; messageId?: string }> {
  const now = new Date();
  const db = params.db ?? prisma;
  const checkoutMessage = params.messageContent?.trim();
  if (checkoutMessage && checkoutMessage.length > HOST_MESSAGE_MAX_LENGTH) {
    throw AppError.badRequest(
      `Message cannot exceed ${HOST_MESSAGE_MAX_LENGTH} characters`,
    );
  }

  // Look for conversation with this bookingId first
  let conversation = await db.conversation.findFirst({
    where: { bookingId: params.bookingId },
  });

  if (!conversation) {
    // Look for an existing inquiry conversation between this guest, host, listing without bookingId
    conversation = await db.conversation.findFirst({
      where: {
        guestId: params.guestId,
        hostId: params.hostId,
        listingId: params.listingId,
        bookingId: null,
      },
      orderBy: { createdAt: "desc" },
    });

    if (conversation) {
      conversation = await db.conversation.update({
        where: { id: conversation.id },
        data: {
          bookingId: params.bookingId,
          type: params.isConfirmed
            ? ConversationType.BOOKING
            : ConversationType.BOOKING_REQUEST,
          status: params.isConfirmed
            ? ConversationStatus.CONFIRMED
            : ConversationStatus.ACTIVE,
          lastMessageAt: now,
        },
      });
    } else {
      conversation = await db.conversation.create({
        data: {
          guestId: params.guestId,
          hostId: params.hostId,
          listingId: params.listingId,
          bookingId: params.bookingId,
          type: params.isConfirmed
            ? ConversationType.BOOKING
            : ConversationType.BOOKING_REQUEST,
          status: params.isConfirmed
            ? ConversationStatus.CONFIRMED
            : ConversationStatus.ACTIVE,
          lastMessageAt: now,
        },
      });
    }
  }

  let createdMessageId: string | undefined;

  // If checkout included a message to host, insert it into the conversation
  if (checkoutMessage) {
    const msg = await db.message.create({
      data: {
        conversationId: conversation.id,
        senderId: params.guestId,
        type: MessageType.BOOKING_REQUEST,
        content: checkoutMessage,
        metadata: {
          bookingId: params.bookingId,
          isRequestToBook: !params.isConfirmed,
        },
        createdAt: now,
      },
    });
    createdMessageId = msg.id;

    await db.conversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: now },
    });
  }

  // A reservation conversation must be meaningful even when the guest did
  // not write an optional checkout note. This is a system event, not a guest
  // message, so it gives both participants booking context without affecting
  // their unread-message counts.
  const bookingEvent = params.isConfirmed
    ? "BOOKING_CONFIRMED_ON_CREATE"
    : "BOOKING_REQUEST_SUBMITTED";
  const hasBookingEvent = await db.message.findFirst({
    where: {
      conversationId: conversation.id,
      type: MessageType.BOOKING_STATUS,
      AND: [
        { metadata: { path: ["bookingId"], equals: params.bookingId } },
        { metadata: { path: ["bookingEvent"], equals: bookingEvent } },
      ],
    },
    select: { id: true },
  });

  if (!hasBookingEvent) {
    await db.message.create({
      data: {
        conversationId: conversation.id,
        senderId: null,
        type: MessageType.BOOKING_STATUS,
        content: params.isConfirmed
          ? "Reservation confirmed."
          : "Booking request submitted. Awaiting host approval.",
        metadata: {
          bookingId: params.bookingId,
          bookingEvent,
          status: params.isConfirmed
            ? BookingStatus.CONFIRMED
            : BookingStatus.PENDING,
          checkIn: params.startDate ? bookingDateKey(params.startDate) : null,
          checkOut: params.endDate ? bookingDateKey(params.endDate) : null,
          guests: params.guests ?? null,
          systemGenerated: true,
        },
        createdAt: now,
      },
    });

    await db.conversation.update({
      where: { id: conversation.id },
      data: { lastMessageAt: now },
    });
  }

  return {
    conversationId: conversation.id,
    messageId: createdMessageId,
  };
}

/**
 * Record a system status change message in the conversation thread.
 */
async function recordBookingStatusMessage(params: {
  bookingId: string;
  statusText: string;
  newBookingStatus: BookingStatus;
  conversationStatus?: ConversationStatus;
}): Promise<void> {
  const conversation = await prisma.conversation.findFirst({
    where: { bookingId: params.bookingId },
  });

  if (!conversation) return;

  const now = new Date();
  const existingStatusEvent = await prisma.message.findFirst({
    where: {
      conversationId: conversation.id,
      type: MessageType.BOOKING_STATUS,
      AND: [
        { metadata: { path: ["bookingId"], equals: params.bookingId } },
        {
          metadata: {
            path: ["bookingEvent"],
            equals: "BOOKING_STATUS_CHANGED",
          },
        },
        { metadata: { path: ["status"], equals: params.newBookingStatus } },
      ],
    },
    select: { id: true },
  });

  if (!existingStatusEvent) {
    await prisma.message.create({
      data: {
        conversationId: conversation.id,
        senderId: null, // System message; intentionally excluded from unread counts.
        type: MessageType.BOOKING_STATUS,
        content: params.statusText,
        metadata: {
          bookingId: params.bookingId,
          bookingEvent: "BOOKING_STATUS_CHANGED",
          status: params.newBookingStatus,
          systemGenerated: true,
        },
        createdAt: now,
      },
    });
  }

  await prisma.conversation.update({
    where: { id: conversation.id },
    data: {
      status:
        params.conversationStatus ||
        (params.newBookingStatus === BookingStatus.CONFIRMED
          ? ConversationStatus.CONFIRMED
          : params.newBookingStatus === BookingStatus.CANCELLED
            ? ConversationStatus.CANCELLED
            : ConversationStatus.ACTIVE),
      ...(existingStatusEvent ? {} : { lastMessageAt: now }),
    },
  });

  publishConversationUpdated({
    conversationId: conversation.id,
    participantIds: [conversation.guestId, conversation.hostId],
  });
}

/**
 * Host pre-approves an inquiry conversation.
 */
async function preApproveInquiry(
  actor: AuthUser,
  conversationId: string,
  input?: { messageText?: string },
): Promise<ConversationDTO> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: { listing: { select: { title: true } } },
  });

  if (!conversation) {
    throw AppError.notFound("Conversation not found");
  }

  if (conversation.hostId !== actor.id && actor.role !== Role.ADMIN && !(await hasFullCoHostReservationAccess(actor, conversation.listingId))) {
    throw AppError.forbidden("Only the host can pre-approve an inquiry");
  }

  const now = new Date();
  const defaultText = `Good news! I have pre-approved your reservation inquiry for ${conversation.listing.title}. You can now complete your booking.`;
  const content =
    (input?.messageText && input.messageText.trim()) || defaultText;

  await prisma.message.create({
    data: {
      conversationId,
      senderId: actor.id,
      type: MessageType.PRE_APPROVAL,
      content,
      metadata: {
        preApprovedAt: now.toISOString(),
      },
      createdAt: now,
    },
  });

  await prisma.conversation.update({
    where: { id: conversationId },
    data: {
      status: ConversationStatus.PRE_APPROVED,
      lastMessageAt: now,
    },
  });

  // Notify guest
  try {
    await notificationService.sendMessageNotification({
      recipientUserId: conversation.guestId,
      senderName: actor.name || "Host",
      messagePreview: content,
      conversationId,
      isHostRecipient: false,
    });
  } catch (err) {
    console.error("Failed to notify guest of pre-approval:", err);
  }

  publishConversationUpdated({
    conversationId,
    participantIds: [conversation.guestId, conversation.hostId],
  });
  return getConversationById(actor, conversationId);
}

/**
 * Host sends a special offer to the guest.
 */
async function sendSpecialOffer(
  actor: AuthUser,
  conversationId: string,
  input: {
    startDate: string;
    endDate: string;
    guests: number;
    subtotalPrice: number;
    currency?: string;
    messageText?: string;
    listingId?: string;
  },
): Promise<{ specialOffer: SpecialOfferDTO; message: MessageDTO }> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: { listing: { select: { title: true } } },
  });

  if (!conversation) {
    throw AppError.notFound("Conversation not found");
  }

  if (conversation.hostId !== actor.id && actor.role !== Role.ADMIN && !(await hasFullCoHostReservationAccess(actor, conversation.listingId))) {
    throw AppError.forbidden("Only the host can send a special offer");
  }

  if (input.subtotalPrice <= 0) {
    throw AppError.badRequest(
      "Special offer subtotal price must be greater than 0",
    );
  }

  const start = parseBookingDate(input.startDate);
  const end = parseBookingDate(input.endDate);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end <= start) {
    throw AppError.badRequest("Invalid stay dates for special offer");
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24 hours expiry
  const currency = input.currency || "SAR";

  // Invalidate any prior pending special offers for this conversation
  await prisma.specialOffer.updateMany({
    where: {
      conversationId,
      status: SpecialOfferStatus.PENDING,
    },
    data: {
      status: SpecialOfferStatus.EXPIRED,
    },
  });

  const offer = await prisma.specialOffer.create({
    data: {
      conversationId,
      hostId: actor.id,
      guestId: conversation.guestId,
      listingId: input.listingId || conversation.listingId,
      startDate: start,
      endDate: end,
      guests: input.guests || 1,
      subtotalPrice: Math.round(input.subtotalPrice),
      currency,
      status: SpecialOfferStatus.PENDING,
      expiresAt,
      createdAt: now,
    },
  });

  const messageText =
    (input.messageText && input.messageText.trim()) ||
    `Special Offer: ${currency} ${(input.subtotalPrice / 100).toFixed(2)} for ${input.guests || 1} guest(s) from ${input.startDate} to ${input.endDate}. Offer expires in 24 hours.`;

  const message = await prisma.message.create({
    data: {
      conversationId,
      senderId: actor.id,
      type: MessageType.SPECIAL_OFFER,
      content: messageText,
      metadata: {
        specialOfferId: offer.id,
        subtotalPrice: offer.subtotalPrice,
        currency: offer.currency,
        startDate: input.startDate,
        endDate: input.endDate,
        guests: offer.guests,
        expiresAt: expiresAt.toISOString(),
      },
      createdAt: now,
    },
    include: {
      sender: { select: { id: true, name: true, image: true, role: true } },
    },
  });

  await prisma.specialOffer.update({
    where: { id: offer.id },
    data: { messageId: message.id },
  });

  await prisma.conversation.update({
    where: { id: conversationId },
    data: {
      status: ConversationStatus.SPECIAL_OFFER_SENT,
      lastMessageAt: now,
    },
  });

  // Notify guest
  try {
    await notificationService.sendMessageNotification({
      recipientUserId: conversation.guestId,
      senderName: actor.name || "Host",
      messagePreview: `Special offer received: ${messageText}`,
      conversationId,
      isHostRecipient: false,
    });
  } catch (err) {
    console.error("Failed to notify guest of special offer:", err);
  }

  emitMessageCreated(conversation, message);
  publishConversationUpdated({
    conversationId: conversation.id,
    participantIds: [conversation.guestId, conversation.hostId],
  });
  return {
    specialOffer: toSpecialOfferDTO(offer),
    message: toMessageDTO(message, actor.id),
  };
}

/**
 * Guest accepts special offer - returns booking checkout redirect details.
 */
async function acceptSpecialOffer(
  actor: AuthUser,
  conversationId: string,
  specialOfferId: string,
): Promise<{ specialOffer: SpecialOfferDTO; checkoutUrl: string }> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
  });

  if (!conversation) {
    throw AppError.notFound("Conversation not found");
  }

  if (conversation.guestId !== actor.id && actor.role !== Role.ADMIN) {
    throw AppError.forbidden("Only the guest can accept this special offer");
  }

  const offer = await prisma.specialOffer.findUnique({
    where: { id: specialOfferId },
  });

  if (!offer || offer.conversationId !== conversationId) {
    throw AppError.notFound("Special offer not found");
  }

  if (offer.expiresAt && offer.expiresAt < new Date()) {
    await prisma.specialOffer.update({
      where: { id: offer.id },
      data: { status: SpecialOfferStatus.EXPIRED },
    });
    throw AppError.badRequest("This special offer has expired");
  }

  const checkinStr = bookingDateKey(offer.startDate);
  const checkoutStr = bookingDateKey(offer.endDate);
  const checkoutUrl = `/book/${offer.listingId}?checkIn=${checkinStr}&checkOut=${checkoutStr}&guests=${offer.guests}&specialOfferId=${offer.id}`;

  // If already accepted, return checkoutUrl idempotently
  if (offer.status === SpecialOfferStatus.ACCEPTED) {
    return {
      specialOffer: toSpecialOfferDTO(offer),
      checkoutUrl,
    };
  }

  if (offer.status !== SpecialOfferStatus.PENDING) {
    throw AppError.badRequest(
      `This special offer is already ${offer.status.toLowerCase()}`,
    );
  }

  const updatedOffer = await prisma.specialOffer.update({
    where: { id: offer.id },
    data: { status: SpecialOfferStatus.ACCEPTED },
  });

  const now = new Date();
  await prisma.message.create({
    data: {
      conversationId,
      senderId: actor.id,
      type: MessageType.SYSTEM,
      content: `Guest accepted the special offer for ${offer.currency} ${(offer.subtotalPrice / 100).toFixed(2)}. Proceeding to checkout.`,
      metadata: {
        specialOfferId: offer.id,
        acceptedAt: now.toISOString(),
      },
      createdAt: now,
    },
  });

  await prisma.conversation.update({
    where: { id: conversationId },
    data: {
      status: ConversationStatus.ACTIVE,
      lastMessageAt: now,
    },
  });

  publishConversationUpdated({
    conversationId,
    participantIds: [conversation.guestId, conversation.hostId],
  });

  return {
    specialOffer: toSpecialOfferDTO(updatedOffer),
    checkoutUrl,
  };
}

/**
 * Host declines an inquiry.
 */
async function declineInquiry(
  actor: AuthUser,
  conversationId: string,
  input?: { reason?: string; messageText?: string },
): Promise<ConversationDTO> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
  });

  if (!conversation) {
    throw AppError.notFound("Conversation not found");
  }

  if (conversation.hostId !== actor.id && actor.role !== Role.ADMIN && !(await hasFullCoHostReservationAccess(actor, conversation.listingId))) {
    throw AppError.forbidden("Only the host can decline an inquiry");
  }

  const now = new Date();
  const reasonText = input?.reason ? ` (Reason: ${input.reason})` : "";
  const content =
    (input?.messageText && input.messageText.trim()) ||
    `Host is unable to accommodate this stay request at this time.${reasonText}`;

  await prisma.message.create({
    data: {
      conversationId,
      senderId: actor.id,
      type: MessageType.DECLINE,
      content,
      metadata: {
        reason: input?.reason || null,
        declinedAt: now.toISOString(),
      },
      createdAt: now,
    },
  });

  await prisma.conversation.update({
    where: { id: conversationId },
    data: {
      status: ConversationStatus.DECLINED,
      lastMessageAt: now,
    },
  });

  // Notify guest
  try {
    await notificationService.sendMessageNotification({
      recipientUserId: conversation.guestId,
      senderName: actor.name || "Host",
      messagePreview: content,
      conversationId,
      isHostRecipient: false,
    });
  } catch (err) {
    console.error("Failed to notify guest of inquiry decline:", err);
  }

  publishConversationUpdated({
    conversationId,
    participantIds: [conversation.guestId, conversation.hostId],
  });
  return getConversationById(actor, conversationId);
}

export type { HostResponseMetrics } from "@/lib/messaging/response-metrics";

export interface HostResponseTrendPoint {
  monthKey: string;
  label: string;
  totalGuestInquiries: number;
  respondedWithin24hCount: number;
  responseRatePercentage: number | null;
}

/**
 * Calculates authoritative host response metrics for guest inquiries over a rolling window.
 * Evaluates whether the host replied within the 24-hour SLA required for Superhost.
 */
async function calculateHostResponseMetrics(
  hostId: string,
  window: { windowStart: Date; windowEndExclusive: Date; listingId?: string },
): Promise<HostResponseMetrics> {
  const conversations = await prisma.conversation.findMany({
    where: {
      hostId,
      ...(window.listingId ? { listingId: window.listingId } : {}),
      // The Superhost evaluator supplies its single canonical 12-month
      // period. This avoids a separate rolling-month boundary for messaging.
      createdAt: { gte: window.windowStart, lt: window.windowEndExclusive },
    },
    include: {
      messages: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          senderId: true,
          type: true,
          createdAt: true,
        },
      },
    },
  });

  return calculateHostResponseMetricsFromConversations(hostId, conversations);
}

/**
 * Produces a real monthly response-rate series from the same guest-inquiry
 * definition used by the response-rate metric. Empty months are preserved as
 * null rather than represented as a fabricated zero-percent result.
 */
async function getHostResponseRateTrend(
  hostId: string,
  input: { endingAt: Date; listingId?: string },
): Promise<HostResponseTrendPoint[]> {
  const endingAt = input.endingAt > new Date() ? new Date() : input.endingAt;
  const firstMonth = new Date(
    Date.UTC(endingAt.getUTCFullYear(), endingAt.getUTCMonth() - 11, 1),
  );
  const endExclusive = new Date(
    Date.UTC(
      endingAt.getUTCFullYear(),
      endingAt.getUTCMonth(),
      endingAt.getUTCDate() + 1,
    ),
  );
  const conversations = await prisma.conversation.findMany({
    where: {
      hostId,
      ...(input.listingId ? { listingId: input.listingId } : {}),
      createdAt: { gte: firstMonth, lt: endExclusive },
    },
    include: {
      messages: {
        orderBy: { createdAt: "asc" },
        select: { senderId: true, type: true, createdAt: true },
      },
    },
  });
  const buckets = new Map<string, { total: number; within24: number }>();
  const dayMs = 24 * 60 * 60 * 1000;
  for (const conversation of conversations) {
    const firstGuestMessage = conversation.messages.find(
      (message) =>
        message.senderId === conversation.guestId && message.type !== "SYSTEM",
    );
    if (!firstGuestMessage) continue;
    const monthKey = `${firstGuestMessage.createdAt.getUTCFullYear()}-${String(firstGuestMessage.createdAt.getUTCMonth() + 1).padStart(2, "0")}`;
    const bucket = buckets.get(monthKey) ?? { total: 0, within24: 0 };
    bucket.total++;
    const firstHostReply = conversation.messages.find(
      (message) =>
        message.senderId === hostId &&
        message.createdAt > firstGuestMessage.createdAt,
    );
    if (
      firstHostReply &&
      firstHostReply.createdAt.getTime() -
        firstGuestMessage.createdAt.getTime() <=
        dayMs
    ) {
      bucket.within24++;
    }
    buckets.set(monthKey, bucket);
  }

  return Array.from({ length: 12 }, (_, index) => {
    const month = new Date(
      Date.UTC(
        firstMonth.getUTCFullYear(),
        firstMonth.getUTCMonth() + index,
        1,
      ),
    );
    const monthKey = `${month.getUTCFullYear()}-${String(month.getUTCMonth() + 1).padStart(2, "0")}`;
    const bucket = buckets.get(monthKey) ?? { total: 0, within24: 0 };
    return {
      monthKey,
      label: new Intl.DateTimeFormat("en-US", {
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(month),
      totalGuestInquiries: bucket.total,
      respondedWithin24hCount: bucket.within24,
      responseRatePercentage:
        bucket.total > 0
          ? Math.round((bucket.within24 / bucket.total) * 100)
          : null,
    };
  });
}

export const messagingService = {
  listConversationsForUser,
  getConversationById,
  getConversationMessages,
  sendMessage,
  uploadAttachment,
  removeStagedAttachment,
  getAttachmentFile,
  markConversationRead,
  createInquiryConversation,
  getOrCreateBookingConversation,
  recordBookingStatusMessage,
  preApproveInquiry,
  sendSpecialOffer,
  acceptSpecialOffer,
  declineInquiry,
  calculateHostResponseMetrics,
  getHostResponseRateTrend,
};
