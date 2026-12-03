"use client";

import React, { useCallback, useId, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useLanguage, type TranslationKey } from "@/lib/i18n/language-context";
import {
  PHOTO_TOUR_CATEGORIES,
  PHOTO_TOUR_CATEGORY_GROUPS,
  type PhotoRoomAssignment,
  type PhotoRoomType,
  resolvePhotoRoomType,
} from "@/lib/listing/photo-room-assignments";
import { RoomIllustration } from "./RoomIllustrations";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import {
  RoomAmenitiesPanel,
  RoomPrivacyPanel,
  RoomAccessibilityPanel,
  RoomSleepingPanel,
} from "./RoomDetailsPanels";

// Documented room categories: "Living Room", "Bedroom", "Bathroom", "Kitchen", "Dining Area", "Workspace", "Exterior", "Patio or Balcony", "Pool or Hot Tub", "Unassigned Photos"

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);

export interface RoomItem {
  id: string;
  name: string;
  type: string;
  beds?: Array<{ type: string; count: number }>;
  amenities?: string[];
  hasPrivateBathroom?: boolean;
  privacy?: {
    hasPrivateBathroom?: boolean;
    hasDoorLock?: boolean;
    isPrivate?: boolean;
    [key: string]: any;
  };
  accessibilityFeatures?: string[];
  accessibilityDetails?: Array<{
    featureId: string;
    photos: string[];
  }>;
}

export interface PhotoTourManagerProps {
  listingId: string;
  photos: string[];
  photoRoomAssignments: PhotoRoomAssignment[];
  onChange: (photos: string[]) => void;
  onChangeRoomAssignments: (assignments: PhotoRoomAssignment[]) => void;
  rooms?: RoomItem[];
  onChangeRooms?: (rooms: RoomItem[]) => void;
  onSave: (overrides?: Record<string, any>) => void;
  isSaving: boolean;
  isLoading?: boolean;
  onBack?: () => void;
  setActiveSection?: (section: any) => void;
  presentation?: "host" | "admin";
}

// Available room categories for adding a room/space
const CATEGORY_ITEMS: Array<{ id: PhotoRoomType; label: string; group: string }> = [
  { id: "LIVING_ROOM", label: "Living Room", group: "main_rooms" },
  { id: "DINING_AREA", label: "Dining Area", group: "main_rooms" },
  { id: "BEDROOM", label: "Bedroom", group: "main_rooms" },
  { id: "BATHROOM", label: "Full Bathroom", group: "main_rooms" },
  { id: "HALF_BATHROOM", label: "Half Bathroom", group: "main_rooms" },
  { id: "KITCHEN", label: "Kitchen", group: "main_rooms" },
  { id: "WORKSPACE", label: "Workspace", group: "work_entertainment" },
  { id: "ART_STUDIO", label: "Art Studio", group: "work_entertainment" },
  { id: "GAME_ROOM", label: "Game Room", group: "work_entertainment" },
  { id: "GYM", label: "Gym", group: "amenities_special_areas" },
  { id: "SWIMMING_POOL", label: "Swimming Pool", group: "amenities_special_areas" },
  { id: "HOT_TUB", label: "Hot Tub", group: "amenities_special_areas" },
  { id: "BALCONY", label: "Balcony", group: "outdoor_areas" },
  { id: "PATIO", label: "Patio", group: "outdoor_areas" },
  { id: "GARDEN", label: "Garden", group: "outdoor_areas" },
  { id: "BACKYARD", label: "Backyard", group: "outdoor_areas" },
  { id: "LAUNDRY_ROOM", label: "Laundry Room", group: "indoor_areas" },
  { id: "GARAGE", label: "Garage", group: "parking_access" },
  { id: "PARKING_AREA", label: "Parking Area", group: "parking_access" },
  { id: "PROPERTY_EXTERIOR", label: "Exterior", group: "views_surroundings" },
  { id: "OTHER_SPACE", label: "Other Space", group: "other" },
];

const ROOM_CATEGORY_KEY_MAP: Record<string, TranslationKey> = {
  LIVING_ROOM: "host_room_cat_LIVING_ROOM",
  DINING_AREA: "host_room_cat_DINING_AREA",
  BEDROOM: "host_room_cat_BEDROOM",
  BATHROOM: "photo_tour_cat_full_bathroom",
  HALF_BATHROOM: "photo_tour_cat_half_bathroom",
  KITCHEN: "host_room_cat_KITCHEN",
  WORKSPACE: "photo_tour_cat_workspace",
  ART_STUDIO: "photo_tour_cat_art_studio",
  GAME_ROOM: "host_room_cat_GAME_ROOM",
  GYM: "host_room_cat_GYM",
  SWIMMING_POOL: "host_room_cat_SWIMMING_POOL",
  HOT_TUB: "photo_tour_cat_hot_tub",
  BALCONY: "host_room_cat_BALCONY",
  PATIO: "host_room_cat_PATIO",
  GARDEN: "host_room_cat_GARDEN",
  BACKYARD: "host_room_cat_BACKYARD",
  LAUNDRY_ROOM: "host_room_cat_LAUNDRY_ROOM",
  GARAGE: "host_room_cat_GARAGE",
  PARKING_AREA: "host_room_cat_PARKING_AREA",
  PROPERTY_EXTERIOR: "host_room_cat_EXTERIOR",
  OTHER_SPACE: "host_room_cat_OTHER_SPACE",
  UNASSIGNED_PHOTOS: "photo_tour_additional_photos",
};

const BED_LABEL_KEY_MAP: Record<string, TranslationKey> = {
  KING: "host_bed_king",
  QUEEN: "host_bed_queen",
  DOUBLE: "host_bed_double",
  SINGLE: "host_bed_single",
  TWIN: "host_bed_twin",
  SOFA_BED: "host_bed_sofa_bed",
  BUNK_BED: "host_bed_bunk_bed",
  CRIB: "host_bed_crib",
  FLOOR_MATTRESS: "host_bed_floor_mattress",
};

/**
 * Coordinated discriminated modal state.
 * Only ONE modal can be active at any given moment.
 * Eliminates modal stacking bugs completely.
 */
export type ActiveModalState =
  | { type: "none" }
  | {
      type: "photo-detail";
      photoUrl: string;
      photoIndex: number;
    }
  | {
      type: "move-photos";
      photoUrls: string[];
      sourceRoomId?: string | null;
      sourceRoomName?: string | null;
      returnToPhotoIndex?: number | null;
    }
  | {
      type: "add-room";
    }
  | {
      type: "add-photos-options";
      roomId?: string | null;
    }
  | {
      type: "choose-from-additional";
      targetRoomId: string;
      targetRoomName: string;
    }
  | {
      type: "confirm-delete-room";
      roomId: string;
      roomName: string;
    }
  | {
      type: "confirm-delete-photos";
      photoUrls: string[];
      returnToPhotoIndex?: number | null;
    };

