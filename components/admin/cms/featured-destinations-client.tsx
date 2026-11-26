"use client";

/* eslint-disable @next/next/no-img-element -- destination covers can be hosted by the configured media provider. */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { toast } from "@/components/ui/toast";
import { CmsMediaPickerModal } from "@/components/admin/cms/cms-media-picker-modal";
import { CountrySelect } from "@/components/admin/cms/country-select";
import { CitySelect } from "@/components/admin/cms/city-select";
import { PERMISSIONS, hasPermission } from "@/lib/permissions/permissions";
import {
  FD_CARD_CLASS,
  FD_DIRECTORY_ASIDE_CLASS,
  FD_HEADER_SHELL_CLASS,
  FD_MAIN_GRID_CLASS,
  FD_PAGE_CONTAINER_CLASS,
  FeaturedDestinationsDirectoryListSkeleton,
  FeaturedDestinationsSkeleton,
} from "@/components/admin/cms/featured-destinations-skeleton";

type Mode = "AUTOMATIC" | "MANUAL" | "HYBRID";
type DirectoryTab = "ALL" | "WITH_LISTINGS" | "WITHOUT_LISTINGS" | "FEATURED";
type City = {
  destinationId?: string;
  name: string;
  country: string;
  countryCode?: string;
  region?: string;
  description?: string;
  slug: string;
  imageUrl?: string;
  latitude?: number;
  longitude?: number;
  priority: number;
};
type DirectoryItem = {
  key: string;
  destinationId?: string;
  name: string;
  displayTitle?: string;
  country: string;
  countryCode: string;
  region?: string;
  slug: string;
  imageUrl: string;
  description?: string;
  latitude?: number;
  longitude?: number;
  listingCount: number;
  isActive: boolean;
};
type DestinationSeoOverride = {
  metaTitle?: string;
  metaDescription?: string;
  ogImageUrl?: string;
};

type Configuration = {
  title: string;
  subtitle: string;
  enabled: boolean;
  selectionMode: Mode;
  maxDestinations: number;
  minListingCount: number;
  imageOverrides: Record<string, string>;
  destinationSeo?: Record<string, DestinationSeoOverride>;
  cities: City[];
};
type Content = {
  id: string;
  status: "DRAFT" | "PUBLISHED" | "UNPUBLISHED" | "SCHEDULED";
  draftVersionNumber: number | null;
  publishedVersionNumber: number | null;
  publishedAt: string | null;
} | null;

const DEFAULT_CONFIGURATION: Configuration = {
  title: "Trending destinations",
  subtitle: "",
  enabled: true,
  selectionMode: "AUTOMATIC",
  maxDestinations: 6,
  minListingCount: 1,
  imageOverrides: {},
  cities: [],
};
const DESTINATION_FALLBACK_IMAGE = "/images/home/hero-banner.png";

const SELECTION_MODE_META: Array<{
  mode: Mode;
  label: string;
  badge: string;
  description: string;
}> = [
  {
    mode: "AUTOMATIC",
    label: "Automatic",
    badge: "Inventory ranked",
    description: "Ranks eligible cities automatically by live active listing count.",
  },
  {
    mode: "MANUAL",
    label: "Manual",
    badge: "Curated order",
    description: "Displays only your pinned destinations in the exact priority order below.",
  },
  {
    mode: "HYBRID",
    label: "Hybrid",
    badge: "Pinned + Auto",
    description: "Leads with your pinned destinations, then fills remaining slots automatically.",
  },
];

const DIRECTORY_TABS: Array<{ id: DirectoryTab; label: string }> = [
  { id: "ALL", label: "All" },
  { id: "WITH_LISTINGS", label: "With stays" },
  { id: "WITHOUT_LISTINGS", label: "No stays" },
  { id: "FEATURED", label: "Pinned" },
];

function hasDestinationCover(imageUrl?: string | null) {
  return Boolean(imageUrl && imageUrl !== DESTINATION_FALLBACK_IMAGE);
}

function errorMessage(payload: unknown, fallback: string) {
  if (!payload || typeof payload !== "object") return fallback;
  const data = payload as { error?: string | { message?: string }; message?: string };
  return typeof data.error === "string" ? data.error : data.error?.message || data.message || fallback;
}

function cityKey(city: Pick<City | DirectoryItem, "destinationId" | "name" | "countryCode" | "country">) {
  return city.destinationId || `${city.countryCode || city.country}`.toLocaleLowerCase() + `::${city.name.toLocaleLowerCase()}`;
}

function formatPublishedDate(value?: string | null) {
  if (!value) return "Never published";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Recently";
  return parsed.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function statusPillMeta(content: Content) {
  if (!content) {
    return {
      label: "Not saved",
      dotClass: "bg-zinc-400",
      badgeClass:
        "border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
    };
  }
  switch (content.status) {
    case "PUBLISHED":
      return {
        label: "Published",
        dotClass: "bg-emerald-500",
        badgeClass:
          "border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300",
      };
    case "SCHEDULED":
      return {
        label: "Scheduled",
        dotClass: "bg-sky-500",
        badgeClass:
          "border-sky-200/80 bg-sky-50 text-sky-700 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-sky-300",
      };
    case "UNPUBLISHED":
      return {
        label: "Unpublished",
        dotClass: "bg-zinc-400",
        badgeClass:
          "border-zinc-200 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
      };
    default:
      return {
        label: "Draft",
        dotClass: "bg-amber-500",
        badgeClass:
          "border-amber-200/80 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300",
      };
  }
}

function SpinnerIcon({ className = "size-3.5" }: { className?: string }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3.5" />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      />
    </svg>
  );
}

function SelectionModeIcon({ mode }: { mode: Mode }) {
  if (mode === "AUTOMATIC") {
    return (
      <svg className="size-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 17l6-6 4 4 7-8" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M16 7h4v4" />
      </svg>
    );
  }
  if (mode === "MANUAL") {
    return (
      <svg className="size-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-6-5.35-6-10a6 6 0 1112 0c0 4.65-6 10-6 10z" />
        <circle cx="12" cy="11" r="2" />
      </svg>
    );
  }
  return (
    <svg className="size-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l8 4.5-8 4.5-8-4.5L12 3z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 12l8 4.5 8-4.5" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 16.5L12 21l8-4.5" />
    </svg>
  );
}

