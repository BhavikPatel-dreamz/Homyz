"use client";

/* eslint-disable @next/next/no-img-element -- Admin SEO previews render CMS media assets and remote Open Graph images */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { CmsMediaPickerModal } from "@/components/admin/cms/cms-media-picker-modal";
import { toast } from "@/components/ui/toast";
import { hasPermission, PERMISSIONS } from "@/lib/permissions/permissions";
import {
  formatSeoTitle,
  getDescriptionLengthHint,
  getTitleLengthHint,
  toAbsoluteSeoUrl,
  type PageSeoOverride,
  type TwitterCardType,
} from "@/lib/seo/seo-config";
import type { AdminSeoState, ManagedSeoRouteItem } from "@/services/seo.service";
import type { SitemapReadinessSummary } from "@/services/sitemap.service";

type AdminSeoWithReadiness = AdminSeoState & {
  readiness?: SitemapReadinessSummary;
};

type SeoTab = "general" | "pages" | "social";
type StatusFilter = "ALL" | "DEFAULT" | "DRAFT" | "MODIFIED_DRAFT" | "PUBLISHED" | "NOINDEX";

function getHostLabel(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url.replace(/^https?:\/\//i, "").split("/")[0] || "homyz.co";
  }
}

function toneBadgeClass(tone: "neutral" | "good" | "warn"): string {
  if (tone === "good") return "text-emerald-700";
  if (tone === "warn") return "text-amber-700";
  return "text-zinc-500";
}

function statusPill(status: ManagedSeoRouteItem["status"]) {
  switch (status) {
    case "PUBLISHED":
      return { label: "Published", cls: "border-emerald-200 bg-emerald-50 text-emerald-700" };
    case "MODIFIED_DRAFT":
      return { label: "Draft Pending", cls: "border-amber-200 bg-amber-50 text-amber-800" };
    case "DRAFT":
      return { label: "Draft Only", cls: "border-sky-200 bg-sky-50 text-sky-700" };
    default:
      return { label: "Default", cls: "border-zinc-200 bg-zinc-50 text-zinc-600" };
  }
}

const EMPTY_OVERRIDE: PageSeoOverride = {
  metaTitle: "",
  metaDescription: "",
  indexable: true,
  ogTitle: "",
  ogDescription: "",
  ogImageUrl: "",
  ogImageAssetId: null,
};

