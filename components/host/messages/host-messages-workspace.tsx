"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { useMessagingRealtime } from "@/components/messages/use-messaging-realtime";
import type { MessagingRealtimeEvent } from "@/lib/messaging/realtime-events";
import { useScrollbarDrag } from "@/components/ui/use-scrollbar-drag";
import { BackButton } from "@/components/ui/back-button";
import { useLanguage, type TranslationKey } from "@/lib/i18n/language-context";
import {
  formatConversationListDate,
  formatMessageDate,
  formatMessageTime,
  isSameUtcDate,
} from "@/lib/messages/message-date";
import {
  bookingDateKey,
  formatBookingDate,
  formatBookingDateRange,
} from "@/lib/booking/booking-date";
import { useCurrency } from "@/lib/currency-context";
import {
  ReservationDetails,
  type HostReservation,
} from "@/components/host/host-workspace-shared";
import { ReportContentModal } from "@/components/moderation/report-content-modal";
import {
  HostConversationRowsSkeleton,
  HostChatThreadSkeleton,
  HostRightSidebarSkeleton,
} from "@/components/messages/message-workspace-skeleton";
import type { ListingDTO } from "@/services/mappers";
import type {
  ConversationDTO,
  MessageDTO,
  MessageAttachmentDTO,
} from "@/services/messaging.service";

type StagedAttachment = {
  id: string;
  file: File;
  previewUrl: string;
  fileName: string;
  fileSize: number;
  fileType: "IMAGE" | "DOCUMENT";
  mimeType: string;
  status: "UPLOADING" | "UPLOADED" | "FAILED";
  serverAttachmentId?: string;
  error?: string;
};

const inboxViewIcons = {
  all: "/images/icons/message-filter-all.svg",
  hosting: "/images/icons/message-filter-hosting.svg",
  traveling: "/images/icons/message-filter-traveling.svg",
  support: "/images/icons/streamline-freehand/help-question-circle--Streamline-Freehand.svg",
} as const;

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

type Translator = (
  key: TranslationKey,
  valuesOrFallback?: Record<string, string | number | boolean> | string,
  fallback?: string,
) => string;

function getMessagePreview(lastMessage?: MessageDTO | null, t?: Translator, bookingStatus?: string): string {
  if (!lastMessage) {
    if (bookingStatus === "PENDING") return t ? t("messages_badge_booking_request", "Booking request") : "Booking request";
    if (bookingStatus === "CONFIRMED") return t ? t("messages_badge_confirmed_reservation", "Confirmed reservation") : "Confirmed reservation";
    if (bookingStatus === "CANCELLED") return t ? t("messages_badge_cancelled_reservation", "Cancelled reservation") : "Cancelled reservation";
    return t ? t("messages_no_messages_yet", "No messages yet") : "No messages yet";
  }
  if (lastMessage.content && lastMessage.content.trim()) {
    return lastMessage.content;
  }
  if (lastMessage.attachments && lastMessage.attachments.length > 0) {
    const hasImage = lastMessage.attachments.some((a) => a.fileType === "IMAGE");
    if (hasImage) {
      return lastMessage.attachments.length > 1
        ? (t ? t("messages_sent_photos", "Sent photos") : "Sent photos")
        : (t ? t("messages_sent_a_photo", "Sent a photo") : "Sent a photo");
    }
    return lastMessage.attachments.length > 1
      ? (t ? t("messages_sent_files", "Sent files") : "Sent files")
      : (t ? t("messages_sent_a_file", "Sent a file") : "Sent a file");
  }
  return t ? t("messages_sent_an_attachment", "Sent an attachment") : "Sent an attachment";
}

type ReservationPanelFrameProps = React.HTMLAttributes<HTMLDivElement> & {
  isModal: boolean;
  isClosing: boolean;
  onClose: () => void;
};

function ReservationPanelFrame({
  isModal,
  isClosing,
  onClose,
  className,
  ...props
}: ReservationPanelFrameProps) {
  if (!isModal) {
    return <div {...props} className={className} />;
  }

  return (
    <ModalOverlay
      {...props}
      isOpen
      onClose={onClose}
      className={`messages-reservation-backdrop ${isClosing ? "messages-reservation-backdrop-closing" : ""} ${className || ""}`}
    />
  );
}

interface HostMessagesWorkspaceProps {
  initialConversationId?: string;
  initialConversations: ConversationDTO[];
  initialConversationTotal: number;
  initialRenderedAt: string;
  initialMessages?: MessageDTO[];
  initialNextCursor?: string | null;
  initialHasMore?: boolean;
  initialConversationDetail?: ConversationDTO | null;
}

