"use client";

/* eslint-disable @next/next/no-img-element -- Media picker thumbnails and preview assets can be remote CDN URLs */

import { useCallback, useEffect, useMemo, useState } from "react";
import { CmsMediaPickerModal } from "@/components/admin/cms/cms-media-picker-modal";
import {
  MarketingSectionRenderer,
  type MarketingSectionRenderModel,
} from "@/components/cms/marketing-section-renderer";
import {
  SearchableFilterCombobox,
  type SearchableFilterOption,
  type SearchableFilterPage,
} from "@/components/ui/searchable-filter-combobox";
import {
  FEATURE_ICON_OPTIONS,
  MARKETING_INTERNAL_PAGE_OPTIONS,
  MARKETING_SECTION_META,
  MARKETING_SECTION_TEMPLATES,
  createDefaultMarketingConfig,
  extractCmsStaticPageSlug,
  formatTestimonialReviewerName,
  getDefaultMarketingAppearance,
  getMarketingSectionValidationErrors,
  isValidHttpsUrl,
  type MarketingAppearance,
  type MarketingConfig,
  type MarketingCtaTargetType,
  type MarketingFeatureItem,
  type MarketingReviewItem,
  type MarketingSectionTemplateId,
} from "@/lib/cms/marketing-sections";
import type { SectionTemplateId } from "@/lib/cms/section-registry";

export interface MarketingSectionEditorShape {
  id: string;
  templateId: SectionTemplateId;
  sectionKey: string;
  title?: string;
  subtitle?: string;
  description?: string;
  displayOrder: number;
  isVisible: boolean;
  placement: "HOMEPAGE_PROPERTY_ROWS";
  marketingConfig?: MarketingConfig;
}

type ModalTab = "basic" | "content" | "appearance" | "preview";

const COMMON_TIMEZONES = [
  "UTC",
  "Asia/Riyadh",
  "Asia/Dubai",
  "Europe/London",
  "Europe/Paris",
  "America/New_York",
  "America/Los_Angeles",
];

function toLocalDatetimeInput(iso: string | null | undefined): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return "";
  }
}

function toIsoDatetime(localValue: string): string | null {
  if (!localValue.trim()) return null;
  try {
    const d = new Date(localValue);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  } catch {
    return null;
  }
}