export function FeaturedDestinationsClient() {
  const { data: session } = useSession();
  const canEdit = hasPermission(session?.user, PERMISSIONS.CMS_EDIT);
  const canPublish = hasPermission(session?.user, PERMISSIONS.CMS_PUBLISH);
  const canUnpublish = hasPermission(session?.user, PERMISSIONS.CMS_UNPUBLISH);

  const [configuration, setConfiguration] = useState<Configuration>(DEFAULT_CONFIGURATION);
  const [content, setContent] = useState<Content>(null);
  const [directory, setDirectory] = useState<DirectoryItem[]>([]);
  const [directoryTotal, setDirectoryTotal] = useState(0);
  const [directoryPage, setDirectoryPage] = useState(1);
  const [directoryPages, setDirectoryPages] = useState(1);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [directoryQuery, setDirectoryQuery] = useState("");
  const [directoryTab, setDirectoryTab] = useState<DirectoryTab>("ALL");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);
  const [confirmUnpublishOpen, setConfirmUnpublishOpen] = useState(false);
  const [showAddCity, setShowAddCity] = useState(false);
  const [creatingCity, setCreatingCity] = useState(false);
  const [imageCityIndex, setImageCityIndex] = useState<number | null>(null);
  const [directoryImageItem, setDirectoryImageItem] = useState<DirectoryItem | null>(null);
  const [seoTarget, setSeoTarget] = useState<{
    key: string;
    name: string;
    country: string;
    fallbackDescription?: string;
    fallbackImage?: string;
  } | null>(null);
  const [seoMetaTitle, setSeoMetaTitle] = useState("");
  const [seoMetaDescription, setSeoMetaDescription] = useState("");
  const [seoOgImageUrl, setSeoOgImageUrl] = useState("");
  const [seoImagePickerOpen, setSeoImagePickerOpen] = useState(false);

  const openDestinationSeoModal = (target: {
    key: string;
    name: string;
    country: string;
    fallbackDescription?: string;
    fallbackImage?: string;
  }) => {
    const existing = configuration.destinationSeo?.[target.key];
    setSeoTarget(target);
    setSeoMetaTitle(existing?.metaTitle || "");
    setSeoMetaDescription(existing?.metaDescription || "");
    setSeoOgImageUrl(existing?.ogImageUrl || "");
  };

  const applyDestinationSeo = () => {
    if (!seoTarget) return;
    const key = seoTarget.key;
    const cleanTitle = seoMetaTitle.trim();
    const cleanDesc = seoMetaDescription.trim();
    const cleanImg = seoOgImageUrl.trim();
    updateConfiguration((current) => {
      const nextSeo = { ...(current.destinationSeo || {}) };
      if (!cleanTitle && !cleanDesc && !cleanImg) {
        delete nextSeo[key];
      } else {
        nextSeo[key] = {
          ...(cleanTitle ? { metaTitle: cleanTitle } : {}),
          ...(cleanDesc ? { metaDescription: cleanDesc } : {}),
          ...(cleanImg ? { ogImageUrl: cleanImg } : {}),
        };
      }
      return {
        ...current,
        destinationSeo: nextSeo,
      };
    });
    toast.success(`${seoTarget.name} SEO settings updated in this draft. Click Publish to go live.`, {
      title: "Destination SEO Updated",
    });
    setSeoTarget(null);
  };
  const [newCity, setNewCity] = useState({
    country: "",
    countryCode: "",
    cityId: "",
    cityName: "",
    region: "",
    displayTitle: "",
    description: "",
    coverImageUrl: "",
    latitude: "",
    longitude: "",
    isActive: true,
  });
  const [cityFormError, setCityFormError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Drag-and-drop state for Manual Priority list
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const directoryRequestRef = useRef(0);
  const searchTimerRef = useRef<number | null>(null);

  const updateConfiguration = useCallback((updater: (current: Configuration) => Configuration) => {
    setConfiguration(updater);
    setHasUnsavedChanges(true);
  }, []);

  const featuredIds = useMemo(
    () => configuration.cities.flatMap((city) => (city.destinationId ? [city.destinationId] : [])),
    [configuration.cities],
  );
  const selectedKeys = useMemo(
    () => new Set(configuration.cities.map(cityKey)),
    [configuration.cities],
  );

  const loadDirectory = useCallback(
    async (options?: {
      page?: number;
      query?: string;
      tab?: DirectoryTab;
      featuredIds?: string[];
    }) => {
      const requestId = ++directoryRequestRef.current;
      setDirectoryLoading(true);
      try {
        const page = options?.page ?? directoryPage;
        const query = options?.query ?? directoryQuery;
        const tab = options?.tab ?? directoryTab;
        const params = new URLSearchParams({
          page: String(page),
          limit: "20",
          tab,
        });
        if (query.trim()) params.set("query", query.trim());
        for (const id of options?.featuredIds ?? featuredIds) {
          params.append("featuredDestinationId", id);
        }
        const response = await fetch(`/api/v1/admin/cms/featured-destinations/directory?${params}`);
        const payload = await response.json().catch(() => null);
        if (requestId !== directoryRequestRef.current) return;
        if (!response.ok) {
          throw new Error(errorMessage(payload, "Unable to load the location directory."));
        }
        const data = payload?.data || payload;
        setDirectory(Array.isArray(data.items) ? data.items : []);
        setDirectoryTotal(Number(data.total) || 0);
        setDirectoryPage(Number(data.page) || 1);
        setDirectoryPages(Number(data.totalPages) || 1);
      } catch (reason) {
        if (requestId !== directoryRequestRef.current) return;
        const message = reason instanceof Error ? reason.message : "Unable to load the location directory.";
        setError(message);
        toast.error(message, { title: "Directory Error" });
      } finally {
        if (requestId === directoryRequestRef.current) {
          setDirectoryLoading(false);
        }
      }
    },
    [directoryPage, directoryQuery, directoryTab, featuredIds],
  );

  const load = useCallback(async (options?: { silent?: boolean }) => {
    const silent = Boolean(options?.silent);
    if (!silent) {
      setLoading(true);
    }
    setError(null);
    try {
      const response = await fetch("/api/v1/admin/cms/featured-destinations");
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(errorMessage(payload, "Unable to load featured destinations."));
      }
      const data = payload?.data || payload;
      const nextConfiguration = data.configuration || DEFAULT_CONFIGURATION;
      setConfiguration(nextConfiguration);
      setHasUnsavedChanges(false);
      setContent(data.content || null);
      const initialDirectory = data.directory;
      if (initialDirectory) {
        setDirectory(Array.isArray(initialDirectory.items) ? initialDirectory.items : []);
        setDirectoryTotal(Number(initialDirectory.total) || 0);
        setDirectoryPage(Number(initialDirectory.page) || 1);
        setDirectoryPages(Number(initialDirectory.totalPages) || 1);
      }
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Unable to load featured destinations.";
      setError(message);
      if (silent) {
        toast.error(message, { title: "Refresh Error" });
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) {
        window.clearTimeout(searchTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [hasUnsavedChanges]);

  const saveDraft = async () => {
    const response = await fetch("/api/v1/admin/cms/featured-destinations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        configuration,
        expectedVersionNumber: content?.draftVersionNumber,
      }),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(errorMessage(payload, "Unable to save the draft."));
    }
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await saveDraft();
      toast.success("Draft saved. Homepage remains unchanged until published.", {
        title: "Draft Saved",
      });
      await load({ silent: true });
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Unable to save the draft.";
      setError(message);
      toast.error(message, { title: "Save Failed" });
    } finally {
      setSaving(false);
    }
  };

  const publish = async () => {
    setPublishing(true);
    setError(null);
    try {
      if (!canEdit) {
        throw new Error("Edit permission is required to publish the current configuration.");
      }
      const response = await fetch("/api/v1/admin/cms/featured-destinations/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          configuration,
          expectedVersionNumber: content?.draftVersionNumber,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(errorMessage(payload, "Unable to publish featured destinations."));
      }
      toast.success("Featured destinations are now live on the homepage.", {
        title: "Published",
      });
      await load({ silent: true });
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Unable to publish featured destinations.";
      setError(message);
      toast.error(message, { title: "Publish Failed" });
    } finally {
      setPublishing(false);
    }
  };

  const unpublish = async () => {
    setUnpublishing(true);
    setError(null);
    try {
      const response = await fetch("/api/v1/admin/cms/featured-destinations/unpublish", {
        method: "POST",
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(errorMessage(payload, "Unable to unpublish featured destinations."));
      }
      setConfirmUnpublishOpen(false);
      toast.success("Featured destinations are unpublished. Your draft configuration is preserved.", {
        title: "Unpublished",
      });
      await load({ silent: true });
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Unable to unpublish featured destinations.";
      setError(message);
      toast.error(message, { title: "Unpublish Failed" });
    } finally {
      setUnpublishing(false);
    }
  };

  const addCity = (item: DirectoryItem) => {
    if (selectedKeys.has(cityKey(item))) return;
    if (configuration.cities.length >= configuration.maxDestinations) {
      const message = `Maximum of ${configuration.maxDestinations} featured destinations reached.`;
      setError(message);
      toast.warning(message, { title: "Limit Reached" });
      return;
    }
    setError(null);
    const imageUrl = configuration.imageOverrides[cityKey(item)] || item.imageUrl;
    updateConfiguration((current) => ({
      ...current,
      cities: [
        ...current.cities,
        {
          destinationId: item.destinationId,
          name: item.name,
          country: item.country,
          countryCode: item.countryCode,
          region: item.region,
          description: item.description,
          slug: item.slug,
          imageUrl: imageUrl === DESTINATION_FALLBACK_IMAGE ? undefined : imageUrl,
          latitude: item.latitude,
          longitude: item.longitude,
          priority: current.cities.length,
        },
      ],
    }));
  };

  const removeCity = (index: number) => {
    updateConfiguration((current) => ({
      ...current,
      cities: current.cities
        .filter((_, cityIndex) => cityIndex !== index)
        .map((city, cityIndex) => ({ ...city, priority: cityIndex })),
    }));
  };

  const reorderCities = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    updateConfiguration((current) => {
      if (fromIndex >= current.cities.length || toIndex >= current.cities.length) return current;
      const next = [...current.cities];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return {
        ...current,
        cities: next.map((city, idx) => ({ ...city, priority: idx })),
      };
    });
  };

  const moveCity = (index: number, direction: -1 | 1) => {
    reorderCities(index, index + direction);
  };

  const createCity = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!newCity.country.trim() && !newCity.countryCode.trim()) {
      const message = "Please select a country from the dropdown.";
      setCityFormError(message);
      toast.error(message, { title: "Country Required" });
      return;
    }
    if (!newCity.cityName.trim()) {
      const message = "Please select or enter a city name.";
      setCityFormError(message);
      toast.error(message, { title: "City Required" });
      return;
    }
    setCreatingCity(true);
    setCityFormError(null);
    setError(null);
    try {
      const response = await fetch("/api/v1/admin/cms/featured-destinations/directory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          country: newCity.country || newCity.countryCode,
          countryCode: newCity.countryCode || undefined,
          cityName: newCity.cityName.trim(),
          region: newCity.region.trim() || undefined,
          displayTitle: newCity.displayTitle.trim() || undefined,
          description: newCity.description.trim() || undefined,
          coverImageUrl: newCity.coverImageUrl.trim() || undefined,
          latitude: newCity.latitude ? Number(newCity.latitude) : undefined,
          longitude: newCity.longitude ? Number(newCity.longitude) : undefined,
          isActive: newCity.isActive,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(errorMessage(payload, "Unable to add the city."));
      }
      const item = (payload?.data || payload) as DirectoryItem;
      setShowAddCity(false);
      setNewCity({
        country: "",
        countryCode: "",
        cityId: "",
        cityName: "",
        region: "",
        displayTitle: "",
        description: "",
        coverImageUrl: "",
        latitude: "",
        longitude: "",
        isActive: true,
      });
      if (configuration.selectionMode !== "AUTOMATIC") {
        addCity(item);
      }
      toast.success(
        configuration.selectionMode !== "AUTOMATIC"
          ? `${item.name} was added to the directory and pinned in your draft.`
          : `${item.name} was added to the canonical location directory.`,
        { title: "City Added" },
      );
      await loadDirectory({ page: 1, featuredIds });
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Unable to add the city.";
      setCityFormError(message);
      toast.error(message, { title: "Unable to Add City" });
    } finally {
      setCreatingCity(false);
    }
  };

  const handleSearchChange = (value: string) => {
    setDirectoryQuery(value);
    if (searchTimerRef.current) {
      window.clearTimeout(searchTimerRef.current);
    }
    searchTimerRef.current = window.setTimeout(() => {
      void loadDirectory({ page: 1, query: value, tab: directoryTab });
    }, 220);
  };

  const clearSearch = () => {
    if (searchTimerRef.current) {
      window.clearTimeout(searchTimerRef.current);
    }
    setDirectoryQuery("");
    void loadDirectory({ page: 1, query: "", tab: directoryTab });
  };

  const handleDirectoryTabChange = (nextTab: DirectoryTab) => {
    setDirectoryTab(nextTab);
    void loadDirectory({ page: 1, query: directoryQuery, tab: nextTab });
  };

  if (loading) {
    return <FeaturedDestinationsSkeleton />;
  }

  const statusMeta = statusPillMeta(content);
  const atLimit = configuration.cities.length >= configuration.maxDestinations;
  const anySavingAction = saving || publishing || unpublishing;

  return (
    <div className={FD_PAGE_CONTAINER_CLASS}>
      {/* Sticky Page Header */}
      <header className={FD_HEADER_SHELL_CLASS}>
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-medium tracking-tight text-[var(--foreground)]">
                Featured Destinations
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusMeta.badgeClass}`}
              >
                <span className={`size-1.5 rounded-full ${statusMeta.dotClass}`} aria-hidden="true" />
                {statusMeta.label}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                  configuration.enabled
                    ? "border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-200"
                    : "border-zinc-200 bg-zinc-100 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
                }`}
              >
                {configuration.enabled ? "Visible on homepage" : "Hidden on homepage"}
              </span>
              {hasUnsavedChanges && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/80 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-300">
                  <span className="size-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                  Unsaved changes
                </span>
              )}
            </div>
            <p className="mt-1 max-w-3xl text-xs sm:text-sm font-normal text-[var(--muted-foreground)] leading-relaxed">
              Curate destinations from the canonical location directory or let live marketplace inventory rank trending cities automatically.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href="/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-secondary)] cursor-pointer"
            >
              <svg className="size-3.5 text-[var(--muted-foreground)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 3h6v6" />
                <path strokeLinecap="round" strokeLinejoin="round" d="M10 14L21 3" />
              </svg>
              View Homepage
            </a>

            {canEdit && (
              <button
                type="button"
                onClick={() => void save()}
                disabled={anySavingAction}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-secondary)] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {saving && <SpinnerIcon />}
                {saving ? "Saving…" : "Save Draft"}
              </button>
            )}

            {canPublish && (
              <button
                type="button"
                onClick={() => void publish()}
                disabled={anySavingAction || !canEdit}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-zinc-900 px-4 text-xs font-medium text-white transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer dark:bg-amber-400 dark:text-zinc-950 dark:hover:bg-amber-300"
              >
                {publishing && <SpinnerIcon />}
                {publishing
                  ? "Publishing…"
                  : content?.status === "PUBLISHED"
                    ? "Publish Changes"
                    : "Publish"}
              </button>
            )}

            {canUnpublish && content?.status === "PUBLISHED" && (
              <button
                type="button"
                onClick={() => setConfirmUnpublishOpen(true)}
                disabled={anySavingAction}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70"
              >
                {unpublishing && <SpinnerIcon />}
                {unpublishing ? "Unpublishing…" : "Unpublish"}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Dismissible Inline Error Alert */}
      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <svg className="mt-0.5 size-4 shrink-0 text-rose-600 dark:text-rose-400" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" />
            </svg>
            <p className="break-words text-xs sm:text-sm">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="rounded-lg p-1 text-rose-600 hover:bg-rose-100 dark:text-rose-300 dark:hover:bg-rose-900/50 cursor-pointer"
            aria-label="Dismiss error"
          >
            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}

      {/* Main Two-Column Content Grid (65% Left / 35% Right) */}
      <div className={FD_MAIN_GRID_CLASS}>
        {/* Left Column (65%) */}
        <div className="min-w-0 space-y-6">
          {/* 1. Section Configuration */}
          <section className={FD_CARD_CLASS}>
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
              <div className="min-w-0">
                <h2 className="text-base font-medium text-[var(--foreground)]">
                  Section Configuration
                </h2>
                <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                  Manage the public heading, homepage visibility, and draft publication state.
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <span className="block text-xs font-medium text-[var(--foreground)]">
                    Show section
                  </span>
                  <span className="block text-[11px] text-[var(--muted-foreground)]">
                    {configuration.enabled ? "Enabled on homepage" : "Hidden from homepage"}
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={configuration.enabled}
                  aria-label="Show featured destinations section on homepage"
                  disabled={!canEdit}
                  onClick={() =>
                    updateConfiguration((current) => ({
                      ...current,
                      enabled: !current.enabled,
                    }))
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer ${
                    configuration.enabled
                      ? "bg-emerald-500 dark:bg-emerald-500"
                      : "bg-zinc-300 dark:bg-zinc-700"
                  }`}
                >
                  <span
                    className={`inline-block size-5 transform rounded-full bg-white shadow-sm transition-transform ${
                      configuration.enabled ? "translate-x-5.5" : "translate-x-0.5"
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="mt-5 space-y-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="featured-destinations-heading"
                    className="text-xs font-medium text-[var(--foreground)]"
                  >
                    Section Heading
                  </label>
                  <span className="text-[11px] tabular-nums text-[var(--muted-foreground)]">
                    {configuration.title.length}/100
                  </span>
                </div>
                <input
                  id="featured-destinations-heading"
                  value={configuration.title}
                  disabled={!canEdit}
                  maxLength={100}
                  placeholder="e.g. Trending destinations"
                  onChange={(event) =>
                    updateConfiguration((current) => ({
                      ...current,
                      title: event.target.value,
                    }))
                  }
                  className="mt-1.5 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 text-sm font-normal text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900 disabled:cursor-not-allowed disabled:opacity-60 dark:focus:border-amber-400 dark:focus:ring-amber-400"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-secondary)]/70 px-3.5 py-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--muted-foreground)]">
                    Draft Version
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-medium tabular-nums text-[var(--foreground)]">
                      {content?.draftVersionNumber != null ? `v${content.draftVersionNumber}` : "Not saved"}
                    </span>
                    {hasUnsavedChanges && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                        Unsaved edits
                      </span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-secondary)]/70 px-3.5 py-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--muted-foreground)]">
                    Published Version
                  </p>
                  <p className="mt-1 text-sm font-medium tabular-nums text-[var(--foreground)]">
                    {content?.status === "PUBLISHED" && content.publishedVersionNumber != null
                      ? `Live v${content.publishedVersionNumber}`
                      : content?.status === "UNPUBLISHED"
                        ? "Unpublished"
                        : "Not published"}
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-secondary)]/70 px-3.5 py-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--muted-foreground)]">
                    Last Published
                  </p>
                  <p className="mt-1 text-sm font-medium text-[var(--foreground)]">
                    {formatPublishedDate(content?.publishedAt)}
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* 2. Selection Method */}
          <section className={FD_CARD_CLASS}>
            <div>
              <h2 className="text-base font-medium text-[var(--foreground)]">
                Selection Method
              </h2>
              <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                Choose how destination cards are selected and ordered for homepage visitors.
              </p>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-3">
              {SELECTION_MODE_META.map((option) => {
                const isSelected = configuration.selectionMode === option.mode;
                return (
                  <label
                    key={option.mode}
                    className={`group relative flex h-full flex-col justify-between rounded-xl border p-4 transition-all focus-within:ring-2 focus-within:ring-amber-500 ${
                      !canEdit ? "cursor-not-allowed opacity-65" : "cursor-pointer"
                    } ${
                      isSelected
                        ? "border-zinc-900 bg-zinc-50/90 ring-1 ring-zinc-900 dark:border-amber-400 dark:bg-amber-950/20 dark:ring-amber-400"
                        : "border-[var(--border)] bg-[var(--surface)] hover:border-zinc-400 hover:bg-[var(--surface-secondary)]/40 dark:hover:border-zinc-600"
                    }`}
                  >
                    <input
                      className="sr-only"
                      type="radio"
                      name="selectionMode"
                      disabled={!canEdit}
                      checked={isSelected}
                      onChange={() =>
                        updateConfiguration((current) => ({
                          ...current,
                          selectionMode: option.mode,
                        }))
                      }
                    />
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`flex size-9 items-center justify-center rounded-xl border transition-colors ${
                          isSelected
                            ? "border-zinc-900 bg-zinc-900 text-white dark:border-amber-400 dark:bg-amber-400 dark:text-zinc-950"
                            : "border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--muted-foreground)] group-hover:text-[var(--foreground)]"
                        }`}
                      >
                        <SelectionModeIcon mode={option.mode} />
                      </span>
                      <span
                        className={`flex size-5 items-center justify-center rounded-full border transition-colors ${
                          isSelected
                            ? "border-zinc-900 bg-zinc-900 text-white dark:border-amber-400 dark:bg-amber-400 dark:text-zinc-950"
                            : "border-[var(--border)] bg-[var(--surface)]"
                        }`}
                        aria-hidden="true"
                      >
                        {isSelected && (
                          <svg className="size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </span>
                    </div>

                    <div className="mt-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-[var(--foreground)]">
                          {option.label}
                        </span>
                        <span className="rounded-full bg-[var(--surface-secondary)] px-2 py-0.5 text-[10px] font-medium text-[var(--muted-foreground)]">
                          {option.badge}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-5 text-[var(--muted-foreground)]">
                        {option.description}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[var(--border-subtle)] pt-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="max-destinations-input"
                  className="block text-xs font-medium text-[var(--foreground)]"
                >
                  Maximum destinations
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="max-destinations-input"
                    type="number"
                    min={1}
                    max={21}
                    disabled={!canEdit}
                    value={configuration.maxDestinations}
                    onChange={(event) =>
                      updateConfiguration((current) => ({
                        ...current,
                        maxDestinations: Math.min(
                          21,
                          Math.max(1, Number(event.target.value) || 1),
                        ),
                      }))
                    }
                    className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-3.5 pr-16 text-sm font-normal tabular-nums text-[var(--foreground)] focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900 disabled:cursor-not-allowed disabled:opacity-60 dark:focus:border-amber-400 dark:focus:ring-amber-400"
                  />
                  <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs text-[var(--muted-foreground)]">
                    1–21 cities
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] text-[var(--muted-foreground)]">
                  Total destination cards displayed on the homepage carousel or grid.
                </p>
              </div>

              {configuration.selectionMode !== "MANUAL" ? (
                <div>
                  <label
                    htmlFor="min-listings-input"
                    className="block text-xs font-medium text-[var(--foreground)]"
                  >
                    Minimum eligible listings
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="min-listings-input"
                      type="number"
                      min={1}
                      max={1000}
                      disabled={!canEdit}
                      value={configuration.minListingCount}
                      onChange={(event) =>
                        updateConfiguration((current) => ({
                          ...current,
                          minListingCount: Math.min(
                            1000,
                            Math.max(1, Number(event.target.value) || 1),
                          ),
                        }))
                      }
                      className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-3.5 pr-20 text-sm font-normal tabular-nums text-[var(--foreground)] focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900 disabled:cursor-not-allowed disabled:opacity-60 dark:focus:border-amber-400 dark:focus:ring-amber-400"
                    />
                    <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs text-[var(--muted-foreground)]">
                      min stays
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] text-[var(--muted-foreground)]">
                    {configuration.selectionMode === "HYBRID"
                      ? "Applies to automatic fallback slots after your pinned cities."
                      : "Minimum active stays required for a city to appear automatically."}
                  </p>
                </div>
              ) : (
                <div className="flex flex-col justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-secondary)]/60 p-3.5">
                  <p className="text-xs font-medium text-[var(--foreground)]">
                    Pinned slots: <span className="tabular-nums">{configuration.cities.length} / {configuration.maxDestinations}</span>
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted-foreground)]">
                    Manual mode shows only the destinations pinned below. Cities with zero active listings are supported.
                  </p>
                </div>
              )}
            </div>

            {configuration.selectionMode === "AUTOMATIC" && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-secondary)]/60 px-3.5 py-3 text-xs text-[var(--muted-foreground)]">
                <svg className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <path strokeLinecap="round" d="M12 16v-4M12 8h.01" />
                </svg>
                <span>
                  Automatic mode dynamically ranks live destinations. You can customize cover images for any city directly from the Location Directory on the right.
                </span>
              </div>
            )}
          </section>

          {/* 3. Manual Priority & Cover Image Management */}
          {configuration.selectionMode !== "AUTOMATIC" && (
            <section className={FD_CARD_CLASS}>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                <div className="min-w-0">
                  <h2 className="text-base font-medium text-[var(--foreground)]">
                    Manual Priority
                  </h2>
                  <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                    Drag cards or use arrows to reorder display priority. Customize cover images directly on each destination.
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium tabular-nums shrink-0 ${
                    atLimit
                      ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-300"
                      : "border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--foreground)]"
                  }`}
                >
                  {configuration.cities.length} / {configuration.maxDestinations} selected
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {configuration.cities.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface-secondary)]/40 px-6 py-10 text-center">
                    <div className="flex size-11 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)] shadow-2xs">
                      <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-6-5.35-6-10a6 6 0 1112 0c0 4.65-6 10-6 10z" />
                        <circle cx="12" cy="11" r="2" />
                      </svg>
                    </div>
                    <h3 className="mt-3 text-sm font-medium text-[var(--foreground)]">
                      No destinations pinned yet
                    </h3>
                    <p className="mt-1 max-w-md text-xs text-[var(--muted-foreground)]">
                      Use the Location Directory to pin cities in your preferred order. Cities without active stays can still be featured.
                    </p>
                  </div>
                ) : (
                  configuration.cities.map((city, index) => {
                    const key = cityKey(city);
                    const hasCover = hasDestinationCover(city.imageUrl);
                    const isDragged = draggedIndex === index;
                    const isDropTarget = dragOverIndex === index && draggedIndex !== null && draggedIndex !== index;

                    return (
                      <div
                        key={key}
                        draggable={canEdit}
                        onDragStart={(event) => {
                          if (!canEdit) return;
                          event.dataTransfer.effectAllowed = "move";
                          event.dataTransfer.setData("text/plain", String(index));
                          setDraggedIndex(index);
                        }}
                        onDragOver={(event) => {
                          if (!canEdit || draggedIndex === null) return;
                          event.preventDefault();
                          event.dataTransfer.dropEffect = "move";
                          if (dragOverIndex !== index) {
                            setDragOverIndex(index);
                          }
                        }}
                        onDragLeave={() => {
                          if (dragOverIndex === index) {
                            setDragOverIndex(null);
                          }
                        }}
                        onDrop={(event) => {
                          event.preventDefault();
                          if (draggedIndex !== null && draggedIndex !== index) {
                            reorderCities(draggedIndex, index);
                          }
                          setDraggedIndex(null);
                          setDragOverIndex(null);
                        }}
                        onDragEnd={() => {
                          setDraggedIndex(null);
                          setDragOverIndex(null);
                        }}
                        className={`flex flex-wrap sm:flex-nowrap items-center gap-3 rounded-xl border p-3.5 transition-all ${
                          isDropTarget
                            ? "border-amber-400 bg-amber-50/60 ring-1 ring-amber-400 dark:border-amber-500 dark:bg-amber-950/30"
                            : isDragged
                              ? "border-[var(--border)] bg-[var(--surface-secondary)] opacity-50"
                              : "border-[var(--border)] bg-[var(--surface)] hover:border-zinc-300 dark:hover:border-zinc-700"
                        }`}
                      >
                        {canEdit && (
                          <span
                            className="hidden sm:flex size-6 shrink-0 items-center justify-center rounded text-[var(--muted-foreground)] cursor-grab active:cursor-grabbing hover:text-[var(--foreground)]"
                            title="Drag to reorder"
                            aria-hidden="true"
                          >
                            <svg className="size-4" viewBox="0 0 24 24" fill="currentColor">
                              <circle cx="9" cy="6" r="1.5" />
                              <circle cx="15" cy="6" r="1.5" />
                              <circle cx="9" cy="12" r="1.5" />
                              <circle cx="15" cy="12" r="1.5" />
                              <circle cx="9" cy="18" r="1.5" />
                              <circle cx="15" cy="18" r="1.5" />
                            </svg>
                          </span>
                        )}

                        <span
                          className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--surface-secondary)] text-xs font-medium tabular-nums text-[var(--foreground)]"
                          title={`Priority #${index + 1}`}
                        >
                          {index + 1}
                        </span>

                        <div className="relative h-12 w-16 sm:h-14 sm:w-20 shrink-0 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-secondary)]">
                          <img
                            src={city.imageUrl || DESTINATION_FALLBACK_IMAGE}
                            alt={city.name}
                            className="h-full w-full object-cover"
                          />
                          {!hasCover && (
                            <span
                              className="absolute bottom-1 right-1 size-2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-zinc-900"
                              title="Fallback cover in use"
                            />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="break-words text-sm font-medium leading-snug text-[var(--foreground)]">
                              {city.name}
                            </p>
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                hasCover
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                                  : "bg-amber-50 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                              }`}
                            >
                              {hasCover ? "Custom cover" : "Fallback cover"}
                            </span>
                          </div>
                          <p className="mt-0.5 break-words text-xs text-[var(--muted-foreground)]">
                            {city.country}
                            {city.region ? ` · ${city.region}` : ""}
                          </p>
                        </div>

                        {canEdit && (
                          <div className="flex w-full sm:w-auto shrink-0 flex-wrap items-center justify-end gap-1.5 pt-1 sm:pt-0">
                            <button
                              type="button"
                              onClick={() =>
                                openDestinationSeoModal({
                                  key,
                                  name: city.name,
                                  country: city.country,
                                  fallbackDescription: city.description,
                                  fallbackImage: city.imageUrl,
                                })
                              }
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-secondary)] cursor-pointer"
                              title={`Edit SEO for ${city.name}`}
                            >
                              <span>SEO</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setImageCityIndex(index)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-secondary)] cursor-pointer"
                            >
                              <svg className="size-3.5 text-[var(--muted-foreground)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                <rect x="3" y="3" width="18" height="18" rx="3" />
                                <circle cx="8.5" cy="8.5" r="1.5" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M21 15l-5-5L5 21" />
                              </svg>
                              {hasCover ? "Replace" : "Choose image"}
                            </button>

                            <div className="flex items-center rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
                              <button
                                type="button"
                                onClick={() => moveCity(index, -1)}
                                disabled={index === 0}
                                className="flex size-7 items-center justify-center rounded-md text-[var(--muted-foreground)] transition-colors hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-30 cursor-pointer"
                                aria-label={`Move ${city.name} up`}
                                title="Move up"
                              >
                                <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" />
                                </svg>
                              </button>
                              <button
                                type="button"
                                onClick={() => moveCity(index, 1)}
                                disabled={index === configuration.cities.length - 1}
                                className="flex size-7 items-center justify-center rounded-md text-[var(--muted-foreground)] transition-colors hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] disabled:cursor-not-allowed disabled:opacity-30 cursor-pointer"
                                aria-label={`Move ${city.name} down`}
                                title="Move down"
                              >
                                <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                                </svg>
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => removeCity(index)}
                              className="inline-flex h-8 items-center gap-1 rounded-lg border border-transparent px-2.5 text-xs font-medium text-rose-600 transition-colors hover:border-rose-200 hover:bg-rose-50 dark:text-rose-400 dark:hover:border-rose-900/50 dark:hover:bg-rose-950/40 cursor-pointer"
                              aria-label={`Remove ${city.name}`}
                            >
                              <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M3 6h18M8 6V4h8v2m-9 0l1 14h8l1-14" />
                              </svg>
                              <span>Remove</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          )}
        </div>

        {/* Right Column (35%): Sticky Independently Scrollable Location Directory */}
        <aside className={FD_DIRECTORY_ASIDE_CLASS}>
          <div className="flex items-start justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h2 className="text-base font-medium text-[var(--foreground)]">
                Location Directory
              </h2>
              <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                <span className="tabular-nums">{directoryTotal}</span> canonical &amp; marketplace locations
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => setShowAddCity(true)}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] px-3 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-zinc-200/70 dark:hover:bg-zinc-700 cursor-pointer"
              >
                <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
                </svg>
                Add City
              </button>
            )}
          </div>

          <div className="mt-4 space-y-3 shrink-0">
            <div className="relative">
              <svg
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted-foreground)]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <path strokeLinecap="round" d="M21 21l-4.35-4.35" />
              </svg>
              <input
                value={directoryQuery}
                onChange={(event) => handleSearchChange(event.target.value)}
                placeholder="Search city, country, or region…"
                aria-label="Search city, country, or region"
                className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-9 pr-9 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:border-zinc-900 focus:outline-none focus:ring-1 focus:ring-zinc-900 dark:focus:border-amber-400 dark:focus:ring-amber-400"
              />
              {directoryQuery && (
                <button
                  type="button"
                  onClick={clearSearch}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--muted-foreground)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] cursor-pointer"
                >
                  <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter location directory">
              {DIRECTORY_TABS.map((tab) => {
                const active = directoryTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleDirectoryTabChange(tab.id)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? "bg-zinc-900 text-white dark:bg-amber-400 dark:text-zinc-950"
                        : "bg-[var(--surface-secondary)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 flex-1 min-h-0 lg:overflow-y-auto lg:pr-1 space-y-2.5">
            {directoryLoading ? (
              <FeaturedDestinationsDirectoryListSkeleton count={6} />
            ) : directory.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-secondary)]/40 px-4 py-10 text-center">
                <svg className="size-7 text-[var(--muted-foreground)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" />
                  <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
                </svg>
                <p className="mt-2.5 text-sm font-medium text-[var(--foreground)]">
                  No matching cities found
                </p>
                <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                  {directoryQuery
                    ? `No locations match "${directoryQuery}".`
                    : "No locations found for the selected filter."}
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  {directoryQuery && (
                    <button
                      type="button"
                      onClick={clearSearch}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-secondary)] cursor-pointer"
                    >
                      Clear search
                    </button>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setShowAddCity(true)}
                      className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-amber-400 dark:text-zinc-950 cursor-pointer"
                    >
                      + Add new city
                    </button>
                  )}
                </div>
              </div>
            ) : (
              directory.map((item) => {
                const selected = selectedKeys.has(cityKey(item));
                const imageUrl = configuration.imageOverrides[cityKey(item)] || item.imageUrl;
                const missingCover = !hasDestinationCover(imageUrl);

                return (
                  <div
                    key={item.key}
                    className={`flex flex-wrap sm:flex-nowrap items-center gap-3 rounded-xl border p-3 transition-colors ${
                      selected
                        ? "border-emerald-300/80 bg-emerald-50/40 dark:border-emerald-800/60 dark:bg-emerald-950/20"
                        : "border-[var(--border)] bg-[var(--surface)] hover:border-zinc-300 dark:hover:border-zinc-700"
                    }`}
                  >
                    <div className="relative h-12 w-14 shrink-0 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-secondary)]">
                      <img src={imageUrl} alt={item.displayTitle || item.name} className="h-full w-full object-cover" />
                      {missingCover && (
                        <span
                          className="absolute bottom-1 right-1 size-2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-zinc-900"
                          title="Cover image missing"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="break-words text-sm font-medium leading-snug text-[var(--foreground)]">
                          {item.displayTitle || item.name}
                        </p>
                        {missingCover && (
                          <span className="inline-flex items-center rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:bg-amber-950/50 dark:text-amber-300">
                            No cover
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 break-words text-xs text-[var(--muted-foreground)]">
                        {item.country}
                        {item.region ? ` · ${item.region}` : ""}
                        {" · "}
                        <span className="tabular-nums font-medium text-[var(--foreground)]">
                          {item.listingCount > 0
                            ? `${item.listingCount} ${item.listingCount === 1 ? "stay" : "stays"}`
                            : "No stays yet"}
                        </span>
                      </p>
                    </div>

                    {canEdit && (
                      <div className="flex shrink-0 items-center gap-1.5 ml-auto">
                        <button
                          type="button"
                          onClick={() =>
                            openDestinationSeoModal({
                              key: cityKey(item),
                              name: item.name,
                              country: item.country,
                              fallbackDescription: item.description,
                              fallbackImage: item.imageUrl,
                            })
                          }
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-secondary)] cursor-pointer"
                          title={`Configure optional SEO for ${item.name}`}
                        >
                          <span>SEO</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDirectoryImageItem(item)}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-secondary)] cursor-pointer"
                          title={`Manage cover image for ${item.name}`}
                        >
                          <svg className="size-3.5 text-[var(--muted-foreground)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <rect x="3" y="3" width="18" height="18" rx="3" />
                            <circle cx="8.5" cy="8.5" r="1.5" />
                            <path strokeLinecap="round" strokeLinejoin="round" d="M21 15l-5-5L5 21" />
                          </svg>
                          <span>Image</span>
                        </button>

                        {configuration.selectionMode !== "AUTOMATIC" && (
                          <button
                            type="button"
                            onClick={() => addCity(item)}
                            disabled={selected || atLimit}
                            className={`inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition-colors ${
                              selected
                                ? "border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300 cursor-default"
                                : atLimit
                                  ? "border border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--muted-foreground)] opacity-60 cursor-not-allowed"
                                  : "bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-amber-400 dark:text-zinc-950 dark:hover:bg-amber-300 cursor-pointer"
                            }`}
                          >
                            {selected ? (
                              <>
                                <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                </svg>
                                <span>Added</span>
                              </>
                            ) : atLimit ? (
                              <span>Limit</span>
                            ) : (
                              <>
                                <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
                                </svg>
                                <span>Add</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {directoryPages > 1 && (
            <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3 text-xs shrink-0">
              <button
                type="button"
                disabled={directoryPage <= 1 || directoryLoading}
                onClick={() => void loadDirectory({ page: directoryPage - 1 })}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-secondary)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <span className="tabular-nums text-[var(--muted-foreground)]">
                Page {directoryPage} of {directoryPages}
              </span>
              <button
                type="button"
                disabled={directoryPage >= directoryPages || directoryLoading}
                onClick={() => void loadDirectory({ page: directoryPage + 1 })}
                className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--surface-secondary)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          )}
        </aside>
      </div>

      {/* Add New City Modal */}
      {showAddCity && (
        <ModalOverlay
          onClose={() => {
            if (creatingCity) return;
            setShowAddCity(false);
            setCityFormError(null);
          }}
          aria-labelledby="add-city-title"
          className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/50 p-4 backdrop-blur-[2px]"
        >
          <form
            onSubmit={createCity}
            className="w-full max-w-xl rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
              <div>
                <h2 id="add-city-title" className="text-lg font-medium text-[var(--foreground)]">
                  Add New City
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-[var(--muted-foreground)]">
                  Creates or reuses a canonical location. Cities with zero active stays can still be featured.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (creatingCity) return;
                  setShowAddCity(false);
                  setCityFormError(null);
                }}
                className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--surface-secondary)] hover:text-[var(--foreground)] cursor-pointer"
                aria-label="Close"
              >
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {cityFormError && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-300">
                {cityFormError}
              </div>
            )}

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <CountrySelect
                label="Country"
                required
                value={newCity.countryCode}
                selectedLabel={newCity.country}
                placeholder="Search Saudi Arabia, SA, UAE…"
                onChange={(code, option) => {
                  setCityFormError(null);
                  setNewCity((current) => ({
                    ...current,
                    countryCode: code,
                    country: option?.name || code || "",
                    cityId: "",
                    cityName: "",
                    region: "",
                    latitude: "",
                    longitude: "",
                  }));
                }}
              />

              <CitySelect
                label="City"
                required
                allowCustom
                allowSearchWithoutCountry
                countryCode={newCity.countryCode}
                value={newCity.cityId || newCity.cityName}
                selectedLabel={newCity.cityName}
                placeholder="Search city (e.g. Makkah)…"
                onCustomInput={(text) => {
                  setCityFormError(null);
                  setNewCity((current) => ({
                    ...current,
                    cityId: "",
                    cityName: text,
                  }));
                }}
                onChange={(cityId, option) => {
                  setCityFormError(null);
                  if (!option) {
                    setNewCity((current) => ({
                      ...current,
                      cityId: "",
                      cityName: "",
                    }));
                    return;
                  }
                  setNewCity((current) => ({
                    ...current,
                    cityId,
                    cityName: option.name,
                    countryCode: option.countryCode || current.countryCode,
                    country: option.countryName || current.country,
                    region: option.stateName || current.region,
                    latitude:
                      Number.isFinite(option.latitude) && option.latitude !== 0
                        ? String(option.latitude)
                        : current.latitude,
                    longitude:
                      Number.isFinite(option.longitude) && option.longitude !== 0
                        ? String(option.longitude)
                        : current.longitude,
                  }));
                }}
              />

              <label className="text-xs font-medium text-[var(--foreground)]">
                State / region
                <input
                  value={newCity.region}
                  onChange={(event) =>
                    setNewCity((current) => ({ ...current, region: event.target.value }))
                  }
                  className="mt-1.5 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-normal text-[var(--foreground)] focus:border-zinc-900 focus:outline-none dark:focus:border-amber-400"
                />
              </label>

              <label className="text-xs font-medium text-[var(--foreground)]">
                Display title
                <input
                  value={newCity.displayTitle}
                  onChange={(event) =>
                    setNewCity((current) => ({ ...current, displayTitle: event.target.value }))
                  }
                  placeholder="Optional"
                  className="mt-1.5 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-normal text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:border-zinc-900 focus:outline-none dark:focus:border-amber-400"
                />
              </label>

              <label className="text-xs font-medium text-[var(--foreground)] sm:col-span-2">
                Cover image URL{" "}
                <span className="font-normal text-[var(--muted-foreground)]">
                  (optional; managed media URL)
                </span>
                <input
                  value={newCity.coverImageUrl}
                  onChange={(event) =>
                    setNewCity((current) => ({ ...current, coverImageUrl: event.target.value }))
                  }
                  placeholder="https://…"
                  className="mt-1.5 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-normal text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:border-zinc-900 focus:outline-none dark:focus:border-amber-400"
                />
              </label>

              <label className="text-xs font-medium text-[var(--foreground)]">
                Latitude
                <input
                  inputMode="decimal"
                  value={newCity.latitude}
                  onChange={(event) =>
                    setNewCity((current) => ({ ...current, latitude: event.target.value }))
                  }
                  className="mt-1.5 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-normal text-[var(--foreground)] focus:border-zinc-900 focus:outline-none dark:focus:border-amber-400"
                />
              </label>

              <label className="text-xs font-medium text-[var(--foreground)]">
                Longitude
                <input
                  inputMode="decimal"
                  value={newCity.longitude}
                  onChange={(event) =>
                    setNewCity((current) => ({ ...current, longitude: event.target.value }))
                  }
                  className="mt-1.5 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-normal text-[var(--foreground)] focus:border-zinc-900 focus:outline-none dark:focus:border-amber-400"
                />
              </label>

              <label className="text-xs font-medium text-[var(--foreground)] sm:col-span-2">
                Description
                <textarea
                  value={newCity.description}
                  onChange={(event) =>
                    setNewCity((current) => ({ ...current, description: event.target.value }))
                  }
                  rows={3}
                  className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-normal text-[var(--foreground)] focus:border-zinc-900 focus:outline-none dark:focus:border-amber-400"
                />
              </label>

              <label className="inline-flex items-center gap-2 text-sm text-[var(--foreground)] sm:col-span-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newCity.isActive}
                  onChange={(event) =>
                    setNewCity((current) => ({ ...current, isActive: event.target.checked }))
                  }
                  className="size-4 rounded border-[var(--border)] accent-zinc-900 dark:accent-amber-400"
                />
                Active in location directory
              </label>
            </div>

            <div className="mt-6 flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-4">
              <button
                type="button"
                onClick={() => {
                  setShowAddCity(false);
                  setCityFormError(null);
                }}
                disabled={creatingCity}
                className="h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-secondary)] disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingCity}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-zinc-900 px-4 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-amber-400 dark:text-zinc-950 cursor-pointer"
              >
                {creatingCity && <SpinnerIcon />}
                {creatingCity ? "Adding…" : "Add City"}
              </button>
            </div>
          </form>
        </ModalOverlay>
      )}

      {/* Unpublish Confirmation Modal */}
      {confirmUnpublishOpen && (
        <ModalOverlay
          onClose={() => !unpublishing && setConfirmUnpublishOpen(false)}
          aria-labelledby="unpublish-destinations-title"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
                <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                </svg>
              </div>
              <div>
                <h2 id="unpublish-destinations-title" className="text-base font-medium text-[var(--foreground)]">
                  Unpublish Featured Destinations?
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--muted-foreground)]">
                  This hides the Featured Destinations section from the public homepage immediately while preserving your saved draft configuration.
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmUnpublishOpen(false)}
                disabled={unpublishing}
                className="h-9 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-secondary)] disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void unpublish()}
                disabled={unpublishing}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {unpublishing && <SpinnerIcon />}
                {unpublishing ? "Unpublishing…" : "Unpublish"}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* Media Picker Modals */}
      <CmsMediaPickerModal
        isOpen={imageCityIndex !== null}
        onClose={() => setImageCityIndex(null)}
        currentUrl={
          imageCityIndex === null ? undefined : configuration.cities[imageCityIndex]?.imageUrl
        }
        title="Choose destination cover image"
        onSelect={(asset) => {
          if (imageCityIndex === null) return;
          const selectedCity = configuration.cities[imageCityIndex];
          const key = selectedCity ? cityKey(selectedCity) : null;
          updateConfiguration((current) => ({
            ...current,
            imageOverrides: key
              ? { ...current.imageOverrides, [key]: asset.url }
              : current.imageOverrides,
            cities: current.cities.map((city, index) =>
              index === imageCityIndex ? { ...city, imageUrl: asset.url } : city,
            ),
          }));
          setImageCityIndex(null);
          toast.success(`${selectedCity?.name || "Destination"} cover image updated in this draft.`, {
            title: "Cover Selected",
          });
        }}
      />

      <CmsMediaPickerModal
        isOpen={Boolean(directoryImageItem)}
        onClose={() => setDirectoryImageItem(null)}
        currentUrl={
          directoryImageItem
            ? configuration.imageOverrides[cityKey(directoryImageItem)] ||
              directoryImageItem.imageUrl
            : undefined
        }
        title={`Choose cover for ${directoryImageItem?.name || "destination"}`}
        onSelect={(asset) => {
          if (!directoryImageItem) return;
          const key = cityKey(directoryImageItem);
          const targetName = directoryImageItem.name;
          updateConfiguration((current) => ({
            ...current,
            imageOverrides: { ...current.imageOverrides, [key]: asset.url },
            cities: current.cities.map((city) =>
              cityKey(city) === key ? { ...city, imageUrl: asset.url } : city,
            ),
          }));
          setDirectoryImageItem(null);
          toast.success(`${targetName} cover image updated in this draft.`, {
            title: "Cover Selected",
          });
        }}
      />

      {seoTarget && (
        <ModalOverlay
          onClose={() => setSeoTarget(null)}
          aria-labelledby="dest-seo-modal-title"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="dest-seo-modal-title" className="text-base font-medium text-[var(--foreground)]">
                  Destination SEO — {seoTarget.name}, {seoTarget.country}
                </h2>
                <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                  Optional metadata overrides for destination discovery pages. Leave blank for automatic defaults.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSeoTarget(null)}
                className="rounded-lg p-1.5 text-xs text-[var(--muted-foreground)] hover:bg-[var(--surface-secondary)] cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-medium text-[var(--foreground)]">Meta Title (Optional)</label>
                <input
                  type="text"
                  value={seoMetaTitle}
                  onChange={(e) => setSeoMetaTitle(e.target.value)}
                  placeholder={`Vacation Rentals & Stays in ${seoTarget.name}, ${seoTarget.country}`}
                  maxLength={160}
                  className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--foreground)]"
                />
              </div>

              <div>
                <label className="mb-1 block font-medium text-[var(--foreground)]">Meta Description (Optional)</label>
                <textarea
                  rows={3}
                  value={seoMetaDescription}
                  onChange={(e) => setSeoMetaDescription(e.target.value)}
                  placeholder={seoTarget.fallbackDescription || `Explore verified stays in ${seoTarget.name}.`}
                  maxLength={320}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm text-[var(--foreground)]"
                />
              </div>

              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)]/60 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[var(--foreground)]">Social Sharing Image (Optional)</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSeoImagePickerOpen(true)}
                      className="rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer"
                    >
                      Select Media
                    </button>
                    {seoOgImageUrl && (
                      <button
                        type="button"
                        onClick={() => setSeoOgImageUrl("")}
                        className="rounded-lg border border-[var(--border)] px-2 py-1 text-xs font-medium text-[var(--foreground)] cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <p className="truncate text-[11px] text-[var(--muted-foreground)]">
                  {seoOgImageUrl || seoTarget.fallbackImage || "Uses destination cover or platform default"}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSeoTarget(null)}
                className="h-9 rounded-xl border border-[var(--border)] px-4 text-xs font-medium text-[var(--foreground)] hover:bg-[var(--surface-secondary)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={applyDestinationSeo}
                className="h-9 rounded-xl bg-zinc-900 px-4 text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer"
              >
                Apply in Draft
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      <CmsMediaPickerModal
        isOpen={seoImagePickerOpen}
        onClose={() => setSeoImagePickerOpen(false)}
        currentUrl={seoOgImageUrl || seoTarget?.fallbackImage}
        title="Select Destination Social Sharing Image"
        onSelect={(asset) => {
          setSeoOgImageUrl(asset.url);
          setSeoImagePickerOpen(false);
        }}
      />
    </div>
  );
}