export function HostMessagesWorkspace({
  initialConversationId,
  initialConversations,
  initialConversationTotal,
  initialRenderedAt,
  initialMessages = [],
  initialNextCursor = null,
  initialHasMore = false,
  initialConversationDetail = null,
}: HostMessagesWorkspaceProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const activeIdFromQuery = searchParams.get("id") || initialConversationId || null;
  const { t } = useLanguage();

  // Conversations state
  const [conversations, setConversations] = useState<ConversationDTO[]>(initialConversations);
  const conversationsRef = useRef(initialConversations);
  const [conversationTotal, setConversationTotal] = useState(initialConversationTotal);
  const initialActiveId = activeIdFromQuery ?? initialConversations[0]?.id ?? null;
  const [selectedId, setSelectedId] = useState<string | null>(initialActiveId);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [inboxView, setInboxView] = useState<"all" | "hosting" | "traveling" | "support">("all");
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchClosing, setSearchClosing] = useState(false);
  const [messagingSettingsOpen, setMessagingSettingsOpen] = useState(false);
  const [mobileView, setMobileView] = useState<"list" | "thread">("list");
  const [laptopDetailsOpen, setLaptopDetailsOpen] = useState(false);
  const [isReservationDetailsClosing, setIsReservationDetailsClosing] = useState(false);
  const [isCompactViewport, setIsCompactViewport] = useState(false);
  const [isTabletViewport, setIsTabletViewport] = useState(false);
  const reservationDetailsCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const openReservationDetails = useCallback(() => {
    if (reservationDetailsCloseTimerRef.current) {
      clearTimeout(reservationDetailsCloseTimerRef.current);
      reservationDetailsCloseTimerRef.current = null;
    }
    setIsReservationDetailsClosing(false);
    setLaptopDetailsOpen(true);
  }, []);

  const closeReservationDetails = useCallback(() => {
    if (!isCompactViewport) {
      setLaptopDetailsOpen(false);
      return;
    }
    if (reservationDetailsCloseTimerRef.current) return;

    setIsReservationDetailsClosing(true);
    reservationDetailsCloseTimerRef.current = setTimeout(() => {
      reservationDetailsCloseTimerRef.current = null;
      setIsReservationDetailsClosing(false);
      setLaptopDetailsOpen(false);
    }, 280);
  }, [isCompactViewport]);

  useEffect(() => () => {
    if (reservationDetailsCloseTimerRef.current) {
      clearTimeout(reservationDetailsCloseTimerRef.current);
    }
  }, []);

  // Messages cache per conversation
  const messagesCacheRef = useRef<Map<string, MessageDTO[]>>(
    new Map(
      initialActiveId && initialMessages.length > 0
        ? [[initialActiveId, initialMessages]]
        : [],
    ),
  );

  // Messages state
  const [messages, setMessages] = useState<MessageDTO[]>(() => {
    if (initialActiveId && initialMessages.length > 0) {
      return initialMessages;
    }
    return [];
  });
  const [loadingMessages, setLoadingMessages] = useState<boolean>(() => {
    if (initialActiveId && initialMessages.length === 0) {
      return true;
    }
    return false;
  });
  const [messagesLoadError, setMessagesLoadError] = useState<string | null>(null);
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false);
  const [nextMessageCursor, setNextMessageCursor] = useState<string | null>(initialNextCursor);
  const [hasMoreMessages, setHasMoreMessages] = useState(initialHasMore);
  const [inputText, setInputText] = useState("");
  const [sending, setSending] = useState(false);

  // Details loading state
  const [loadingDetails, setLoadingDetails] = useState<boolean>(() => {
    if (initialActiveId && !initialConversationDetail) {
      return true;
    }
    return false;
  });

  // Attachments state
  const [stagedAttachments, setStagedAttachments] = useState<StagedAttachment[]>([]);
  const [lightboxAttachment, setLightboxAttachment] = useState<MessageAttachmentDTO | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Modals
  const [specialOfferModalOpen, setSpecialOfferModalOpen] = useState(false);
  const [preApproveModalOpen, setPreApproveModalOpen] = useState(false);
  const [declineModalOpen, setDeclineModalOpen] = useState(false);
  const [reportingMessageId, setReportingMessageId] = useState<string | null>(null);

  // Form states for modals
  const [offerStartDate, setOfferStartDate] = useState("");
  const [offerEndDate, setOfferEndDate] = useState("");
  const [offerGuests, setOfferGuests] = useState(1);
  const [offerSubtotal, setOfferSubtotal] = useState("");
  const [offerNote, setOfferNote] = useState("");
  const [modalSubmitting, setModalSubmitting] = useState(false);

  const [preApproveNote, setPreApproveNote] = useState("");
  const [declineReason, setDeclineReason] = useState("Dates not available");
  const [declineNote, setDeclineNote] = useState("");

  useEffect(() => {
    const compactMediaQuery = window.matchMedia("(max-width: 1023px)");
    const tabletMediaQuery = window.matchMedia("(min-width: 768px) and (max-width: 1023px)");
    const updateViewport = () => {
      setIsCompactViewport(compactMediaQuery.matches);
      setIsTabletViewport(tabletMediaQuery.matches);
    };
    updateViewport();
    compactMediaQuery.addEventListener("change", updateViewport);
    tabletMediaQuery.addEventListener("change", updateViewport);
    return () => {
      compactMediaQuery.removeEventListener("change", updateViewport);
      tabletMediaQuery.removeEventListener("change", updateViewport);
    };
  }, []);

  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const [isNearBottom, setIsNearBottom] = useState(true);
  const prevMessagesCountRef = useRef(0);
  const lastScrolledConvIdRef = useRef<string | null>(null);
  const didInitializeConversationRefreshRef = useRef(false);
  const conversationRequestIdRef = useRef(0);
  const messageRequestIdRef = useRef(0);
  const selectedIdRef = useRef<string | null>(selectedId);
  const conversationDetailsRef = useRef(
    new Map<string, ConversationDTO>(
      initialActiveId && initialConversationDetail
        ? [[initialActiveId, initialConversationDetail]]
        : [],
    ),
  );
  const [, setConversationDetailsVersion] = useState(0);
  const conversationCacheRef = useRef(
    new Map(initialConversations.map((conversation) => [conversation.id, conversation])),
  );

  const rightPanelScrollRef = useRef<HTMLElement>(null);
  const rightPanelScrollTrackRef = useRef<HTMLDivElement>(null);
  const rightPanelScrollFrameRef = useRef<number | null>(null);
  const [rightPanelScrollThumb, setRightPanelScrollThumb] = useState({ height: 0, top: 0, visible: false });
  const { isDragging: isRightPanelScrollbarDragging, onThumbPointerDown: onRightPanelThumbPointerDown, scrollByPage: scrollRightPanelByPage } = useScrollbarDrag(rightPanelScrollRef, rightPanelScrollTrackRef, rightPanelScrollThumb.height);

  const { formatPrice } = useCurrency();
  const [showReservationDetails, setShowReservationDetails] = useState(false);

  let selectedConversation = conversations.find((c) => c.id === selectedId) || null;
  selectedConversation = (selectedId ? conversationDetailsRef.current.get(selectedId) : null)
    ?? selectedConversation
    ?? conversationCacheRef.current.get(selectedId || "")
    ?? null;
  const visibleConversations = inboxView === "all" || inboxView === "hosting" ? conversations : [];

  const selectedReservation: HostReservation | null = useMemo(() => {
    if (!selectedConversation?.booking) return null;
    const b = selectedConversation.booking;
    const g = selectedConversation.guest;
    const l = selectedConversation.listing;
    return {
      id: b.id,
      listingId: l.id,
      status: b.status,
      startDate: b.startDate,
      endDate: b.endDate,
      createdAt: b.createdAt || selectedConversation.createdAt,
      guestName: g.name || "Guest",
      guestId: g.id,
      guestImage: g.image,
      guestEmail: g.email,
      guestCreatedAt: g.createdAt,
      conversationId: selectedConversation.id,
      guests: b.guests || 1,
      totalPrice: b.totalPrice,
      nightlyPrice: b.nightlyPrice,
      currency: b.currency || "SAR",
      priceBreakdown: b.priceBreakdown,
      cancellationPolicy: b.cancellationPolicy,
      isNonRefundable: b.isNonRefundable,
      listing: {
        id: l.id,
        title: l.title,
        city: l.city || "",
        district: l.district ?? null,
        country: l.country || "",
        photos: l.photos || [],
        checkInStart: l.checkInStart || "15:00",
        checkOutTime: l.checkOutTime || "11:00",
        price: l.price,
      },
    };
  }, [selectedConversation]);

  const selectedListingDTO: ListingDTO | null = useMemo(() => {
    if (!selectedConversation?.listing) return null;
    const l = selectedConversation.listing;
    return {
      id: l.id,
      title: l.title,
      city: l.city || "",
      district: l.district ?? null,
      country: l.country || "",
      photos: l.photos || [],
      price: l.price,
      checkInStart: l.checkInStart || "15:00",
      checkOutTime: l.checkOutTime || "11:00",
      cancellationPolicy:
        l.cancellationPolicy ||
        selectedConversation.booking?.cancellationPolicy ||
        "Flexible",
    } as unknown as ListingDTO;
  }, [selectedConversation]);

  const inquiryDetails = useMemo(() => {
    if (!selectedConversation) return null;
    const offer = selectedConversation.activeSpecialOffer;
    const inqMsg = messages.find(
      (m) =>
        m.metadata &&
        (m.metadata.inquiry === true ||
          m.metadata.startDate != null ||
          m.metadata.endDate != null ||
          m.metadata.guests != null),
    );
    const startDate =
      (inqMsg?.metadata?.startDate as string | undefined) || offer?.startDate || null;
    const endDate =
      (inqMsg?.metadata?.endDate as string | undefined) || offer?.endDate || null;
    const guests =
      (inqMsg?.metadata?.guests as number | undefined) || offer?.guests || null;
    const createdAt = inqMsg?.createdAt || selectedConversation.createdAt;

    return {
      hasDetails: Boolean(startDate || endDate || guests),
      startDate,
      endDate,
      guests,
      createdAt,
    };
  }, [messages, selectedConversation]);

  const headerInfo = useMemo(() => {
    if (!selectedConversation) return null;
    const guestName = selectedConversation.guest.name || "Guest";
    const b = selectedConversation.booking;
    const offer = selectedConversation.activeSpecialOffer;

    if (offer && (!b || b.status !== "CONFIRMED")) {
      return {
        badge: t("messages_badge_special_offer", "Special offer"),
        title: t("messages_title_guest_received_special_offer", { name: guestName }, `${guestName} received a special offer`),
      };
    }

    if (b) {
      switch (b.status as string) {
        case "CONFIRMED":
          return {
            badge: t("messages_badge_confirmed_reservation", "Confirmed reservation"),
            title: t("messages_title_guest_staying_at_place", { name: guestName }, `${guestName} is staying at your place`),
          };
        case "PENDING":
          return {
            badge: t("messages_badge_booking_request", "Booking request"),
            title: t("messages_title_guest_requested_book", { name: guestName }, `${guestName} requested to book your place`),
          };
        case "CANCELLED":
          return {
            badge: t("messages_badge_cancelled_reservation", "Cancelled reservation"),
            title: t("messages_title_guest_reservation_cancelled", { name: guestName }, `${guestName}'s reservation was cancelled`),
          };
        case "REJECTED":
          return {
            badge: t("messages_badge_declined_request", "Declined request"),
            title: t("messages_title_booking_request_declined", "Booking request was declined"),
          };
        case "EXPIRED":
          return {
            badge: t("messages_badge_expired_request", "Expired request"),
            title: t("messages_title_booking_request_expired", "Booking request expired"),
          };
        case "COMPLETED":
          return {
            badge: t("messages_badge_past_reservation", "Past reservation"),
            title: t("messages_title_guest_stayed_at_place", { name: guestName }, `${guestName} stayed at your place`),
          };
      }
    }

    if (selectedConversation.status === "PRE_APPROVED") {
      return {
        badge: t("messages_badge_preapproved_inquiry", "Pre-approved inquiry"),
        title: t("messages_title_you_preapproved_inquiry", { name: guestName }, `You pre-approved ${guestName}'s inquiry`),
      };
    }
    if (selectedConversation.status === "DECLINED") {
      return {
        badge: t("messages_badge_declined_inquiry", "Declined inquiry"),
        title: t("messages_title_inquiry_declined", "Inquiry was declined"),
      };
    }

    return {
      badge: t("messages_badge_inquiry", "Inquiry"),
      title: t("messages_title_guest_asked_listing", { name: guestName }, `${guestName} asked about your listing`),
    };
  }, [selectedConversation, t]);

  const listingLocation = useMemo(() => {
    if (!selectedConversation?.listing) return "";
    const { district, city, country } = selectedConversation.listing;
    return [district, city, country].filter(Boolean).join(", ");
  }, [selectedConversation]);

  const threadHeader = useMemo(() => {
    if (!messages.length) return null;
    const firstMsg = messages[0];
    const yesterday = new Date(initialRenderedAt);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    const isToday = isSameUtcDate(firstMsg.createdAt, initialRenderedAt);
    const isYesterday = isSameUtcDate(firstMsg.createdAt, yesterday.toISOString());

    const dateTitle = isToday
      ? t("messages_today_label", "Today")
      : isYesterday
      ? "Yesterday"
      : formatMessageDate(firstMsg.createdAt, true);

    const timeStr = formatMessageTime(firstMsg.createdAt);
    const dateStr = formatMessageDate(firstMsg.createdAt);

    let meta = `${dateStr} · ${timeStr}`;
    if (inquiryDetails?.hasDetails) {
      meta = `${t("messages_inquiry_sent_label", "Inquiry sent")} · ${dateStr} · ${timeStr}`;
    } else if (selectedConversation?.booking) {
      meta = `${t("messages_badge_confirmed_reservation", "Reservation confirmed")} · ${dateStr} · ${timeStr}`;
    }

    return { dateTitle, meta };
  }, [messages, inquiryDetails, selectedConversation, initialRenderedAt, t]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    const el = messagesContainerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior,
    });
  }, []);

  const handleContainerScroll = useCallback(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distanceFromBottom <= 100;
    isNearBottomRef.current = near;
    setIsNearBottom((prev) => (prev !== near ? near : prev));
  }, []);

  // Sync selectedId with query param
  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  useEffect(() => {
    if (activeIdFromQuery && activeIdFromQuery !== selectedId) {
      setSelectedId(activeIdFromQuery);
      lastScrolledConvIdRef.current = null;
    }
  }, [activeIdFromQuery, selectedId]);

  // Fetch conversations list
  const fetchConversations = useCallback(async () => {
    const requestId = ++conversationRequestIdRef.current;
    if (conversationsRef.current.length === 0) {
      setLoadingConversations(true);
    }
    try {
      const params = new URLSearchParams();
      params.set("role", "host");
      if (filter === "unread") params.set("filter", "unread");
      if (search.trim()) params.set("search", search.trim());
      params.set("take", "25");

      const res = await fetch(`/api/v1/messages/conversations?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch conversations");
      const json = await res.json();
      if (requestId !== conversationRequestIdRef.current) return;
      if (json.success && Array.isArray(json.data.conversations)) {
        if (typeof json.data.unreadTotal === "number") {
          window.dispatchEvent(
            new CustomEvent("homyz:messages-updated", { detail: { unreadTotal: json.data.unreadTotal } }),
          );
        }
        const incomingConvs: ConversationDTO[] = json.data.conversations;
        setConversationTotal(typeof json.data.total === "number" ? json.data.total : incomingConvs.length);
        incomingConvs.forEach((conversation) => {
          conversationCacheRef.current.set(conversation.id, conversation);
        });
        setConversations((prev) => {
          if (prev.length === incomingConvs.length) {
            let isSame = true;
            for (let i = 0; i < prev.length; i++) {
              const p = prev[i];
              const n = incomingConvs[i];
              if (
                p.id !== n.id ||
                p.unreadCount !== n.unreadCount ||
                p.lastMessageAt !== n.lastMessageAt ||
                p.status !== n.status ||
                p.lastMessage?.id !== n.lastMessage?.id ||
                p.reservationContext.kind !== n.reservationContext.kind ||
                p.reservationContext.booking?.id !== n.reservationContext.booking?.id ||
                p.reservationContext.booking?.status !== n.reservationContext.booking?.status ||
                p.reservationContext.booking?.startDate !== n.reservationContext.booking?.startDate ||
                p.reservationContext.booking?.endDate !== n.reservationContext.booking?.endDate
              ) {
                isSame = false;
                break;
              }
            }
            if (isSame) return prev;
          }
          return incomingConvs;
        });

        // Default to first conversation if none selected
        setSelectedId((current) => current ?? incomingConvs[0]?.id ?? null);
      }
    } catch (err) {
      console.error("Error fetching conversations:", err);
    } finally {
      if (requestId === conversationRequestIdRef.current) {
        setLoadingConversations(false);
      }
    }
  }, [filter, search]);

  const fetchConversationDetail = useCallback(async (convId: string) => {
    try {
      if (!conversationDetailsRef.current.has(convId)) {
        setLoadingDetails(true);
      }
      const response = await fetch(`/api/v1/messages/conversations/${convId}`, { cache: "no-store" });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success || !payload.data || selectedIdRef.current !== convId) return;
      conversationDetailsRef.current.set(convId, payload.data as ConversationDTO);
      conversationCacheRef.current.set(convId, payload.data as ConversationDTO);
      setConversationDetailsVersion((version) => version + 1);
    } catch (error) {
      console.error("Error fetching conversation details:", error);
    } finally {
      if (selectedIdRef.current === convId) {
        setLoadingDetails(false);
      }
    }
  }, []);

  const [loadingMoreConversations, setLoadingMoreConversations] = useState(false);
  const loadMoreConversations = useCallback(async () => {
    if (loadingMoreConversations || conversationsRef.current.length >= conversationTotal) return;
    setLoadingMoreConversations(true);
    try {
      const params = new URLSearchParams({ role: "host", take: "25", skip: String(conversationsRef.current.length) });
      if (filter === "unread") params.set("filter", "unread");
      if (search.trim()) params.set("search", search.trim());
      const response = await fetch(`/api/v1/messages/conversations?${params.toString()}`, { cache: "no-store" });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success || !Array.isArray(payload.data?.conversations)) return;
      const incoming = payload.data.conversations as ConversationDTO[];
      incoming.forEach((conversation) => conversationCacheRef.current.set(conversation.id, conversation));
      setConversationTotal(typeof payload.data.total === "number" ? payload.data.total : conversationTotal);
      setConversations((previous) => {
        const byId = new Map(previous.map((conversation) => [conversation.id, conversation]));
        incoming.forEach((conversation) => byId.set(conversation.id, conversation));
        return [...byId.values()];
      });
    } catch (error) {
      console.error("Error loading more host conversations:", error);
    } finally {
      setLoadingMoreConversations(false);
    }
  }, [conversationTotal, filter, loadingMoreConversations, search]);

  // The database returns a small newest-first page; existing rendering remains
  // chronological and prepends older pages only when the reader reaches them.
  const fetchMessages = useCallback(async (
    convId: string,
    options: { background?: boolean; cursor?: string | null } = {},
  ) => {
    const isOlderPage = Boolean(options.cursor);
    const requestId = ++messageRequestIdRef.current;
    try {
      if (isOlderPage) {
        setLoadingOlderMessages(true);
      } else if (!options.background) {
        setLoadingMessages(true);
        setMessagesLoadError(null);
      }
      const params = new URLSearchParams({ take: "40", includeTotal: "false" });
      if (options.cursor) params.set("cursor", options.cursor);
      const res = await fetch(`/api/v1/messages/conversations/${convId}/messages?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to fetch messages");
      const json = await res.json();
      if (requestId !== messageRequestIdRef.current || selectedIdRef.current !== convId) return;
      if (json.success && Array.isArray(json.data.messages)) {
        const incoming: MessageDTO[] = json.data.messages;
        setMessages((prev) => {
          let updated: MessageDTO[];
          if (!options.background && !isOlderPage) {
            updated = incoming;
          } else {
            const byId = new Map(prev.map((message) => [message.id, message]));
            incoming.forEach((message) => byId.set(message.id, message));
            updated = [...byId.values()].sort((left, right) =>
              left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id),
            );
          }
          messagesCacheRef.current.set(convId, updated);
          return updated;
        });
        setMessagesLoadError(null);
        if (!options.background) {
          setNextMessageCursor(json.data.nextCursor || null);
          setHasMoreMessages(Boolean(json.data.hasMore));
        }
      }

      const conversation = conversationCacheRef.current.get(convId)
        ?? conversationsRef.current.find((candidate) => candidate.id === convId);
      if (!options.background && !isOlderPage && conversation?.unreadCount) {
        await fetch(`/api/v1/messages/conversations/${convId}/read`, { method: "POST" });
        window.dispatchEvent(new Event("homyz:messages-updated"));
        setConversations((prev) => {
          const target = prev.find((c) => c.id === convId);
          if (!target || target.unreadCount === 0) return prev;
          return prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c));
        });
        const cached = conversationCacheRef.current.get(convId);
        if (cached) conversationCacheRef.current.set(convId, { ...cached, unreadCount: 0 });
      }
    } catch (err) {
      console.error("Error fetching messages:", err);
      if (requestId === messageRequestIdRef.current && selectedIdRef.current === convId) {
        if (!options.background && !isOlderPage && (!messagesCacheRef.current.get(convId)?.length)) {
          setMessagesLoadError(t("messages_error_load_failed", "Unable to load messages. Please check your connection and try again."));
        }
      }
    } finally {
      if (requestId === messageRequestIdRef.current && selectedIdRef.current === convId) {
        if (isOlderPage) setLoadingOlderMessages(false);
        else if (!options.background) setLoadingMessages(false);
      }
    }
  }, [t]);

  const loadOlderMessages = useCallback(async () => {
    const container = messagesContainerRef.current;
    if (!selectedId || !nextMessageCursor || !hasMoreMessages || loadingOlderMessages) return;
    const previousHeight = container?.scrollHeight ?? 0;
    const previousTop = container?.scrollTop ?? 0;
    await fetchMessages(selectedId, { cursor: nextMessageCursor });
    requestAnimationFrame(() => {
      if (container) container.scrollTop = container.scrollHeight - previousHeight + previousTop;
    });
  }, [fetchMessages, hasMoreMessages, loadingOlderMessages, nextMessageCursor, selectedId]);

  const handleRealtimeEvent = useCallback((event: MessagingRealtimeEvent) => {
    if (event.type === "message.created") {
      const existing = conversationCacheRef.current.get(event.conversationId)
        ?? conversationsRef.current.find((conversation) => conversation.id === event.conversationId);
      if (!existing) {
        void fetchConversations();
      } else {
        const updated = {
          ...existing,
          lastMessage: event.message,
          lastMessageAt: event.message.createdAt,
          unreadCount: Math.max(0, existing.unreadCount + event.unreadDelta),
        };
        conversationCacheRef.current.set(updated.id, updated);
        setConversations((previous) => [
          updated,
          ...previous.filter((conversation) => conversation.id !== updated.id),
        ]);
      }
      if (selectedIdRef.current === event.conversationId) {
        setMessages((previous) => {
          const byId = new Map(previous.map((message) => [message.id, message]));
          byId.set(event.message.id, event.message);
          const updated = [...byId.values()].sort((left, right) =>
            left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id),
          );
          messagesCacheRef.current.set(event.conversationId, updated);
          return updated;
        });
        if (event.unreadDelta) {
          const cached = conversationCacheRef.current.get(event.conversationId);
          if (cached?.unreadCount) {
            const clearedUnreadCount = cached.unreadCount;
            conversationCacheRef.current.set(event.conversationId, { ...cached, unreadCount: 0 });
            setConversations((previous) => previous.map((conversation) =>
              conversation.id === event.conversationId ? { ...conversation, unreadCount: 0 } : conversation,
            ));
            window.dispatchEvent(new CustomEvent("homyz:messages-updated", {
              detail: { unreadDelta: -clearedUnreadCount },
            }));
            void fetch(`/api/v1/messages/conversations/${event.conversationId}/read`, { method: "POST" });
          }
        }
      }
      return;
    }

    if (event.type === "conversation.read") {
      if (selectedIdRef.current === event.conversationId) {
        setMessages((previous) => {
          const updated = previous.map((message) =>
            message.isOwn && !message.readAt ? { ...message, readAt: event.readAt } : message,
          );
          messagesCacheRef.current.set(event.conversationId, updated);
          return updated;
        });
      }
      return;
    }

    void fetchConversations();
    if (selectedIdRef.current === event.conversationId) {
      void fetchConversationDetail(event.conversationId);
      void fetchMessages(event.conversationId, { background: true });
    }
  }, [fetchConversationDetail, fetchConversations, fetchMessages]);

  useMessagingRealtime(handleRealtimeEvent);

  // Initial and reactive fetch for conversations
  useEffect(() => {
    if (!didInitializeConversationRefreshRef.current) {
      didInitializeConversationRefreshRef.current = true;
      return;
    }
    fetchConversations();
  }, [fetchConversations]);

  // When selected conversation changes
  useEffect(() => {
    // Revoke any staged preview URLs
    stagedAttachments.forEach((a) => {
      if (a.previewUrl) URL.revokeObjectURL(a.previewUrl);
    });
    setStagedAttachments([]);
    setShowReservationDetails(false);

    if (selectedId) {
      lastScrolledConvIdRef.current = null;
      void fetchConversationDetail(selectedId);
      const isCached = messagesCacheRef.current.has(selectedId) && (messagesCacheRef.current.get(selectedId)?.length ?? 0) > 0;
      fetchMessages(selectedId, { background: isCached });
      // Pre-populate modal dates if available from conversation
      const conv = conversationDetailsRef.current.get(selectedId) || conversations.find((c) => c.id === selectedId);
      if (conv?.booking) {
        setOfferStartDate(bookingDateKey(conv.booking.startDate));
        setOfferEndDate(bookingDateKey(conv.booking.endDate));
        setOfferGuests(conv.booking.guests || 1);
        if (conv.booking.totalPrice) {
          setOfferSubtotal((conv.booking.totalPrice / 100).toFixed(0));
        }
      } else {
        const today = new Date();
        const tomorrow = new Date(Date.now() + 86400000);
        setOfferStartDate(today.toISOString().split("T")[0]);
        setOfferEndDate(tomorrow.toISOString().split("T")[0]);
      }
    } else {
      setMessages([]);
    }
  }, [fetchConversationDetail, fetchMessages, selectedId]);

  // Smart container scroll effect:
  // - On initial conversation load: instantly scrolls to bottom
  // - On user sending message: smoothly scrolls to bottom
  // - On incoming message from other party: only scrolls if user is ALREADY at bottom
  // - When user scrolls up: NEVER scrolls down!
  useEffect(() => {
    const el = messagesContainerRef.current;
    if (!el || loadingMessages || messages.length === 0) {
      prevMessagesCountRef.current = messages.length;
      return;
    }

    const isNewConversation = lastScrolledConvIdRef.current !== selectedId;
    const prevCount = prevMessagesCountRef.current;
    const newCount = messages.length;
    const latestMessage = messages[messages.length - 1];

    if (isNewConversation) {
      lastScrolledConvIdRef.current = selectedId;
      isNearBottomRef.current = true;
      setIsNearBottom(true);
      requestAnimationFrame(() => {
        scrollToBottom("auto");
        setTimeout(() => scrollToBottom("auto"), 50);
      });
    } else if (newCount > prevCount) {
      const isOwnMessage = Boolean(latestMessage?.isOwn);
      if (isOwnMessage || isNearBottomRef.current) {
        isNearBottomRef.current = true;
        setIsNearBottom(true);
        requestAnimationFrame(() => {
          scrollToBottom("smooth");
        });
      }
    }

    prevMessagesCountRef.current = newCount;
  }, [messages, selectedId, loadingMessages, scrollToBottom]);

  // Handle select conversation
  const handleSelectConversation = (id: string) => {
    if (id === selectedId) {
      setMobileView("thread");
      return;
    }
    setSelectedId(id);
    setMobileView("thread");
    lastScrolledConvIdRef.current = null;
    router.replace(`/host/messages?id=${id}`, { scroll: false });

    // Instantly show cached messages if available
    const cachedMessages = messagesCacheRef.current.get(id);
    if (cachedMessages && cachedMessages.length > 0) {
      setMessages(cachedMessages);
      setLoadingMessages(false);
      setMessagesLoadError(null);
    } else {
      setMessages([]);
      setLoadingMessages(true);
      setMessagesLoadError(null);
    }

    if (!conversationDetailsRef.current.has(id)) {
      setLoadingDetails(true);
    } else {
      setLoadingDetails(false);
    }
  };

  // Handle file attachment selection
  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !selectedId) return;

    const allowedMimes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
    const allowedExts = [".jpg", ".jpeg", ".png", ".webp", ".pdf"];
    const maxSizeBytes = 15 * 1024 * 1024; // 15MB

    const newItems: StagedAttachment[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const lowerName = file.name.toLowerCase();
      const dotIndex = lowerName.lastIndexOf(".");
      const ext = dotIndex !== -1 ? lowerName.slice(dotIndex) : "";
      const isPdf = file.type === "application/pdf" || ext === ".pdf";
      const isAllowed = allowedMimes.includes(file.type) || allowedExts.includes(ext);

      if (!isAllowed) {
        alert(`"${file.name}" is not supported. Please select JPG, PNG, WEBP images or PDF documents.`);
        continue;
      }

      if (file.size > maxSizeBytes) {
        alert(`"${file.name}" exceeds the 15MB file size limit.`);
        continue;
      }

      const tempId = `temp-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const previewUrl = !isPdf ? URL.createObjectURL(file) : "";

      newItems.push({
        id: tempId,
        file,
        previewUrl,
        fileName: file.name,
        fileSize: file.size,
        fileType: isPdf ? "DOCUMENT" : "IMAGE",
        mimeType: file.type || (isPdf ? "application/pdf" : "image/jpeg"),
        status: "UPLOADING",
      });
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    if (newItems.length === 0) return;

    setStagedAttachments((prev) => [...prev, ...newItems]);

    // Upload files sequentially/concurrently
    for (const item of newItems) {
      const formData = new FormData();
      formData.append("file", item.file);

      try {
        const res = await fetch(`/api/v1/messages/conversations/${selectedId}/attachments`, {
          method: "POST",
          body: formData,
        });

        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error?.message || "Upload failed");
        }

        const json = await res.json();
        const uploadedData = json.data;

        setStagedAttachments((prev) =>
          prev.map((s) =>
            s.id === item.id
              ? { ...s, status: "UPLOADED", serverAttachmentId: uploadedData.id }
              : s
          )
        );
      } catch (err: any) {
        console.error("Attachment upload error:", err);
        setStagedAttachments((prev) =>
          prev.map((s) =>
            s.id === item.id
              ? { ...s, status: "FAILED", error: err.message || "Upload failed" }
              : s
          )
        );
      }
    }
  };

  // Remove staged attachment
  const handleRemoveStagedAttachment = async (stagedId: string) => {
    const item = stagedAttachments.find((s) => s.id === stagedId);
    if (!item) return;

    if (item.previewUrl) {
      URL.revokeObjectURL(item.previewUrl);
    }

    setStagedAttachments((prev) => prev.filter((s) => s.id !== stagedId));

    if (item.serverAttachmentId && selectedId) {
      try {
        await fetch(
          `/api/v1/messages/conversations/${selectedId}/attachments/${item.serverAttachmentId}`,
          { method: "DELETE" }
        );
      } catch (err) {
        console.warn("Failed to delete staged attachment on server:", err);
      }
    }
  };

  // Send a message (text, attachment, or both)
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const uploaded = stagedAttachments.filter((a) => a.status === "UPLOADED" && a.serverAttachmentId);
    const text = inputText.trim();

    if (!selectedId || (!text && uploaded.length === 0) || sending) return;

    const attachmentIds = uploaded.map((a) => a.serverAttachmentId!);
    const optimisticAttachments: MessageAttachmentDTO[] = uploaded.map((a) => ({
      id: a.serverAttachmentId!,
      conversationId: selectedId,
      messageId: null,
      fileName: a.fileName,
      fileType: a.fileType,
      mimeType: a.mimeType,
      fileSize: a.fileSize,
      fileUrl: a.previewUrl || `/api/v1/messages/attachments/${a.serverAttachmentId}`,
      createdAt: new Date().toISOString(),
    }));

    setInputText("");
    setStagedAttachments([]);
    setSending(true);
    isNearBottomRef.current = true;
    setIsNearBottom(true);

    // Optimistic message
    const tempId = `temp-${Date.now()}`;
    const optimisticMessage: MessageDTO = {
      id: tempId,
      conversationId: selectedId,
      senderId: "current-user",
      type: "TEXT" as any,
      content: text,
      readAt: null,
      metadata: null,
      createdAt: new Date().toISOString(),
      isOwn: true,
      attachments: optimisticAttachments,
    };
    setMessages((prev) => [...prev, optimisticMessage]);
    requestAnimationFrame(() => scrollToBottom("smooth"));

    try {
      const res = await fetch(`/api/v1/messages/conversations/${selectedId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: text,
          attachmentIds: attachmentIds.length > 0 ? attachmentIds : undefined,
        }),
      });
      if (!res.ok) throw new Error("Failed to send message");
      const json = await res.json();
      if (json.success && json.data) {
        setMessages((prev) => {
          // The stream can deliver the persisted message before this response.
          // Remove the temporary row instead of producing duplicate React keys.
          const persisted = json.data as MessageDTO;
          const withoutOptimistic = prev.filter((message) => message.id !== tempId);
          const updated = withoutOptimistic.some((message) => message.id === persisted.id)
            ? withoutOptimistic
            : [...withoutOptimistic, persisted].sort((left, right) =>
              left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id),
            );
          if (selectedId) messagesCacheRef.current.set(selectedId, updated);
          return updated;
        });
        fetchConversations();
      }
    } catch (err) {
      console.error("Failed to send message:", err);
      // Remove optimistic message on error
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setInputText(text);
      alert("Failed to send message. Please try again.");
    } finally {
      setSending(false);
    }
  };

  // Pre-approve inquiry
  const handlePreApprove = async () => {
    if (!selectedId || modalSubmitting) return;
    setModalSubmitting(true);
    try {
      const res = await fetch(`/api/v1/messages/conversations/${selectedId}/pre-approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageText: preApproveNote.trim() || undefined }),
      });
      if (!res.ok) throw new Error("Pre-approval failed");
      setPreApproveModalOpen(false);
      setPreApproveNote("");
      await fetchMessages(selectedId);
      await fetchConversations();
    } catch (err) {
      console.error("Pre-approval error:", err);
      alert("Failed to pre-approve inquiry.");
    } finally {
      setModalSubmitting(false);
    }
  };

  const openSpecialOfferModal = () => {
    setSpecialOfferModalOpen(true);
  };

  // Send special offer
  const handleSendSpecialOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId || modalSubmitting) return;

    const subtotal = Math.round(parseFloat(offerSubtotal) * 100);
    if (isNaN(subtotal) || subtotal <= 0) {
      alert("Please enter a valid subtotal amount.");
      return;
    }

    setModalSubmitting(true);
    try {
      const res = await fetch(`/api/v1/messages/conversations/${selectedId}/special-offer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startDate: offerStartDate,
          endDate: offerEndDate,
          guests: offerGuests,
          subtotalPrice: subtotal,
          messageText: offerNote.trim() || undefined,
        }),
      });
      if (!res.ok) throw new Error("Special offer failed");
      setSpecialOfferModalOpen(false);
      setOfferNote("");
      await fetchMessages(selectedId);
      await fetchConversations();
    } catch (err) {
      console.error("Special offer error:", err);
      alert("Failed to send special offer.");
    } finally {
      setModalSubmitting(false);
    }
  };

  // Decline inquiry
  const handleDecline = async () => {
    if (!selectedId || modalSubmitting) return;
    setModalSubmitting(true);
    try {
      const res = await fetch(`/api/v1/messages/conversations/${selectedId}/decline`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: declineReason,
          messageText: declineNote.trim() || undefined,
        }),
      });
      if (!res.ok) throw new Error("Decline failed");
      setDeclineModalOpen(false);
      setDeclineNote("");
      await fetchMessages(selectedId);
      await fetchConversations();
    } catch (err) {
      console.error("Decline error:", err);
      alert("Failed to decline inquiry.");
    } finally {
      setModalSubmitting(false);
    }
  };

  const updateRightPanelScrollThumb = useCallback(() => {
    if (rightPanelScrollFrameRef.current !== null) cancelAnimationFrame(rightPanelScrollFrameRef.current);
    rightPanelScrollFrameRef.current = requestAnimationFrame(() => {
      const element = rightPanelScrollRef.current;
      if (!element) return;
      const hasOverflow = element.scrollHeight > element.clientHeight + 1;
      const trackHeight = rightPanelScrollTrackRef.current?.clientHeight || element.clientHeight;
      const arrowSpace = 32;
      const usableTrackHeight = Math.max(0, trackHeight - arrowSpace * 2);
      const height = hasOverflow ? Math.min(60, usableTrackHeight) : 0;
      const maxTop = Math.max(0, usableTrackHeight - height);
      const scrollRange = Math.max(1, element.scrollHeight - element.clientHeight);
      const top = hasOverflow ? arrowSpace + Math.round((element.scrollTop / scrollRange) * maxTop) : 0;
      setRightPanelScrollThumb((current) => current.height === height && current.top === top && current.visible === hasOverflow ? current : { height, top, visible: hasOverflow });
      rightPanelScrollFrameRef.current = null;
    });
  }, []);

  useEffect(() => {
    const element = rightPanelScrollRef.current;
    if (!element) return;
    updateRightPanelScrollThumb();
    const resizeObserver = new ResizeObserver(updateRightPanelScrollThumb);
    const mutationObserver = new MutationObserver(updateRightPanelScrollThumb);
    resizeObserver.observe(element);
    if (rightPanelScrollTrackRef.current) resizeObserver.observe(rightPanelScrollTrackRef.current);
    mutationObserver.observe(element, { childList: true, subtree: true });
    return () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      if (rightPanelScrollFrameRef.current !== null) cancelAnimationFrame(rightPanelScrollFrameRef.current);
    };
  }, [rightPanelScrollThumb.visible, updateRightPanelScrollThumb]);

  const getBookingStatusBadge = (status: string) => {
    switch (status) {
      case "CONFIRMED":
        return (
          <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium leading-none text-emerald-800 border border-emerald-300">
            {t("messages_badge_confirmed_stay", "Confirmed stay")}
          </span>
        );
      case "PENDING":
        return (
          <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium leading-none text-amber-800 border border-amber-300">
            {t("messages_badge_pending", "Pending")}
          </span>
        );
      case "CANCELLED":
        return (
          <span className="inline-flex items-center rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-medium leading-none text-rose-800 border border-rose-300">
            {t("messages_badge_cancelled", "Cancelled")}
          </span>
        );
      case "REJECTED":
        return (
          <span className="inline-flex items-center rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium leading-none text-zinc-700 border border-zinc-300">
            {t("messages_badge_declined", "Declined")}
          </span>
        );
      case "EXPIRED":
        return (
          <span className="inline-flex items-center rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium leading-none text-zinc-600 border border-zinc-300">
            {t("messages_badge_expired", "Expired")}
          </span>
        );
      case "COMPLETED":
        return (
          <span className="inline-flex items-center rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium leading-none text-zinc-700 border border-zinc-300">
            {t("messages_badge_completed", "Completed")}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium leading-none text-zinc-700 border border-zinc-300 capitalize">
            {status.replaceAll("_", " ").toLowerCase()}
          </span>
        );
    }
  };

  const getReservationContextLabel = (
    context: ConversationDTO["reservationContext"],
  ) => {
    switch (context.kind) {
      case "ACTIVE_RESERVATION":
        return t("messages_badge_active_reservation", "Active reservation");
      case "PAST_STAY":
        return t("messages_badge_past_stay", "Past stay");
      default:
        return t("messages_badge_inquiry", "Inquiry");
    }
  };

  const getReservationContextBadge = (
    context: ConversationDTO["reservationContext"],
  ) => {
    const label = getReservationContextLabel(context);
    const className =
      context.kind === "ACTIVE_RESERVATION"
        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
        : context.kind === "PAST_STAY"
          ? "bg-zinc-100 text-zinc-700 border-zinc-200"
          : "bg-blue-50 text-blue-700 border-blue-200";

    return (
      <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium leading-none ${className}`}>
        {label}
      </span>
    );
  };

  const panelIsModal = isCompactViewport && laptopDetailsOpen;

  return (
    <div className="messages-workspace mx-auto box-border flex w-full max-w-[1600px] min-w-0 flex-1 px-4 sm:px-6 lg:px-8">
      <div className="grid min-w-0 flex-1 grid-cols-1 overflow-hidden bg-white lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)_340px] lg:h-[calc(100svh-132px)] lg:min-h-[680px] lg:border lg:border-zinc-300">
        {/* ========================================================================= */}
        {/* COLUMN 1: CONVERSATIONS LIST                                              */}
        {/* ========================================================================= */}
        <div className={`flex h-[calc(100dvh-84px-env(safe-area-inset-bottom))] min-h-0 min-w-0 flex-col overflow-hidden bg-white md:h-[calc(100dvh-108px)] lg:h-auto lg:border-r lg:border-zinc-300 ${mobileView === "thread" ? "hidden lg:flex" : "flex"}`}>
          {/* Header & Tabs */}
          <div className="shrink-0 border-b border-zinc-200 px-4 py-4 lg:px-5 lg:py-5">
            {/* Filter Pills / Search */}
            <div className="messages-filters flex min-h-10 items-center">
              {searchOpen ? (
                <div className="flex w-full items-center gap-3">
                  <div className={searchClosing
                    ? "relative min-w-0 flex-1 origin-right overflow-hidden motion-safe:animate-[messages-search-collapse_220ms_cubic-bezier(0.4,0,1,1)_forwards]"
                    : "relative min-w-0 flex-1 origin-right overflow-hidden motion-safe:animate-[messages-search-expand_240ms_cubic-bezier(0.2,0,0,1)]"
                  }>
                    <Image
                      src="/images/icons/search-icon.svg"
                      alt=""
                      width={18}
                      height={18}
                      className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2"
                    />
                    <input
                      autoFocus
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={t("messages_search_placeholder", "Search all messages")}
                      className="h-10 w-full rounded-full border border-[#717171] bg-white pl-10 pr-9 text-sm text-[#1F1F1F] placeholder:text-[#717171] transition-shadow duration-300 focus:outline-none"
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch("")}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 flex items-center justify-center text-zinc-400 hover:text-zinc-600 cursor-pointer text-xs"
                        aria-label={t("home_clear_search", "Clear search")}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (searchClosing) return;
                      setSearchClosing(true);
                      window.setTimeout(() => {
                        setSearchOpen(false);
                        setSearchClosing(false);
                        setSearch("");
                      }, 220);
                    }}
                    className={searchClosing
                      ? "shrink-0 text-sm font-medium text-[#222] motion-safe:animate-[messages-search-cancel-out_130ms_ease-in_forwards]"
                      : "shrink-0 text-sm font-medium text-[#222] transition-opacity duration-150 hover:opacity-65 motion-safe:animate-[messages-search-cancel-in_160ms_ease-out_100ms_both]"
                    }
                  >
                    {t("messages_search_cancel", "Cancel")}
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex gap-2">
                    <div className="relative">
                      <button type="button" onClick={() => setFilterMenuOpen((open) => !open)} aria-haspopup="menu" aria-expanded={filterMenuOpen} className="inline-flex h-8 min-w-[55px] items-center justify-center gap-1 rounded-full border border-zinc-400 bg-[#FCDF9C] px-3 text-sm font-medium text-[#1F1F1F] transition-colors">
                        {inboxView[0].toUpperCase() + inboxView.slice(1)}
                        <svg className={`size-3.5 transition-transform ${filterMenuOpen ? "rotate-180" : ""}`} viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m3 5 5 5 5-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                      </button>
                      {filterMenuOpen && (
                        <div role="menu" className="absolute left-0 top-[calc(100%+6px)] z-20 min-w-[180px] origin-top-left overflow-hidden rounded-xl border border-[#D7D7D7] bg-white p-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.14)] motion-safe:animate-[messages-filter-menu-in_160ms_ease-out]">
                          {(["all", "hosting", "traveling", "support"] as const).map((view) => (
                            <button
                              key={view}
                              type="button"
                              role="menuitem"
                              onClick={() => { setInboxView(view); setFilter("all"); setFilterMenuOpen(false); }}
                              className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-[#1F1F1F] transition-colors hover:bg-[#F7F7F7] ${inboxView === view ? "bg-[#F7F7F7] font-medium" : ""}`}
                            >
                              <Image src={inboxViewIcons[view]} alt="" width={16} height={16} className="size-4 object-contain" />
                              {view === "all" ? t("messages_filter_all", "All") : view === "hosting" ? t("messages_filter_hosting", "Hosting") : view === "traveling" ? t("messages_filter_traveling", "Traveling") : t("messages_filter_support", "Support")}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <button type="button" onClick={() => { setFilter("unread"); setFilterMenuOpen(false); }} className="inline-flex h-8 min-w-[67px] items-center justify-center rounded-full border border-zinc-400 bg-white px-3 text-sm font-medium text-[#1F1F1F] transition-colors hover:bg-zinc-50"><span>{t("messages_filter_unread", "Unread")}</span></button>
                  </div>
                  <div className="ml-auto flex shrink-0 items-center gap-2">
                    <button type="button" onClick={() => { setFilterMenuOpen(false); setSearchClosing(false); setSearchOpen(true); }} aria-label={t("messages_search_aria", "Search messages")} className="flex size-8 items-center justify-center rounded-full border border-[#727272] text-[#1F1F1F] transition-transform duration-150 hover:scale-105 hover:bg-zinc-50 active:scale-95">
                      <Image src="/images/icons/search-icon.svg" alt="" width={16} height={16} className="size-4" />
                    </button>
                    {/* <button
                      type="button"
                      onClick={() => { setFilterMenuOpen(false); setMessagingSettingsOpen(true); }}
                      aria-label="Open messaging settings"
                      className="flex size-8 items-center justify-center rounded-full border border-[#727272] bg-transparent p-0"
                    >
                      <Image src="/images/icons/setting-icon.svg" alt="" width={16} height={16} className="size-4" />
                    </button> */}

                  </div>
                </>
              )}
            </div>
          </div>

          {/* Conversations Scroll Area */}
          <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 pb-[calc(108px+env(safe-area-inset-bottom))] sm:pb-0">
            {loadingConversations && conversations.length === 0 ? (
              <HostConversationRowsSkeleton count={6} />
            ) : visibleConversations.length === 0 ? (
              <div className="p-8 pb-32 text-center text-[#727272] space-y-2 sm:pb-8">
                <svg
                  className="mx-auto size-10 text-zinc-400"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.5"
                    d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                  />
                </svg>
                <p className="text-sm font-medium text-[#1f1f1f]">{t("messages_empty_title", "No messages found")}</p>
                <p className="text-sm">{t("messages_empty_desc", "Guest inquiries and booking messages will appear here.")}</p>
              </div>
            ) : (
              <>
              {visibleConversations.map((conv) => {
                const isSelected = conv.id === selectedId;
                const hasUnread = conv.unreadCount > 0;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => handleSelectConversation(conv.id)}
                    className={`w-full text-left p-3.5 sm:p-4 flex gap-3 transition-colors duration-300 ${isSelected
                      ? "bg-[#F3F4F5]"
                      : "hover:bg-[#F3F4F5]"
                      }`}
                  >
                    {/* Guest Avatar */}
                    <div className="relative shrink-0">
                      {conv.guest.image ? (
                        <Image
                          src={conv.guest.image}
                          alt={conv.guest.name || "Guest"}
                          width={40}
                          height={40}
                          className="size-10 rounded-full object-cover border border-zinc-200"
                        />
                      ) : (
                        <div className="size-10 rounded-full bg-amber-200 text-amber-900 flex items-center justify-center font-medium text-base border border-amber-300">
                          {(conv.guest.name || "G")[0].toUpperCase()}
                        </div>
                      )}
                      {hasUnread && (
                        <span className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-medium text-white shadow-xs">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>

                    {/* Details */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span className={`text-sm truncate ${hasUnread ? "font-medium text-[#1F1F1F]" : "font-normal text-[#242424]"}`}>
                          {conv.guest.name || "Guest"}
                        </span>
                        <span className="text-xs text-[#727272] shrink-0">
                          {formatConversationListDate(conv.lastMessageAt, initialRenderedAt)}
                        </span>
                      </div>

                      <p className="truncate text-xs font-medium text-zinc-600">
                        {conv.listing.title}
                      </p>

                      <div className="flex items-center justify-between gap-2">
                        <p className={`truncate text-xs text-[#616161]`}>
                          {getMessagePreview(conv.lastMessage, t, conv.booking?.status)}
                        </p>
                        <span className="shrink-0">
                          {getReservationContextBadge(conv.reservationContext)}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
              {inboxView === "all" && conversations.length < conversationTotal && (
                <div className="p-3 text-center">
                  <button
                    type="button"
                    onClick={() => void loadMoreConversations()}
                    disabled={loadingMoreConversations}
                    className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-600 hover:bg-zinc-50 disabled:opacity-50"
                  >
                    {loadingMoreConversations ? t("messages_loading", "Loading conversation...") : "Load more conversations"}
                  </button>
                </div>
              )}
              </>
            )}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* COLUMN 2: ACTIVE CHAT THREAD                                              */}
        {/* ========================================================================= */}
        <div className={`flex h-[calc(100dvh-84px-env(safe-area-inset-bottom))] min-h-0 min-w-0 flex-col overflow-hidden bg-white md:h-[calc(100dvh-108px)] lg:h-auto lg:border-r lg:border-zinc-200 ${mobileView === "list" ? "hidden lg:flex" : "flex"}`}>
          {selectedConversation ? (
            <>
              {/* Thread Top Bar */}
              <div className="border-b border-zinc-100 p-4 lg:hidden">
                <div className="flex min-w-0 flex-col gap-2">
                  <div className="flex min-w-0 items-start gap-3">
                    <BackButton onClick={() => setMobileView("list")} className="-ml-1 mt-1 shrink-0 lg:hidden" aria-label={t("messages_aria_back" as any, "Back to messages")} />
                    {selectedConversation.guest.image ? (
                      <Image
                        src={selectedConversation.guest.image}
                        alt={selectedConversation.guest.name || "Guest"}
                        width={40}
                        height={40}
                        className="size-10 shrink-0 rounded-full border border-zinc-200 object-cover"
                      />
                    ) : (
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-200 text-sm font-medium text-amber-900">
                        {(selectedConversation.guest.name || "G")[0].toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <h3 className="whitespace-normal break-words text-sm font-medium leading-5 text-[#1F1F1F] sm:text-base">
                        {selectedConversation.guest.name || "Guest"}
                      </h3>
                      <p className="mt-1 min-w-0 break-words text-xs leading-4 text-zinc-500 line-clamp-2">
                        {selectedConversation.listing.title}
                      </p>
                      <div className="mt-1 flex justify-end">
                        <button
                          type="button"
                          onClick={openReservationDetails}
                          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-medium leading-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1f1f1f] active:scale-[0.98] lg:hidden ${selectedConversation.reservationContext.kind === "ACTIVE_RESERVATION"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                            : selectedConversation.reservationContext.kind === "PAST_STAY"
                              ? "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100"
                              : "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                            }`}
                          aria-label={`${getReservationContextLabel(selectedConversation.reservationContext)} details`}
                          aria-expanded={laptopDetailsOpen}
                          aria-controls="mobile-message-details"
                        >
                          <span>{getReservationContextLabel(selectedConversation.reservationContext)}</span>
                          <svg className="size-3" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                            <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Header Action Buttons (Pre-approve, Special offer, Decline) */}
                <div className="mt-3 flex items-center gap-2 lg:hidden overflow-x-auto">
                  {selectedConversation.status !== "CONFIRMED" && selectedConversation.status !== "DECLINED" && (
                    <>
                      <button
                        type="button"
                        onClick={() => setPreApproveModalOpen(true)}
                        className="px-3 py-1.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 transition-colors whitespace-nowrap"
                      >
                        {t("messages_action_pre_approve", "Pre-approve")}
                      </button>
                      <button
                        type="button"
                        onClick={openSpecialOfferModal}
                        className="px-3 py-1.5 rounded-full text-xs font-medium bg-[#FCDF9C] text-[#1F1F1F] hover:bg-[#F7D37D] transition-colors whitespace-nowrap"
                      >
                        {t("messages_action_special_offer", "Special offer")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeclineModalOpen(true)}
                        className="px-3 py-1.5 rounded-full text-xs font-medium text-zinc-600 hover:bg-zinc-100 border border-zinc-200 transition-colors whitespace-nowrap"
                      >
                        {t("messages_action_decline", "Decline")}
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="hidden shrink-0 items-center justify-between border-b border-zinc-100 px-5 py-3 lg:flex xl:hidden">
                <div className="min-w-0">
                  <p className="truncate text-base font-medium text-[#1F1F1F]">{selectedConversation.guest.name || "Guest"}</p>
                  <p className="truncate text-xs font-normal text-[#727272]">{selectedConversation.listing.title}</p>
                </div>
                <button
                  type="button"
                  onClick={openReservationDetails}
                  className="ml-4 shrink-0 rounded-full border border-[#1f1f1f] px-3 py-1.5 text-base bg-[#F3F4F5] font-medium text-[#1F1F1F] transition-colors hover:bg-[#1f1f1f]"
                  aria-expanded={laptopDetailsOpen}
                  aria-controls="laptop-message-details"
                >
                  {getReservationContextBadge(selectedConversation.reservationContext)}
                </button>
              </div>

              {/* Messages Area */}
              <div className="relative flex-1 min-h-0 flex flex-col">
                {loadingMessages && (!messages || messages.length === 0) ? (
                  <HostChatThreadSkeleton />
                ) : messagesLoadError ? (
                  <div className="flex flex-1 flex-col items-center justify-center p-8 text-center my-auto min-h-[300px]">
                    <div className="size-10 rounded-full bg-red-50 text-red-600 flex items-center justify-center mb-3">
                      <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                        <circle cx="12" cy="12" r="10" />
                        <line x1="12" y1="8" x2="12" y2="12" />
                        <line x1="12" y1="16" x2="12.01" y2="16" />
                      </svg>
                    </div>
                    <p className="text-sm font-medium text-zinc-900 mb-1">{messagesLoadError}</p>
                    <p className="text-xs text-zinc-500 mb-4 max-w-xs">{t("messages_error_load_subtext", "There was a problem retrieving the conversation history.")}</p>
                    <button
                      type="button"
                      onClick={() => selectedId && void fetchMessages(selectedId)}
                      className="rounded-full bg-[#1F1F1F] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-800 cursor-pointer"
                    >
                      {t("messages_retry_action", "Retry")}
                    </button>
                  </div>
                ) : (
                  <div
                    ref={messagesContainerRef}
                    onScroll={() => {
                      handleContainerScroll();
                      if (messagesContainerRef.current && messagesContainerRef.current.scrollTop < 80) {
                        void loadOlderMessages();
                      }
                    }}
                    className="flex-1 overflow-y-auto space-y-4 bg-white px-5 py-6 sm:px-8 sm:py-8"
                  >
                    {hasMoreMessages && !loadingMessages && (
                      <div className="flex justify-center pb-2">
                        <button
                          type="button"
                          onClick={() => void loadOlderMessages()}
                          disabled={loadingOlderMessages}
                          className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-600 transition-colors hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
                        >
                          {loadingOlderMessages ? t("messages_loading", "Loading conversation...") : "Load earlier messages"}
                        </button>
                      </div>
                    )}
                    {messages.length === 0 ? (
                      <div className="text-center py-12 text-zinc-400 space-y-2">
                        {selectedConversation.booking ? (
                          <>
                            <p className="text-sm font-medium text-zinc-600">
                              {selectedConversation.booking.status === "PENDING"
                                ? t("messages_badge_booking_request", "Booking request")
                                : t("messages_badge_confirmed_reservation", "Confirmed reservation")}
                            </p>
                            <p className="text-xs">
                              {formatBookingDateRange(selectedConversation.booking.startDate, selectedConversation.booking.endDate)} · {selectedConversation.booking.guests} {selectedConversation.booking.guests === 1 ? "guest" : "guests"}
                            </p>
                            <p className="text-xs">Reservation reference: {selectedConversation.booking.id}</p>
                          </>
                        ) : (
                          <>
                            <p className="text-sm font-medium text-zinc-600">{t("messages_thread_empty_title", "Start the conversation")}</p>
                            <p className="text-xs">{t("messages_thread_empty_desc", "Send a welcome message or answer the guest's questions.")}</p>
                          </>
                        )}
                      </div>
                    ) : (
                      <>
                        {threadHeader && (
                          <div className="pb-4 text-center">
                            <p className="text-sm font-medium text-zinc-900">{threadHeader.dateTitle}</p>
                            <p className="mt-0.5 text-[11px] text-zinc-400">{threadHeader.meta}</p>
                          </div>
                        )}
                        {messages.map((m) => {
                        const isHost = m.isOwn;

                        // Special Offer Card
                        if (m.type === "SPECIAL_OFFER") {
                          const offerId = (m.metadata?.specialOfferId as string) || "";
                          const matchingOffer = selectedConversation.specialOffers?.find((so) => so.id === offerId);
                          const isExpired =
                            matchingOffer?.status === "EXPIRED" ||
                            Boolean(matchingOffer?.expiresAt && new Date(matchingOffer.expiresAt) < new Date());
                          const isDeclined = matchingOffer?.status === "DECLINED";
                          const isAccepted = matchingOffer?.status === "ACCEPTED" || messages.some((msg) => msg.type === "SYSTEM" && msg.metadata?.specialOfferId === offerId);
                          const hasBooking = Boolean(
                            selectedConversation.bookingId &&
                            selectedConversation.booking &&
                            selectedConversation.booking.status !== "CANCELLED"
                          );

                          return (
                            <div key={m.id} className="flex justify-center my-3">
                              <div className="max-w-md w-full rounded-lg border border-amber-300 bg-amber-50/90 p-4 shadow-2xs space-y-3">
                                <div className="flex items-center justify-between flex-wrap">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-medium text-amber-900 uppercase tracking-wider">
                                      {t("messages_so_sent_title", "Special Offer Sent")}
                                    </span>
                                    {hasBooking ? (
                                      <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-800 border border-emerald-300 whitespace-nowrap">
                                        {t("messages_so_status_booked_confirmed", "Booked & Confirmed")}
                                      </span>
                                    ) : isExpired ? (
                                      <span className="inline-flex items-center rounded-full bg-zinc-200 px-2 py-0.5 text-[10px] font-medium text-zinc-600 border border-zinc-300 whitespace-nowrap leading-4">
                                        {t("messages_so_status_expired", "Expired")}
                                      </span>
                                    ) : isDeclined ? (
                                      <span className="inline-flex items-center rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-medium text-rose-700 border border-rose-200 whitespace-nowrap">
                                        {t("messages_so_status_declined", "Declined")}
                                      </span>
                                    ) : isAccepted ? (
                                            <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-medium text-emerald-800 border border-emerald-300 whitespace-nowrap">
                                        {t("messages_so_status_accepted", "Accepted by Guest")}
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-medium text-amber-900 border border-amber-300 whitespace-nowrap">
                                        {t("messages_so_status_awaiting", "Sent (Awaiting Guest)")}
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[11px] text-zinc-500">{formatMessageTime(m.createdAt)}</span>
                                </div>
                                <p className="text-xs sm:text-sm text-zinc-800 font-medium">{m.content}</p>
                                {m.metadata && (
                                  <div className="grid grid-cols-2 gap-2 text-xs bg-white/80 p-2.5 rounded-xl border border-amber-200/60">
                                    <div>
                                      <span className="text-zinc-500 block">{t("messages_so_dates_label", "Dates:")}</span>
                                      <span className="font-medium text-zinc-800">
                                        {String(m.metadata.startDate || "")} - {String(m.metadata.endDate || "")}
                                      </span>
                                    </div>
                                    <div>
                                      <span className="text-zinc-500 block">{t("messages_so_total_label", "Total Offer:")}</span>
                                      <span className="font-medium text-amber-900 text-sm">
                                        {formatPrice(
                                          Number(m.metadata.subtotalPrice) || 0,
                                          String(m.metadata.currency || "SAR"),
                                          2,
                                        )}
                                      </span>
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        }

                        // Pre-approval Notice
                        if (m.type === "PRE_APPROVAL") {
                          return (
                            <div key={m.id} className="flex justify-center my-3">
                              <div className="max-w-md w-full rounded-2xl border border-emerald-200 bg-emerald-50/90 p-3.5 shadow-2xs text-center space-y-1">
                                <span className="text-xs font-medium text-emerald-800 uppercase tracking-wider">
                                  {t("messages_preapproved_notice", "Inquiry Pre-Approved")}
                                </span>
                                <p className="text-xs sm:text-sm text-emerald-950">{m.content}</p>
                                <span className="text-[10px] text-emerald-700 block">{formatMessageTime(m.createdAt)}</span>
                              </div>
                            </div>
                          );
                        }

                        // Decline Notice
                        if (m.type === "DECLINE") {
                          return (
                            <div key={m.id} className="flex justify-center my-3">
                              <div className="max-w-md w-full rounded-2xl border border-zinc-200 bg-zinc-100 p-3.5 shadow-2xs text-center space-y-1">
                                <span className="text-xs font-medium text-zinc-700 uppercase tracking-wider">
                                  {t("messages_declined_notice", "Inquiry Declined")}
                                </span>
                                <p className="text-xs sm:text-sm text-zinc-700">{m.content}</p>
                                <span className="text-[10px] text-zinc-400 block">{formatMessageTime(m.createdAt)}</span>
                              </div>
                            </div>
                          );
                        }

                        // System / Status Message
                        if (m.type === "SYSTEM" || m.type === "BOOKING_STATUS") {
                          return (
                            <div key={m.id} className="flex justify-center my-2">
                              <div className="rounded-full bg-zinc-100 border border-zinc-200 px-4 py-1 text-xs text-zinc-600 font-medium">
                                {m.content} • {formatMessageTime(m.createdAt)}
                              </div>
                            </div>
                          );
                        }

                        // Standard Chat Bubble
                        const hasAttachments = m.attachments && m.attachments.length > 0;
                        return (
                          <div
                            key={m.id}
                            className={`relative flex flex-col ${isHost ? "items-end" : "items-start pl-10"}`}
                          >
                            {!isHost && (
                              <div className="absolute left-0 top-4 flex size-8 items-center justify-center rounded-full bg-zinc-200 text-xs font-medium text-zinc-600">
                                {(selectedConversation.guest.name || "G")[0].toUpperCase()}
                                <span className="absolute -right-0.5 bottom-0 size-2.5 rounded-full border-2 border-white bg-green-500" />
                              </div>
                            )}
                            <div className="order-1 mb-1 flex items-center gap-2 px-1 text-[10px] text-zinc-400">
                              <span>{isHost ? "You" : selectedConversation.guest.name || "Guest"}</span>
                              <span>{formatMessageTime(m.createdAt)}</span>
                              {!isHost && (
                                <button
                                  type="button"
                                  onClick={() => setReportingMessageId(m.id)}
                                  className="text-zinc-400 hover:text-red-600 transition-colors ml-0.5 p-0.5 rounded cursor-pointer"
                                  title={t("messages_report_message", "Report message")}
                                  aria-label={t("messages_report_message", "Report message")}
                                >
                                  <svg className="size-3 inline-block" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l1.664 9.526A2 2 0 006.644 14H17m0 0l1 5H6M17 14l1-7H7.5" />
                                  </svg>
                                </button>
                              )}
                            </div>
                            <div
                              className={`order-2 max-w-[85%] sm:max-w-[72%] rounded-lg px-3 py-2 text-xs sm:text-sm leading-relaxed shadow-none space-y-2 ${isHost
                                ? "bg-[#E9EBFF] text-zinc-800 rounded-tr-none"
                                : "bg-zinc-100 text-zinc-800 rounded-tl-none rounded-bl-sm"
                                }`}
                            >

                              {/* Render Attachments if present */}
                              {hasAttachments && (
                                <div className="space-y-2">
                                  {/* Image attachments */}
                                  {m.attachments!.filter((a) => a.fileType === "IMAGE").length > 0 && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      {m.attachments!
                                        .filter((a) => a.fileType === "IMAGE")
                                        .map((att) => (
                                          <button
                                            key={att.id}
                                            type="button"
                                            onClick={() => setLightboxAttachment(att)}
                                            className="relative group block overflow-hidden rounded-xl bg-black/10 border border-black/5 hover:opacity-95 transition-opacity text-left"
                                            title={t("messages_view_full_image", "Click to view full image")}
                                          >
                                            <img
                                              src={att.fileUrl}
                                              alt={att.fileName}
                                              loading="lazy"
                                              className="w-full h-44 object-cover rounded-xl"
                                            />
                                            <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                              <svg className="size-6 drop-shadow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v6m3-3H7" />
                                              </svg>
                                            </div>
                                          </button>
                                        ))}
                                    </div>
                                  )}

                                  {/* Document attachments */}
                                  {m.attachments!.filter((a) => a.fileType === "DOCUMENT").map((att) => (
                                    <div
                                      key={att.id}
                                      className={`flex items-center justify-between gap-3 p-3 rounded-xl border ${isHost
                                        ? "bg-white/90 border-indigo-200/80 text-zinc-800"
                                        : "bg-zinc-50 border-zinc-200 text-zinc-800"
                                        }`}
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <div className="size-9 rounded-lg bg-red-500/15 text-red-500 flex items-center justify-center shrink-0">
                                          <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                                          </svg>
                                        </div>
                                        <div className="min-w-0">
                                          <p className="text-xs font-medium truncate max-w-[180px] sm:max-w-xs">{att.fileName}</p>
                                          <p className="text-[10px] text-zinc-500">{formatFileSize(att.fileSize)} • {t("messages_pdf_document", "PDF Document")}</p>
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <a
                                          href={att.fileUrl}
                                          target="_blank"
                                          rel="noreferrer"
                                          className={`px-2.5 py-1 text-[11px] font-medium rounded-lg transition-colors ${isHost
                                            ? "bg-indigo-600 hover:bg-indigo-700 text-white"
                                            : "bg-zinc-200 hover:bg-zinc-300 text-zinc-800"
                                            }`}
                                        >
                                          {t("messages_attachment_open", "Open")}
                                        </a>
                                        <a
                                          href={`${att.fileUrl}?download=true`}
                                          download={att.fileName}
                                          className={`p-1.5 rounded-lg transition-colors ${isHost
                                            ? "bg-indigo-100 hover:bg-indigo-200 text-indigo-900"
                                            : "bg-zinc-200 hover:bg-zinc-300 text-zinc-800"
                                            }`}
                                          title={t("messages_download_document", "Download document")}
                                        >
                                          <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                          </svg>
                                        </a>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {m.content && (
                                <p className="whitespace-pre-wrap break-words px-1.5">{m.content}</p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      {messages.length === 1 && (messages[0].type === "BOOKING_STATUS" || messages[0].type === "SYSTEM") && (
                        <div className="mx-auto max-w-md rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 text-center my-4 space-y-1">
                          <p className="text-xs font-medium text-zinc-700">
                            {selectedConversation.booking?.status === "CONFIRMED"
                              ? t("messages_confirmed_prompt", "The reservation is confirmed.")
                              : t("messages_booking_prompt", "Booking request is pending.")}
                          </p>
                          <p className="text-[11px] text-zinc-500">
                            {t("messages_say_hello_prompt", "Send a welcome message or share check-in details with your guest.")}
                          </p>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

                {/* Jump to latest button when user scrolled up */}
                {!isNearBottom && !loadingMessages && messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      isNearBottomRef.current = true;
                      setIsNearBottom(true);
                      scrollToBottom("smooth");
                    }}
                    className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center justify-center rounded-full border border-zinc-200 bg-white p-3 text-xs font-medium text-zinc-800 shadow-md transition-all hover:bg-zinc-50 hover:shadow-lg"
                  >
                    <svg className="size-3.5 text-zinc-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                    </svg>
                  </button>
                )}
              </div>

              {/* Message Composer */}
              <div className="sticky bottom-0 z-20 shrink-0 border-t border-zinc-300 bg-white px-4 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-5 sm:pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-2 lg:static lg:pb-5">
                {/* Staged attachments preview */}
                {stagedAttachments.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {stagedAttachments.map((s) => (
                      <div
                        key={s.id}
                        className="relative shrink-0 flex items-center gap-2 p-1.5 pr-2.5 rounded-xl border border-zinc-200 bg-zinc-50"
                      >
                        {s.fileType === "IMAGE" ? (
                          <div className="relative size-12 rounded-lg overflow-hidden bg-zinc-200">
                            {s.previewUrl && (
                              <img
                                src={s.previewUrl}
                                alt={s.fileName}
                                className="size-full object-cover"
                              />
                            )}
                            {s.status === "UPLOADING" && (
                              <div className="absolute inset-0 bg-black/40 flex items-center justify-center text-white">
                                <svg className="size-4 animate-spin" viewBox="0 0 24 24" fill="none">
                                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                                </svg>
                              </div>
                            )}
                            {s.status === "FAILED" && (
                              <div className="absolute inset-0 bg-red-500/60 flex items-center justify-center text-white text-[10px] font-medium">
                                !
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="size-12 rounded-lg bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                            {s.status === "UPLOADING" ? (
                              <svg className="size-5 animate-spin text-red-500" viewBox="0 0 24 24" fill="none">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                              </svg>
                            ) : (
                              <svg className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                              </svg>
                            )}
                          </div>
                        )}
                        <div className="min-w-0 max-w-[120px]">
                          <p className="text-xs font-medium text-zinc-700 truncate">{s.fileName}</p>
                          <p className="text-[10px] text-zinc-400">
                            {s.status === "UPLOADING"
                              ? t("messages_attachment_uploading", "Uploading...")
                              : s.status === "FAILED"
                                ? t("messages_attachment_failed", "Failed")
                                : formatFileSize(s.fileSize)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveStagedAttachment(s.id)}
                          className="size-5 rounded-full bg-zinc-200 hover:bg-zinc-300 text-zinc-600 flex items-center justify-center text-xs transition-colors shrink-0 ml-1"
                          title={t("messages_remove_attachment", "Remove attachment")}
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleSendMessage} className="relative mx-auto flex w-full max-w-none flex-nowrap items-stretch gap-3 rounded-none border-0 bg-transparent p-0 lg:flex-wrap lg:items-end lg:gap-0 lg:rounded-md lg:border lg:border-[#727272] lg:bg-white lg:p-4">

                  {/* Textarea */}
                  <div className="order-2 mb-0 min-w-0 flex-1 lg:order-none lg:mb-3 lg:w-full lg:flex-none">
                    <textarea
                      rows={1}
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleSendMessage();
                        }
                      }}
                      placeholder={t("messages_type_a_message_ph", "Type a message")}
                      className="h-[88px] w-full resize-none rounded-[8px] border border-[#727272] bg-white px-4 pb-4 pt-4 pr-12 sm:text-base text-sm text-[#1f1f1f] placeholder:text-[#727272] focus:outline-none lg:h-full lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0"
                    />
                  </div>

                  {/* Attachment button */}
                  <div className="order-1 flex w-8 shrink-0 flex-col items-center justify-center gap-y-3 lg:order-none lg:w-auto lg:flex-row lg:gap-x-3 lg:content-between">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex size-8 items-center justify-center rounded-full border border-[#1f1f1f] transition-opacity hover:opacity-70 lg:size-6"
                      title={t("messages_attach_title" as any, "Attach a photo or document")}
                      aria-label={t("messages_attach_title" as any, "Attach a photo or document")}
                    >
                      <Image src="/images/icons/homyz/stroke/Plus.svg" alt="" width={15} height={15} className="size-4 lg:size-3.75" />
                    </button>
                    <span className="flex size-8 items-center justify-center lg:size-6" aria-hidden="true">
                      <Image src="/images/icons/messages.svg" alt="" width={24} height={24} className="size-8 lg:size-6" />
                    </span>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    multiple
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  <button
                    type="submit"
                    disabled={
                      (!inputText.trim() && !stagedAttachments.some((a) => a.status === "UPLOADED")) ||
                      sending ||
                      stagedAttachments.some((a) => a.status === "UPLOADING")
                    }
                    className={`absolute bottom-4 right-2 z-10 flex size-9 items-center justify-center rounded-full bg-[#FCDF9C] text-[#1f1f1f] shadow-sm transition-colors duration-300 hover:bg-[#1F1F1F] hover:text-white disabled:cursor-not-allowed disabled:opacity-40 group lg:static lg:ml-auto lg:size-7 lg:shadow-none ${inputText.trim() || stagedAttachments.length > 0 ? "" : "hidden"}`}
                    aria-label={sending ? t("messages_sending" as any, "Sending message") : t("messages_send" as any, "Send message")}
                    title={sending ? t("messages_sending_ellipsis" as any, "Sending...") : t("messages_send" as any, "Send message")}
                  >
                    {sending ? (
                      <svg className="size-3.5 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                        <circle className="opacity-25" cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" />
                        <path className="opacity-75" fill="currentColor" d="M12 3a9 9 0 0 0 0 18v-4a5 5 0 0 1 0-10V3Z" />
                      </svg>
                    ) : (
                      <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 12h13m-5-5 5 5-5 5" />
                      </svg>
                    )}
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-zinc-400 space-y-3">
              <div className="size-16 rounded-full bg-zinc-100 flex items-center justify-center text-zinc-400">
                <svg className="size-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
              </div>
              <h3 className="text-xl font-medium text-[#1f1f1f]">{t("messages_select_conversation_title", "Select a conversation to view details")}</h3>
              <p className="text-sm text-[#727272] max-w-xs">
                {t("messages_select_conversation_desc", "Choose a guest from the left panel to review inquiries, send special offers, or respond to booking messages.")}
              </p>
            </div>
          )}
        </div>

        {/* ========================================================================= */}
        {/* COLUMN 3: CONTEXT & RESERVATION PANEL                                     */}
        {/* ========================================================================= */}
        <ReservationPanelFrame
          isModal={panelIsModal}
          isClosing={isReservationDetailsClosing}
          onClose={closeReservationDetails}
          className={panelIsModal
            ? isTabletViewport
              ? "fixed inset-0 z-[60] flex min-h-0 items-center justify-center bg-black/35 p-4 sm:p-6"
              : "fixed inset-0 z-[60] flex min-h-0 items-end justify-center bg-black/35"
            : `relative hidden min-h-0 xl:flex xl:w-auto xl:border-l-0 xl:shadow-none ${laptopDetailsOpen ? "lg:fixed lg:bottom-0 lg:right-0 lg:top-[88px] lg:z-50 lg:flex lg:w-[340px] lg:border-l lg:border-zinc-200 lg:shadow-[-12px_0_28px_rgba(0,0,0,0.12)]" : ""}`}
        >
          <aside
            id={panelIsModal ? "mobile-message-details" : "laptop-message-details"}
            ref={rightPanelScrollRef}
            onScroll={updateRightPanelScrollThumb}
            role={panelIsModal ? "dialog" : undefined}
            aria-modal={panelIsModal ? true : undefined}
            aria-labelledby={panelIsModal ? "mobile-message-details-title" : undefined}
            data-state={isReservationDetailsClosing ? "closing" : "open"}
            className={`custom-scrollbar relative flex min-h-0 w-full flex-col gap-3 overflow-y-auto overscroll-contain bg-white ${panelIsModal
              ? isTabletViewport
                ? "h-full max-h-[90dvh] max-w-[760px] rounded-2xl border border-zinc-200 px-6 pb-6 pt-0 shadow-[0_8px_28px_rgba(0,0,0,0.08)] modal-dialog-no-animate messages-reservation-sheet"
                : "h-[88dvh] max-h-[780px] rounded-t-2xl px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-0 shadow-[0_-8px_28px_rgba(0,0,0,0.14)] modal-dialog-no-animate messages-reservation-sheet"
              : "h-full p-4 sm:p-5"} ${panelIsModal && isReservationDetailsClosing ? "messages-reservation-sheet-closing" : ""}`}
          >
            {panelIsModal ? (
              <div className={`sticky top-0 z-10 -mx-4 flex shrink-0 items-center justify-between gap-3 border-b border-zinc-100 bg-white py-3 ${isTabletViewport ? "-mx-6 px-6" : "px-4"}`}>
                <h2 id="mobile-message-details-title" className="text-base font-medium text-[#1F1F1F]">
                  {t("messages_reservation_details", "Reservation details")}
                </h2>
                <button
                  type="button"
                  onClick={closeReservationDetails}
                  aria-label={t("messages_close_reservation_details", "Close reservation details")}
                  className="flex size-9 shrink-0 items-center justify-center rounded-full border border-zinc-200 text-[#1F1F1F] transition-colors hover:bg-zinc-50"
                >
                  <svg className="size-4" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
                </button>
              </div>
            ) : laptopDetailsOpen ? (
              <button
                type="button"
                onClick={closeReservationDetails}
                className="ml-auto hidden shrink-0 rounded-full border border-zinc-300 px-3 py-1.5 text-xs font-medium text-[#1F1F1F] transition-colors hover:bg-zinc-50 lg:flex xl:hidden"
                aria-label={t("messages_close_reservation_details", "Close reservation details")}
              >
                {t("messages_close_details", "Close details")}
              </button>
            ) : null}
            {loadingDetails && !conversationDetailsRef.current.has(selectedId || "") ? (
              <HostRightSidebarSkeleton />
            ) : selectedConversation ? (
              <>
                {/* 1. Header Section */}
                <section className="border-b border-zinc-200 pb-3">
                  <p className="text-[11px] text-zinc-500 font-normal">
                    {headerInfo?.badge || t("messages_panel_inquiry_tag", "Inquiry")}
                  </p>
                  <h2
                    className="guest-name mt-0.5 text-[13px] sm:text-[14px] font-medium leading-snug text-[#727272]"
                  >
                    <span className="text-[#1f1f1f]">{selectedConversation.guest.name || "Guest"}</span>{" "}
                    {t("messages_panel_guest_asked_trip", { name: "" }, "asked about your trip").replace("{name}", "").trim()}
                  </h2>
                  <p className="property-location mt-1 break-words text-[12px] font-medium text-[#1f1f1f]">
                    {selectedConversation.listing.title}
                  </p>
                  <p className="countryname break-words text-[11px] text-zinc-500">
                    {[selectedConversation.listing.city, selectedConversation.listing.country].filter(Boolean).join(", ")}
                  </p>
                  {selectedConversation.status !== "CONFIRMED" && selectedConversation.status !== "DECLINED" && (
                    <div className={isTabletViewport ? "mt-3 grid grid-cols-2 gap-2" : "mt-3 space-y-2"}>
                      <button
                        type="button"
                        onClick={() => setPreApproveModalOpen(true)}
                        className="flex h-8 sm:h-9 w-full items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-[11px] sm:text-[12px] font-medium text-emerald-900 transition-colors hover:bg-emerald-100"
                      >
                        {t("messages_action_pre_approve", "Pre-approve")}
                      </button>
                      <button
                        type="button"
                        onClick={openSpecialOfferModal}
                        className="flex h-8 sm:h-9 w-full items-center justify-center rounded-lg border border-amber-200 bg-[#FCDF9C] px-3 text-[11px] sm:text-[12px] font-medium text-[#1F1F1F] transition-colors hover:bg-[#F7D37D]"
                      >
                        {t("messages_action_special_offer", "Special offer")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeclineModalOpen(true)}
                        className={`${isTabletViewport ? "col-span-2" : ""} flex h-8 sm:h-9 w-full items-center justify-center rounded-lg border border-zinc-300 hover:border-[#1f1f1f] px-3 text-[11px] sm:text-[12px] font-medium text-[#1F1F1F] hover:text-white transition-colors hover:bg-[#1f1f1f]`}
                      >
                        {t("messages_action_decline", "Decline")}
                      </button>
                    </div>
                  )}
                </section>

                {/* 2. Listing Card */}
                <div className="rounded-[10px] border border-zinc-200 bg-white p-3 shadow-xs space-y-2">
                  <h4 className="text-[12px] sm:text-[13px] font-medium text-[#1F1F1F]">{t("messages_panel_listing_header", "Listing")}</h4>
                  <div className="flex gap-2.5 items-center">
                    {selectedConversation.listing.photos[0] ? (
                      <Image
                        src={selectedConversation.listing.photos[0]}
                        alt={selectedConversation.listing.title}
                        width={48}
                        height={48}
                        className="size-12 rounded-lg object-cover shrink-0 border border-zinc-200"
                      />
                    ) : (
                      <div className="size-12 rounded-lg bg-zinc-100 shrink-0 border border-zinc-200" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-[12px] font-medium text-[#1F1F1F] line-clamp-2">
                        {selectedConversation.listing.title}
                      </p>
                      {listingLocation && (
                        <p className="break-words text-[11px] text-zinc-500 line-clamp-2">
                          {listingLocation}
                        </p>
                      )}
                      <p className="text-[11px] font-medium text-zinc-800 mt-0.5">
                        {formatPrice(selectedConversation.listing.price, "SAR", 0)}{" "}
                        <span className="font-normal text-zinc-500 text-[10px]">/ night</span>
                      </p>
                    </div>
                  </div>
                  <Link
                    href={`/listings/${selectedConversation.listing.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block w-full py-1.5 rounded-lg border border-zinc-300 hover:border-[#1f1f1f] text-[#1F1F1F] hover:text-white text-[11px] sm:text-[12px] font-medium hover:bg-[#1f1f1f] transition-colors duration-200 cursor-pointer text-center"
                  >
                    View Listing
                  </Link>
                </div>

                {/* 3. Guest Profile Card */}
                <section className="space-y-2.5 rounded-[10px] border border-zinc-200 bg-white p-3 shadow-xs">
                  <h4 className="text-[12px] sm:text-[13px] font-medium leading-tight text-[#1F1F1F]">
                    <span className="text-zinc-500">About </span>
                    <span className="break-words">{selectedConversation.guest.name || "Guest"}</span>
                  </h4>

                  <div className="space-y-2 text-[11px] sm:text-[12px] text-zinc-600">
                    <div className="flex items-center gap-2.5">
                      <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-zinc-300 text-zinc-700">
                        <Image src="/images/icons/upcoming-trips.svg" alt="" width={12} height={12} className="w-3" />
                      </span>
                      <span className="truncate">
                        {getReservationContextLabel(selectedConversation.reservationContext)}
                      </span>
                    </div>

                    {selectedConversation.guest.createdAt && (
                      <div className="flex items-center gap-2.5">
                        <span className="flex size-6 shrink-0 items-center justify-center text-[#1554D1]" aria-hidden="true">
                          <Image src="/images/icons/homyz-icon.svg" alt="" width={16} height={14} className="w-4" />
                        </span>
                        <span className="truncate">Joined Homyz in {new Date(selectedConversation.guest.createdAt).getUTCFullYear()}</span>
                      </div>
                    )}

                    {selectedConversation.guest.identityVerified && (
                      <div className="flex items-center gap-2">
                        <svg className="size-3.5 text-emerald-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                        </svg>
                        <span className="text-[11px]">{t("messages_identity_confirmed", "Identity confirmed")}</span>
                      </div>
                    )}

                    {selectedConversation.guest.emailVerified && (
                      <div className="flex items-center gap-2">
                        <svg className="size-3.5 text-emerald-600 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
                        </svg>
                        <span className="text-[11px]">{t("messages_email_verified", "Email verified")}</span>
                      </div>
                    )}
                  </div>

                  {selectedConversation.guest.id && (
                    <Link
                      href={`/users/profile/${selectedConversation.guest.id}`}
                      className="inline-flex text-[11px] sm:text-[12px] font-medium text-[#1F1F1F] underline underline-offset-4 transition-colors hover:text-zinc-600"
                    >
                      Show profile
                    </Link>
                  )}
                </section>

                {selectedConversation.reservationContext.booking && !selectedConversation.booking && (
                  <section className="space-y-2 border-t border-zinc-200 pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-[12px] sm:text-[13px] font-medium text-[#1F1F1F]">
                        {t("messages_reservation_context_header", "Reservation context")}
                      </h4>
                      <div className="shrink-0 leading-none">{getReservationContextBadge(selectedConversation.reservationContext)}</div>
                    </div>
                    <div className="rounded-[10px] border border-zinc-200 bg-white px-3 py-2 shadow-xs space-y-0.5">
                      <p className="truncate text-[11px] text-zinc-500">
                        {selectedConversation.listing.title}
                      </p>
                      <p className="text-[12px] font-medium text-[#1F1F1F]">
                        {formatBookingDateRange(
                          selectedConversation.reservationContext.booking.startDate,
                          selectedConversation.reservationContext.booking.endDate,
                        )}
                      </p>
                      <p className="text-[11px] text-zinc-500">
                        {selectedConversation.reservationContext.booking.guests} {selectedConversation.reservationContext.booking.guests === 1 ? "guest" : "guests"}
                      </p>
                    </div>
                    <Link
                      href={`/host/bookings/${selectedConversation.reservationContext.booking.id}`}
                      className="inline-flex text-[11px] sm:text-[12px] font-medium text-[#1F1F1F] underline underline-offset-4 transition-colors hover:text-zinc-600"
                    >
                      {t("messages_view_reservation", "View reservation")}
                    </Link>
                  </section>
                )}

                {/* Booking details */}
                {selectedConversation.booking ? (() => {
                  const b = selectedConversation.booking!;
                  const isConfirmed = b.status === "CONFIRMED";
                  const isPending = b.status === "PENDING";
                  const isCancelled = b.status === "CANCELLED";
                  const cardClass = "rounded-[10px] bg-white px-3 py-2 shadow-xs border border-zinc-200 space-y-0.5";
                  return (
                    <section className="border-t border-zinc-200 pt-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="text-[12px] sm:text-[13px] font-medium text-[#1F1F1F]">{t("messages_booking_details_header", "Booking details")}</h4>
                        <div className="shrink-0 leading-none">{getBookingStatusBadge(b.status)}</div>
                      </div>

                      <div className="space-y-2">
                        <div className={cardClass}>
                          <p className="text-[11px] font-medium text-zinc-500">{t("messages_guests_label", "Guests")}</p>
                          <p className="text-[12px] font-medium text-[#1F1F1F]">
                            {b.guests} {b.guests === 1 ? "guest" : "guests"}
                          </p>
                        </div>

                        {(inquiryDetails?.startDate || b.startDate) && (
                          <div className={cardClass}>
                            <p className="text-[11px] font-medium text-zinc-500">{t("messages_requested_checkin_label", "Requested check-in")}</p>
                            <p className="text-[12px] font-medium text-[#1F1F1F]">
                              {formatBookingDate(b.startDate, { weekday: true })}
                            </p>
                          </div>
                        )}

                        {(inquiryDetails?.endDate || b.endDate) && (
                          <div className={cardClass}>
                            <p className="text-[11px] font-medium text-zinc-500">{t("messages_requested_checkout_label", "Requested check-out")}</p>
                            <p className="text-[12px] font-medium text-[#1F1F1F]">
                              {formatBookingDate(b.endDate, { weekday: true })}
                            </p>
                          </div>
                        )}

                        {b.totalPrice != null && (
                          <div className={cardClass}>
                            <p className="text-[11px] font-medium text-zinc-500">{t("messages_total_price_label", "Total price")}</p>
                            <p className="text-[12px] font-medium text-zinc-900">
                              {formatPrice(b.totalPrice, b.currency || "SAR", 2)}
                            </p>
                          </div>
                        )}

                        {(b.cancellationPolicy || selectedConversation.listing.cancellationPolicy) && (
                          <div className={cardClass}>
                            <p className="text-[11px] font-medium text-zinc-500">{t("messages_cancellation_policy_label", "Cancellation policy")}</p>
                            <p className="text-[12px] font-medium text-zinc-800 capitalize">
                              {(b.cancellationPolicy || selectedConversation.listing.cancellationPolicy || "Flexible")
                                .replaceAll("_", " ")
                                .toLowerCase()}
                            </p>
                          </div>
                        )}

                        <Link
                          href={`/host/calendar?listingId=${selectedConversation.listing.id}`}
                          className="inline-flex items-center gap-1 text-[11px] sm:text-[12px] font-medium text-[#1F1F1F] hover:text-zinc-600 pt-0.5"
                        >
                          <span className="underline underline-offset-2">{t("messages_view_in_calendar", "View in calendar →").replace("→", "").trim()}</span>
                          <span aria-hidden="true">→</span>
                        </Link>

                        {(isConfirmed || isPending || isCancelled) && (
                          <button
                            type="button"
                            onClick={() => setShowReservationDetails(true)}
                            className="mt-2 block text-center w-full py-2.5 rounded-full bg-[#FCDF9C] text-[#1F1F1F] hover:text-white text-[11px] sm:text-[12px] font-medium hover:bg-[#1F1F1F] transition-colors cursor-pointer duration-200 shadow-2xs"
                          >
                            View Reservation Details
                          </button>
                        )}
                      </div>
                    </section>
                  );
                })() : (
                  <section className="border-t border-zinc-200 pt-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-[12px] sm:text-[13px] font-medium text-[#1F1F1F]">{t("messages_booking_details_header", "Booking details")}</h4>
                      <div className="shrink-0 leading-none">{getReservationContextBadge(selectedConversation.reservationContext)}</div>
                    </div>

                    <div className="space-y-1.5 text-[11px] text-zinc-500">
                      <p>{t("messages_prebooking_inquiry_note")}</p>
                    </div>

                    {inquiryDetails?.hasDetails ? (
                      <div className="space-y-2">
                        {inquiryDetails.guests != null && (
                          <div className="rounded-[10px] bg-white px-3 py-2 shadow-xs border border-zinc-200 space-y-0.5">
                            <p className="text-[11px] font-medium text-zinc-500">{t("messages_guests_label", "Guests")}</p>
                            <p className="text-[12px] font-medium text-[#1F1F1F]">
                              {inquiryDetails.guests} {inquiryDetails.guests === 1 ? "guest" : "guests"}
                            </p>
                          </div>
                        )}

                        {inquiryDetails.startDate && (
                          <div className="rounded-[10px] bg-white px-3 py-2 shadow-xs border border-zinc-200 space-y-0.5">
                            <p className="text-[11px] font-medium text-zinc-500">{t("messages_requested_checkin_label", "Requested check-in")}</p>
                            <p className="text-[12px] font-medium text-[#1F1F1F]">
                              {formatBookingDate(inquiryDetails.startDate, { weekday: true })}
                            </p>
                          </div>
                        )}

                        {inquiryDetails.endDate && (
                          <div className="rounded-[10px] bg-white px-3 py-2 shadow-xs border border-zinc-200 space-y-0.5">
                            <p className="text-[11px] font-medium text-zinc-500">{t("messages_requested_checkout_label", "Requested check-out")}</p>
                            <p className="text-[12px] font-medium text-[#1F1F1F]">
                              {formatBookingDate(inquiryDetails.endDate, { weekday: true })}
                            </p>
                          </div>
                        )}

                        {inquiryDetails.createdAt && (
                          <div className="rounded-[10px] bg-white px-3 py-2 shadow-xs border border-zinc-200 space-y-0.5">
                            <p className="text-[11px] font-medium text-zinc-500">{t("messages_inquiry_sent_label", "Inquiry sent")}</p>
                            <p className="text-[12px] font-medium text-[#1F1F1F]">
                              {formatBookingDate(inquiryDetails.createdAt, { weekday: true })}
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-[10px] bg-zinc-50 p-3 text-[11px] text-zinc-600 border border-zinc-200">
                        {t("messages_prebooking_inquiry_note")}
                      </div>
                    )}

                    {selectedConversation.status !== "DECLINED" && (
                      <div className="pt-1.5 space-y-2">
                        <button
                          type="button"
                          onClick={() => setPreApproveModalOpen(true)}
                          className="w-full py-2 rounded-lg border border-zinc-300 hover:border-[#1f1f1f] text-[#1F1F1F] hover:text-white text-[11px] sm:text-[12px] font-medium hover:bg-[#1f1f1f] transition-colors duration-200 cursor-pointer"
                        >
                          {t("messages_action_pre_approve")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSpecialOfferModalOpen(true)}
                          className="w-full py-2 rounded-lg border border-zinc-300 hover:border-[#1f1f1f] text-[#1F1F1F] hover:text-white text-[11px] sm:text-[12px] font-medium hover:bg-[#1f1f1f] transition-colors duration-200 cursor-pointer"
                        >
                          {t("messages_action_special_offer")}
                        </button>
                      </div>
                    )}
                  </section>
                )}

                {/* 5. Active Special Offer Section (if present and stay not confirmed) */}
                {selectedConversation.activeSpecialOffer &&
                  (!selectedConversation.booking ||
                    selectedConversation.booking.status !== "CONFIRMED") && (
                    <section className="border-t border-zinc-200 pt-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="text-[12px] sm:text-[13px] font-medium text-[#1F1F1F]">{t("messages_active_special_offer_header")}</h4>
                        <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800 border border-amber-200 capitalize">
                          {selectedConversation.activeSpecialOffer.status.toLowerCase()}
                        </span>
                      </div>
                      <div className="rounded-[10px] bg-white px-3 py-2 shadow-xs border border-zinc-200 space-y-1">
                        <p className="text-[11px] text-zinc-500 font-medium">{t("messages_quick_field_dates")}</p>
                        <p className="text-[12px] font-medium text-zinc-800">
                          {formatBookingDateRange(
                            selectedConversation.activeSpecialOffer.startDate,
                            selectedConversation.activeSpecialOffer.endDate,
                          )}
                        </p>
                        <p className="text-[11px] text-zinc-500">
                          {selectedConversation.activeSpecialOffer.guests}{" "}
                          {selectedConversation.activeSpecialOffer.guests === 1
                            ? "guest"
                            : "guests"}
                        </p>
                        <div className="mt-2 pt-1.5 border-t border-zinc-100 flex justify-between items-center text-[12px]">
                          <span className="text-zinc-500 font-medium">{t("messages_offer_total_label")}</span>
                          <span className="font-medium text-zinc-900">
                            {formatPrice(
                              selectedConversation.activeSpecialOffer.subtotalPrice || 0,
                              selectedConversation.activeSpecialOffer.currency || "SAR",
                              2,
                            )}
                          </span>
                        </div>
                      </div>
                    </section>
                  )}
              </>
            ) : (
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-6 text-center text-sm text-[#727272]">
                <p className="font-medium text-[#1F1F1F] mb-1">
                  {t("messages_select_convo_details")}
                </p>
                <p className="text-xs text-zinc-500">
                  Choose a guest from the left panel to review inquiries, send special offers, or respond to booking messages.
                </p>
              </div>
            )}
          </aside>
          {rightPanelScrollThumb.visible && (
            <div ref={rightPanelScrollTrackRef} className="absolute inset-y-0 right-0 hidden w-[22px] rounded-[30px] bg-[#F3F4F5] lg:block">
              <button type="button" aria-label="Scroll message details up" onClick={() => scrollRightPanelByPage("up")} className="absolute left-0 top-1 z-10 flex h-[28px] w-[24px] items-center justify-center rounded-full bg-[#DDDDDE] text-[#727272] shadow-[0px_2px_4px_rgba(0,0,0,0.25)] transition hover:bg-white/70 hover:text-[#1f1f1f]">
                <svg aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="m6 15 6-6 6 6" /></svg>
              </button>
              <div onPointerDown={onRightPanelThumbPointerDown} className={`absolute left-0 top-0 w-[22px] touch-none select-none rounded-[30px] border border-white bg-[#DDDDDE] shadow-[0_2px_4px_rgba(0,0,0,0.25)] will-change-transform ${isRightPanelScrollbarDragging ? "cursor-grabbing" : "cursor-grab"}`} style={{ height: `${rightPanelScrollThumb.height}px`, transform: `translate3d(0, ${rightPanelScrollThumb.top}px, 0)` }} />
              <button type="button" aria-label="Scroll message details down" onClick={() => scrollRightPanelByPage("down")} className="absolute bottom-1 left-0 z-10 flex h-[28px] w-[24px] items-center justify-center rounded-full bg-[#DDDDDE] text-[#727272] shadow-[0px_2px_4px_rgba(0,0,0,0.25)] transition hover:bg-white/70 hover:text-[#1f1f1f]">
                <svg aria-hidden="true" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" /></svg>
              </button>
            </div>
          )}
        </ReservationPanelFrame>
      </div>

      {/* Reservation Details Modal */}
      {showReservationDetails && selectedReservation && selectedListingDTO && (
        <ReservationDetails
          booking={selectedReservation}
          listing={selectedListingDTO}
          onClose={() => setShowReservationDetails(false)}
        />
      )}

      {/* ========================================================================= */}
      {/* MODAL: MESSAGING SETTINGS                                                 */}
      {/* ========================================================================= */}
      {messagingSettingsOpen && (
        <ModalOverlay
          role="dialog"
          aria-modal="true"
          aria-labelledby="messaging-settings-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setMessagingSettingsOpen(false);
          }}
        >
          <section className="messages-settings-sheet max-h-[calc(100svh-24px)] w-full max-w-[720px] overflow-y-auto rounded-t-[32px] bg-white px-6 py-5 shadow-[0_12px_32px_rgba(0,0,0,0.18)] sm:max-h-[calc(100svh-32px)] sm:rounded-[30px] sm:px-8 sm:py-5" onMouseDown={(event) => event.stopPropagation()}>
            <header className="relative flex min-h-8 items-center justify-center">
              <h2 id="messaging-settings-title" className="text-xl font-medium text-[#1f1f1f]">{t("messages_settings_title" as any, "Messaging settings")}</h2>
              <button
                type="button"
                onClick={() => setMessagingSettingsOpen(false)}
                aria-label={t("messages_settings_close_aria" as any, "Close messaging settings")}
                className="absolute right-0 flex size-8 items-center justify-center rounded-full text-[#222] transition-colors hover:bg-zinc-100"
              >
                <Image src="/images/icons/homyz/stroke/X.svg" alt="" width={20} height={20} className="size-5" />
              </button>
            </header>

            <div className="mt-3 space-y-0 sm:mt-5 sm:space-y-2">
              {[
                { label: t("messages_settings_manage_quick_replies" as any, "Manage quick replies"), icon: "/images/icons/messages.svg" },
                { label: t("messages_settings_suggested_replies" as any, "Suggested replies"), icon: "/images/icons/homyz/stroke/Sparkles.svg" },
                { label: t("messages_settings_archived" as any, "Archived"), icon: "/images/icons/homyz/stroke/Archive.svg" },
                { label: t("messages_settings_give_feedback" as any, "Give feedback"), icon: "/images/icons/homyz/stroke/Paper airplane.svg" },
              ].map((item) => (
                <div key={item.label} className="flex h-14 items-center gap-4 rounded-xl px-0 text-base text-[#222] transition-colors hover:bg-[#F7F7F7] sm:h-[70px] sm:px-6">
                  <Image src={item.icon} alt="" width={24} height={24} className={`size-6 object-contain ${item.label === t("messages_settings_give_feedback" as any, "Give feedback") ? "rotate-45" : ""}`} />
                  <span>{item.label}</span>
                </div>
              ))}
            </div>
          </section>
        </ModalOverlay>
      )}

      {/* ========================================================================= */}
      {/* MODAL: SPECIAL OFFER                                                      */}
      {/* ========================================================================= */}
      {specialOfferModalOpen && (
        <ModalOverlay className="fixed inset-0 z-9999 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-100">
              <h3 className="text-lg font-medium text-[#1F1F1F]">{t("messages_so_modal_title", "Send a Special Offer")}</h3>
              <button
                type="button"
                onClick={() => setSpecialOfferModalOpen(false)}
                className="size-8 rounded-full flex items-center justify-center text-zinc-400 hover:text-zinc-600 hover:bg-zinc-100"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSendSpecialOffer} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">{t("messages_checkin_label", "Check-in")}</label>
                  <input
                    type="date"
                    required
                    value={offerStartDate}
                    onChange={(e) => setOfferStartDate(e.target.value)}
                    className="w-full h-10 px-3 text-xs sm:text-sm rounded-xl border border-zinc-300 focus:outline-none focus:border-zinc-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">{t("messages_checkout_label", "Check-out")}</label>
                  <input
                    type="date"
                    required
                    value={offerEndDate}
                    onChange={(e) => setOfferEndDate(e.target.value)}
                    className="w-full h-10 px-3 text-xs sm:text-sm rounded-xl border border-zinc-300 focus:outline-none focus:border-zinc-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">{t("messages_guests_label", "Guests")}</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    required
                    value={offerGuests}
                    onChange={(e) => setOfferGuests(parseInt(e.target.value, 10) || 1)}
                    className="w-full h-10 px-3 text-xs sm:text-sm rounded-xl border border-zinc-300 focus:outline-none focus:border-zinc-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    {t("messages_so_modal_subtotal_label", { currency: selectedConversation?.booking?.currency || "SAR" }, `Special Subtotal (${selectedConversation?.booking?.currency || "SAR"})`)}
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="any"
                    required
                    placeholder={t("messages_so_modal_subtotal_ph", "e.g. 500")}
                    value={offerSubtotal}
                    onChange={(e) => setOfferSubtotal(e.target.value)}
                    className="w-full h-10 px-3 text-xs sm:text-sm rounded-xl border border-zinc-300 focus:outline-none focus:border-zinc-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  {t("messages_so_modal_note_label", "Optional note to guest")}
                </label>
                <textarea
                  rows={2}
                  value={offerNote}
                  onChange={(e) => setOfferNote(e.target.value)}
                  placeholder={t("messages_so_modal_note_ph", "e.g. I gave you a 10% discount for the week!")}
                  className="w-full p-2.5 text-xs sm:text-sm rounded-xl border border-zinc-300 focus:outline-none focus:border-zinc-500"
                />
              </div>

              <p className="text-[11px] text-zinc-500">
                {t("messages_so_modal_notice", "Special offers expire automatically after 24 hours. The guest can accept and book directly.")}
              </p>

              <div className="flex justify-end gap-3 pt-3 border-t border-zinc-100">
                <button
                  type="button"
                  onClick={() => setSpecialOfferModalOpen(false)}
                  className="px-5 py-2.5 rounded-full text-xs font-medium text-zinc-600 hover:bg-zinc-100"
                >
                  {t("profile_mgmt_cancel", "Cancel")}
                </button>
                <button
                  type="submit"
                  disabled={modalSubmitting}
                  className="px-6 py-2.5 rounded-full bg-[#1F1F1F] text-white text-xs font-medium hover:bg-black disabled:opacity-50"
                >
                  {modalSubmitting ? t("messages_uploading", "Sending...") : t("messages_so_modal_submit", "Send Special Offer")}
                </button>
              </div>
            </form>
          </div>
        </ModalOverlay>
      )}

      {/* ========================================================================= */}
      {/* MODAL: PRE-APPROVE                                                        */}
      {/* ========================================================================= */}
      {preApproveModalOpen && (
        <ModalOverlay className="fixed inset-0 z-9999 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-medium text-[#1F1F1F]">{t("messages_preapprove_modal_title", "Pre-approve Guest Inquiry")}</h3>
            <p className="text-xs text-zinc-600 leading-relaxed">
              {t("messages_preapprove_modal_desc", { name: selectedConversation?.guest.name || "the guest" }, `Pre-approving lets ${selectedConversation?.guest.name || "the guest"} book immediately without needing additional approval. The guest will receive a notification and has 24 hours to complete their reservation.`)}
            </p>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                {t("messages_preapprove_custom_msg_label", "Custom message (optional)")}
              </label>
              <textarea
                rows={3}
                value={preApproveNote}
                onChange={(e) => setPreApproveNote(e.target.value)}
                placeholder={t("messages_preapprove_custom_msg_ph", "Looking forward to hosting you! You can now book anytime.")}
                className="w-full p-2.5 text-xs sm:text-sm rounded-xl border border-zinc-300 focus:outline-none focus:border-zinc-500"
              />
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPreApproveModalOpen(false)}
                className="px-5 py-2.5 rounded-full text-xs font-medium text-zinc-600 hover:bg-zinc-100"
              >
                {t("profile_mgmt_cancel", "Cancel")}
              </button>
              <button
                type="button"
                disabled={modalSubmitting}
                onClick={handlePreApprove}
                className="px-6 py-2.5 rounded-full bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-50"
              >
                {modalSubmitting ? t("messages_uploading", "Pre-approving...") : t("messages_preapprove_modal_confirm", "Confirm Pre-approval")}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* ========================================================================= */}
      {/* MODAL: DECLINE                                                            */}
      {/* ========================================================================= */}
      {declineModalOpen && (
        <ModalOverlay className="fixed inset-0 z-9999 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-medium text-[#1F1F1F]">{t("messages_decline_modal_title", "Decline Inquiry")}</h3>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">{t("messages_decline_reason_label", "Reason")}</label>
              <select
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                className="w-full h-10 px-3 text-xs sm:text-sm rounded-xl border border-zinc-300 focus:outline-none"
              >
                <option value="Dates not available">{t("messages_decline_reason_dates_unavailable", "Dates not available")}</option>
                <option value="Listing not suitable">{t("messages_decline_reason_not_suitable", "Listing not suitable for party")}</option>
                <option value="Maintenance / cleaning">{t("messages_decline_reason_maintenance", "Maintenance or repairs scheduled")}</option>
                <option value="Other">{t("messages_decline_reason_other", "Other")}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                {t("messages_decline_note_label", "Note to guest (optional)")}
              </label>
              <textarea
                rows={2}
                value={declineNote}
                onChange={(e) => setDeclineNote(e.target.value)}
                placeholder={t("messages_decline_note_ph", "Sorry, we won't be able to host you on these dates.")}
                className="w-full p-2.5 text-xs sm:text-sm rounded-xl border border-zinc-300 focus:outline-none focus:border-zinc-500"
              />
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeclineModalOpen(false)}
                className="px-5 py-2.5 rounded-full text-xs font-medium text-zinc-600 hover:bg-zinc-100"
              >
                {t("profile_mgmt_cancel", "Cancel")}
              </button>
              <button
                type="button"
                disabled={modalSubmitting}
                onClick={handleDecline}
                className="px-6 py-2.5 rounded-full bg-rose-600 text-white text-xs font-medium hover:bg-rose-700 disabled:opacity-50"
              >
                {modalSubmitting ? t("messages_uploading", "Declining...") : t("messages_decline_modal_confirm", "Decline Inquiry")}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* Image Lightbox Modal */}
      {lightboxAttachment && (
        <ModalOverlay className="fixed inset-0 z-9999 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs">
          <div className="relative max-w-4xl w-full flex flex-col items-center">
            <div className="flex items-center justify-between w-full pb-3 text-white">
              <span className="text-sm font-medium truncate max-w-md">{lightboxAttachment.fileName}</span>
              <div className="flex items-center gap-2">
                <a
                  href={`${lightboxAttachment.fileUrl}?download=true`}
                  download={lightboxAttachment.fileName}
                  className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-white/20 hover:bg-white/30 text-white transition-colors flex items-center gap-1.5"
                >
                  <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  Download
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxAttachment(null)}
                  className="size-8 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition-colors font-medium"
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="relative flex items-center justify-center overflow-auto max-h-[80vh] w-full">
              <img
                src={lightboxAttachment.fileUrl}
                alt={lightboxAttachment.fileName}
                className="max-h-[80vh] max-w-full rounded-xl object-contain shadow-2xl"
              />
            </div>
          </div>
        </ModalOverlay>
      )}

      {reportingMessageId && (
        <ReportContentModal
          isOpen={true}
          onClose={() => setReportingMessageId(null)}
          targetType="MESSAGE"
          targetId={reportingMessageId}
          targetTitle={selectedConversation?.guest?.name ? `Message from ${selectedConversation.guest.name}` : "Message"}
          relatedBookingId={selectedConversation?.bookingId || selectedConversation?.booking?.id || undefined}
        />
      )}
    </div>
  );
}