function hexLuminance(hex: string) {
  const values = [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255);
  const [red, green, blue] = values.map((value) =>
    value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrastRatio(foreground: string, background: string): number {
  const hexRegex = /^#[0-9A-Fa-f]{6}$/;
  if (!hexRegex.test(foreground) || !hexRegex.test(background)) return 21;
  const [lighter, darker] = [hexLuminance(foreground), hexLuminance(background)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

function MarketingColorControl({
  label,
  value,
  defaultValue,
  onChange,
}: {
  label: string;
  value: string;
  defaultValue: string;
  onChange: (value: string) => void;
}) {
  const valid = /^#[0-9A-Fa-f]{6}$/.test(value);
  return (
    <div className="rounded-xl border border-zinc-200 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="truncate text-xs font-medium text-zinc-800" title={label}>
          {label}
        </label>
        <button
          type="button"
          onClick={() => onChange(defaultValue)}
          aria-label={`Reset ${label} to default`}
          title="Reset to default"
          className="shrink-0 text-xs font-medium text-amber-700 hover:text-amber-800 cursor-pointer"
        >
          Reset
        </button>
      </div>
      <div className="mt-1.5 flex items-center gap-2">
        <input
          aria-label={`${label} color picker`}
          type="color"
          value={valid ? value : defaultValue}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="size-7 shrink-0 cursor-pointer rounded border border-zinc-200 bg-transparent p-0"
        />
        <span
          className="size-6 shrink-0 rounded-md border border-zinc-200"
          style={{ backgroundColor: valid ? value : defaultValue }}
          aria-hidden="true"
        />
        <input
          aria-label={`${label} HEX value`}
          value={value}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          maxLength={7}
          spellCheck={false}
          className="min-w-0 flex-1 rounded-lg border border-zinc-200 px-2 py-1 font-mono text-xs text-zinc-900 focus:border-zinc-900 focus:outline-hidden"
        />
      </div>
      {!valid && <p className="mt-1 text-[11px] text-rose-600">Enter a valid 6-digit HEX color.</p>}
    </div>
  );
}

export function MarketingSectionModal({
  section,
  isCreating,
  onClose,
  onSave,
  onAdd,
}: {
  section: MarketingSectionEditorShape;
  isCreating: boolean;
  onClose: () => void;
  onSave: (updates: Partial<MarketingSectionEditorShape>) => void;
  onAdd: (newSection: MarketingSectionEditorShape) => void;
}) {
  const initialTemplateId = section.templateId as MarketingSectionTemplateId;
  const [templateId, setTemplateId] = useState<MarketingSectionTemplateId>(initialTemplateId);
  const [activeTab, setActiveTab] = useState<ModalTab>("basic");
  const [previewViewport, setPreviewViewport] = useState<"desktop" | "mobile">("desktop");

  const initialConfig = section.marketingConfig ?? createDefaultMarketingConfig(initialTemplateId);
  const [internalName, setInternalName] = useState(
    initialConfig.internalName || (isCreating ? "" : section.title || ""),
  );
  const [title, setTitle] = useState(isCreating ? "" : section.title || "");
  const [subtitle, setSubtitle] = useState(section.subtitle || "");
  const [description, setDescription] = useState(section.description || "");
  const [isVisible, setIsVisible] = useState(section.isVisible);
  const [config, setConfig] = useState<MarketingConfig>(() => ({
    ...createDefaultMarketingConfig(initialTemplateId),
    ...initialConfig,
    appearance: {
      ...getDefaultMarketingAppearance(initialTemplateId),
      ...(initialConfig.appearance || {}),
    },
    layout: {
      ...createDefaultMarketingConfig(initialTemplateId).layout,
      ...(initialConfig.layout || {}),
    },
    cta: {
      ...createDefaultMarketingConfig(initialTemplateId).cta,
      ...(initialConfig.cta || {}),
    },
    schedule: {
      ...createDefaultMarketingConfig(initialTemplateId).schedule,
      ...(initialConfig.schedule || {}),
    },
  }));

  // Media Picker target
  const [mediaTarget, setMediaTarget] = useState<
    null | { kind: "MAIN" } | { kind: "QR" } | { kind: "FEATURE"; featureId: string }
  >(null);

  // Approved Reviews Search State (for Testimonials)
  const [reviewSearch, setReviewSearch] = useState("");
  const [reviewCandidates, setReviewCandidates] = useState<
    Array<{
      id: string;
      rating: number;
      comment: string;
      createdAt?: string | null;
      author?: { name?: string | null } | null;
      listing?: { title?: string | null } | null;
    }>
  >([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewsError, setReviewsError] = useState<string | null>(null);
  const [internalPageOptions, setInternalPageOptions] = useState<SearchableFilterOption[]>(() =>
    MARKETING_INTERNAL_PAGE_OPTIONS.map((opt) => ({
      value: opt.path,
      label: opt.label,
      description: opt.description,
    })),
  );
  const [publishedStaticSlugs, setPublishedStaticSlugs] = useState<string[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/v1/admin/cms/campaigns/references?kind=internal_page", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (controller.signal.aborted || !Array.isArray(payload?.data)) return;
        const rows = payload.data as Array<{ id: string; name: string; path: string; source?: string }>;
        if (!rows.length) return;
        setInternalPageOptions(
          rows.map((row) => ({
            value: row.path || row.id,
            label: row.name,
            description: row.source === "Published CMS page" ? `${row.path} · Published CMS page` : row.path,
          })),
        );
        const slugs = rows
          .map((row) => extractCmsStaticPageSlug(row.path || row.id))
          .filter((slug): slug is string => Boolean(slug));
        setPublishedStaticSlugs(slugs);
      })
      .catch(() => {
        // Fallback safely to built-in verified guest routes if offline
      });
    return () => controller.abort();
  }, []);

  const typeMeta = MARKETING_SECTION_META[templateId];
  const defaultAppearance = getDefaultMarketingAppearance(templateId);
  const appearance: MarketingAppearance = config.appearance ?? defaultAppearance;

  const updateConfig = useCallback((patch: Partial<MarketingConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateAppearance = useCallback(
    (patch: Partial<MarketingAppearance>) => {
      setConfig((prev) => ({
        ...prev,
        appearance: {
          ...getDefaultMarketingAppearance(templateId),
          ...(prev.appearance || {}),
          ...patch,
        },
      }));
    },
    [templateId],
  );

  const updateLayout = useCallback((patch: Partial<MarketingConfig["layout"]>) => {
    setConfig((prev) => ({
      ...prev,
      layout: { ...prev.layout, ...patch },
    }));
  }, []);

  const updateCta = useCallback((patch: Partial<MarketingConfig["cta"]>) => {
    setConfig((prev) => ({
      ...prev,
      cta: { ...prev.cta, ...patch },
    }));
  }, []);

  const handleSwitchType = (nextType: MarketingSectionTemplateId) => {
    setTemplateId(nextType);
    const nextDefaults = getDefaultMarketingAppearance(nextType);
    setConfig((prev) => ({
      ...prev,
      appearance: nextDefaults,
      cta: {
        ...prev.cta,
        targetReference:
          nextType === "MARKETING_LOYALTY_REFERRAL" &&
          prev.cta.targetType === "INTERNAL_PAGE" &&
          !prev.cta.targetReference.trim()
            ? "/profile/tab/loyalty"
            : prev.cta.targetReference,
      },
    }));
  };

  // Search approved guest reviews via existing Admin Reviews API
  useEffect(() => {
    if (templateId !== "MARKETING_TESTIMONIALS" || activeTab !== "content") return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setReviewsLoading(true);
      setReviewsError(null);
      try {
        const params = new URLSearchParams({
          status: "PUBLISHED",
          direction: "GUEST_TO_PROPERTY",
          page: "1",
          pageSize: "12",
        });
        if (reviewSearch.trim()) params.set("search", reviewSearch.trim());
        const res = await fetch(`/api/v1/admin/reviews?${params.toString()}`, { signal: controller.signal });
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error?.message || "Unable to load approved reviews.");
        setReviewCandidates(Array.isArray(json.data) ? json.data : []);
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === "AbortError") return;
        setReviewsError(err instanceof Error ? err.message : "Failed to load reviews.");
      } finally {
        if (!controller.signal.aborted) {
          setReviewsLoading(false);
        }
      }
    }, 150);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [templateId, activeTab, reviewSearch]);

  const loadCtaReferenceOptions = useCallback(
    async (
      kind: "destination" | "property",
      query: string,
      signal: AbortSignal,
      selected?: string,
    ): Promise<SearchableFilterPage> => {
      const params = new URLSearchParams({ kind, q: query.trim() });
      if (selected) params.set("id", selected);
      const response = await fetch(`/api/v1/admin/cms/campaigns/references?${params}`, { signal });
      const data = await response.json();
      if (!response.ok) throw new Error(data?.error?.message || "Unable to load options.");
      const items = Array.isArray(data.data) ? data.data : [];
      return {
        hasMore: false,
        options: items.map(
          (item: { id: string; name?: string; title?: string; city?: string; country?: string }) => ({
            value: item.id,
            label: kind === "destination" ? item.name || item.city || "Destination" : item.title || item.name || "Listing",
            description: [item.city, item.country].filter(Boolean).join(", ") || undefined,
          }),
        ),
      };
    },
    [],
  );

  // Feature CRUD & Reorder (Features & Benefits)
  const addFeature = () => {
    if (config.features.length >= 6) return;
    const item: MarketingFeatureItem = {
      id: `feat_${Date.now()}_${config.features.length + 1}`,
      icon: "shield",
      imageUrl: "",
      imageAlt: "",
      title: "",
      description: "",
      linkLabel: "",
      linkUrl: "",
    };
    updateConfig({ features: [...config.features, item] });
  };

  const updateFeature = (id: string, patch: Partial<MarketingFeatureItem>) => {
    updateConfig({
      features: config.features.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    });
  };

  const removeFeature = (id: string) => {
    updateConfig({ features: config.features.filter((f) => f.id !== id) });
  };

  const moveFeature = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= config.features.length) return;
    const list = [...config.features];
    const [moved] = list.splice(index, 1);
    list.splice(nextIdx, 0, moved);
    updateConfig({ features: list });
  };

  // Review selection & ordering
  const toggleReviewSelection = (candidate: (typeof reviewCandidates)[number]) => {
    const exists = config.selectedReviews.some((r) => r.id === candidate.id);
    if (exists) {
      updateConfig({
        selectedReviews: config.selectedReviews.filter((r) => r.id !== candidate.id),
      });
      return;
    }
    if (config.selectedReviews.length >= 12) return;
    const nextItem: MarketingReviewItem = {
      id: candidate.id,
      rating: candidate.rating,
      comment: candidate.comment,
      authorName: formatTestimonialReviewerName(candidate.author?.name),
      listingTitle: candidate.listing?.title || "",
      createdAt: candidate.createdAt || null,
    };
    updateConfig({ selectedReviews: [...config.selectedReviews, nextItem] });
  };

  const moveSelectedReview = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= config.selectedReviews.length) return;
    const list = [...config.selectedReviews];
    const [moved] = list.splice(index, 1);
    list.splice(nextIdx, 0, moved);
    updateConfig({ selectedReviews: list });
  };

  const currentConfig: MarketingConfig = useMemo(
    () => ({
      ...config,
      internalName,
    }),
    [config, internalName],
  );

  const draftErrors = useMemo(
    () =>
      getMarketingSectionValidationErrors(
        {
          templateId,
          title,
          description,
          marketingConfig: currentConfig,
        },
        { strict: false, publishedStaticSlugs },
      ),
    [templateId, title, description, currentConfig, publishedStaticSlugs],
  );

  const strictReadinessWarnings = useMemo(
    () =>
      getMarketingSectionValidationErrors(
        {
          templateId,
          title,
          description,
          marketingConfig: currentConfig,
        },
        { strict: true, publishedStaticSlugs },
      ).filter((msg) => !draftErrors.includes(msg)),
    [templateId, title, description, currentConfig, draftErrors, publishedStaticSlugs],
  );

  const contrastWarnings = useMemo(() => {
    const list: string[] = [];
    if (templateId !== "MARKETING_BANNER" && contrastRatio(appearance.headingColor, appearance.backgroundColor) < 4.5) {
      list.push("Heading text may have low contrast against section background.");
    }
    if (config.cta.enabled && contrastRatio(appearance.ctaTextColor, appearance.ctaBackgroundColor) < 4.5) {
      list.push("CTA button text may be difficult to read against button background.");
    }
    if (config.promotionalLabel.trim() && contrastRatio(appearance.badgeTextColor, appearance.badgeBackgroundColor) < 4.5) {
      list.push("Promotional badge text may have low contrast against badge background.");
    }
    return list;
  }, [templateId, appearance, config.cta.enabled, config.promotionalLabel]);

  const previewSectionModel: MarketingSectionRenderModel = useMemo(
    () => ({
      templateId,
      title: title || internalName || typeMeta.name,
      subtitle,
      description,
      marketingConfig: currentConfig,
    }),
    [templateId, title, internalName, typeMeta.name, subtitle, description, currentConfig],
  );

  const handleConfirm = () => {
    if (draftErrors.length > 0) return;
    const updates: Partial<MarketingSectionEditorShape> = {
      templateId,
      title: title.trim(),
      subtitle: subtitle.trim(),
      description: description.trim(),
      isVisible,
      marketingConfig: currentConfig,
    };
    if (isCreating) {
      onAdd({
        ...section,
        ...updates,
        templateId,
      });
    } else {
      onSave(updates);
    }
  };

  const supportsCta =
    templateId === "MARKETING_BANNER" ||
    templateId === "MARKETING_IMAGE_TEXT" ||
    templateId === "MARKETING_LOYALTY_REFERRAL";

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="marketing-editor-title"
    >
      <div className="fixed inset-0 bg-black/50" onClick={onClose} aria-hidden="true" />
      <div className="relative flex max-h-[90vh] w-full max-w-[960px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Sticky Header */}
        <header className="flex flex-none items-center justify-between border-b border-zinc-200 px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 id="marketing-editor-title" className="text-lg font-medium text-zinc-900">
                {isCreating ? "Create Marketing Section" : "Edit Marketing Section"}
              </h2>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${typeMeta.badgeColor}`}>
                {typeMeta.name}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-zinc-500">
              {typeMeta.description} Changes remain in draft until saved and published.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 cursor-pointer"
            aria-label="Close modal"
          >
            ✕
          </button>
        </header>

        {/* 4 Tabs */}
        <nav className="flex flex-none gap-1 overflow-x-auto border-b border-zinc-200 bg-zinc-50 px-6 pt-2">
          {[
            { id: "basic" as const, label: "Basic Information" },
            { id: "content" as const, label: "Content & Media" },
            { id: "appearance" as const, label: "Appearance & Layout" },
            { id: "preview" as const, label: "Live Preview" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`border-b-2 px-4 py-2.5 text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? "border-zinc-900 text-zinc-900 bg-white rounded-t-lg"
                  : "border-transparent text-zinc-500 hover:text-zinc-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-5">
          {draftErrors.length > 0 && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              <p className="font-medium">Complete required section fields:</p>
              <ul className="mt-1 list-disc pl-4 space-y-0.5">
                {draftErrors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {strictReadinessWarnings.length > 0 && draftErrors.length === 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <p className="font-medium">Draft ready — required before future publishing:</p>
              <ul className="mt-1 list-disc pl-4 space-y-0.5">
                {strictReadinessWarnings.map((warn) => (
                  <li key={warn}>{warn}</li>
                ))}
              </ul>
            </div>
          )}

          {/* TAB 1: BASIC INFORMATION */}
          {activeTab === "basic" && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Internal Section Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={internalName}
                    onChange={(e) => setInternalName(e.target.value)}
                    placeholder="e.g., Host Onboarding Split Promo"
                    className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-hidden"
                  />
                  <p className="mt-1 text-[11px] text-zinc-500">Shown cleanly in Admin lists and selectors.</p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Section Type</label>
                  {isCreating ? (
                    <select
                      value={templateId}
                      onChange={(e) => handleSwitchType(e.target.value as MarketingSectionTemplateId)}
                      className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-hidden"
                    >
                      {MARKETING_SECTION_TEMPLATES.map((id) => (
                        <option key={id} value={id}>
                          {MARKETING_SECTION_META[id].name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-700">
                      {typeMeta.name}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Public Heading <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Become a Homyz Host"
                    className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Subtitle (Optional)</label>
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="Short supporting line"
                    className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Description (Optional)</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Descriptive copy displayed in this marketing section..."
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-hidden"
                />
              </div>

              <label className="flex items-center justify-between rounded-xl border border-zinc-200 p-3.5 cursor-pointer">
                <div>
                  <p className="text-sm font-medium text-zinc-900">Visible on Homepage</p>
                  <p className="text-xs text-zinc-500">Controls whether this section is active in the section layout.</p>
                </div>
                <input
                  type="checkbox"
                  checked={isVisible}
                  onChange={(e) => setIsVisible(e.target.checked)}
                  className="size-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-900"
                />
              </label>

              {/* Optional Scheduling */}
              <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-3">
                <div>
                  <p className="text-xs font-medium text-zinc-900">Optional Schedule</p>
                  <p className="text-[11px] text-zinc-500">
                    Leave empty to keep the section available whenever visible.
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-700 mb-1">Start Date &amp; Time</label>
                    <input
                      type="datetime-local"
                      value={toLocalDatetimeInput(config.schedule.startAt)}
                      onChange={(e) =>
                        updateConfig({
                          schedule: { ...config.schedule, startAt: toIsoDatetime(e.target.value) },
                        })
                      }
                      className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-700 mb-1">Expiration Date &amp; Time</label>
                    <input
                      type="datetime-local"
                      value={toLocalDatetimeInput(config.schedule.endAt)}
                      onChange={(e) =>
                        updateConfig({
                          schedule: { ...config.schedule, endAt: toIsoDatetime(e.target.value) },
                        })
                      }
                      className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-700 mb-1">Timezone</label>
                    <select
                      value={config.schedule.timezone}
                      onChange={(e) =>
                        updateConfig({
                          schedule: { ...config.schedule, timezone: e.target.value },
                        })
                      }
                      className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900"
                    >
                      {COMMON_TIMEZONES.map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                      {!COMMON_TIMEZONES.includes(config.schedule.timezone) && (
                        <option value={config.schedule.timezone}>{config.schedule.timezone}</option>
                      )}
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: CONTENT & MEDIA */}
          {activeTab === "content" && (
            <div className="space-y-6">
              {/* Main Image Selector for Banner / Image+Text / App Download / Loyalty */}
              {templateId !== "MARKETING_FEATURES_BENEFITS" && templateId !== "MARKETING_TESTIMONIALS" && (
                <div className="rounded-2xl border border-zinc-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-medium text-zinc-900">
                        {templateId === "MARKETING_BANNER"
                          ? "Cover Image"
                          : templateId === "MARKETING_APP_DOWNLOAD"
                          ? "App Promotional Image"
                          : templateId === "MARKETING_LOYALTY_REFERRAL"
                          ? "Promotional Image"
                          : "Section Image"}
                      </h3>
                      <p className="text-xs text-zinc-500">Select or upload actual imagery using the Media Library.</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setMediaTarget({ kind: "MAIN" })}
                        className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer"
                      >
                        {config.image.url ? "Replace Image" : "Select from Media Library"}
                      </button>
                      {config.image.url && (
                        <button
                          type="button"
                          onClick={() =>
                            updateConfig({ image: { assetId: null, url: "", altText: "" } })
                          }
                          className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  {config.image.url ? (
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                      <div className="aspect-[16/10] w-full max-w-[220px] shrink-0 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100">
                        <img
                          src={config.image.url}
                          alt={config.image.altText || "Selected media"}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="flex-1">
                        <label className="block text-xs font-medium text-zinc-700 mb-1">Image Alt Text</label>
                        <input
                          type="text"
                          value={config.image.altText}
                          onChange={(e) =>
                            updateConfig({ image: { ...config.image, altText: e.target.value } })
                          }
                          placeholder="Accessible description of the image"
                          className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-5 text-center text-xs text-zinc-500">
                      No image selected yet. Click &ldquo;Select from Media Library&rdquo; to pick or upload an asset.
                    </div>
                  )}
                </div>
              )}

              {/* Promotional Label (Banner & Loyalty) */}
              {(templateId === "MARKETING_BANNER" || templateId === "MARKETING_LOYALTY_REFERRAL" || templateId === "MARKETING_IMAGE_TEXT") && (
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Promotional Badge Label (Optional)
                  </label>
                  <input
                    type="text"
                    value={config.promotionalLabel}
                    onChange={(e) => updateConfig({ promotionalLabel: e.target.value })}
                    placeholder="e.g., New Destination, Host Exclusive, StayElite Perks"
                    maxLength={40}
                    className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900"
                  />
                </div>
              )}

              {/* CTA Configuration */}
              {supportsCta && (
                <div className="rounded-2xl border border-zinc-200 p-4 space-y-4">
                  <label className="flex items-center justify-between cursor-pointer">
                    <div>
                      <h3 className="text-sm font-medium text-zinc-900">CTA Button Configuration</h3>
                      <p className="text-xs text-zinc-500">Add an optional button linking guests to an approved target.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={config.cta.enabled}
                      onChange={(e) => updateCta({ enabled: e.target.checked })}
                      className="size-4 rounded border-zinc-300 text-zinc-900"
                    />
                  </label>

                  {config.cta.enabled && (
                    <div className="grid gap-4 border-t border-zinc-100 pt-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 mb-1">
                          CTA Button Text <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={config.cta.label}
                          onChange={(e) => updateCta({ label: e.target.value })}
                          placeholder="e.g., Explore Stays, Become a Host"
                          maxLength={50}
                          className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-zinc-700 mb-1">Destination Type</label>
                        <select
                          value={config.cta.targetType}
                          onChange={(e) => {
                            const nextType = e.target.value as MarketingCtaTargetType;
                            updateCta({
                              targetType: nextType,
                              targetReference: "",
                              targetLabel: "",
                            });
                          }}
                          className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900"
                        >
                          <option value="INTERNAL_PAGE">Internal Homyz Page</option>
                          <option value="PROPERTY">Published Listing</option>
                          <option value="DESTINATION">Featured Destination</option>
                          <option value="EXTERNAL_URL">External URL (https://)</option>
                        </select>
                      </div>

                      {config.cta.targetType === "INTERNAL_PAGE" && (
                        <div className="sm:col-span-2">
                          <SearchableFilterCombobox
                            key="marketing-cta-internal-page"
                            label="Internal Homyz Page"
                            placeholder="Search verified Homyz pages..."
                            value={config.cta.targetReference}
                            onChange={(val) => updateCta({ targetReference: val })}
                            options={internalPageOptions}
                            portal
                          />
                        </div>
                      )}

                      {config.cta.targetType === "PROPERTY" && (
                        <div className="sm:col-span-2">
                          <SearchableFilterCombobox
                            key="marketing-cta-property"
                            label="Published Listing"
                            placeholder="Search published listings..."
                            value={config.cta.targetReference}
                            onChange={(val) => updateCta({ targetReference: val })}
                            loadOptions={(q, _p, sig, sel) => loadCtaReferenceOptions("property", q, sig, sel)}
                            cacheScope="marketing-cta-property"
                            portal
                          />
                        </div>
                      )}

                      {config.cta.targetType === "DESTINATION" && (
                        <div className="sm:col-span-2">
                          <SearchableFilterCombobox
                            key="marketing-cta-destination"
                            label="Featured Destination"
                            placeholder="Search featured destinations..."
                            value={config.cta.targetReference}
                            onChange={(val) => updateCta({ targetReference: val })}
                            loadOptions={(q, _p, sig, sel) => loadCtaReferenceOptions("destination", q, sig, sel)}
                            cacheScope="marketing-cta-destination"
                            portal
                          />
                        </div>
                      )}

                      {config.cta.targetType === "EXTERNAL_URL" && (
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-zinc-700 mb-1">
                            Valid HTTPS URL <span className="text-rose-500">*</span>
                          </label>
                          <input
                            type="url"
                            value={config.cta.targetReference}
                            onChange={(e) => updateCta({ targetReference: e.target.value })}
                            placeholder="https://example.com"
                            pattern="https://.*"
                            className={`w-full rounded-xl border px-3 py-2 text-sm text-zinc-900 ${
                              config.cta.targetReference.trim() && !isValidHttpsUrl(config.cta.targetReference)
                                ? "border-rose-400 focus:border-rose-500"
                                : "border-zinc-200"
                            }`}
                          />
                          {config.cta.targetReference.trim() && !isValidHttpsUrl(config.cta.targetReference) ? (
                            <p className="mt-1 text-[11px] text-rose-600">
                              Enter a valid HTTPS URL starting with https:// (HTTP and relative paths are not allowed).
                            </p>
                          ) : (
                            <p className="mt-1 text-[11px] text-zinc-500">
                              Opens safely in a new tab with rel=&ldquo;noopener noreferrer&rdquo;.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* App Download Store Links & Optional QR */}
              {templateId === "MARKETING_APP_DOWNLOAD" && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-zinc-200 p-4 space-y-4">
                    <div>
                      <h3 className="text-sm font-medium text-zinc-900">Mobile App Store Links</h3>
                      <p className="text-xs text-zinc-500">
                        Only buttons with valid configured URLs will render. Leave blank if unavailable.
                      </p>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 mb-1">Apple App Store URL</label>
                        <input
                          type="url"
                          value={config.appleAppStoreUrl}
                          onChange={(e) => updateConfig({ appleAppStoreUrl: e.target.value })}
                          placeholder="https://apps.apple.com/..."
                          className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 mb-1">Google Play Store URL</label>
                        <input
                          type="url"
                          value={config.googlePlayStoreUrl}
                          onChange={(e) => updateConfig({ googlePlayStoreUrl: e.target.value })}
                          placeholder="https://play.google.com/store/apps/..."
                          className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-zinc-200 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-medium text-zinc-900">QR Code Image (Optional)</h3>
                        <p className="text-xs text-zinc-500">Select an uploaded QR graphic from Media Library.</p>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setMediaTarget({ kind: "QR" })}
                          className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50 cursor-pointer"
                        >
                          {config.qrImage.url ? "Replace QR" : "Select QR Image"}
                        </button>
                        {config.qrImage.url && (
                          <button
                            type="button"
                            onClick={() =>
                              updateConfig({ qrImage: { assetId: null, url: "", altText: "" } })
                            }
                            className="rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                    {config.qrImage.url && (
                      <div className="flex items-center gap-3">
                        <img
                          src={config.qrImage.url}
                          alt={config.qrImage.altText || "QR preview"}
                          className="size-16 rounded-lg border border-zinc-200 object-contain"
                        />
                        <input
                          type="text"
                          value={config.qrImage.altText}
                          onChange={(e) =>
                            updateConfig({ qrImage: { ...config.qrImage, altText: e.target.value } })
                          }
                          placeholder="QR code alt text"
                          className="flex-1 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs text-zinc-900"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Features & Benefits Repeater */}
              {templateId === "MARKETING_FEATURES_BENEFITS" && (
                <div className="rounded-2xl border border-zinc-200 p-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-medium text-zinc-900">
                        Feature Items ({config.features.length} / 6)
                      </h3>
                      <p className="text-xs text-zinc-500">Add, edit, remove, and reorder platform benefits.</p>
                    </div>
                    <button
                      type="button"
                      onClick={addFeature}
                      disabled={config.features.length >= 6}
                      className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-45 cursor-pointer"
                    >
                      + Add Feature
                    </button>
                  </div>

                  {config.features.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-zinc-300 py-6 text-center text-xs text-zinc-500">
                      No feature items added yet. Click &ldquo;+ Add Feature&rdquo; to create your first item.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {config.features.map((feat, idx) => (
                        <div key={feat.id} className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-zinc-700">Feature #{idx + 1}</span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => moveFeature(idx, -1)}
                                disabled={idx === 0}
                                className="rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] text-zinc-700 disabled:opacity-40 cursor-pointer"
                              >
                                Up
                              </button>
                              <button
                                type="button"
                                onClick={() => moveFeature(idx, 1)}
                                disabled={idx === config.features.length - 1}
                                className="rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] text-zinc-700 disabled:opacity-40 cursor-pointer"
                              >
                                Down
                              </button>
                              <button
                                type="button"
                                onClick={() => removeFeature(feat.id)}
                                className="rounded border border-rose-200 bg-white px-2 py-1 text-[11px] text-rose-700 hover:bg-rose-50 cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-2">
                            <div>
                              <label className="block text-[11px] font-medium text-zinc-700 mb-1">
                                Title <span className="text-rose-500">*</span>
                              </label>
                              <input
                                type="text"
                                value={feat.title}
                                onChange={(e) => updateFeature(feat.id, { title: e.target.value })}
                                placeholder="e.g., Secure Payments"
                                className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-zinc-700 mb-1">Icon / Image</label>
                              <div className="flex gap-1.5">
                                <select
                                  value={feat.icon}
                                  onChange={(e) =>
                                    updateFeature(feat.id, {
                                      icon: e.target.value as MarketingFeatureItem["icon"],
                                    })
                                  }
                                  className="flex-1 rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs text-zinc-900"
                                >
                                  {FEATURE_ICON_OPTIONS.map((opt) => (
                                    <option key={opt.id} value={opt.id}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() => setMediaTarget({ kind: "FEATURE", featureId: feat.id })}
                                  className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                                >
                                  {feat.imageUrl ? "Change Img" : "Image"}
                                </button>
                                {feat.imageUrl && (
                                  <button
                                    type="button"
                                    onClick={() => updateFeature(feat.id, { imageUrl: "", imageAlt: "" })}
                                    className="rounded-lg border border-rose-200 bg-white px-2 py-1.5 text-[11px] text-rose-700 cursor-pointer"
                                  >
                                    ×
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-zinc-700 mb-1">Short Description</label>
                            <input
                              type="text"
                              value={feat.description}
                              onChange={(e) => updateFeature(feat.id, { description: e.target.value })}
                              placeholder="Concise description of this benefit"
                              className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900"
                            />
                          </div>

                          <div className="grid gap-3 sm:grid-cols-2">
                            <input
                              type="text"
                              value={feat.linkLabel || ""}
                              onChange={(e) => updateFeature(feat.id, { linkLabel: e.target.value })}
                              placeholder="Optional link text (e.g., Learn more)"
                              className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900"
                            />
                            <input
                              type="text"
                              value={feat.linkUrl || ""}
                              onChange={(e) => updateFeature(feat.id, { linkUrl: e.target.value })}
                              placeholder="Optional route (/help) or https://..."
                              className="w-full rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-900"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Testimonials Approved Reviews Selector */}
              {templateId === "MARKETING_TESTIMONIALS" && (
                <div className="space-y-4">
                  <div className="grid gap-4 rounded-2xl border border-zinc-200 p-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">Maximum Displayed Reviews</label>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        value={config.maxReviews}
                        onChange={(e) =>
                          updateConfig({
                            maxReviews: Math.max(1, Math.min(12, Number(e.target.value) || 1)),
                          })
                        }
                        className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">Review Ordering</label>
                      <select
                        value={config.reviewOrder}
                        onChange={(e) =>
                          updateConfig({
                            reviewOrder: e.target.value as MarketingConfig["reviewOrder"],
                          })
                        }
                        className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900"
                      >
                        <option value="CUSTOM">Selected Order</option>
                        <option value="HIGHEST_RATING">Highest Rating First</option>
                        <option value="MOST_RECENT">Most Recent First</option>
                      </select>
                    </div>
                  </div>

                  {/* Selected Approved Reviews */}
                  <div className="rounded-2xl border border-zinc-200 p-4 space-y-3">
                    <h3 className="text-sm font-medium text-zinc-900">
                      Selected Approved Reviews ({config.selectedReviews.length})
                    </h3>
                    {config.selectedReviews.length === 0 ? (
                      <p className="text-xs text-zinc-500">No reviews selected yet. Pick approved reviews below.</p>
                    ) : (
                      <div className="space-y-2">
                        {config.selectedReviews.map((rev, idx) => (
                          <div
                            key={rev.id}
                            className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-medium text-zinc-900">
                                {rev.authorName} · ★ {rev.rating.toFixed(1)}{" "}
                                {rev.listingTitle && <span className="font-normal text-zinc-500">({rev.listingTitle})</span>}
                              </p>
                              <p className="mt-1 line-clamp-2 text-xs text-zinc-600">{rev.comment}</p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => moveSelectedReview(idx, -1)}
                                disabled={idx === 0 || config.reviewOrder !== "CUSTOM"}
                                className="rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] disabled:opacity-40 cursor-pointer"
                              >
                                Up
                              </button>
                              <button
                                type="button"
                                onClick={() => moveSelectedReview(idx, 1)}
                                disabled={idx === config.selectedReviews.length - 1 || config.reviewOrder !== "CUSTOM"}
                                className="rounded border border-zinc-200 bg-white px-2 py-1 text-[11px] disabled:opacity-40 cursor-pointer"
                              >
                                Down
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateConfig({
                                    selectedReviews: config.selectedReviews.filter((r) => r.id !== rev.id),
                                  })
                                }
                                className="rounded border border-rose-200 bg-white px-2 py-1 text-[11px] text-rose-700 cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Approved Reviews Search */}
                  <div className="rounded-2xl border border-zinc-200 p-4 space-y-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <h3 className="text-sm font-medium text-zinc-900">Approved Guest Reviews (Reviews Module)</h3>
                      <input
                        type="text"
                        value={reviewSearch}
                        onChange={(e) => setReviewSearch(e.target.value)}
                        placeholder="Search by review text, guest, or listing..."
                        className="w-full rounded-xl border border-zinc-200 px-3 py-1.5 text-xs text-zinc-900 sm:max-w-xs"
                      />
                    </div>
                    {reviewsLoading ? (
                      <div className="h-24 animate-pulse rounded-xl bg-zinc-100" />
                    ) : reviewsError ? (
                      <p className="text-xs text-rose-700">{reviewsError}</p>
                    ) : reviewCandidates.length === 0 ? (
                      <p className="text-xs text-zinc-500">No approved published guest reviews match your search.</p>
                    ) : (
                      <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                        {reviewCandidates.map((cand) => {
                          const selectedFlag = config.selectedReviews.some((r) => r.id === cand.id);
                          return (
                            <div
                              key={cand.id}
                              className="flex items-start justify-between gap-3 rounded-xl border border-zinc-200 p-3 hover:border-zinc-300"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-medium text-zinc-900">
                                  {formatTestimonialReviewerName(cand.author?.name)} · ★ {cand.rating.toFixed(1)} ·{" "}
                                  <span className="font-normal text-zinc-500">{cand.listing?.title || "Listing"}</span>
                                </p>
                                <p className="mt-1 line-clamp-2 text-xs text-zinc-600">{cand.comment}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => toggleReviewSelection(cand)}
                                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer ${
                                  selectedFlag
                                    ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                                    : "bg-zinc-900 text-white hover:bg-zinc-800"
                                }`}
                              >
                                {selectedFlag ? "Selected" : "Add"}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: APPEARANCE & LAYOUT */}
          {activeTab === "appearance" && (
            <div className="space-y-6">
              {/* Type-Relevant Layout Settings */}
              <div className="rounded-2xl border border-zinc-200 p-4 space-y-4">
                <h3 className="text-sm font-medium text-zinc-900">Layout Configuration</h3>

                {templateId === "MARKETING_BANNER" && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">Banner Height</label>
                      <select
                        value={config.layout.bannerHeight}
                        onChange={(e) =>
                          updateLayout({ bannerHeight: e.target.value as "COMPACT" | "STANDARD" })
                        }
                        className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
                      >
                        <option value="COMPACT">Compact Height</option>
                        <option value="STANDARD">Standard Height</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">Text Alignment</label>
                      <select
                        value={config.layout.textAlignment}
                        onChange={(e) =>
                          updateLayout({ textAlignment: e.target.value as "LEFT" | "CENTER" })
                        }
                        className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
                      >
                        <option value="LEFT">Left Aligned</option>
                        <option value="CENTER">Center Aligned</option>
                      </select>
                    </div>
                  </div>
                )}

                {templateId === "MARKETING_IMAGE_TEXT" && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">Image Position</label>
                      <select
                        value={config.layout.imagePosition}
                        onChange={(e) =>
                          updateLayout({ imagePosition: e.target.value as "LEFT" | "RIGHT" })
                        }
                        className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
                      >
                        <option value="LEFT">Image Left</option>
                        <option value="RIGHT">Image Right</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">Content Alignment</label>
                      <select
                        value={config.layout.contentAlignment}
                        onChange={(e) =>
                          updateLayout({ contentAlignment: e.target.value as "LEFT" | "CENTER" })
                        }
                        className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
                      >
                        <option value="LEFT">Left Aligned</option>
                        <option value="CENTER">Center Aligned</option>
                      </select>
                    </div>
                  </div>
                )}

                {templateId === "MARKETING_FEATURES_BENEFITS" && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Desktop Grid Columns</label>
                    <select
                      value={config.layout.gridColumns}
                      onChange={(e) =>
                        updateLayout({ gridColumns: Number(e.target.value) as 2 | 3 | 4 })
                      }
                      className="w-full max-w-xs rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
                    >
                      <option value={2}>2 Columns</option>
                      <option value={3}>3 Columns</option>
                      <option value={4}>4 Columns</option>
                    </select>
                  </div>
                )}

                {templateId === "MARKETING_APP_DOWNLOAD" && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">App Showcase Layout</label>
                    <select
                      value={config.layout.imagePosition}
                      onChange={(e) =>
                        updateLayout({ imagePosition: e.target.value as "LEFT" | "RIGHT" })
                      }
                      className="w-full max-w-xs rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
                    >
                      <option value="LEFT">Image Left · Details Right</option>
                      <option value="RIGHT">Details Left · Image Right</option>
                    </select>
                  </div>
                )}

                {templateId === "MARKETING_LOYALTY_REFERRAL" && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1">Presentation Layout</label>
                      <select
                        value={config.layout.loyaltyStyle}
                        onChange={(e) =>
                          updateLayout({
                            loyaltyStyle: e.target.value as "COMPACT_BANNER" | "IMAGE_AND_TEXT",
                          })
                        }
                        className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
                      >
                        <option value="IMAGE_AND_TEXT">Image &amp; Text Split</option>
                        <option value="COMPACT_BANNER">Compact Promotional Banner</option>
                      </select>
                    </div>
                    {config.layout.loyaltyStyle === "IMAGE_AND_TEXT" && (
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 mb-1">Image Position</label>
                        <select
                          value={config.layout.imagePosition}
                          onChange={(e) =>
                            updateLayout({ imagePosition: e.target.value as "LEFT" | "RIGHT" })
                          }
                          className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
                        >
                          <option value="LEFT">Image Left</option>
                          <option value="RIGHT">Image Right</option>
                        </select>
                      </div>
                    )}
                  </div>
                )}

                {templateId === "MARKETING_TESTIMONIALS" && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Reviews Display Style</label>
                    <select
                      value={config.layout.testimonialsLayout}
                      onChange={(e) =>
                        updateLayout({
                          testimonialsLayout: e.target.value as "GRID_CARDS" | "CAROUSEL",
                        })
                      }
                      className="w-full max-w-xs rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm"
                    >
                      <option value="GRID_CARDS">Responsive Cards Grid</option>
                      <option value="CAROUSEL">Horizontal Carousel</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Colors & Overlay */}
              <div className="rounded-2xl border border-zinc-200 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-medium text-zinc-900">Appearance &amp; Colors</h3>
                    <p className="text-xs text-zinc-500">Scoped only to this section. No global styling is modified.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateAppearance(defaultAppearance)}
                    className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                  >
                    Reset All to Default
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <MarketingColorControl
                    label="Heading Color"
                    value={appearance.headingColor}
                    defaultValue={defaultAppearance.headingColor}
                    onChange={(headingColor) => updateAppearance({ headingColor })}
                  />
                  <MarketingColorControl
                    label="Subtitle Color"
                    value={appearance.subtitleColor}
                    defaultValue={defaultAppearance.subtitleColor}
                    onChange={(subtitleColor) => updateAppearance({ subtitleColor })}
                  />
                  <MarketingColorControl
                    label="Description Color"
                    value={appearance.descriptionColor}
                    defaultValue={defaultAppearance.descriptionColor}
                    onChange={(descriptionColor) => updateAppearance({ descriptionColor })}
                  />
                  <MarketingColorControl
                    label="Background Color"
                    value={appearance.backgroundColor}
                    defaultValue={defaultAppearance.backgroundColor}
                    onChange={(backgroundColor) => updateAppearance({ backgroundColor })}
                  />
                  {((supportsCta && config.cta.enabled) || templateId === "MARKETING_APP_DOWNLOAD") && (
                    <>
                      <MarketingColorControl
                        label="CTA Text Color"
                        value={appearance.ctaTextColor}
                        defaultValue={defaultAppearance.ctaTextColor}
                        onChange={(ctaTextColor) => updateAppearance({ ctaTextColor })}
                      />
                      <MarketingColorControl
                        label="CTA Background Color"
                        value={appearance.ctaBackgroundColor}
                        defaultValue={defaultAppearance.ctaBackgroundColor}
                        onChange={(ctaBackgroundColor) => updateAppearance({ ctaBackgroundColor })}
                      />
                    </>
                  )}
                  {(templateId === "MARKETING_BANNER" || templateId === "MARKETING_LOYALTY_REFERRAL" || templateId === "MARKETING_IMAGE_TEXT") && (
                    <>
                      <MarketingColorControl
                        label="Badge Text Color"
                        value={appearance.badgeTextColor}
                        defaultValue={defaultAppearance.badgeTextColor}
                        onChange={(badgeTextColor) => updateAppearance({ badgeTextColor })}
                      />
                      <MarketingColorControl
                        label="Badge Background Color"
                        value={appearance.badgeBackgroundColor}
                        defaultValue={defaultAppearance.badgeBackgroundColor}
                        onChange={(badgeBackgroundColor) => updateAppearance({ badgeBackgroundColor })}
                      />
                    </>
                  )}
                  {templateId === "MARKETING_BANNER" && (
                    <MarketingColorControl
                      label="Image Overlay Color"
                      value={appearance.overlayColor}
                      defaultValue={defaultAppearance.overlayColor}
                      onChange={(overlayColor) => updateAppearance({ overlayColor })}
                    />
                  )}
                </div>

                {templateId === "MARKETING_BANNER" && (
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <label htmlFor="marketing-overlay-opacity" className="text-xs font-medium text-zinc-700">
                      Image Overlay Opacity: <span className="text-zinc-500">{appearance.overlayOpacity}%</span>
                    </label>
                    <input
                      id="marketing-overlay-opacity"
                      type="range"
                      min={0}
                      max={80}
                      value={appearance.overlayOpacity}
                      onChange={(e) => updateAppearance({ overlayOpacity: Number(e.target.value) })}
                      className="w-48 accent-zinc-900"
                    />
                  </div>
                )}

                {contrastWarnings.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                    <p className="font-medium">Contrast Notice</p>
                    {contrastWarnings.map((w) => (
                      <p key={w}>{w}</p>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: LIVE PREVIEW */}
          {activeTab === "preview" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-zinc-500">
                  Live preview updates immediately as you edit using the shared section renderer.
                </p>
                <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-50 p-1">
                  <button
                    type="button"
                    onClick={() => setPreviewViewport("desktop")}
                    className={`rounded-lg px-3 py-1 text-xs font-medium cursor-pointer ${
                      previewViewport === "desktop" ? "bg-white text-zinc-900 shadow-2xs" : "text-zinc-500"
                    }`}
                  >
                    Desktop
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewViewport("mobile")}
                    className={`rounded-lg px-3 py-1 text-xs font-medium cursor-pointer ${
                      previewViewport === "mobile" ? "bg-white text-zinc-900 shadow-2xs" : "text-zinc-500"
                    }`}
                  >
                    Mobile
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-zinc-100 p-4 sm:p-6">
                <div
                  className={`mx-auto transition-all duration-200 ${
                    previewViewport === "mobile" ? "max-w-[375px]" : "w-full"
                  }`}
                >
                  <MarketingSectionRenderer
                    section={previewSectionModel}
                    viewport={previewViewport}
                    interactiveLinks={false}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <footer className="flex flex-none items-center justify-between gap-3 border-t border-zinc-200 bg-white px-6 py-4">
          <p className="text-xs text-zinc-500">
            {draftErrors.length > 0
              ? `${draftErrors.length} required ${draftErrors.length === 1 ? "issue" : "issues"} remaining`
              : "All draft requirements satisfied"}
          </p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-zinc-300 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={draftErrors.length > 0}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            >
              {isCreating ? "Add to Draft" : "Apply Changes"}
            </button>
          </div>
        </footer>
      </div>

      {/* Shared Media Library Picker */}
      <CmsMediaPickerModal
        isOpen={Boolean(mediaTarget)}
        onClose={() => setMediaTarget(null)}
        currentUrl={
          mediaTarget?.kind === "MAIN"
            ? config.image.url
            : mediaTarget?.kind === "QR"
            ? config.qrImage.url
            : mediaTarget?.kind === "FEATURE"
            ? config.features.find((f) => f.id === mediaTarget.featureId)?.imageUrl
            : undefined
        }
        onSelect={(asset) => {
          if (!mediaTarget) return;
          if (mediaTarget.kind === "MAIN") {
            updateConfig({
              image: {
                assetId: asset.id,
                url: asset.url,
                altText: config.image.altText || asset.altText || asset.title || "",
              },
            });
          } else if (mediaTarget.kind === "QR") {
            updateConfig({
              qrImage: {
                assetId: asset.id,
                url: asset.url,
                altText: config.qrImage.altText || asset.altText || asset.title || "QR code",
              },
            });
          } else if (mediaTarget.kind === "FEATURE") {
            updateFeature(mediaTarget.featureId, {
              imageUrl: asset.url,
              imageAlt: asset.altText || asset.title || "",
            });
          }
          setMediaTarget(null);
        }}
      />
    </div>
  );
}