export function PhotoTourManager({
  listingId,
  photos = [],
  photoRoomAssignments = [],
  onChange,
  onChangeRoomAssignments,
  rooms = [],
  onChangeRooms,
  onSave,
  isSaving,
  isLoading,
  onBack,
  setActiveSection,
  presentation = "host",
}: PhotoTourManagerProps) {
  const { t } = useLanguage();
  const fileInputId = useId();

  const getCategoryLabel = useCallback(
    (typeId?: string | null, fallbackLabel?: string) => {
      const normalized = (typeId || "").toUpperCase();
      const cat = CATEGORY_ITEMS.find((c) => c.id === normalized);
      const fallback = fallbackLabel || cat?.label || typeId || t("host_room_label", "Room");
      const key = ROOM_CATEGORY_KEY_MAP[normalized];
      return key ? t(key, fallback) : fallback;
    },
    [t]
  );

  const getRoomDisplayName = useCallback(
    (room: { id?: string; name?: string; type?: string }) => {
      if (room.id === "UNASSIGNED" || room.type === "UNASSIGNED_PHOTOS") {
        return t("photo_tour_additional_photos", "Additional photos");
      }
      const rawName = (room.name || "").trim();
      const normalizedType = (room.type || "").toUpperCase();
      const cat = CATEGORY_ITEMS.find((c) => c.id === normalizedType);
      if (cat && rawName === cat.label) {
        return getCategoryLabel(normalizedType, cat.label);
      }
      if (cat && rawName.startsWith(`${cat.label} `)) {
        const suffix = rawName.slice(cat.label.length);
        return `${getCategoryLabel(normalizedType, cat.label)}${suffix}`;
      }
      return rawName || getCategoryLabel(normalizedType);
    },
    [getCategoryLabel, t]
  );

  const formatPhotoCount = useCallback(
    (count: number) =>
      count === 1
        ? t("photo_tour_photo_count_single", { count }, "{count} photo")
        : t("photo_tour_photo_count_plural", { count }, "{count} photos"),
    [t]
  );

  const formatRoomBeds = useCallback(
    (beds?: Array<{ type: string; count: number }>) => {
      if (!beds || beds.length === 0) return "";
      return beds
        .map((b) => {
          const upper = b.type.toUpperCase();
          const key = BED_LABEL_KEY_MAP[upper];
          const fallback = `${b.type.toLowerCase().replace(/_/g, " ")} bed`;
          const bedLabel = key ? t(key, fallback) : fallback;
          return `${b.count} ${bedLabel}`;
        })
        .join(", ");
    },
    [t]
  );

  // Navigation view: "overview" | "room-detail" | "all-photos"
  const [viewMode, setViewMode] = useState<"overview" | "room-detail" | "all-photos">("overview");
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);

  // Single discriminated modal controller
  const [activeModal, setActiveModal] = useState<ActiveModalState>({ type: "none" });

  // Room Detail side editor: null | "sleeping" | "privacy" | "amenities" | "accessibility"
  const [activeDetailTab, setActiveDetailTab] = useState<"sleeping" | "privacy" | "amenities" | "accessibility" | null>(null);

  // Draft state for room detail editor
  const [draftAmenities, setDraftAmenities] = useState<Set<string>>(new Set());
  const [draftPrivateBathroom, setDraftPrivateBathroom] = useState(false);
  const [draftDoorLock, setDraftDoorLock] = useState(false);
  const [draftAccessibility, setDraftAccessibility] = useState<Set<string>>(new Set());
  const [draftAccessibilityDetails, setDraftAccessibilityDetails] = useState<Array<{ featureId: string; photos: string[] }>>([]);
  const [draftBeds, setDraftBeds] = useState<Array<{ type: string; count: number }>>([]);

  // In-progress photo description
  const [editDescription, setEditDescription] = useState<string>("");

  // Manage selection mode (in page gallery)
  const [isManageMode, setIsManageMode] = useState(false);
  const [selectedPhotoUrls, setSelectedPhotoUrls] = useState<Set<string>>(new Set());

  // Modal sub-states
  const [addRoomSearch, setAddRoomSearch] = useState("");
  const [selectedCategoryToAdd, setSelectedCategoryToAdd] = useState<PhotoRoomType | null>(null);

  const [selectedAdditionalUrls, setSelectedAdditionalUrls] = useState<Set<string>>(new Set());

  const [moveTargetRoomId, setMoveTargetRoomId] = useState<string | null>(null);
  const [moveTargetCategory, setMoveTargetCategory] = useState<PhotoRoomType | null>(null);

  // Upload progress state
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  const uploadInputRef = useRef<HTMLInputElement>(null);
  const uploadForRoomTarget = useRef<string | null>(null);

  // Show a temporary feedback toast
  const showToast = useCallback((msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => {
      setSuccessToast((current) => (current === msg ? null : current));
    }, 3500);
  }, []);

  // Map of URL -> assignment
  const assignmentByUrl = useMemo(() => {
    const map = new Map<string, PhotoRoomAssignment>();
    for (const a of photoRoomAssignments) {
      if (a.url) map.set(a.url, a);
    }
    return map;
  }, [photoRoomAssignments]);

  // Derive consolidated rooms list
  const consolidatedRooms = useMemo(() => {
    const list: RoomItem[] = [];
    const seenIds = new Set<string>();

    if (Array.isArray(rooms) && rooms.length > 0) {
      for (const r of rooms) {
        if (r && r.id && !seenIds.has(r.id)) {
          seenIds.add(r.id);
          list.push({
            ...r,
            id: r.id,
            name: r.name || "Room",
            type: r.type || "OTHER",
            beds: Array.isArray(r.beds) ? r.beds : [],
            amenities: Array.isArray(r.amenities) ? r.amenities : [],
            hasPrivateBathroom: r.hasPrivateBathroom,
            privacy: r.privacy,
            accessibilityFeatures: Array.isArray(r.accessibilityFeatures) ? r.accessibilityFeatures : [],
            accessibilityDetails: Array.isArray(r.accessibilityDetails) ? r.accessibilityDetails : [],
          });
        }
      }
    }

    for (const a of photoRoomAssignments) {
      const id = a.roomInstanceId || a.roomType;
      if (id && !seenIds.has(id)) {
        seenIds.add(id);
        const cat = CATEGORY_ITEMS.find((c) => c.id === a.roomType);
        list.push({
          id,
          name: a.roomLabel || (cat ? cat.label : a.roomType || "Room"),
          type: a.roomType || "OTHER",
          amenities: [],
          accessibilityFeatures: [],
          accessibilityDetails: [],
        });
      }
    }

    if (list.length === 0) {
      list.push(
        { id: "room_living", name: "Living Room", type: "LIVING_ROOM", amenities: [], accessibilityFeatures: [] },
        { id: "room_bed_1", name: "Bedroom", type: "BEDROOM", beds: [{ type: "QUEEN", count: 1 }], amenities: [], accessibilityFeatures: [] },
        { id: "room_bath_1", name: "Full Bathroom", type: "BATHROOM", amenities: [], accessibilityFeatures: [] },
        { id: "room_kitchen", name: "Kitchen", type: "KITCHEN", amenities: [], accessibilityFeatures: [] },
        { id: "room_dining", name: "Dining Area", type: "DINING_AREA", amenities: [], accessibilityFeatures: [] },
      );
    }

    return list;
  }, [rooms, photoRoomAssignments]);

  // Photos per room
  const photosByRoomId = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const r of consolidatedRooms) {
      map.set(r.id, []);
    }
    const unassigned: string[] = [];

    for (const url of photos) {
      const assignment = assignmentByUrl.get(url);
      if (!assignment) {
        unassigned.push(url);
        continue;
      }

      let matched = false;
      if (assignment.roomInstanceId && map.has(assignment.roomInstanceId)) {
        map.get(assignment.roomInstanceId)!.push(url);
        matched = true;
      } else if (assignment.roomType) {
        const found = consolidatedRooms.find((r) => r.type === assignment.roomType || r.id === assignment.roomType);
        if (found && map.has(found.id)) {
          map.get(found.id)!.push(url);
          matched = true;
        }
      }

      if (!matched) {
        unassigned.push(url);
      }
    }

    map.set("UNASSIGNED", unassigned);
    return map;
  }, [photos, consolidatedRooms, assignmentByUrl]);

  // Active room data
  const activeRoom = useMemo(() => {
    if (!activeRoomId) return null;
    if (activeRoomId === "UNASSIGNED") {
      return { id: "UNASSIGNED", name: t("photo_tour_additional_photos", "Additional photos"), type: "UNASSIGNED_PHOTOS" };
    }
    return consolidatedRooms.find((r) => r.id === activeRoomId) || null;
  }, [activeRoomId, consolidatedRooms, t]);

  // Active room photos
  const activeRoomPhotos = useMemo(() => {
    if (!activeRoomId) return [];
    return photosByRoomId.get(activeRoomId) || [];
  }, [activeRoomId, photosByRoomId]);

  // Unassigned photos list
  const additionalPhotos = useMemo(() => {
    return photosByRoomId.get("UNASSIGNED") || [];
  }, [photosByRoomId]);

  // Count of empty rooms
  const emptyRoomsCount = useMemo(() => {
    return consolidatedRooms.filter((r) => (photosByRoomId.get(r.id)?.length || 0) === 0).length;
  }, [consolidatedRooms, photosByRoomId]);

  // Get photo description
  const getPhotoDescription = useCallback(
    (url: string) => {
      const assignment = assignmentByUrl.get(url);
      return (assignment?.description as string) || (assignment?.caption as string) || "";
    },
    [assignmentByUrl],
  );

  // Helper to persist description update immediately
  const persistPhotoDescription = useCallback(
    (url: string, description: string) => {
      const trimmed = description.trim();
      const existing = assignmentByUrl.get(url);
      const nextAssignments = photoRoomAssignments.filter((a) => a.url !== url);

      if (existing) {
        nextAssignments.push({
          ...existing,
          description: trimmed || null,
        });
      } else if (trimmed) {
        nextAssignments.push({
          url,
          roomType: null,
          description: trimmed,
        });
      }

      onChangeRoomAssignments(nextAssignments);
      onSave({ photoRoomAssignments: nextAssignments });
    },
    [assignmentByUrl, photoRoomAssignments, onChangeRoomAssignments, onSave],
  );

  // Persist room updates cleanly to parent and backend
  const persistRoomUpdates = useCallback(
    (roomId: string, updates: Partial<RoomItem>) => {
      const currentRoomsList = Array.isArray(rooms) && rooms.length > 0 ? rooms : consolidatedRooms;
      const exists = currentRoomsList.some((r) => r.id === roomId);

      let updatedList: RoomItem[];
      if (exists) {
        updatedList = currentRoomsList.map((r) =>
          r.id === roomId ? { ...r, ...updates } : r
        );
      } else {
        const cur = consolidatedRooms.find((r) => r.id === roomId);
        updatedList = [
          ...currentRoomsList,
          {
            id: roomId,
            name: cur?.name || "Room",
            type: cur?.type || "BEDROOM",
            ...updates,
          },
        ];
      }

      onChangeRooms?.(updatedList);
      onSave({ rooms: updatedList });
    },
    [rooms, consolidatedRooms, onChangeRooms, onSave],
  );

  // Sync draft state when active room or detail tab changes
  const handleOpenDetailTab = useCallback(
    (tab: "sleeping" | "privacy" | "amenities" | "accessibility") => {
      if (!activeRoom) return;
      setActiveDetailTab(tab);
      setDraftAmenities(new Set(activeRoom.amenities || []));
      setDraftPrivateBathroom(Boolean(activeRoom.hasPrivateBathroom ?? activeRoom.privacy?.hasPrivateBathroom));
      setDraftDoorLock(Boolean(activeRoom.privacy?.hasDoorLock));
      setDraftAccessibility(new Set(activeRoom.accessibilityFeatures || []));
      setDraftAccessibilityDetails(activeRoom.accessibilityDetails || []);
      setDraftBeds(
        activeRoom.beds && activeRoom.beds.length > 0
          ? [...activeRoom.beds]
          : [{ type: "QUEEN", count: 1 }],
      );
    },
    [activeRoom],
  );

  const handleCancelDetail = useCallback(() => {
    if (activeRoom) {
      setDraftAmenities(new Set(activeRoom.amenities || []));
      setDraftPrivateBathroom(Boolean(activeRoom.hasPrivateBathroom ?? activeRoom.privacy?.hasPrivateBathroom));
      setDraftDoorLock(Boolean(activeRoom.privacy?.hasDoorLock));
      setDraftAccessibility(new Set(activeRoom.accessibilityFeatures || []));
      setDraftAccessibilityDetails(activeRoom.accessibilityDetails || []);
      setDraftBeds(
        activeRoom.beds && activeRoom.beds.length > 0
          ? [...activeRoom.beds]
          : [{ type: "QUEEN", count: 1 }],
      );
    }
    setActiveDetailTab(null);
  }, [activeRoom]);

  const handleSaveAmenities = useCallback(() => {
    if (!activeRoom) return;
    const nextAmenities = Array.from(draftAmenities);
    persistRoomUpdates(activeRoom.id, { amenities: nextAmenities });
    setActiveDetailTab(null);
    showToast(t("photo_tour_amenities_saved", "Amenities saved"));
  }, [activeRoom, draftAmenities, persistRoomUpdates, showToast, t]);

  const handleSavePrivacy = useCallback(() => {
    if (!activeRoom) return;
    persistRoomUpdates(activeRoom.id, {
      hasPrivateBathroom: draftPrivateBathroom,
      privacy: {
        ...(activeRoom.privacy || {}),
        hasPrivateBathroom: draftPrivateBathroom,
        hasDoorLock: draftDoorLock,
      },
    });
    setActiveDetailTab(null);
    showToast(t("photo_tour_privacy_saved", "Privacy info saved"));
  }, [activeRoom, draftPrivateBathroom, draftDoorLock, persistRoomUpdates, showToast, t]);

  const handleSaveAccessibility = useCallback(() => {
    if (!activeRoom) return;
    const nextFeatures = Array.from(draftAccessibility);
    persistRoomUpdates(activeRoom.id, {
      accessibilityFeatures: nextFeatures,
      accessibilityDetails: draftAccessibilityDetails,
    });
    setActiveDetailTab(null);
    showToast(t("photo_tour_accessibility_saved", "Accessibility features saved"));
  }, [activeRoom, draftAccessibility, draftAccessibilityDetails, persistRoomUpdates, showToast, t]);

  const handleSaveSleeping = useCallback(() => {
    if (!activeRoom) return;
    persistRoomUpdates(activeRoom.id, {
      beds: draftBeds.filter((b) => b.count > 0),
    });
    setActiveDetailTab(null);
    showToast(t("photo_tour_sleeping_saved", "Sleeping arrangements saved"));
  }, [activeRoom, draftBeds, persistRoomUpdates, showToast, t]);

  const handleToggleAmenity = useCallback((id: string) => {
    setDraftAmenities((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleToggleAccessibilityFeature = useCallback((id: string) => {
    setDraftAccessibility((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleAddPhotoEvidence = useCallback((featureId: string, photoUrl: string) => {
    setDraftAccessibilityDetails((prev) => {
      const existing = prev.find((d) => d.featureId === featureId);
      if (existing) {
        return prev.map((d) =>
          d.featureId === featureId
            ? { ...d, photos: [...new Set([...d.photos, photoUrl])] }
            : d,
        );
      }
      return [...prev, { featureId, photos: [photoUrl] }];
    });
  }, []);

  const handleRemovePhotoEvidence = useCallback((featureId: string, photoUrl: string) => {
    setDraftAccessibilityDetails((prev) => {
      return prev.map((d) =>
        d.featureId === featureId
          ? { ...d, photos: d.photos.filter((p) => p !== photoUrl) }
          : d,
      );
    });
  }, []);

  const handleChangeBedCount = useCallback((bedType: string, delta: number) => {
    setDraftBeds((prev) => {
      const existing = prev.find((b) => b.type.toUpperCase() === bedType.toUpperCase());
      const currentCount = existing?.count || 0;
      const nextCount = Math.max(0, currentCount + delta);

      if (existing) {
        return prev.map((b) =>
          b.type.toUpperCase() === bedType.toUpperCase()
            ? { ...b, count: nextCount }
            : b,
        );
      }
      if (nextCount > 0) {
        return [...prev, { type: bedType.toUpperCase(), count: nextCount }];
      }
      return prev;
    });
  }, []);

  // Sync URL parameters on mount and when room/tab changes
  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get("room");
    const tabParam = params.get("tab") as "sleeping" | "privacy" | "amenities" | "accessibility" | null;
    if (roomParam && consolidatedRooms.some((r) => r.id === roomParam)) {
      setActiveRoomId(roomParam);
      setViewMode("room-detail");
      if (tabParam && ["sleeping", "privacy", "amenities", "accessibility"].includes(tabParam)) {
        setActiveDetailTab(tabParam);
      }
    }
  }, [consolidatedRooms]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (viewMode === "room-detail" && activeRoomId) {
      url.searchParams.set("room", activeRoomId);
      if (activeDetailTab) {
        url.searchParams.set("tab", activeDetailTab);
      } else {
        url.searchParams.delete("tab");
      }
    } else {
      url.searchParams.delete("room");
      url.searchParams.delete("tab");
    }
    window.history.replaceState({}, "", url.toString());
  }, [viewMode, activeRoomId, activeDetailTab]);

  // Open photo editor popup
  const handleOpenPhotoEditor = (photoUrl: string) => {
    const idx = photos.indexOf(photoUrl);
    if (idx !== -1) {
      setEditDescription(getPhotoDescription(photoUrl));
      setActiveModal({
        type: "photo-detail",
        photoUrl,
        photoIndex: idx,
      });
    }
  };

  // Close any open modal
  const handleCloseModal = () => {
    // If closing from photo detail and description changed, auto-save
    if (activeModal.type === "photo-detail") {
      const trimmed = editDescription.trim();
      if (trimmed !== (getPhotoDescription(activeModal.photoUrl) || "")) {
        persistPhotoDescription(activeModal.photoUrl, trimmed);
      }
    }
    setActiveModal({ type: "none" });
    setMoveTargetRoomId(null);
    setMoveTargetCategory(null);
    setSelectedCategoryToAdd(null);
    setAddRoomSearch("");
    setSelectedAdditionalUrls(new Set());
  };

  // Navigate between photos inside photo detail modal
  const handleNavigatePhoto = (direction: "prev" | "next") => {
    if (activeModal.type !== "photo-detail") return;
    const currentIdx = activeModal.photoIndex;
    const nextIdx = direction === "prev" ? currentIdx - 1 : currentIdx + 1;
    if (nextIdx >= 0 && nextIdx < photos.length) {
      const curUrl = activeModal.photoUrl;
      const trimmed = editDescription.trim();
      if (trimmed !== (getPhotoDescription(curUrl) || "")) {
        persistPhotoDescription(curUrl, trimmed);
      }

      const nextUrl = photos[nextIdx];
      setEditDescription(getPhotoDescription(nextUrl));
      setActiveModal({
        type: "photo-detail",
        photoUrl: nextUrl,
        photoIndex: nextIdx,
      });
    }
  };

  // Move from Photo Detail → Replaces photo detail modal with Move modal
  const handleOpenMoveFromDetail = () => {
    if (activeModal.type !== "photo-detail") return;
    const curUrl = activeModal.photoUrl;
    const curIdx = activeModal.photoIndex;
    const curAssignment = assignmentByUrl.get(curUrl);
    const curRoomName = curAssignment?.roomLabel
      ? getRoomDisplayName({ name: curAssignment.roomLabel ?? undefined, type: curAssignment.roomType ?? undefined })
      : curAssignment?.roomType
        ? getCategoryLabel(curAssignment.roomType)
        : t("photo_tour_additional_photos", "Additional photos");

    // Auto-save edited description if host made edits
    const trimmed = editDescription.trim();
    if (trimmed !== (getPhotoDescription(curUrl) || "")) {
      persistPhotoDescription(curUrl, trimmed);
    }

    setMoveTargetRoomId(null);
    setMoveTargetCategory(null);

    // Switch cleanly to Move Photos modal: photo-detail is unmounted!
    setActiveModal({
      type: "move-photos",
      photoUrls: [curUrl],
      sourceRoomId: curAssignment?.roomInstanceId || null,
      sourceRoomName: curRoomName,
      returnToPhotoIndex: curIdx,
    });
  };

  // Move from Manage Photos selection mode
  const handleOpenMoveFromManage = () => {
    const urls = Array.from(selectedPhotoUrls);
    if (urls.length === 0) return;
    setMoveTargetRoomId(null);
    setMoveTargetCategory(null);
    setActiveModal({
      type: "move-photos",
      photoUrls: urls,
      returnToPhotoIndex: null,
    });
  };

  // Save description manually from Photo Detail
  const handleSaveDescription = () => {
    if (activeModal.type !== "photo-detail") return;
    persistPhotoDescription(activeModal.photoUrl, editDescription);
    showToast(t("photo_tour_description_saved", "Description saved"));
  };

  // Make cover photo
  const handleMakeCoverPhoto = (photoUrl: string) => {
    const currentIdx = photos.indexOf(photoUrl);
    if (currentIdx <= 0) return;
    const nextPhotos = [photoUrl, ...photos.filter((p) => p !== photoUrl)];
    onChange(nextPhotos);
    onSave({ photos: nextPhotos });
    showToast(t("photo_tour_set_cover_toast", "Set as primary cover photo"));
  };

  // Native upload handler
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;

    const validFiles = files.filter((f) => ACCEPTED_TYPES.has(f.type) && f.size > 0 && f.size <= MAX_FILE_SIZE);
    if (validFiles.length === 0) {
      setErrorMessage(
        t(
          "photo_tour_upload_invalid_err",
          "Please select valid JPEG, PNG, WebP, or AVIF images up to 10 MB each."
        )
      );
      return;
    }

    setIsUploading(true);
    setErrorMessage(null);
    setUploadProgressText(
      validFiles.length === 1
        ? t("photo_tour_uploading_n_single", { count: validFiles.length }, "Uploading {count} photo...")
        : t("photo_tour_uploading_n_plural", { count: validFiles.length }, "Uploading {count} photos...")
    );

    const targetRoom = uploadForRoomTarget.current;
    uploadForRoomTarget.current = null;

    const uploadedUrls: string[] = [];
    let latestPhotos = photos;
    let latestAssignments = photoRoomAssignments;

    for (let i = 0; i < validFiles.length; i++) {
      const file = validFiles[i];
      setUploadProgressText(
        t(
          "photo_tour_uploading_progress",
          { current: i + 1, total: validFiles.length },
          "Uploading {current} of {total}..."
        )
      );
      try {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("listingId", listingId);
        const res = await fetch("/api/v1/upload/listing-photo", {
          method: "POST",
          body: formData,
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.url) {
          uploadedUrls.push(String(data.url));
          if (Array.isArray(data.photos)) latestPhotos = data.photos.map(String);
          if (Array.isArray(data.photoRoomAssignments)) {
            latestAssignments = data.photoRoomAssignments as PhotoRoomAssignment[];
          }
        } else {
          console.error("Upload error:", data?.error);
        }
      } catch (err) {
        console.error("Upload failed for file:", file.name, err);
      }
    }

    setIsUploading(false);
    setUploadProgressText(null);

    if (uploadedUrls.length === 0) {
      setErrorMessage(
        t("photo_tour_upload_failed_err", "Failed to upload photos. Please check file format and try again.")
      );
      return;
    }

    onChange(latestPhotos);
    onChangeRoomAssignments(latestAssignments);

    if (targetRoom && targetRoom !== "UNASSIGNED") {
      const room = consolidatedRooms.find((r) => r.id === targetRoom);
      if (room) {
        const newAssignments = [
          ...latestAssignments.filter((assignment) => !uploadedUrls.includes(assignment.url)),
          ...uploadedUrls.map((url) => ({
            url,
            roomType: resolvePhotoRoomType(room.type) || "OTHER_SPACE",
            roomInstanceId: room.id,
            roomLabel: room.name,
          })),
        ];
        onChangeRoomAssignments(newAssignments);
        // Upload persistence is complete. This scoped follow-up only adds the
        // room-instance metadata required by the photo tour.
        onSave({ photoRoomAssignments: newAssignments });
      }
    }

    showToast(
      uploadedUrls.length === 1
        ? t("photo_tour_added_n_single", { count: uploadedUrls.length }, "Added {count} photo")
        : t("photo_tour_added_n_plural", { count: uploadedUrls.length }, "Added {count} photos")
    );
    setActiveModal({ type: "none" });
  };

  const triggerUpload = (roomId?: string | null) => {
    uploadForRoomTarget.current = roomId || null;
    uploadInputRef.current?.click();
  };

  // Create room handler
  const handleCreateRoom = () => {
    if (!selectedCategoryToAdd) return;
    const cat = CATEGORY_ITEMS.find((c) => c.id === selectedCategoryToAdd);
    const label = cat ? cat.label : selectedCategoryToAdd;

    const existingWithSameType = consolidatedRooms.filter((r) => r.type === selectedCategoryToAdd);
    const roomName = existingWithSameType.length > 0 ? `${label} ${existingWithSameType.length + 1}` : label;

    const newId = `room_${selectedCategoryToAdd.toLowerCase()}_${Date.now()}`;
    const newRoom: RoomItem = {
      id: newId,
      name: roomName,
      type: selectedCategoryToAdd,
      beds: selectedCategoryToAdd === "BEDROOM" ? [{ type: "QUEEN", count: 1 }] : [],
    };

    const nextRooms = [...consolidatedRooms, newRoom];
    if (onChangeRooms) {
      onChangeRooms(nextRooms);
    }
    onSave({ rooms: nextRooms });

    setActiveModal({ type: "none" });
    setSelectedCategoryToAdd(null);
    setAddRoomSearch("");
    setActiveRoomId(newId);
    setViewMode("room-detail");
    showToast(t("photo_tour_added_room", { name: getRoomDisplayName(newRoom) }, "Added {name}"));
  };

  // Delete active room handler
  const handleDeleteRoom = () => {
    if (activeModal.type !== "confirm-delete-room") return;
    const roomId = activeModal.roomId;

    const nextAssignments = photoRoomAssignments.filter(
      (a) => a.roomInstanceId !== roomId,
    );
    onChangeRoomAssignments(nextAssignments);

    const nextRooms = consolidatedRooms.filter((r) => r.id !== roomId);
    if (onChangeRooms) {
      onChangeRooms(nextRooms);
    }
    onSave({ rooms: nextRooms, photoRoomAssignments: nextAssignments });

    setActiveModal({ type: "none" });
    setActiveRoomId(null);
    setViewMode("overview");
    showToast(t("photo_tour_room_removed_toast", "Room removed. Photos moved to Additional photos."));
  };

  // Execute Move photos action
  const handleExecuteMove = () => {
    if (activeModal.type !== "move-photos") return;
    const urlsToMove = activeModal.photoUrls;
    if (urlsToMove.length === 0) return;

    let destinationId = moveTargetRoomId;
    let destinationType = moveTargetCategory;
    let destinationLabel = "";
    let destinationDisplayLabel = "";

    // Moving to a new category: create room first
    if (destinationType && !destinationId) {
      const cat = CATEGORY_ITEMS.find((c) => c.id === destinationType);
      destinationLabel = cat ? cat.label : destinationType;
      const count = consolidatedRooms.filter((r) => r.type === destinationType).length;
      const name = count > 0 ? `${destinationLabel} ${count + 1}` : destinationLabel;
      destinationId = `room_${destinationType.toLowerCase()}_${Date.now()}`;

      const newRoom: RoomItem = {
        id: destinationId,
        name,
        type: destinationType,
      };
      const nextRooms = [...consolidatedRooms, newRoom];
      if (onChangeRooms) onChangeRooms(nextRooms);
      destinationLabel = name;
      destinationDisplayLabel = getRoomDisplayName(newRoom);
    } else if (destinationId === "UNASSIGNED") {
      destinationLabel = "Additional photos";
      destinationDisplayLabel = t("photo_tour_additional_photos", "Additional photos");
    } else {
      const existing = consolidatedRooms.find((r) => r.id === destinationId);
      if (existing) {
        destinationType = resolvePhotoRoomType(existing.type) || "OTHER_SPACE";
        destinationLabel = existing.name;
        destinationDisplayLabel = getRoomDisplayName(existing);
      }
    }

    const nextAssignments = photoRoomAssignments.filter((a) => !urlsToMove.includes(a.url));

    if (destinationId !== "UNASSIGNED" && destinationType) {
      for (const url of urlsToMove) {
        const prev = assignmentByUrl.get(url);
        nextAssignments.push({
          ...(prev || {}),
          url,
          roomType: destinationType,
          roomInstanceId: destinationId,
          roomLabel: destinationLabel,
        });
      }
    }

    onChangeRoomAssignments(nextAssignments);
    onSave({ photoRoomAssignments: nextAssignments });

    setActiveModal({ type: "none" });
    setMoveTargetRoomId(null);
    setMoveTargetCategory(null);
    setSelectedPhotoUrls(new Set());
    setIsManageMode(false);
    showToast(
      urlsToMove.length === 1
        ? t(
            "photo_tour_moved_n_single",
            { count: urlsToMove.length, destination: destinationDisplayLabel || destinationLabel },
            "Moved {count} photo to {destination}"
          )
        : t(
            "photo_tour_moved_n_plural",
            { count: urlsToMove.length, destination: destinationDisplayLabel || destinationLabel },
            "Moved {count} photos to {destination}"
          )
    );
  };

  // Move photos from Additional Photos to Active Room
  const handleMoveFromAdditionalToActive = () => {
    if (activeModal.type !== "choose-from-additional") return;
    const targetRoomId = activeModal.targetRoomId;
    const targetRoomName = activeModal.targetRoomName;
    const targetRoom = consolidatedRooms.find((r) => r.id === targetRoomId);
    const urlsToMove = Array.from(selectedAdditionalUrls);
    if (urlsToMove.length === 0 || !targetRoom) return;

    const nextAssignments = photoRoomAssignments.filter((a) => !urlsToMove.includes(a.url));
    for (const url of urlsToMove) {
      const prev = assignmentByUrl.get(url);
      nextAssignments.push({
        ...(prev || {}),
        url,
        roomType: resolvePhotoRoomType(targetRoom.type) || "OTHER_SPACE",
        roomInstanceId: targetRoom.id,
        roomLabel: targetRoom.name,
      });
    }

    onChangeRoomAssignments(nextAssignments);
    onSave({ photoRoomAssignments: nextAssignments });

    setActiveModal({ type: "none" });
    setSelectedAdditionalUrls(new Set());
    const destDisplay = getRoomDisplayName(targetRoom) || targetRoomName;
    showToast(
      urlsToMove.length === 1
        ? t(
            "photo_tour_added_to_room_single",
            { count: urlsToMove.length, destination: destDisplay },
            "Added {count} photo to {destination}"
          )
        : t(
            "photo_tour_added_to_room_plural",
            { count: urlsToMove.length, destination: destDisplay },
            "Added {count} photos to {destination}"
          )
    );
  };

  // Delete photos permanently
  const handleDeleteSelectedPhotos = () => {
    if (activeModal.type !== "confirm-delete-photos") return;
    const urlsToDelete = activeModal.photoUrls;
    if (urlsToDelete.length === 0) return;

    const deleteSet = new Set(urlsToDelete);
    const nextPhotos = photos.filter((p) => !deleteSet.has(p));
    const nextAssignments = photoRoomAssignments.filter((a) => !deleteSet.has(a.url));

    onChange(nextPhotos);
    onChangeRoomAssignments(nextAssignments);
    onSave({ photos: nextPhotos, photoRoomAssignments: nextAssignments });

    setSelectedPhotoUrls(new Set());
    setIsManageMode(false);
    setActiveModal({ type: "none" });

    showToast(
      urlsToDelete.length === 1
        ? t("photo_tour_deleted_n_single", { count: urlsToDelete.length }, "Deleted {count} photo")
        : t("photo_tour_deleted_n_plural", { count: urlsToDelete.length }, "Deleted {count} photos")
    );
  };

  // Toggle selection
  const togglePhotoSelection = (url: string) => {
    setSelectedPhotoUrls((prev) => {
      const next = new Set(prev);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });
  };

  // Filtered categories in Add Room modal
  const filteredCategories = useMemo(() => {
    if (!addRoomSearch.trim()) return CATEGORY_ITEMS;
    const q = addRoomSearch.toLowerCase();
    return CATEGORY_ITEMS.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        getCategoryLabel(c.id, c.label).toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q)
    );
  }, [addRoomSearch, getCategoryLabel]);

  return (
    <div className="relative w-full min-h-screen bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      {/* Hidden File Input for Native Upload */}
      <input
        ref={uploadInputRef}
        id={fileInputId}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        multiple
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Floating Success Feedback Toast */}
      {successToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-9999 rounded-full bg-zinc-900 dark:bg-zinc-100 px-5 py-2.5 text-xs font-medium text-white dark:text-zinc-950 shadow-lg animate-in fade-in slide-in-from-bottom-2 duration-200">
          {successToast}
        </div>
      )}

      {/* Uploading Banner */}
      {isUploading && (
        <div className="sticky top-0 z-40 w-full bg-amber-500 text-zinc-950 px-4 py-2 text-center text-xs font-medium flex items-center justify-center gap-2 shadow-xs">
          <div className="size-3.5 border-2 border-zinc-950 border-t-transparent rounded-full animate-spin" />
          <span>{uploadProgressText || t("photo_tour_uploading_photos", "Uploading photos...")}</span>
        </div>
      )}

      {/* Error Banner */}
      {errorMessage && (
        <div className="sticky top-0 z-40 w-full bg-rose-50 border-b border-rose-200 text-rose-800 px-4 py-2.5 text-center text-xs font-medium flex items-center justify-center gap-2">
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-xs font-medium underline ml-2 cursor-pointer"
          >
            {t("photo_tour_dismiss", "Dismiss")}
          </button>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          SELECTION MODE TOP BAR (Phase 5)
         ───────────────────────────────────────────────────────────── */}
      {isManageMode && (
        <div className="sticky top-0 z-30 flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3 sm:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setIsManageMode(false);
                setSelectedPhotoUrls(new Set());
              }}
              className="size-8 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-sm font-medium transition cursor-pointer"
              aria-label={t("photo_tour_exit_selection_aria", "Exit selection mode")}
            >
              ✕
            </button>
            <span className="text-sm font-medium">
              {t("photo_tour_selected_count", { count: selectedPhotoUrls.size }, "{count} selected")}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setSelectedPhotoUrls(new Set())}
              disabled={selectedPhotoUrls.size === 0}
              className="rounded-full px-3 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
            >
              {t("photo_tour_deselect", "Deselect")}
            </button>
            <button
              type="button"
              onClick={handleOpenMoveFromManage}
              disabled={selectedPhotoUrls.size === 0}
              className="rounded-full border border-zinc-300 dark:border-zinc-700 px-3.5 py-1.5 text-xs font-medium hover:border-zinc-900 dark:hover:border-zinc-400 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
            >
              {t("photo_tour_move", "Move")}
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveModal({
                  type: "confirm-delete-photos",
                  photoUrls: Array.from(selectedPhotoUrls),
                  returnToPhotoIndex: null,
                });
              }}
              disabled={selectedPhotoUrls.size === 0}
              className="rounded-full border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-1.5 text-xs font-medium text-rose-700 dark:text-rose-300 hover:bg-rose-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition"
            >
              {t("host_delete", "Delete")}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsManageMode(false);
                setSelectedPhotoUrls(new Set());
              }}
              className="rounded-full bg-zinc-900 dark:bg-zinc-100 px-4 py-1.5 text-xs font-medium text-white dark:text-zinc-950 hover:bg-black cursor-pointer transition"
            >
              {t("host_done", "Done")}
            </button>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          VIEW 1: PHOTO TOUR OVERVIEW (Phase 1)
         ───────────────────────────────────────────────────────────── */}
      {viewMode === "overview" && (
        <div className="max-w-6xl mx-auto px-4 py-6 sm:px-8 space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-medium tracking-tight">
                {t("host_photo_tour", "Photo tour")}
              </h1>
              <p className="mt-1 text-sm font-normal text-zinc-500 dark:text-zinc-400">
                {t(
                  "photo_tour_subtitle",
                  "Organize photos by room or space. Guests will only see your tour if every room has a photo."
                )}
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setViewMode("all-photos")}
                className="inline-flex items-center gap-2 rounded-full border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-sm font-medium hover:border-zinc-900 dark:hover:border-zinc-300 transition cursor-pointer"
              >
                <svg className="size-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <rect x="3" y="3" width="18" height="18" rx="2" strokeLinecap="round" strokeLinejoin="round" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <path d="m21 15-5-5L5 21" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span>{t("photo_tour_all_photos_btn", { count: photos.length }, "All photos ({count})")}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveModal({ type: "add-room" })}
                className="inline-flex items-center justify-center size-10 rounded-full border border-zinc-300 dark:border-zinc-700 hover:border-zinc-900 dark:hover:border-zinc-300 transition cursor-pointer"
                aria-label={t("photo_tour_add_room_space", "Add room or space")}
                title={t("photo_tour_add_room_space", "Add room or space")}
              >
                <span className="text-lg font-medium leading-none">+</span>
              </button>
            </div>
          </div>

          {/* View Your Tasks Card (If some rooms have 0 photos) */}
          {emptyRoomsCount > 0 && (
            <div
              onClick={() => {
                const firstEmpty = consolidatedRooms.find(
                  (r) => (photosByRoomId.get(r.id)?.length || 0) === 0,
                );
                if (firstEmpty) {
                  setActiveRoomId(firstEmpty.id);
                  setViewMode("room-detail");
                }
              }}
              className="flex items-center justify-between rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/20 px-4 py-3 cursor-pointer hover:bg-amber-100/70 transition"
            >
              <div className="flex items-center gap-2 text-sm">
                <span className="size-2 rounded-full bg-amber-600 shrink-0" />
                <span className="font-medium text-amber-950 dark:text-amber-200">
                  {t("photo_tour_view_tasks", "View your tasks")}
                </span>
                <span className="text-zinc-600 dark:text-zinc-400 font-normal">
                  {emptyRoomsCount === 1
                    ? t(
                        "photo_tour_tasks_hint_single",
                        { count: emptyRoomsCount },
                        "— Add photos to {count} room to complete your photo tour"
                      )
                    : t(
                        "photo_tour_tasks_hint_plural",
                        { count: emptyRoomsCount },
                        "— Add photos to {count} rooms to complete your photo tour"
                      )}
                </span>
              </div>
              <svg className="size-4 text-zinc-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="m9 5 7 7-7 7" />
              </svg>
            </div>
          )}

          {/* Room-based photo cards grid (3 columns desktop, 2 tablet, 1-2 mobile) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {consolidatedRooms.map((room) => {
              const roomPhotos = photosByRoomId.get(room.id) || [];
              const count = roomPhotos.length;
              const coverImg = count > 0 ? roomPhotos[0] : null;
              const displayRoomName = getRoomDisplayName(room);

              return (
                <div
                  key={room.id}
                  onClick={() => {
                    setActiveRoomId(room.id);
                    setViewMode("room-detail");
                  }}
                  className="group rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2 overflow-hidden cursor-pointer hover:shadow-md transition duration-200"
                >
                  <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center">
                    {coverImg ? (
                      <img
                        src={coverImg}
                        alt={displayRoomName}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center p-4">
                        <RoomIllustration type={room.type} size="md" />
                      </div>
                    )}
                  </div>

                  <div className="pt-2.5 pb-1 px-1.5">
                    <h2 className="text-base font-medium truncate text-zinc-900 dark:text-zinc-100">
                      {displayRoomName}
                    </h2>
                    <p className="text-xs font-normal text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {count > 0 ? formatPhotoCount(count) : t("photo_tour_add_photos", "Add photos")}
                    </p>
                  </div>
                </div>
              );
            })}

            {/* Additional Photos Card */}
            <div
              onClick={() => {
                setActiveRoomId("UNASSIGNED");
                setViewMode("room-detail");
              }}
              className="group rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2 overflow-hidden cursor-pointer hover:shadow-md transition duration-200"
            >
              <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center">
                {additionalPhotos.length > 0 ? (
                  <img
                    src={additionalPhotos[0]}
                    alt={t("photo_tour_additional_photos", "Additional photos")}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center p-4">
                    <RoomIllustration type="UNASSIGNED" size="md" />
                  </div>
                )}
              </div>
              <div className="pt-2.5 pb-1 px-1.5">
                <h2 className="text-base font-medium truncate text-zinc-900 dark:text-zinc-100">
                  {t("photo_tour_additional_photos", "Additional photos")}
                </h2>
                <p className="text-xs font-normal text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {additionalPhotos.length > 0
                    ? formatPhotoCount(additionalPhotos.length)
                    : t("photo_tour_add_photos", "Add photos")}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          VIEW 2: INDIVIDUAL ROOM DETAIL SCREEN (Phase 3 & Phase 10)
         ───────────────────────────────────────────────────────────── */}
      {viewMode === "room-detail" && activeRoom && (
        <>
          {/* DESKTOP SPLIT PANEL MODE (When a detail tab is active) */}
          {activeDetailTab !== null && (
            <div className="hidden md:flex flex-row min-h-[calc(100vh-4rem)] bg-white dark:bg-zinc-900">
              {/* Left Column: Room View (~58% width) */}
              <div className="w-[58%] border-r border-zinc-200 dark:border-zinc-800 p-6 sm:p-8 space-y-6 overflow-y-auto max-h-[calc(100vh-4rem)] custom-scrollbar">
                {/* Room Header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={handleCancelDetail}
                      className="size-8 rounded-full border border-zinc-200 dark:border-zinc-700 hover:border-zinc-900 dark:hover:border-zinc-300 flex items-center justify-center text-zinc-700 dark:text-zinc-300 transition cursor-pointer shrink-0"
                      title={t("photo_tour_back_to_room", "Back to room")}
                      aria-label={t("photo_tour_back_to_room", "Back to room")}
                    >
                      <svg className="size-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m15 19-7-7 7-7" />
                      </svg>
                    </button>
                    <div>
                      <h1 className="text-2xl font-medium tracking-tight text-zinc-900 dark:text-zinc-100">
                        {getRoomDisplayName(activeRoom)}
                      </h1>
                      <p className="text-xs font-normal text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {formatPhotoCount(activeRoomPhotos.length)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {activeRoomPhotos.length > 0 && !isManageMode && (
                      <button
                        type="button"
                        onClick={() => setIsManageMode(true)}
                        className="rounded-full border border-zinc-300 dark:border-zinc-700 px-3.5 py-1.5 text-xs font-medium hover:border-zinc-900 dark:hover:border-zinc-300 transition cursor-pointer"
                      >
                        {t("photo_tour_manage_photos", "Manage photos")}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setActiveModal({ type: "add-photos-options", roomId: activeRoom.id })}
                      className="size-9 rounded-full border border-zinc-300 dark:border-zinc-700 hover:border-zinc-900 dark:hover:border-zinc-300 flex items-center justify-center text-base font-medium transition cursor-pointer"
                      title={t("photo_tour_add_photos", "Add photos")}
                      aria-label={t("photo_tour_add_photos", "Add photos")}
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Empty Room State */}
                {activeRoomPhotos.length === 0 ? (
                  <div className="rounded-2xl border-2 border-dashed border-zinc-300 dark:border-zinc-700 p-8 sm:p-12 flex flex-col items-center justify-center text-center space-y-4">
                    <RoomIllustration type={activeRoom.type} size="lg" />
                    <div>
                      <h3 className="text-base font-medium text-zinc-900 dark:text-zinc-100">
                        {t("photo_tour_empty_room_title", "No photos in this room yet")}
                      </h3>
                      <p className="text-xs font-normal text-zinc-500 dark:text-zinc-400 max-w-sm mt-1">
                        {t(
                          "photo_tour_empty_room_desc",
                          "Upload photos from your device or choose existing photos from Additional photos."
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveModal({ type: "add-photos-options", roomId: activeRoom.id })}
                      className="rounded-lg border border-zinc-900 dark:border-zinc-100 px-5 py-2 text-xs font-medium text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                    >
                      {t("photo_tour_add_photo", "Add photo")}
                    </button>
                  </div>
                ) : (
                  /* Photo Grid */
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {activeRoomPhotos.map((url) => {
                      const isSelected = selectedPhotoUrls.has(url);
                      const isCover = photos[0] === url;
                      const desc = getPhotoDescription(url);

                      return (
                        <div
                          key={url}
                          onClick={() => {
                            if (isManageMode) {
                              togglePhotoSelection(url);
                            } else {
                              handleOpenPhotoEditor(url);
                            }
                          }}
                          className={`group relative aspect-[4/3] rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-800 cursor-pointer border transition ${isSelected
                            ? "border-zinc-950 dark:border-zinc-100 ring-2 ring-zinc-950/20 dark:ring-zinc-100/30"
                            : "border-transparent hover:border-zinc-300 dark:hover:border-zinc-700"
                            }`}
                        >
                          <img
                            src={url}
                            alt=""
                            className="size-full object-cover group-hover:scale-[1.02] transition duration-200"
                            loading="lazy"
                          />

                          {/* Cover Photo Badge */}
                          {isCover && (
                            <div className="absolute top-2.5 left-2.5 z-10 rounded-full bg-zinc-900/90 backdrop-blur-xs text-white px-2.5 py-0.5 text-[10px] font-medium shadow-xs">
                              {t("host_cover_photo", "Cover photo")}
                            </div>
                          )}

                          {/* Selection Checkmark Overlay */}
                          {isManageMode && (
                            <div className="absolute top-2.5 right-2.5 z-10">
                              <div
                                className={`size-6 rounded-full flex items-center justify-center text-xs font-medium border shadow-xs transition ${isSelected
                                  ? "bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900"
                                  : "bg-white/90 text-transparent border-zinc-300 hover:border-zinc-500"
                                  }`}
                              >
                                ✓
                              </div>
                            </div>
                          )}

                          {/* Description indicator snippet on hover */}
                          {desc && !isManageMode && (
                            <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/60 to-transparent p-2.5 pt-6 text-white text-[11px] font-normal truncate opacity-0 group-hover:opacity-100 transition">
                              {desc}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Additional Room Details Links with Active Highlight */}
                {activeRoom.id !== "UNASSIGNED" && (
                  <div className="pt-6 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5">
                    {/* Sleeping arrangements (for bedrooms or rooms with beds) */}
                    {(activeRoom.type === "BEDROOM" || (activeRoom.beds && activeRoom.beds.length > 0)) && (
                      <div
                        onClick={() => handleOpenDetailTab("sleeping")}
                        className={`flex items-center justify-between p-3.5 rounded-xl transition cursor-pointer select-none ${
                          activeDetailTab === "sleeping"
                            ? "bg-zinc-100 dark:bg-zinc-800 shadow-2xs"
                            : "hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                        }`}
                      >
                        <div>
                          <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                            {t("host_sleeping_arrangements_title", "Sleeping arrangements")}
                          </p>
                          <p className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400 mt-0.5">
                            {activeRoom.beds && activeRoom.beds.length > 0
                              ? formatRoomBeds(activeRoom.beds)
                              : t("photo_tour_add_details", "Add details")}
                          </p>
                        </div>
                        <svg className="size-4 text-zinc-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="m9 5 7 7-7 7" />
                        </svg>
                      </div>
                    )}

                    {/* Privacy info */}
                    <div
                      onClick={() => handleOpenDetailTab("privacy")}
                      className={`flex items-center justify-between p-3.5 rounded-xl transition cursor-pointer select-none ${
                        activeDetailTab === "privacy"
                          ? "bg-zinc-100 dark:bg-zinc-800 shadow-2xs"
                          : "hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                      }`}
                    >
                      <div>
                        <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                          {t("photo_tour_privacy_info", "Privacy info")}
                        </p>
                        <p className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {activeRoom.hasPrivateBathroom
                            ? t("room_panel_private_bathroom_title", "Private attached bathroom")
                            : activeRoom.privacy?.hasDoorLock
                            ? t("room_panel_door_lock_title", "Lock on room door")
                            : t("photo_tour_add_details", "Add details")}
                        </p>
                      </div>
                      <svg className="size-4 text-zinc-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m9 5 7 7-7 7" />
                      </svg>
                    </div>

                    {/* Amenities */}
                    <div
                      onClick={() => handleOpenDetailTab("amenities")}
                      className={`flex items-center justify-between p-3.5 rounded-xl transition cursor-pointer select-none ${
                        activeDetailTab === "amenities"
                          ? "bg-zinc-100 dark:bg-zinc-800 shadow-2xs"
                          : "hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                      }`}
                    >
                      <div>
                        <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                          {t("host_amenities_heading", "Amenities")}
                        </p>
                        <p className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {activeRoom.amenities && activeRoom.amenities.length > 0
                            ? activeRoom.amenities.length === 1
                              ? t("photo_tour_amenity_count_single", { count: activeRoom.amenities.length }, "{count} amenity")
                              : t("photo_tour_amenity_count_plural", { count: activeRoom.amenities.length }, "{count} amenities")
                            : t("photo_tour_add_details", "Add details")}
                        </p>
                      </div>
                      <svg className="size-4 text-zinc-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m9 5 7 7-7 7" />
                      </svg>
                    </div>

                    {/* Accessibility features */}
                    <div
                      onClick={() => handleOpenDetailTab("accessibility")}
                      className={`flex items-center justify-between p-3.5 rounded-xl transition cursor-pointer select-none ${
                        activeDetailTab === "accessibility"
                          ? "bg-zinc-100 dark:bg-zinc-800 shadow-2xs"
                          : "hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                      }`}
                    >
                      <div>
                        <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                          {t("host_accessibility_features_title", "Accessibility features")}
                        </p>
                        <p className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {activeRoom.accessibilityFeatures && activeRoom.accessibilityFeatures.length > 0
                            ? activeRoom.accessibilityFeatures.length === 1
                              ? t("photo_tour_feature_count_single", { count: activeRoom.accessibilityFeatures.length }, "{count} feature")
                              : t("photo_tour_feature_count_plural", { count: activeRoom.accessibilityFeatures.length }, "{count} features")
                            : t("photo_tour_add_details", "Add details")}
                        </p>
                      </div>
                      <svg className="size-4 text-zinc-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m9 5 7 7-7 7" />
                      </svg>
                    </div>
                  </div>
                )}

                {/* Delete Room or Space */}
                {activeRoom.id !== "UNASSIGNED" && (
                  <div className="pt-4">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal({
                          type: "confirm-delete-room",
                          roomId: activeRoom.id,
                          roomName: getRoomDisplayName(activeRoom),
                        });
                      }}
                      className="inline-flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 transition cursor-pointer"
                    >
                      <svg className="size-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                      <span>{t("photo_tour_delete_room_btn", "Delete room or space")}</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Right Column: Dynamic Section Editor (~42% width) */}
              <div className="w-[42%] max-h-[calc(100vh-4rem)] overflow-hidden flex flex-col bg-white dark:bg-zinc-900">
                {activeDetailTab === "amenities" && (
                  <RoomAmenitiesPanel
                    room={activeRoom}
                    selectedAmenityIds={draftAmenities}
                    onToggleAmenity={handleToggleAmenity}
                    onDone={handleSaveAmenities}
                    onCancel={handleCancelDetail}
                    isSaving={isSaving}
                  />
                )}

                {activeDetailTab === "privacy" && (
                  <RoomPrivacyPanel
                    room={activeRoom}
                    hasPrivateBathroom={draftPrivateBathroom}
                    onTogglePrivateBathroom={() => setDraftPrivateBathroom((v) => !v)}
                    hasDoorLock={draftDoorLock}
                    onToggleDoorLock={() => setDraftDoorLock((v) => !v)}
                    onSave={handleSavePrivacy}
                    onCancel={handleCancelDetail}
                    isSaving={isSaving}
                  />
                )}

                {activeDetailTab === "accessibility" && (
                  <RoomAccessibilityPanel
                    room={activeRoom}
                    selectedFeatureIds={draftAccessibility}
                    onToggleFeature={handleToggleAccessibilityFeature}
                    accessibilityDetails={draftAccessibilityDetails}
                    onAddPhotoEvidence={handleAddPhotoEvidence}
                    onRemovePhotoEvidence={handleRemovePhotoEvidence}
                    onDone={handleSaveAccessibility}
                    onCancel={handleCancelDetail}
                    isSaving={isSaving}
                  />
                )}

                {activeDetailTab === "sleeping" && (
                  <RoomSleepingPanel
                    room={activeRoom}
                    beds={draftBeds}
                    onChangeBedCount={handleChangeBedCount}
                    onSave={handleSaveSleeping}
                    onCancel={handleCancelDetail}
                    isSaving={isSaving}
                  />
                )}
              </div>
            </div>
          )}

          {/* MOBILE FULL-SCREEN DETAIL VIEW (When a detail tab is active) */}
          {activeDetailTab !== null && (
            <div className="block md:hidden min-h-[calc(100vh-4rem)] bg-white dark:bg-zinc-900">
              <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                <button
                  type="button"
                  onClick={handleCancelDetail}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white transition cursor-pointer"
                >
                  <svg className="size-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m15 19-7-7 7-7" />
                  </svg>
                  <span>{t("photo_tour_back_to_named_room", { name: getRoomDisplayName(activeRoom) }, "Back to {name}")}</span>
                </button>
              </div>

              {activeDetailTab === "amenities" && (
                <RoomAmenitiesPanel
                  room={activeRoom}
                  selectedAmenityIds={draftAmenities}
                  onToggleAmenity={handleToggleAmenity}
                  onDone={handleSaveAmenities}
                  onCancel={handleCancelDetail}
                  isSaving={isSaving}
                />
              )}

              {activeDetailTab === "privacy" && (
                <RoomPrivacyPanel
                  room={activeRoom}
                  hasPrivateBathroom={draftPrivateBathroom}
                  onTogglePrivateBathroom={() => setDraftPrivateBathroom((v) => !v)}
                  hasDoorLock={draftDoorLock}
                  onToggleDoorLock={() => setDraftDoorLock((v) => !v)}
                  onSave={handleSavePrivacy}
                  onCancel={handleCancelDetail}
                  isSaving={isSaving}
                />
              )}

              {activeDetailTab === "accessibility" && (
                <RoomAccessibilityPanel
                  room={activeRoom}
                  selectedFeatureIds={draftAccessibility}
                  onToggleFeature={handleToggleAccessibilityFeature}
                  accessibilityDetails={draftAccessibilityDetails}
                  onAddPhotoEvidence={handleAddPhotoEvidence}
                  onRemovePhotoEvidence={handleRemovePhotoEvidence}
                  onDone={handleSaveAccessibility}
                  onCancel={handleCancelDetail}
                  isSaving={isSaving}
                />
              )}

              {activeDetailTab === "sleeping" && (
                <RoomSleepingPanel
                  room={activeRoom}
                  beds={draftBeds}
                  onChangeBedCount={handleChangeBedCount}
                  onSave={handleSaveSleeping}
                  onCancel={handleCancelDetail}
                  isSaving={isSaving}
                />
              )}
            </div>
          )}

          {/* NORMAL ROOM OVERVIEW (When no detail tab is active) */}
          {activeDetailTab === null && (
            <div className="flex flex-col md:flex-row min-h-[calc(100vh-4rem)]">
              {/* Left Vertical Room Navigation Sidebar (Desktop) */}
              <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900/40 p-4 shrink-0 space-y-4">
                <button
                  type="button"
                  onClick={() => {
                    setActiveRoomId(null);
                    setViewMode("overview");
                    setIsManageMode(false);
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                >
                  <svg className="size-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m15 19-7-7 7-7" />
                  </svg>
                  <span>{t("photo_tour_back_to_tour", "Back to Photo tour")}</span>
                </button>

                {/* Vertical list of rooms */}
                <div className="space-y-1 overflow-x-auto md:overflow-x-visible md:overflow-y-auto max-h-[70vh] flex md:flex-col gap-2 md:gap-1 pb-2 md:pb-0 custom-scrollbar">
                  {consolidatedRooms.map((r) => {
                    const isActive = r.id === activeRoom.id;
                    const rPhotos = photosByRoomId.get(r.id) || [];
                    const firstPic = rPhotos[0];

                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          setActiveRoomId(r.id);
                          setIsManageMode(false);
                        }}
                        className={`flex items-center gap-2.5 w-full text-left rounded-xl p-2 transition cursor-pointer shrink-0 md:shrink ${isActive
                          ? "bg-white dark:bg-zinc-800 border-2 border-zinc-900 dark:border-zinc-200 shadow-2xs"
                          : "hover:bg-zinc-100 dark:hover:bg-zinc-800/60 border border-transparent"
                          }`}
                      >
                        <div className="size-10 rounded-lg overflow-hidden bg-zinc-200 dark:bg-zinc-700 shrink-0 flex items-center justify-center">
                          {firstPic ? (
                            <img src={firstPic} alt="" className="size-full object-cover" />
                          ) : (
                            <RoomIllustration type={r.type} size="sm" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium truncate text-zinc-900 dark:text-zinc-100">
                            {getRoomDisplayName(r)}
                          </p>
                          <p className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
                            {formatPhotoCount(rPhotos.length)}
                          </p>
                        </div>
                      </button>
                    );
                  })}

                  {/* Additional Photos in Sidebar */}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveRoomId("UNASSIGNED");
                      setIsManageMode(false);
                    }}
                    className={`flex items-center gap-2.5 w-full text-left rounded-xl p-2 transition cursor-pointer shrink-0 md:shrink ${activeRoom.id === "UNASSIGNED"
                      ? "bg-white dark:bg-zinc-800 border-2 border-zinc-900 dark:border-zinc-200 shadow-2xs"
                      : "hover:bg-zinc-100 dark:hover:bg-zinc-800/60 border border-transparent"
                      }`}
                  >
                    <div className="size-10 rounded-lg overflow-hidden bg-zinc-200 dark:bg-zinc-700 shrink-0 flex items-center justify-center">
                      {additionalPhotos[0] ? (
                        <img src={additionalPhotos[0]} alt="" className="size-full object-cover" />
                      ) : (
                        <RoomIllustration type="UNASSIGNED" size="sm" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium truncate text-zinc-900 dark:text-zinc-100">
                        {t("photo_tour_additional_photos", "Additional photos")}
                      </p>
                      <p className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
                        {formatPhotoCount(additionalPhotos.length)}
                      </p>
                    </div>
                  </button>
                </div>
              </aside>

              {/* Right Main Room Gallery */}
              <main className="flex-1 p-4 sm:p-8 space-y-6 max-w-5xl">
                {/* Room Header */}
                <div className="flex items-center justify-between">
                  <div>
                    <h1 className="text-2xl font-medium tracking-tight text-zinc-900 dark:text-zinc-100">
                      {getRoomDisplayName(activeRoom)}
                    </h1>
                    <p className="text-xs font-normal text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {formatPhotoCount(activeRoomPhotos.length)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {activeRoomPhotos.length > 0 && !isManageMode && (
                      <button
                        type="button"
                        onClick={() => setIsManageMode(true)}
                        className="rounded-full border border-zinc-300 dark:border-zinc-700 px-3.5 py-1.5 text-xs font-medium hover:border-zinc-900 dark:hover:border-zinc-300 transition cursor-pointer"
                      >
                        {t("photo_tour_manage_photos", "Manage photos")}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setActiveModal({ type: "add-photos-options", roomId: activeRoom.id })}
                      className="size-9 rounded-full border border-zinc-300 dark:border-zinc-700 hover:border-zinc-900 dark:hover:border-zinc-300 flex items-center justify-center text-base font-medium transition cursor-pointer"
                      title={t("photo_tour_add_photos", "Add photos")}
                      aria-label={t("photo_tour_add_photos", "Add photos")}
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Empty Room State */}
                {activeRoomPhotos.length === 0 ? (
                  <div className="rounded-2xl border-2 border-dashed border-zinc-300 dark:border-zinc-700 p-10 sm:p-14 flex flex-col items-center justify-center text-center space-y-4">
                    <RoomIllustration type={activeRoom.type} size="lg" />
                    <div>
                      <h3 className="text-base font-medium text-zinc-900 dark:text-zinc-100">
                        {t("photo_tour_empty_room_title", "No photos in this room yet")}
                      </h3>
                      <p className="text-xs font-normal text-zinc-500 dark:text-zinc-400 max-w-sm mt-1">
                        {t(
                          "photo_tour_empty_room_desc",
                          "Upload photos from your device or choose existing photos from Additional photos."
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveModal({ type: "add-photos-options", roomId: activeRoom.id })}
                      className="rounded-lg border border-zinc-900 dark:border-zinc-100 px-5 py-2 text-xs font-medium text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                    >
                      {t("photo_tour_add_photo", "Add photo")}
                    </button>
                  </div>
                ) : (
                  /* Photo Grid */
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {activeRoomPhotos.map((url) => {
                      const isSelected = selectedPhotoUrls.has(url);
                      const isCover = photos[0] === url;
                      const desc = getPhotoDescription(url);

                      return (
                        <div
                          key={url}
                          onClick={() => {
                            if (isManageMode) {
                              togglePhotoSelection(url);
                            } else {
                              handleOpenPhotoEditor(url);
                            }
                          }}
                          className={`group relative aspect-[4/3] rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-800 cursor-pointer border transition ${isSelected
                            ? "border-zinc-950 dark:border-zinc-100 ring-2 ring-zinc-950/20 dark:ring-zinc-100/30"
                            : "border-transparent hover:border-zinc-300 dark:hover:border-zinc-700"
                            }`}
                        >
                          <img
                            src={url}
                            alt=""
                            className="size-full object-cover group-hover:scale-[1.02] transition duration-200"
                            loading="lazy"
                          />

                          {/* Cover Photo Badge */}
                          {isCover && (
                            <div className="absolute top-2.5 left-2.5 z-10 rounded-full bg-zinc-900/90 backdrop-blur-xs text-white px-2.5 py-0.5 text-[10px] font-medium shadow-xs">
                              {t("host_cover_photo", "Cover photo")}
                            </div>
                          )}

                          {/* Selection Checkmark Overlay */}
                          {isManageMode && (
                            <div className="absolute top-2.5 right-2.5 z-10">
                              <div
                                className={`size-6 rounded-full flex items-center justify-center text-xs font-medium border shadow-xs transition ${isSelected
                                  ? "bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900"
                                  : "bg-white/90 text-transparent border-zinc-300 hover:border-zinc-500"
                                  }`}
                              >
                                ✓
                              </div>
                            </div>
                          )}

                          {/* Description indicator snippet on hover */}
                          {desc && !isManageMode && (
                            <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/60 to-transparent p-2.5 pt-6 text-white text-[11px] font-normal truncate opacity-0 group-hover:opacity-100 transition">
                              {desc}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Additional Room Details Links with live summaries */}
                {activeRoom.id !== "UNASSIGNED" && (
                  <div className="pt-6 border-t border-zinc-200 dark:border-zinc-800 space-y-1.5">
                    {/* Sleeping arrangements (for bedrooms or rooms with beds) */}
                    {(activeRoom.type === "BEDROOM" || (activeRoom.beds && activeRoom.beds.length > 0)) && (
                      <div
                        onClick={() => handleOpenDetailTab("sleeping")}
                        className={`flex items-center justify-between p-3.5 rounded-xl transition cursor-pointer select-none ${
                          activeDetailTab === "sleeping"
                            ? "bg-zinc-100 dark:bg-zinc-800 shadow-2xs"
                            : "hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                        }`}
                      >
                        <div>
                          <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                            {t("host_sleeping_arrangements_title", "Sleeping arrangements")}
                          </p>
                          <p className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400 mt-0.5">
                            {activeRoom.beds && activeRoom.beds.length > 0
                              ? formatRoomBeds(activeRoom.beds)
                              : t("photo_tour_add_details", "Add details")}
                          </p>
                        </div>
                        <svg className="size-4 text-zinc-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="m9 5 7 7-7 7" />
                        </svg>
                      </div>
                    )}

                    {/* Privacy info */}
                    <div
                      onClick={() => handleOpenDetailTab("privacy")}
                      className={`flex items-center justify-between p-3.5 rounded-xl transition cursor-pointer select-none ${
                        activeDetailTab === "privacy"
                          ? "bg-zinc-100 dark:bg-zinc-800 shadow-2xs"
                          : "hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                      }`}
                    >
                      <div>
                        <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                          {t("photo_tour_privacy_info", "Privacy info")}
                        </p>
                        <p className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {activeRoom.hasPrivateBathroom
                            ? t("room_panel_private_bathroom_title", "Private attached bathroom")
                            : activeRoom.privacy?.hasDoorLock
                            ? t("room_panel_door_lock_title", "Lock on room door")
                            : t("photo_tour_add_details", "Add details")}
                        </p>
                      </div>
                      <svg className="size-4 text-zinc-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m9 5 7 7-7 7" />
                      </svg>
                    </div>

                    {/* Amenities */}
                    <div
                      onClick={() => handleOpenDetailTab("amenities")}
                      className={`flex items-center justify-between p-3.5 rounded-xl transition cursor-pointer select-none ${
                        activeDetailTab === "amenities"
                          ? "bg-zinc-100 dark:bg-zinc-800 shadow-2xs"
                          : "hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                      }`}
                    >
                      <div>
                        <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                          {t("host_amenities_heading", "Amenities")}
                        </p>
                        <p className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {activeRoom.amenities && activeRoom.amenities.length > 0
                            ? activeRoom.amenities.length === 1
                              ? t("photo_tour_amenity_count_single", { count: activeRoom.amenities.length }, "{count} amenity")
                              : t("photo_tour_amenity_count_plural", { count: activeRoom.amenities.length }, "{count} amenities")
                            : t("photo_tour_add_details", "Add details")}
                        </p>
                      </div>
                      <svg className="size-4 text-zinc-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m9 5 7 7-7 7" />
                      </svg>
                    </div>

                    {/* Accessibility features */}
                    <div
                      onClick={() => handleOpenDetailTab("accessibility")}
                      className={`flex items-center justify-between p-3.5 rounded-xl transition cursor-pointer select-none ${
                        activeDetailTab === "accessibility"
                          ? "bg-zinc-100 dark:bg-zinc-800 shadow-2xs"
                          : "hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                      }`}
                    >
                      <div>
                        <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                          {t("host_accessibility_features_title", "Accessibility features")}
                        </p>
                        <p className="text-[11px] font-normal text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {activeRoom.accessibilityFeatures && activeRoom.accessibilityFeatures.length > 0
                            ? activeRoom.accessibilityFeatures.length === 1
                              ? t("photo_tour_feature_count_single", { count: activeRoom.accessibilityFeatures.length }, "{count} feature")
                              : t("photo_tour_feature_count_plural", { count: activeRoom.accessibilityFeatures.length }, "{count} features")
                            : t("photo_tour_add_details", "Add details")}
                        </p>
                      </div>
                      <svg className="size-4 text-zinc-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m9 5 7 7-7 7" />
                      </svg>
                    </div>
                  </div>
                )}

                {/* Delete Room or Space */}
                {activeRoom.id !== "UNASSIGNED" && (
                  <div className="pt-4">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal({
                          type: "confirm-delete-room",
                          roomId: activeRoom.id,
                          roomName: getRoomDisplayName(activeRoom),
                        });
                      }}
                      className="inline-flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 transition cursor-pointer"
                    >
                      <svg className="size-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                      <span>{t("photo_tour_delete_room_btn", "Delete room or space")}</span>
                    </button>
                  </div>
                )}
              </main>
            </div>
          )}
        </>
      )}

      {/* ─────────────────────────────────────────────────────────────
          VIEW 3: ALL PHOTOS GALLERY (Phase 4)
         ───────────────────────────────────────────────────────────── */}
      {viewMode === "all-photos" && (
        <div className="max-w-6xl mx-auto px-4 py-6 sm:px-8 space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setViewMode("overview");
                  setIsManageMode(false);
                }}
                className="size-9 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center transition cursor-pointer"
                aria-label={t("photo_tour_back_to_tour", "Back to Photo tour")}
              >
                <svg className="size-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m15 19-7-7 7-7" />
                </svg>
              </button>
              <div>
                <h1 className="text-2xl font-medium tracking-tight">
                  {t("photo_tour_all_photos_title", "All photos")}
                </h1>
                <p className="text-xs font-normal text-zinc-500 dark:text-zinc-400">
                  {formatPhotoCount(photos.length)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {!isManageMode && photos.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsManageMode(true)}
                  className="rounded-full border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-xs font-medium hover:border-zinc-900 dark:hover:border-zinc-300 transition cursor-pointer"
                >
                  {t("photo_tour_manage_photos", "Manage photos")}
                </button>
              )}

              <button
                type="button"
                onClick={() => triggerUpload(null)}
                className="rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 px-4 py-2 text-xs font-medium hover:bg-black transition cursor-pointer flex items-center gap-1.5"
              >
                <span>+</span>
                <span>{t("photo_tour_add_photos", "Add photos")}</span>
              </button>
            </div>
          </div>

          {/* Photo Grid */}
          {photos.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-zinc-300 dark:border-zinc-700 p-12 text-center space-y-3">
              <RoomIllustration type="UNASSIGNED" size="lg" />
              <h3 className="text-base font-medium">{t("photo_tour_no_photos_yet", "No photos yet")}</h3>
              <p className="text-xs font-normal text-zinc-500">
                {t("photo_tour_no_photos_desc", "Upload your listing photos to start creating your photo tour.")}
              </p>
              <button
                type="button"
                onClick={() => triggerUpload(null)}
                className="rounded-lg bg-zinc-900 text-white px-4 py-2 text-xs font-medium hover:bg-black transition cursor-pointer"
              >
                {t("photo_tour_upload_photos", "Upload photos")}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {photos.map((url, idx) => {
                const isSelected = selectedPhotoUrls.has(url);
                const isCover = idx === 0;
                const assignment = assignmentByUrl.get(url);
                const roomLabel = assignment?.roomLabel
                  ? getRoomDisplayName({ name: assignment.roomLabel ?? undefined, type: assignment.roomType ?? undefined })
                  : assignment?.roomType
                    ? getCategoryLabel(assignment.roomType)
                    : t("photo_tour_additional_photos", "Additional photos");

                return (
                  <div
                    key={url}
                    onClick={() => {
                      if (isManageMode) {
                        togglePhotoSelection(url);
                      } else {
                        handleOpenPhotoEditor(url);
                      }
                    }}
                    className={`group relative aspect-[4/3] rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-800 cursor-pointer border transition ${isSelected
                      ? "border-zinc-950 dark:border-zinc-100 ring-2 ring-zinc-950/20 dark:ring-zinc-100/30"
                      : "border-transparent hover:border-zinc-300 dark:hover:border-zinc-700"
                      }`}
                  >
                    <img
                      src={url}
                      alt=""
                      className="size-full object-cover group-hover:scale-[1.02] transition duration-200"
                      loading="lazy"
                    />

                    {/* Cover Photo Badge */}
                    {isCover && (
                      <div className="absolute top-2.5 left-2.5 z-10 rounded-full bg-zinc-900/90 backdrop-blur-xs text-white px-2.5 py-0.5 text-[10px] font-medium shadow-xs">
                        {t("host_cover_photo", "Cover photo")}
                      </div>
                    )}

                    {/* Room Tag in bottom corner */}
                    <div className="absolute bottom-2 left-2 z-10 rounded-md bg-black/60 backdrop-blur-xs text-white px-2 py-0.5 text-[10px] font-normal truncate max-w-[85%]">
                      {roomLabel}
                    </div>

                    {/* Selection Checkmark */}
                    {isManageMode && (
                      <div className="absolute top-2.5 right-2.5 z-10">
                        <div
                          className={`size-6 rounded-full flex items-center justify-center text-xs font-medium border shadow-xs transition ${isSelected
                            ? "bg-zinc-900 text-white border-zinc-900 dark:bg-zinc-100 dark:text-zinc-900"
                            : "bg-white/90 text-transparent border-zinc-300 hover:border-zinc-500"
                            }`}
                        >
                          ✓
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          COORDINATED MODAL OVERLAY PORTAL
          - Portals directly to document.body
          - z-9999 completely covers and dims global navbar
          - Exactly ONE modal rendered at any time (zero stacking conflicts)
          - Locks body scroll automatically
          - Escape key and backdrop click supported
         ───────────────────────────────────────────────────────────── */}
      {activeModal.type !== "none" && (
        <ModalOverlay
          isOpen={true}
          onClose={handleCloseModal}
          className="fixed inset-0 z-9999 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200"
        >
          {/* 1. PHOTO DETAIL MODAL */}
          {activeModal.type === "photo-detail" && (
            <div
              className="w-full max-w-4xl max-h-[92vh] rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                >
                  <svg className="size-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m15 19-7-7 7-7" />
                  </svg>
                  <span>{t("common_back", "Back")}</span>
                </button>

                <span className="text-xs font-medium text-zinc-500">
                  {t("photo_tour_photo_of_total", { current: activeModal.photoIndex + 1, total: photos.length }, `Photo ${activeModal.photoIndex + 1} of ${photos.length}`)}
                </span>

                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="size-7 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-sm font-medium transition cursor-pointer"
                  aria-label={t("photo_tour_close_details_aria", "Close photo details")}
                >
                  ✕
                </button>
              </div>

              {/* Split Editor Body */}
              <div className="flex-1 flex flex-col md:flex-row overflow-y-auto">
                {/* Left Image Preview */}
                <div className="flex-1 bg-zinc-950 p-6 flex flex-col items-center justify-center min-h-[300px] relative">
                  <img
                    src={activeModal.photoUrl}
                    alt=""
                    className="max-h-[55vh] w-auto max-w-full rounded-xl object-contain shadow-md"
                  />

                  {photos.length > 1 && (
                    <>
                      <button
                        type="button"
                        disabled={activeModal.photoIndex === 0}
                        onClick={() => handleNavigatePhoto("prev")}
                        className="absolute left-3 top-1/2 -translate-y-1/2 size-9 rounded-full bg-white/80 hover:bg-white text-zinc-900 flex items-center justify-center disabled:opacity-20 disabled:cursor-not-allowed shadow-md cursor-pointer transition"
                        aria-label={t("photo_tour_prev_photo_aria", "Previous photo")}
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        disabled={activeModal.photoIndex === photos.length - 1}
                        onClick={() => handleNavigatePhoto("next")}
                        className="absolute right-3 top-1/2 -translate-y-1/2 size-9 rounded-full bg-white/80 hover:bg-white text-zinc-900 flex items-center justify-center disabled:opacity-20 disabled:cursor-not-allowed shadow-md cursor-pointer transition"
                        aria-label={t("photo_tour_next_photo_aria", "Next photo")}
                      >
                        →
                      </button>
                    </>
                  )}
                </div>

                {/* Right Controls */}
                <div className="w-full md:w-80 border-t md:border-t-0 md:border-l border-zinc-200 dark:border-zinc-800 p-5 flex flex-col justify-between space-y-4 shrink-0">
                  <div className="space-y-4">
                    {/* Move photo action: switches modal state cleanly */}
                    <div>
                      {(() => {
                        const curAssignment = assignmentByUrl.get(activeModal.photoUrl);
                        const curRoomName = curAssignment?.roomLabel
      ? getRoomDisplayName({ name: curAssignment.roomLabel ?? undefined, type: curAssignment.roomType ?? undefined })
      : curAssignment?.roomType
        ? getCategoryLabel(curAssignment.roomType)
        : t("photo_tour_additional_photos", "Additional photos");
                        return (
                          <button
                            type="button"
                            onClick={handleOpenMoveFromDetail}
                            className="text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <span>{t("photo_tour_move_from", { room: curRoomName }, `Move from ${curRoomName}?`)}</span>
                            <span className="text-zinc-400">›</span>
                          </button>
                        );
                      })()}
                    </div>

                    {/* Make Cover Button */}
                    {activeModal.photoIndex !== 0 && (
                      <button
                        type="button"
                        onClick={() => handleMakeCoverPhoto(activeModal.photoUrl)}
                        className="w-full rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-xs font-medium hover:border-zinc-900 dark:hover:border-zinc-300 transition cursor-pointer text-left flex items-center justify-between"
                      >
                        <span>{t("photo_tour_set_cover_btn", "Set as primary cover photo")}</span>
                        <span className="text-zinc-400">★</span>
                      </button>
                    )}

                    {/* Description Box */}
                    <div className="space-y-1.5 pt-2">
                      <label className="block text-xs font-medium text-zinc-900 dark:text-zinc-100">
                        {t("photo_tour_add_desc_label", "Add a description for this room or space")}
                      </label>
                      <p className="text-[11px] font-normal text-zinc-500">
                        {t("photo_tour_chars_available", { count: 250 - editDescription.length }, `${250 - editDescription.length} characters available`)}
                      </p>
                      <textarea
                        value={editDescription}
                        maxLength={250}
                        onChange={(e) => setEditDescription(e.target.value)}
                        placeholder={t("photo_tour_desc_placeholder", "e.g. Spacious dining area with seating for six...")}
                        rows={4}
                        className="w-full rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 p-3 text-xs font-normal outline-none focus:border-zinc-900 dark:focus:border-zinc-100 resize-none"
                      />
                    </div>
                  </div>

                  {/* Bottom Actions */}
                  <div className="flex items-center justify-between pt-4 border-t border-zinc-200 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal({
                          type: "confirm-delete-photos",
                          photoUrls: [activeModal.photoUrl],
                          returnToPhotoIndex: activeModal.photoIndex,
                        });
                      }}
                      className="p-2 rounded-lg text-zinc-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
                      title={t("photo_tour_delete_photo", "Delete photo")}
                    >
                      <svg className="size-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>

                    <button
                      type="button"
                      onClick={handleSaveDescription}
                      className="rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 px-5 py-2 text-xs font-medium hover:bg-black transition cursor-pointer"
                    >
                      {t("common_save", "Save")}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. MOVE PHOTOS MODAL */}
          {activeModal.type === "move-photos" && (
            <div
              className="w-full max-w-xl max-h-[85vh] rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between p-5 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
                <div className="flex items-center gap-3">
                  {/* Back button if opened from Photo Detail */}
                  {/* title="Back to photo details" */}
                  {activeModal.returnToPhotoIndex !== null && activeModal.returnToPhotoIndex !== undefined && (
                    <button
                      type="button"
                      onClick={() => {
                        const returnIdx = activeModal.returnToPhotoIndex!;
                        setActiveModal({
                          type: "photo-detail",
                          photoUrl: photos[returnIdx],
                          photoIndex: returnIdx,
                        });
                      }}
                      className="size-8 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-sm font-medium transition cursor-pointer"
                      title={t("photo_tour_back_to_photo_details", "Back to photo details")}
                      aria-label={t("photo_tour_back_to_photo_details", "Back to photo details")}
                    >
                      ←
                    </button>
                  )}
                  <div>
                    <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-100">
                      {activeModal.photoUrls.length === 1
                        ? t("photo_tour_move_photo_single", "Move photo")
                        : t("photo_tour_move_photos_plural", "Move photos")}
                    </h2>
                    <p className="text-xs font-normal text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {activeModal.photoUrls.length === 1
                        ? t("photo_tour_move_choose_single", "Choose a room or space for this photo.")
                        : t(
                            "photo_tour_move_choose_plural",
                            { count: activeModal.photoUrls.length },
                            "Choose a room or space for {count} photos."
                          )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="size-8 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-sm font-medium transition cursor-pointer"
                  aria-label={t("host_close", "Close")}
                >
                  ✕
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto p-5 space-y-6 custom-scrollbar">
                {/* Existing Rooms Section */}
                <div className="space-y-3">
                  <h4 className="text-xs font-medium text-zinc-500 uppercase tracking-wider">
                    {t("photo_tour_existing_rooms", "Existing rooms or spaces")}
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {consolidatedRooms.map((r) => {
                      const isSelected = moveTargetRoomId === r.id && !moveTargetCategory;
                      const rPhotos = photosByRoomId.get(r.id) || [];
                      const firstImg = rPhotos[0];

                      return (
                        <div
                          key={r.id}
                          onClick={() => {
                            setMoveTargetRoomId(r.id);
                            setMoveTargetCategory(null);
                          }}
                          className={`relative rounded-xl p-3 flex flex-col items-center justify-center text-center cursor-pointer transition border ${isSelected
                            ? "border-2 border-zinc-900 dark:border-zinc-100 bg-zinc-100 dark:bg-zinc-800"
                            : "border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/60 hover:border-zinc-300"
                            }`}
                        >
                          {isSelected && (
                            <div className="absolute top-2 right-2 size-4 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center text-[10px] font-medium">
                              ✓
                            </div>
                          )}
                          <div className="size-10 rounded-lg overflow-hidden bg-zinc-200 dark:bg-zinc-700 flex items-center justify-center mb-1.5">
                            {firstImg ? (
                              <img src={firstImg} alt="" className="size-full object-cover" />
                            ) : (
                              <RoomIllustration type={r.type} size="sm" />
                            )}
                          </div>
                          <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate w-full">
                            {getRoomDisplayName(r)}
                          </span>
                          <span className="text-[10px] text-zinc-500">
                            {formatPhotoCount(rPhotos.length)}
                          </span>
                        </div>
                      );
                    })}

                    {/* Additional Photos Card */}
                    <div
                      onClick={() => {
                        setMoveTargetRoomId("UNASSIGNED");
                        setMoveTargetCategory(null);
                      }}
                      className={`relative rounded-xl p-3 flex flex-col items-center justify-center text-center cursor-pointer transition border ${moveTargetRoomId === "UNASSIGNED" && !moveTargetCategory
                        ? "border-2 border-zinc-900 dark:border-zinc-100 bg-zinc-100 dark:bg-zinc-800"
                        : "border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/60 hover:border-zinc-300"
                        }`}
                    >
                      {moveTargetRoomId === "UNASSIGNED" && !moveTargetCategory && (
                        <div className="absolute top-2 right-2 size-4 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center text-[10px] font-medium">
                          ✓
                        </div>
                      )}
                      <div className="size-10 rounded-lg overflow-hidden bg-zinc-200 dark:bg-zinc-700 flex items-center justify-center mb-1.5">
                        {additionalPhotos[0] ? (
                          <img src={additionalPhotos[0]} alt="" className="size-full object-cover" />
                        ) : (
                          <RoomIllustration type="UNASSIGNED" size="sm" />
                        )}
                      </div>
                      <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate w-full">
                        {t("photo_tour_additional_photos", "Additional photos")}
                      </span>
                      <span className="text-[10px] text-zinc-500">
                        {formatPhotoCount(additionalPhotos.length)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Add a New Room Section */}
                <div className="space-y-3 pt-2">
                  <h4 className="text-xs font-medium text-zinc-500 uppercase tracking-wider">
                    {t("photo_tour_or_add_new_room", "Or add a new room or space")}
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {CATEGORY_ITEMS.slice(0, 9).map((cat) => {
                      const isSelected = moveTargetCategory === cat.id;
                      return (
                        <div
                          key={cat.id}
                          onClick={() => {
                            setMoveTargetCategory(cat.id);
                            setMoveTargetRoomId(null);
                          }}
                          className={`relative rounded-xl p-3 flex flex-col items-center justify-center text-center cursor-pointer transition border ${isSelected
                            ? "border-2 border-zinc-900 dark:border-zinc-100 bg-zinc-100 dark:bg-zinc-800"
                            : "border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/60 hover:border-zinc-300"
                            }`}
                        >
                          {isSelected && (
                            <div className="absolute top-2 right-2 size-4 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center text-[10px] font-medium">
                              ✓
                            </div>
                          )}
                          <RoomIllustration type={cat.id} size="sm" />
                          <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 mt-2 truncate w-full">
                            {getCategoryLabel(cat.id, cat.label)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="flex items-center justify-between p-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 shrink-0">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-4 py-2 text-xs font-medium text-zinc-600 hover:text-zinc-900 cursor-pointer"
                >
                  {t("host_cancel", "Cancel")}
                </button>
                <button
                  type="button"
                  onClick={handleExecuteMove}
                  disabled={!moveTargetRoomId && !moveTargetCategory}
                  className="rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 px-5 py-2 text-xs font-medium hover:bg-black disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  {t("photo_tour_move", "Move")}
                </button>
              </div>
            </div>
          )}

          {/* 3. ADD ROOM OR SPACE MODAL */}
          {activeModal.type === "add-room" && (
            <div
              className="w-full max-w-xl max-h-[85vh] rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
              role="dialog"
              aria-modal="true"
              aria-labelledby="add-room-title"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between p-5 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
                <h2 id="add-room-title" className="text-lg font-medium text-zinc-900 dark:text-zinc-100">
                  {t("photo_tour_choose_room_title", "Choose a room or space")}
                </h2>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  aria-label={t("host_close", "Close")}
                  className="size-8 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-sm font-medium transition cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="px-5 pt-4 pb-2 shrink-0">
                <div className="relative">
                  <input
                    type="text"
                    placeholder={t("photo_tour_search_room_types", "Search room types...")}
                    value={addRoomSearch}
                    onChange={(e) => setAddRoomSearch(e.target.value)}
                    className="w-full h-10 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 pl-9 text-xs font-normal outline-none focus:border-zinc-900 dark:focus:border-zinc-100"
                  />
                  <svg
                    className="size-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.3-4.3" />
                  </svg>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-5 pt-2 custom-scrollbar">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {filteredCategories.map((cat) => {
                    const isSelected = selectedCategoryToAdd === cat.id;
                    return (
                      <div
                        key={cat.id}
                        onClick={() => setSelectedCategoryToAdd(cat.id)}
                        className={`relative rounded-xl p-3 flex flex-col items-center justify-center text-center cursor-pointer transition border ${isSelected
                          ? "border-2 border-zinc-900 dark:border-zinc-100 bg-zinc-100 dark:bg-zinc-800"
                          : "border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 hover:border-zinc-300"
                          }`}
                      >
                        {isSelected && (
                          <div className="absolute top-2 right-2 size-4 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 flex items-center justify-center text-[10px] font-medium">
                            ✓
                          </div>
                        )}
                        <RoomIllustration type={cat.id} size="sm" />
                        <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 mt-2 truncate w-full">
                          {getCategoryLabel(cat.id, cat.label)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between p-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 shrink-0">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-4 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 transition cursor-pointer"
                >
                  {t("host_cancel", "Cancel")}
                </button>
                <button
                  type="button"
                  onClick={handleCreateRoom}
                  disabled={!selectedCategoryToAdd}
                  className="rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 px-5 py-2 text-xs font-medium hover:bg-black disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  {t("host_next", "Next")}
                </button>
              </div>
            </div>
          )}

          {/* 4. ADD PHOTOS OPTIONS MODAL */}
          {activeModal.type === "add-photos-options" && (
            <div
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150"
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-medium">{t("photo_tour_add_photos", "Add photos")}</h3>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  aria-label={t("host_close", "Close")}
                  className="size-7 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-sm font-medium transition cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const roomTarget = activeModal.roomId;
                    setActiveModal({ type: "none" });
                    triggerUpload(roomTarget);
                  }}
                  className="w-full flex items-center justify-between p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="size-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center">
                      <svg className="size-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8-4-4m0 0L8 8m4-4v12" />
                      </svg>
                    </div>
                    <div>
                      <p className="text-xs font-medium">{t("photo_tour_upload_device", "Upload from your device")}</p>
                      <p className="text-[11px] font-normal text-zinc-500">
                        {t("photo_tour_upload_device_hint", "JPEG, PNG, WebP up to 10 MB")}
                      </p>
                    </div>
                  </div>
                  <svg className="size-4 text-zinc-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m9 5 7 7-7 7" />
                  </svg>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (activeRoom) {
                      setActiveModal({
                        type: "choose-from-additional",
                        targetRoomId: activeRoom.id,
                        targetRoomName: getRoomDisplayName(activeRoom),
                      });
                    }
                  }}
                  disabled={additionalPhotos.length === 0}
                  className="w-full flex items-center justify-between p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed transition text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="size-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center">
                      <svg className="size-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <rect x="3" y="3" width="18" height="18" rx="2" strokeLinecap="round" strokeLinejoin="round" />
                        <circle cx="8.5" cy="8.5" r="1.5" />
                        <path d="m21 15-5-5L5 21" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </div>
                    <div>
                      <p className="text-xs font-medium">{t("photo_tour_choose_additional", "Choose from Additional photos")}</p>
                      <p className="text-[11px] font-normal text-zinc-500">
                        {additionalPhotos.length === 1
                          ? t("photo_tour_available_single", { count: additionalPhotos.length }, "{count} photo available")
                          : t("photo_tour_available_plural", { count: additionalPhotos.length }, "{count} photos available")}
                      </p>
                    </div>
                  </div>
                  <svg className="size-4 text-zinc-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m9 5 7 7-7 7" />
                  </svg>
                </button>
              </div>
            </div>
          )}

          {/* 5. CHOOSE FROM ADDITIONAL PHOTOS MODAL */}
          {activeModal.type === "choose-from-additional" && (
            <div
              className="w-full max-w-xl max-h-[85vh] rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150"
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between p-5 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
                <div>
                  <h3 className="text-base font-medium">{t("photo_tour_choose_additional", "Choose from Additional photos")}</h3>
                  <p className="text-xs font-normal text-zinc-500">
                    {t(
                      "photo_tour_select_for_room",
                      { room: activeModal.targetRoomName },
                      "Select photos to move into {room}"
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  aria-label={t("host_close", "Close")}
                  className="size-7 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-sm font-medium transition cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {additionalPhotos.map((url) => {
                    const isChecked = selectedAdditionalUrls.has(url);
                    return (
                      <div
                        key={url}
                        onClick={() => {
                          setSelectedAdditionalUrls((prev) => {
                            const next = new Set(prev);
                            if (next.has(url)) next.delete(url);
                            else next.add(url);
                            return next;
                          });
                        }}
                        className={`group relative aspect-[4/3] rounded-xl overflow-hidden cursor-pointer border transition ${isChecked
                          ? "border-2 border-zinc-900 ring-2 ring-zinc-900/20"
                          : "border-zinc-200 dark:border-zinc-700"
                          }`}
                      >
                        <img src={url} alt="" className="size-full object-cover" />
                        <div className="absolute top-2 right-2">
                          <div
                            className={`size-5 rounded-full flex items-center justify-center text-[10px] font-medium border shadow-xs transition ${isChecked
                              ? "bg-zinc-900 text-white border-zinc-900"
                              : "bg-white/90 text-transparent border-zinc-300"
                              }`}
                          >
                            ✓
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between p-4 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 shrink-0">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-4 py-2 text-xs font-medium text-zinc-600 hover:text-zinc-900 cursor-pointer"
                >
                  {t("host_cancel", "Cancel")}
                </button>
                <button
                  type="button"
                  onClick={handleMoveFromAdditionalToActive}
                  disabled={selectedAdditionalUrls.size === 0}
                  className="rounded-lg bg-zinc-900 text-white px-5 py-2 text-xs font-medium hover:bg-black disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  {selectedAdditionalUrls.size > 0
                    ? t("photo_tour_add_with_count", { count: selectedAdditionalUrls.size }, "Add ({count})")
                    : t("host_add", "Add")}
                </button>
              </div>
            </div>
          )}

          {/* 6. CONFIRM DELETE ROOM MODAL */}
          {activeModal.type === "confirm-delete-room" && (
            <div
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150"
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-medium">
                {t("photo_tour_delete_room_title", { name: activeModal.roomName }, "Delete {name}?")}
              </h3>
              <p className="text-xs font-normal text-zinc-500">
                {t(
                  "photo_tour_delete_room_desc",
                  "Photos currently in this room will not be deleted; they will be moved to Additional photos."
                )}
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="px-3.5 py-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 cursor-pointer"
                >
                  {t("host_cancel", "Cancel")}
                </button>
                <button
                  type="button"
                  onClick={handleDeleteRoom}
                  className="rounded-lg bg-rose-600 text-white px-4 py-1.5 text-xs font-medium hover:bg-rose-700 transition cursor-pointer"
                >
                  {t("photo_tour_delete_room_confirm", "Delete room")}
                </button>
              </div>
            </div>
          )}

          {/* 7. CONFIRM DELETE PHOTOS MODAL */}
          {activeModal.type === "confirm-delete-photos" && (
            <div
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl p-5 space-y-4 animate-in fade-in zoom-in-95 duration-150"
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-base font-medium">
                {activeModal.photoUrls.length === 1
                  ? t("photo_tour_delete_photos_title_single", { count: activeModal.photoUrls.length }, "Delete {count} photo?")
                  : t("photo_tour_delete_photos_title_plural", { count: activeModal.photoUrls.length }, "Delete {count} photos?")}
              </h3>
              <p className="text-xs font-normal text-zinc-500">
                {t(
                  "photo_tour_delete_photos_desc",
                  "This will permanently remove the photo(s) from your listing. This action cannot be undone."
                )}
              </p>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (activeModal.returnToPhotoIndex !== null && activeModal.returnToPhotoIndex !== undefined) {
                      const idx = activeModal.returnToPhotoIndex;
                      setActiveModal({
                        type: "photo-detail",
                        photoUrl: photos[idx],
                        photoIndex: idx,
                      });
                    } else {
                      handleCloseModal();
                    }
                  }}
                  className="px-3.5 py-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 cursor-pointer"
                >
                  {t("host_cancel", "Cancel")}
                </button>
                <button
                  type="button"
                  onClick={handleDeleteSelectedPhotos}
                  className="rounded-lg bg-rose-600 text-white px-4 py-1.5 text-xs font-medium hover:bg-rose-700 transition cursor-pointer"
                >
                  {t("host_delete", "Delete")}
                </button>
              </div>
            </div>
          )}
        </ModalOverlay>
      )}
    </div>
  );
}