export function SeoManagementClient() {
  const router = useRouter();
  const { data: session } = useSession();
  const user = session?.user;
  const canEdit = hasPermission(user, PERMISSIONS.CMS_EDIT);
  const canPublish = hasPermission(user, PERMISSIONS.CMS_PUBLISH);

  const [activeTab, setActiveTab] = useState<SeoTab>("general");
  const [state, setState] = useState<AdminSeoWithReadiness | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // General & Social form state
  const [siteName, setSiteName] = useState("Homyz");
  const [defaultMetaTitle, setDefaultMetaTitle] = useState("");
  const [defaultMetaDescription, setDefaultMetaDescription] = useState("");
  const [titleTemplate, setTitleTemplate] = useState("%s | Homyz");
  const [googleSiteVerification, setGoogleSiteVerification] = useState("");
  const [socialTitle, setSocialTitle] = useState("");
  const [socialDescription, setSocialDescription] = useState("");
  const [defaultOgImageUrl, setDefaultOgImageUrl] = useState("/images/home/hero.png");
  const [defaultOgImageAssetId, setDefaultOgImageAssetId] = useState<string | null>(null);
  const [twitterCardType, setTwitterCardType] = useState<TwitterCardType>("summary_large_image");

  // Page SEO Management state
  const [pageQuery, setPageQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [selectedPath, setSelectedPath] = useState<string>("/");
  const [pageForm, setPageForm] = useState<PageSeoOverride>(EMPTY_OVERRIDE);

  // Media Picker target
  const [mediaPickerTarget, setMediaPickerTarget] = useState<null | "GENERAL" | "PAGE">(null);

  const hydrateFromState = useCallback((next: AdminSeoState, preserveSelectedPath = true) => {
    setState(next);
    const gs = next.generalSettings;
    setSiteName(gs.siteName || "Homyz");
    setDefaultMetaTitle(gs.seo?.defaultMetaTitle || "");
    setDefaultMetaDescription(gs.seo?.defaultMetaDescription || "");
    setTitleTemplate(gs.seo?.titleTemplate || `%s | ${gs.siteName || "Homyz"}`);
    setGoogleSiteVerification(gs.seo?.googleSiteVerification || "");
    setSocialTitle(gs.seo?.socialTitle || "");
    setSocialDescription(gs.seo?.socialDescription || "");
    setDefaultOgImageUrl(gs.seo?.ogImageUrl || "/images/home/hero.png");
    setDefaultOgImageAssetId(gs.seo?.ogImageAssetId || null);
    setTwitterCardType(gs.seo?.twitterCardType === "summary" ? "summary" : "summary_large_image");

    const nextPath =
      preserveSelectedPath && next.routes.some((r) => r.path === selectedPath)
        ? selectedPath
        : next.routes[0]?.path || "/";
    setSelectedPath(nextPath);
    const route = next.routes.find((r) => r.path === nextPath);
    const source = route?.draftOverride || route?.publishedOverride || null;
    setPageForm(source ? { ...EMPTY_OVERRIDE, ...source } : { ...EMPTY_OVERRIDE, indexable: route?.defaultIndexable ?? true });
  }, [selectedPath]);

  const loadSeoState = useCallback(async (preserveSelection = true) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/cms/seo");
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(json?.error?.message || "Failed to load SEO configuration.");
      }
      hydrateFromState((json?.data || json) as AdminSeoState, preserveSelection);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load SEO configuration.");
    } finally {
      setLoading(false);
    }
  }, [hydrateFromState]);

  useEffect(() => {
    let active = true;
    fetch("/api/v1/admin/cms/seo")
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(json?.error?.message || "Failed to load SEO configuration.");
        }
        return (json?.data || json) as AdminSeoState;
      })
      .then((data) => {
        if (active) hydrateFromState(data, false);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load SEO configuration.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  // Initial mount fetch only.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectPage = (route: ManagedSeoRouteItem) => {
    setSelectedPath(route.path);
    const source = route.draftOverride || route.publishedOverride || null;
    setPageForm(source ? { ...EMPTY_OVERRIDE, ...source } : { ...EMPTY_OVERRIDE, indexable: route.defaultIndexable });
  };

  const postSeoAction = async (payload: Record<string, unknown>, busyKey: string, successMessage: string) => {
    setBusyAction(busyKey);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/cms/seo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(json?.error?.message || "SEO update failed.");
      }
      hydrateFromState((json?.data || json) as AdminSeoState, true);
      toast.success(successMessage);
      router.refresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "SEO update failed.";
      setError(msg);
      toast.error(msg);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveGeneral = async (e?: React.FormEvent) => {
    e?.preventDefault();
    await postSeoAction(
      {
        action: "SAVE_GENERAL",
        general: {
          siteName,
          defaultMetaTitle,
          defaultMetaDescription,
          titleTemplate,
          ogImageUrl: defaultOgImageUrl,
          ogImageAssetId: defaultOgImageAssetId,
          socialTitle,
          socialDescription,
          twitterCardType,
          googleSiteVerification,
        },
      },
      "SAVE_GENERAL",
      "Global SEO & social sharing defaults saved and live.",
    );
  };

  const categories = useMemo(() => {
    if (!state) return ["ALL"];
    return ["ALL", ...Array.from(new Set(state.routes.map((r) => r.category)))];
  }, [state]);

  const filteredRoutes = useMemo(() => {
    if (!state) return [];
    const q = pageQuery.trim().toLowerCase();
    return state.routes.filter((r) => {
      const matchesCat = categoryFilter === "ALL" || r.category === categoryFilter;
      const activeIndexable =
        r.draftOverride?.indexable ?? r.publishedOverride?.indexable ?? r.defaultIndexable;
      const matchesStatus =
        statusFilter === "ALL"
          ? true
          : statusFilter === "NOINDEX"
          ? !activeIndexable
          : r.status === statusFilter;
      const matchesQ =
        !q ||
        `${r.label} ${r.path} ${r.description} ${r.category}`.toLowerCase().includes(q);
      return matchesCat && matchesStatus && matchesQ;
    });
  }, [state, pageQuery, categoryFilter, statusFilter]);

  const selectedRoute = useMemo(
    () => state?.routes.find((r) => r.path === selectedPath) || null,
    [state, selectedPath],
  );

  const hasAnyPendingDrafts = useMemo(
    () => Boolean(state?.routes.some((r) => r.status === "DRAFT" || r.status === "MODIFIED_DRAFT")),
    [state],
  );

  const trustedSiteUrl = state?.trustedSiteUrl || "https://homyz.co";
  const resolvedPageTitlePreview = useMemo(() => {
    const base = pageForm.metaTitle.trim() || selectedRoute?.defaultTitle || defaultMetaTitle;
    return formatSeoTitle(base, titleTemplate, siteName);
  }, [pageForm.metaTitle, selectedRoute, defaultMetaTitle, titleTemplate, siteName]);

  const resolvedPageDescPreview = useMemo(() => {
    return (
      pageForm.metaDescription.trim() ||
      selectedRoute?.defaultDescription ||
      defaultMetaDescription
    );
  }, [pageForm.metaDescription, selectedRoute, defaultMetaDescription]);

  const resolvedPageSocialTitle = pageForm.ogTitle.trim() || resolvedPageTitlePreview;
  const resolvedPageSocialDesc = pageForm.ogDescription.trim() || resolvedPageDescPreview;
  const resolvedPageSocialImage =
    toAbsoluteSeoUrl(pageForm.ogImageUrl || defaultOgImageUrl, trustedSiteUrl) || defaultOgImageUrl;

  const resolvedGlobalSocialTitle = socialTitle.trim() || defaultMetaTitle || siteName;
  const resolvedGlobalSocialDesc = socialDescription.trim() || defaultMetaDescription;
  const resolvedGlobalSocialImage =
    toAbsoluteSeoUrl(defaultOgImageUrl, trustedSiteUrl) || defaultOgImageUrl;

  const generalTitleHint = getTitleLengthHint(defaultMetaTitle.trim().length);
  const generalDescHint = getDescriptionLengthHint(defaultMetaDescription.trim().length);
  const pageTitleHint = getTitleLengthHint(pageForm.metaTitle.trim().length);
  const pageDescHint = getDescriptionLengthHint(pageForm.metaDescription.trim().length);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
        <div className="h-24 animate-pulse rounded-2xl bg-zinc-100" />
        <div className="h-96 animate-pulse rounded-2xl bg-zinc-100" />
      </div>
    );
  }

  if (!state) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center space-y-3">
          <p className="text-sm font-medium text-rose-900">Unable to load SEO Management console</p>
          <p className="text-xs text-rose-700">{error || "Please try refreshing the page."}</p>
          <button
            type="button"
            onClick={() => void loadSeoState(false)}
            className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      {/* Header */}
      <header className="flex flex-col gap-4 border-b border-zinc-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-medium text-zinc-900">SEO Management</h1>
          <p className="mt-1 text-xs sm:text-sm text-zinc-500">
            Configure platform-wide search metadata, verified public page overrides, indexing rules, and Open Graph sharing cards.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 font-medium text-zinc-700">
            Trusted Domain: {trustedSiteUrl}
          </span>
          {state.publishedRevisionNumber ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-medium text-emerald-700">
              Page SEO Rev #{state.publishedRevisionNumber}
            </span>
          ) : null}
        </div>
      </header>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          {error}
        </div>
      )}

      {/* 3 Primary Tabs */}
      <nav className="flex gap-1 overflow-x-auto border-b border-zinc-200">
        {[
          { id: "general" as const, label: "General SEO Settings" },
          { id: "pages" as const, label: `Page SEO Management (${state.routes.length})` },
          { id: "social" as const, label: "Social Sharing" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`whitespace-nowrap border-b-2 px-4 py-2.5 text-xs sm:text-sm font-medium transition-colors cursor-pointer ${
              activeTab === tab.id
                ? "border-zinc-900 text-zinc-900"
                : "border-transparent text-zinc-500 hover:text-zinc-800"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* TAB 1: GENERAL SEO SETTINGS */}
      {activeTab === "general" && (
        <form onSubmit={handleSaveGeneral} className="grid gap-6 lg:grid-cols-5">
          <div className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-5 lg:col-span-3">
            <div>
              <h2 className="text-base font-medium text-zinc-900">Global Platform SEO Defaults</h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                Fallback metadata applied across public Homyz pages unless overridden per page or resource.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">Website Name</label>
                <input
                  type="text"
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  maxLength={60}
                  disabled={!canEdit}
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 disabled:bg-zinc-50"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">Default Title Template</label>
                <input
                  type="text"
                  value={titleTemplate}
                  onChange={(e) => setTitleTemplate(e.target.value)}
                  placeholder="%s | Homyz"
                  maxLength={80}
                  disabled={!canEdit}
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 disabled:bg-zinc-50"
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  Preview: {formatSeoTitle("Vacation Rentals in Riyadh", titleTemplate, siteName)}
                </p>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-zinc-700">Default Meta Title</label>
                <span className={`text-[11px] ${toneBadgeClass(generalTitleHint.tone)}`}>
                  {generalTitleHint.label}
                </span>
              </div>
              <input
                type="text"
                value={defaultMetaTitle}
                onChange={(e) => setDefaultMetaTitle(e.target.value)}
                maxLength={160}
                disabled={!canEdit}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 disabled:bg-zinc-50"
                required
              />
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-zinc-700">Default Meta Description</label>
                <span className={`text-[11px] ${toneBadgeClass(generalDescHint.tone)}`}>
                  {generalDescHint.label}
                </span>
              </div>
              <textarea
                rows={3}
                value={defaultMetaDescription}
                onChange={(e) => setDefaultMetaDescription(e.target.value)}
                maxLength={320}
                disabled={!canEdit}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 disabled:bg-zinc-50"
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Google Search Console Verification
                </label>
                <input
                  type="text"
                  value={googleSiteVerification}
                  onChange={(e) => setGoogleSiteVerification(e.target.value)}
                  placeholder="Verification token or full meta tag"
                  disabled={!canEdit}
                  className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 disabled:bg-zinc-50"
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  Outputs Next.js &lt;meta name=&quot;google-site-verification&quot; /&gt; in root HTML head.
                </p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700">
                  Trusted Production Website URL
                </label>
                <input
                  type="text"
                  value={trustedSiteUrl}
                  readOnly
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-600"
                />
                <p className="mt-1 text-[11px] text-zinc-500">
                  Locked to verified server environment domain for canonicals and Open Graph URLs.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-zinc-900">Default Social Sharing Image</p>
                  <p className="text-[11px] text-zinc-500">Used when pages or stays have no custom image.</p>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setMediaPickerTarget("GENERAL")}
                    className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer"
                  >
                    Choose from Media Library
                  </button>
                )}
              </div>
              <div className="flex items-center gap-3">
                <div className="h-16 w-28 shrink-0 overflow-hidden rounded-lg border border-zinc-200 bg-white">
                  <img
                    src={defaultOgImageUrl || "/images/home/hero.png"}
                    alt="Default SEO social image"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1 text-xs">
                  <p className="truncate font-medium text-zinc-800">{defaultOgImageUrl || "/images/home/hero.png"}</p>
                  <p className="mt-0.5 truncate text-[11px] text-zinc-500">
                    Absolute URL: {resolvedGlobalSocialImage}
                  </p>
                </div>
              </div>
            </div>

            {canEdit && (
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="rounded-xl bg-zinc-900 px-5 py-2.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                >
                  {busyAction === "SAVE_GENERAL" ? "Saving Defaults..." : "Save General SEO Settings"}
                </button>
              </div>
            )}
          </div>

          {/* Search Preview Sidebar */}
          <div className="space-y-4 lg:col-span-2">
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3">
              <h3 className="text-sm font-medium text-zinc-900">Google Search Default Preview</h3>
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 space-y-1">
                <p className="truncate text-xs text-zinc-600">{trustedSiteUrl}</p>
                <p className="line-clamp-2 text-base font-medium text-blue-700">
                  {defaultMetaTitle || siteName}
                </p>
                <p className="line-clamp-3 text-xs leading-relaxed text-zinc-600">
                  {defaultMetaDescription || "Platform default description preview."}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3 text-xs text-zinc-600">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-medium text-zinc-900">Search Console &amp; Crawl Readiness</h3>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                    googleSiteVerification.trim()
                      ? "border-sky-200 bg-sky-50 text-sky-800"
                      : "border-zinc-200 bg-zinc-50 text-zinc-600"
                  }`}
                >
                  {googleSiteVerification.trim()
                    ? "Token Configured (Verify in Search Console)"
                    : "Verification Not Configured"}
                </span>
              </div>

              <dl className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-zinc-500">Sitemap Endpoint</dt>
                  <dd className="truncate font-mono text-[11px] text-zinc-900">
                    <a
                      href={state.readiness?.sitemapUrl || `${trustedSiteUrl}/sitemap.xml`}
                      target="_blank"
                      rel="noreferrer"
                      className="underline underline-offset-2"
                    >
                      /sitemap.xml
                    </a>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-zinc-500">Robots Directive</dt>
                  <dd className="truncate font-mono text-[11px] text-zinc-900">
                    <a
                      href={state.readiness?.robotsUrl || `${trustedSiteUrl}/robots.txt`}
                      target="_blank"
                      rel="noreferrer"
                      className="underline underline-offset-2"
                    >
                      /robots.txt
                    </a>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-zinc-500">Eligible Sitemap URLs</dt>
                  <dd className="font-medium tabular-nums text-zinc-900">
                    {state.readiness ? state.readiness.totalUrls.toLocaleString() : "—"}
                  </dd>
                </div>
                {state.readiness && (
                  <div className="border-t border-zinc-200 pt-2 text-[11px] text-zinc-500">
                    {state.readiness.staticPagesCount} pages · {state.readiness.propertiesCount} properties ·{" "}
                    {state.readiness.destinationsCount} destinations · {state.readiness.campaignsCount} public campaigns
                    {state.readiness.usesSitemapIndex ? " (Sitemap Index enabled)" : ""}
                  </div>
                )}
              </dl>

              <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                <a
                  href="https://search.google.com/search-console"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-zinc-200 px-2.5 py-1 font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Google Search Console ↗
                </a>
                <a
                  href="https://search.google.com/test/rich-results"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-zinc-200 px-2.5 py-1 font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Rich Results Test ↗
                </a>
                <a
                  href="https://validator.schema.org/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-zinc-200 px-2.5 py-1 font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Schema.org Validator ↗
                </a>
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-2 text-xs text-zinc-600">
              <h3 className="text-sm font-medium text-zinc-900">Private Route Safeguards</h3>
              <p>
                Admin panels, Host dashboards, authentication screens, account settings, and booking checkout pages are permanently locked to <code className="rounded bg-zinc-100 px-1 py-0.5">noindex, nofollow</code>.
              </p>
            </div>
          </div>
        </form>
      )}

      {/* TAB 2: PAGE SEO MANAGEMENT */}
      {activeTab === "pages" && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Route Selector Sidebar */}
          <div className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4 lg:col-span-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium text-zinc-900">Verified Public Pages</h2>
              {hasAnyPendingDrafts && canPublish && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    void postSeoAction(
                      { action: "PUBLISH_ALL_DRAFTS" },
                      "PUBLISH_ALL",
                      "Published all pending Page SEO drafts.",
                    )
                  }
                  className="rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                >
                  Publish All Drafts
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="search"
                value={pageQuery}
                onChange={(e) => setPageQuery(e.target.value)}
                placeholder="Search page name or URL..."
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-xs text-zinc-900"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                aria-label="Filter pages by SEO status"
                className="shrink-0 rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs text-zinc-700"
              >
                <option value="ALL">All statuses</option>
                <option value="DEFAULT">Default</option>
                <option value="DRAFT">Draft Only</option>
                <option value="MODIFIED_DRAFT">Draft Pending</option>
                <option value="PUBLISHED">Published</option>
                <option value="NOINDEX">Noindex</option>
              </select>
            </div>
            <p className="text-[11px] text-zinc-500">
              Showing {filteredRoutes.length} of {state.routes.length} public pages
            </p>

            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    categoryFilter === cat
                      ? "bg-zinc-900 text-white"
                      : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
                  }`}
                >
                  {cat === "ALL" ? "All" : cat}
                </button>
              ))}
            </div>

            <div className="max-h-[460px] space-y-1.5 overflow-y-auto pr-1">
              {filteredRoutes.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-500">No matching public routes.</p>
              ) : (
                filteredRoutes.map((route) => {
                  const pill = statusPill(route.status);
                  const active = route.path === selectedPath;
                  const activeIndexable =
                    route.draftOverride?.indexable ??
                    route.publishedOverride?.indexable ??
                    route.defaultIndexable;

                  return (
                    <button
                      key={route.path}
                      type="button"
                      onClick={() => handleSelectPage(route)}
                      className={`w-full rounded-xl border p-3 text-left transition cursor-pointer ${
                        active
                          ? "border-zinc-900 bg-zinc-50"
                          : "border-zinc-200 bg-white hover:bg-zinc-50"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-medium text-zinc-900">{route.label}</span>
                        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${pill.cls}`}>
                          {pill.label}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                        <span className="truncate">{route.path}</span>
                        {!activeIndexable && (
                          <span className="shrink-0 text-amber-700">noindex</span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Page SEO Editor & Previews */}
          <div className="space-y-5 lg:col-span-8">
            {!selectedRoute ? (
              <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center text-xs text-zinc-500">
                Select a public page on the left to manage its search metadata and sharing card.
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-100 pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-medium text-zinc-900">{selectedRoute.label}</h2>
                        <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-700">
                          {selectedRoute.path}
                        </span>
                        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${statusPill(selectedRoute.status).cls}`}>
                          {statusPill(selectedRoute.status).label}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-zinc-500">{selectedRoute.description}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={selectedRoute.path}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                      >
                        View Live ↗
                      </a>
                      {canEdit && (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() =>
                            void postSeoAction(
                              { action: canPublish ? "RESET_PAGE_PUBLISH" : "RESET_PAGE_DRAFT", path: selectedRoute.path },
                              "RESET_PAGE",
                              `Reset ${selectedRoute.label} to automatic SEO defaults.`,
                            )
                          }
                          className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
                        >
                          Reset to Default
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-zinc-700">Meta Title Override</label>
                      <span className={`text-[11px] ${toneBadgeClass(pageTitleHint.tone)}`}>
                        {pageTitleHint.label}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={pageForm.metaTitle}
                      onChange={(e) => setPageForm({ ...pageForm, metaTitle: e.target.value })}
                      placeholder={selectedRoute.defaultTitle}
                      maxLength={160}
                      disabled={!canEdit}
                      className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 disabled:bg-zinc-50"
                    />
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-zinc-700">Meta Description Override</label>
                      <span className={`text-[11px] ${toneBadgeClass(pageDescHint.tone)}`}>
                        {pageDescHint.label}
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      value={pageForm.metaDescription}
                      onChange={(e) => setPageForm({ ...pageForm, metaDescription: e.target.value })}
                      placeholder={selectedRoute.defaultDescription}
                      maxLength={320}
                      disabled={!canEdit}
                      className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 disabled:bg-zinc-50"
                    />
                  </div>

                  <label className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 cursor-pointer">
                    <div>
                      <p className="text-xs font-medium text-zinc-900">Allow Search Engine Indexing</p>
                      <p className="text-[11px] text-zinc-500">
                        Uncheck to emit &lt;meta name=&quot;robots&quot; content=&quot;noindex, nofollow&quot; /&gt; for this route.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={pageForm.indexable}
                      disabled={!canEdit}
                      onChange={(e) => setPageForm({ ...pageForm, indexable: e.target.checked })}
                      className="size-4 rounded border-zinc-300 text-zinc-900"
                    />
                  </label>

                  <div className="border-t border-zinc-100 pt-4 space-y-4">
                    <h3 className="text-xs font-medium text-zinc-900">Page Social Sharing Card Override</h3>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-zinc-700">Social Sharing Title</label>
                        <input
                          type="text"
                          value={pageForm.ogTitle}
                          onChange={(e) => setPageForm({ ...pageForm, ogTitle: e.target.value })}
                          placeholder="Defaults to Meta Title"
                          maxLength={160}
                          disabled={!canEdit}
                          className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 disabled:bg-zinc-50"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-xs font-medium text-zinc-700">Social Sharing Description</label>
                        <input
                          type="text"
                          value={pageForm.ogDescription}
                          onChange={(e) => setPageForm({ ...pageForm, ogDescription: e.target.value })}
                          placeholder="Defaults to Meta Description"
                          maxLength={320}
                          disabled={!canEdit}
                          className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 disabled:bg-zinc-50"
                        />
                      </div>
                    </div>

                    <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-3 sm:flex-row sm:items-center">
                      <div className="h-16 w-28 shrink-0 overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100">
                        <img
                          src={pageForm.ogImageUrl || defaultOgImageUrl || "/images/home/hero.png"}
                          alt={`${selectedRoute.label} social preview`}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1 text-xs">
                        <p className="font-medium text-zinc-900">
                          {pageForm.ogImageUrl ? "Custom Page Sharing Image" : "Inheriting Default Social Sharing Image"}
                        </p>
                        <p className="truncate text-[11px] text-zinc-500">
                          {resolvedPageSocialImage}
                        </p>
                      </div>
                      {canEdit && (
                        <div className="flex gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => setMediaPickerTarget("PAGE")}
                            className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer"
                          >
                            Select Image
                          </button>
                          {pageForm.ogImageUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setPageForm({ ...pageForm, ogImageUrl: "", ogImageAssetId: null })
                              }
                              className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {canEdit && (
                    <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-zinc-100 pt-4">
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() =>
                          void postSeoAction(
                            { action: "SAVE_PAGE_DRAFT", path: selectedRoute.path, override: pageForm },
                            "SAVE_DRAFT",
                            `Saved SEO draft for ${selectedRoute.label}. Live site remains unchanged until published.`,
                          )
                        }
                        className="rounded-xl border border-zinc-300 px-4 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 cursor-pointer"
                      >
                        {busyAction === "SAVE_DRAFT" ? "Saving Draft..." : "Save Draft"}
                      </button>

                      {canPublish && (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() =>
                            void postSeoAction(
                              { action: "PUBLISH_PAGE", path: selectedRoute.path, override: pageForm },
                              "PUBLISH_PAGE",
                              `Published SEO changes for ${selectedRoute.label}.`,
                            )
                          }
                          className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                        >
                          {busyAction === "PUBLISH_PAGE" ? "Publishing..." : "Publish SEO Changes"}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Live Search & Social Previews */}
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="rounded-2xl border border-zinc-200 bg-white p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-medium text-zinc-900">Search Result Preview</h3>
                      {!pageForm.indexable && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                          Hidden (noindex)
                        </span>
                      )}
                    </div>
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 space-y-1">
                      <p className="truncate text-[11px] text-zinc-600">
                        {`${trustedSiteUrl}${selectedRoute.path === "/" ? "" : selectedRoute.path}`}
                      </p>
                      <p className="line-clamp-2 text-sm font-medium text-blue-700">
                        {resolvedPageTitlePreview}
                      </p>
                      <p className="line-clamp-3 text-xs leading-relaxed text-zinc-600">
                        {resolvedPageDescPreview}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-zinc-200 bg-white p-4 space-y-2.5">
                    <h3 className="text-xs font-medium text-zinc-900">Social Sharing Card Preview</h3>
                    <div className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50">
                      <div className="aspect-[1.91/1] w-full bg-zinc-200">
                        <img
                          src={pageForm.ogImageUrl || defaultOgImageUrl || "/images/home/hero.png"}
                          alt="Social sharing preview"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="space-y-1 p-3">
                        <p className="truncate text-[10px] uppercase tracking-wide text-zinc-500">
                          {getHostLabel(trustedSiteUrl)}
                        </p>
                        <p className="line-clamp-1 text-xs font-medium text-zinc-900">
                          {resolvedPageSocialTitle}
                        </p>
                        <p className="line-clamp-2 text-[11px] text-zinc-600">
                          {resolvedPageSocialDesc}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SOCIAL SHARING */}
      {activeTab === "social" && (
        <form onSubmit={handleSaveGeneral} className="grid gap-6 lg:grid-cols-12">
          <div className="space-y-5 rounded-2xl border border-zinc-200 bg-white p-5 lg:col-span-6">
            <div>
              <h2 className="text-base font-medium text-zinc-900">Open Graph &amp; Twitter / X Sharing Defaults</h2>
              <p className="mt-0.5 text-xs text-zinc-500">
                Configure platform-wide social preview cards with verified absolute media URLs.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">Twitter / X Card Format</label>
              <select
                value={twitterCardType}
                onChange={(e) => setTwitterCardType(e.target.value as TwitterCardType)}
                disabled={!canEdit}
                className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 disabled:bg-zinc-50"
              >
                <option value="summary_large_image">Summary Card with Large Image (Recommended)</option>
                <option value="summary">Compact Summary Card</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">Default Sharing Title</label>
              <input
                type="text"
                value={socialTitle}
                onChange={(e) => setSocialTitle(e.target.value)}
                placeholder={defaultMetaTitle}
                maxLength={160}
                disabled={!canEdit}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 disabled:bg-zinc-50"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700">Default Sharing Description</label>
              <textarea
                rows={3}
                value={socialDescription}
                onChange={(e) => setSocialDescription(e.target.value)}
                placeholder={defaultMetaDescription}
                maxLength={320}
                disabled={!canEdit}
                className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm text-zinc-900 disabled:bg-zinc-50"
              />
            </div>

            <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-zinc-900">Default Social Sharing Image</p>
                  <p className="text-[11px] text-zinc-500">Recommended 1200 × 630 px via CMS Media Library.</p>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setMediaPickerTarget("GENERAL")}
                    className="rounded-lg bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 cursor-pointer"
                  >
                    Select Media
                  </button>
                )}
              </div>
              <div className="flex items-center gap-3">
                <div className="h-16 w-28 shrink-0 overflow-hidden rounded-lg border border-zinc-200 bg-white">
                  <img
                    src={defaultOgImageUrl || "/images/home/hero.png"}
                    alt="Default social sharing image"
                    className="h-full w-full object-cover"
                  />
                </div>
                <p className="min-w-0 flex-1 truncate text-[11px] text-zinc-600">
                  Resolved URL: {resolvedGlobalSocialImage}
                </p>
              </div>
            </div>

            {canEdit && (
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="rounded-xl bg-zinc-900 px-5 py-2.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                >
                  {busyAction === "SAVE_GENERAL" ? "Saving..." : "Save Social Sharing Settings"}
                </button>
              </div>
            )}
          </div>

          {/* Illustrative Open Graph & X Previews */}
          <div className="space-y-4 lg:col-span-6">
            <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3">
              <h3 className="text-sm font-medium text-zinc-900">Open Graph Card Preview</h3>
              <div className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50">
                <div className="aspect-[1.91/1] w-full bg-zinc-200">
                  <img
                    src={defaultOgImageUrl || "/images/home/hero.png"}
                    alt="Open Graph default preview"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="space-y-1 p-3.5">
                  <p className="text-[11px] uppercase tracking-wide text-zinc-500">
                    {getHostLabel(trustedSiteUrl)}
                  </p>
                  <p className="line-clamp-1 text-sm font-medium text-zinc-900">
                    {resolvedGlobalSocialTitle}
                  </p>
                  <p className="line-clamp-2 text-xs text-zinc-600">
                    {resolvedGlobalSocialDesc}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-200 bg-white p-5 space-y-3">
              <h3 className="text-sm font-medium text-zinc-900">
                Twitter / X Preview ({twitterCardType === "summary" ? "Compact" : "Large Image"})
              </h3>
              {twitterCardType === "summary" ? (
                <div className="flex overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50">
                  <div className="h-24 w-24 shrink-0 bg-zinc-200">
                    <img
                      src={defaultOgImageUrl || "/images/home/hero.png"}
                      alt="Twitter compact preview"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1 p-3">
                    <p className="truncate text-[11px] text-zinc-500">{getHostLabel(trustedSiteUrl)}</p>
                    <p className="line-clamp-1 text-xs font-medium text-zinc-900">{resolvedGlobalSocialTitle}</p>
                    <p className="line-clamp-2 text-[11px] text-zinc-600">{resolvedGlobalSocialDesc}</p>
                  </div>
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-50">
                  <div className="aspect-[2/1] w-full bg-zinc-200">
                    <img
                      src={defaultOgImageUrl || "/images/home/hero.png"}
                      alt="Twitter large image preview"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="space-y-1 p-3">
                    <p className="line-clamp-1 text-xs font-medium text-zinc-900">{resolvedGlobalSocialTitle}</p>
                    <p className="truncate text-[11px] text-zinc-500">{getHostLabel(trustedSiteUrl)}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </form>
      )}

      {/* Shared CMS Media Picker */}
      <CmsMediaPickerModal
        isOpen={Boolean(mediaPickerTarget)}
        onClose={() => setMediaPickerTarget(null)}
        currentUrl={mediaPickerTarget === "PAGE" ? pageForm.ogImageUrl : defaultOgImageUrl}
        title={
          mediaPickerTarget === "PAGE"
            ? "Select Page Social Sharing Image"
            : "Select Default Social Sharing Image"
        }
        onSelect={(asset) => {
          if (mediaPickerTarget === "GENERAL") {
            setDefaultOgImageUrl(asset.url);
            setDefaultOgImageAssetId(asset.id);
          } else if (mediaPickerTarget === "PAGE") {
            setPageForm((prev) => ({
              ...prev,
              ogImageUrl: asset.url,
              ogImageAssetId: asset.id,
            }));
          }
          setMediaPickerTarget(null);
        }}
      />
    </div>
  );
}
