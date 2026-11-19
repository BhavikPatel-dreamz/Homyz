"use client";

/* eslint-disable @next/next/no-img-element -- destination covers can be hosted by the configured media provider. */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { CmsMediaPickerModal } from "@/components/admin/cms/cms-media-picker-modal";
import { PERMISSIONS, hasPermission } from "@/lib/permissions/permissions";

type Mode = "AUTOMATIC" | "MANUAL" | "HYBRID";
type City = { destinationId?: string; name: string; country: string; countryCode?: string; region?: string; description?: string; slug: string; imageUrl?: string; latitude?: number; longitude?: number; priority: number };
type DirectoryItem = { key: string; destinationId?: string; name: string; displayTitle?: string; country: string; countryCode: string; region?: string; slug: string; imageUrl: string; description?: string; latitude?: number; longitude?: number; listingCount: number; isActive: boolean };
type Configuration = { title: string; subtitle: string; enabled: boolean; selectionMode: Mode; maxDestinations: number; minListingCount: number; imageOverrides: Record<string, string>; cities: City[] };
type Content = { id: string; status: "DRAFT" | "PUBLISHED" | "UNPUBLISHED" | "SCHEDULED"; draftVersionNumber: number | null; publishedVersionNumber: number | null; publishedAt: string | null } | null;

const DEFAULT_CONFIGURATION: Configuration = { title: "Trending destinations", subtitle: "", enabled: true, selectionMode: "AUTOMATIC", maxDestinations: 6, minListingCount: 1, imageOverrides: {}, cities: [] };
const DESTINATION_FALLBACK_IMAGE = "/images/home/hero-banner.png";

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

function publicationSummary(content: Content, hasUnsavedChanges: boolean) {
  if (!content) return "Draft not yet saved";
  if (hasUnsavedChanges) return `Draft v${content.draftVersionNumber ?? "—"} · unsaved changes`;
  if (content.status === "PUBLISHED") {
    const publishedAt = content.publishedAt
      ? new Date(content.publishedAt).toLocaleString()
      : "just now";
    return `Draft v${content.draftVersionNumber ?? "—"} · live v${content.publishedVersionNumber ?? "—"} · published ${publishedAt}`;
  }
  return `Draft v${content.draftVersionNumber ?? "—"} · ${content.status.toLowerCase()}`;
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
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);
  const [showAddCity, setShowAddCity] = useState(false);
  const [creatingCity, setCreatingCity] = useState(false);
  const [imageCityIndex, setImageCityIndex] = useState<number | null>(null);
  const [directoryImageItem, setDirectoryImageItem] = useState<DirectoryItem | null>(null);
  const [newCity, setNewCity] = useState({ country: "", cityName: "", region: "", displayTitle: "", description: "", coverImageUrl: "", latitude: "", longitude: "", isActive: true });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const updateConfiguration = (updater: (current: Configuration) => Configuration) => {
    setConfiguration(updater);
    setHasUnsavedChanges(true);
  };

  const featuredIds = useMemo(() => configuration.cities.flatMap((city) => city.destinationId ? [city.destinationId] : []), [configuration.cities]);
  const selectedKeys = useMemo(() => new Set(configuration.cities.map(cityKey)), [configuration.cities]);

  const loadDirectory = useCallback(async (options?: { page?: number; query?: string; featuredIds?: string[] }) => {
    setDirectoryLoading(true);
    try {
      const page = options?.page ?? directoryPage;
      const query = options?.query ?? directoryQuery;
      const params = new URLSearchParams({ page: String(page), limit: "20" });
      if (query.trim()) params.set("query", query.trim());
      for (const id of options?.featuredIds ?? featuredIds) params.append("featuredDestinationId", id);
      const response = await fetch(`/api/v1/admin/cms/featured-destinations/directory?${params}`);
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorMessage(payload, "Unable to load the location directory."));
      const data = payload?.data || payload;
      setDirectory(Array.isArray(data.items) ? data.items : []);
      setDirectoryTotal(Number(data.total) || 0);
      setDirectoryPage(Number(data.page) || 1);
      setDirectoryPages(Number(data.totalPages) || 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to load the location directory.");
    } finally {
      setDirectoryLoading(false);
    }
  }, [directoryPage, directoryQuery, featuredIds]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/v1/admin/cms/featured-destinations");
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorMessage(payload, "Unable to load featured destinations."));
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
      setError(reason instanceof Error ? reason.message : "Unable to load featured destinations.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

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
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ configuration, expectedVersionNumber: content?.draftVersionNumber }),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) throw new Error(errorMessage(payload, "Unable to save the draft."));
  };

  const save = async () => {
    setSaving(true); setError(null); setNotice(null);
    try {
      await saveDraft();
      setNotice("Draft saved. The published homepage remains unchanged until you publish this draft.");
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to save the draft."); }
    finally { setSaving(false); }
  };

  const publish = async () => {
    setPublishing(true); setError(null); setNotice(null);
    try {
      if (!canEdit) throw new Error("Edit permission is required to publish the current configuration.");
      const response = await fetch("/api/v1/admin/cms/featured-destinations/publish", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ configuration, expectedVersionNumber: content?.draftVersionNumber }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorMessage(payload, "Unable to publish featured destinations."));
      setNotice("Featured destinations are live on the homepage.");
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to publish featured destinations."); }
    finally { setPublishing(false); }
  };

  const unpublish = async () => {
    if (!window.confirm("Unpublish Featured destinations? This hides the entire section from the public homepage and keeps your draft intact.")) return;
    setUnpublishing(true); setError(null); setNotice(null);
    try {
      const response = await fetch("/api/v1/admin/cms/featured-destinations/unpublish", { method: "POST" });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorMessage(payload, "Unable to unpublish featured destinations."));
      setNotice("Featured destinations are unpublished and hidden from the homepage. Your draft is preserved.");
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to unpublish featured destinations."); }
    finally { setUnpublishing(false); }
  };

  const addCity = (item: DirectoryItem) => {
    if (selectedKeys.has(cityKey(item))) return;
    if (configuration.cities.length >= configuration.maxDestinations) {
      setError(`Maximum of ${configuration.maxDestinations} featured destinations reached.`);
      return;
    }
    const imageUrl = configuration.imageOverrides[cityKey(item)] || item.imageUrl;
    updateConfiguration((current) => ({ ...current, cities: [...current.cities, { destinationId: item.destinationId, name: item.name, country: item.country, countryCode: item.countryCode, region: item.region, description: item.description, slug: item.slug, imageUrl: imageUrl === "/images/home/hero-banner.png" ? undefined : imageUrl, latitude: item.latitude, longitude: item.longitude, priority: current.cities.length }] }));
  };

  const removeCity = (index: number) => updateConfiguration((current) => ({ ...current, cities: current.cities.filter((_, cityIndex) => cityIndex !== index).map((city, cityIndex) => ({ ...city, priority: cityIndex })) }));
  const moveCity = (index: number, direction: -1 | 1) => updateConfiguration((current) => {
    const next = index + direction;
    if (next < 0 || next >= current.cities.length) return current;
    const cities = [...current.cities];[cities[index], cities[next]] = [cities[next], cities[index]];
    return { ...current, cities: cities.map((city, cityIndex) => ({ ...city, priority: cityIndex })) };
  });

  const createCity = async (event: React.FormEvent) => {
    event.preventDefault(); setCreatingCity(true); setError(null);
    try {
      const response = await fetch("/api/v1/admin/cms/featured-destinations/directory", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...newCity, latitude: newCity.latitude ? Number(newCity.latitude) : undefined, longitude: newCity.longitude ? Number(newCity.longitude) : undefined }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorMessage(payload, "Unable to add the city."));
      const item = (payload?.data || payload) as DirectoryItem;
      setShowAddCity(false);
      setNewCity({ country: "", cityName: "", region: "", displayTitle: "", description: "", coverImageUrl: "", latitude: "", longitude: "", isActive: true });
      addCity(item);
      setNotice(`${item.name} is now available in the directory and pinned in this draft.`);
      await loadDirectory({ page: 1, featuredIds });
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to add the city."); }
    finally { setCreatingCity(false); }
  };

  const updateDirectoryFilters = (patch: { query?: string }) => {
    const query = patch.query ?? directoryQuery;
    if (patch.query !== undefined) setDirectoryQuery(patch.query);
    void loadDirectory({ page: 1, query });
  };

  if (loading) return <div className="py-24 text-center text-sm text-zinc-500">Loading featured destinations…</div>;

  return <div className="mx-auto max-w-7xl space-y-6">
    <header className="flex flex-col gap-4 border-b border-zinc-200 pb-5 sm:flex-row sm:items-start sm:justify-between">
      <div><h1 className="text-2xl font-medium tracking-tight text-zinc-900">Featured destinations</h1><p className="mt-1 max-w-2xl text-sm text-zinc-500">Pin cities from the canonical location directory, or let marketplace inventory choose them automatically.</p></div>
      <div className="flex flex-wrap gap-2">
        <a href="/" target="_blank" rel="noreferrer" className="rounded-xl border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50">View homepage</a>
        {canEdit && <button type="button" onClick={() => void save()} disabled={saving || publishing} className="rounded-xl border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 disabled:opacity-50">{saving ? "Saving…" : "Save draft"}</button>}
        {canPublish && <button type="button" onClick={() => void publish()} disabled={publishing || saving || !canEdit} className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50">{publishing ? "Publishing…" : content?.status === "PUBLISHED" ? "Publish changes" : "Publish"}</button>}
        {canUnpublish && content?.status === "PUBLISHED" && <button type="button" onClick={() => void unpublish()} disabled={unpublishing} className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50">{unpublishing ? "Unpublishing…" : "Unpublish"}</button>}
      </div>
    </header>

    {error && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
    {notice && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}

    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_390px]">
      <div className="space-y-6">
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs"><div className="mb-5 flex items-start justify-between gap-3"><div><h2 className="font-medium text-zinc-900">Section configuration</h2><p className="mt-1 text-xs text-zinc-500">{publicationSummary(content, hasUnsavedChanges)}</p></div><label className="inline-flex shrink-0 items-center gap-2 text-sm font-medium text-zinc-700"><input type="checkbox" checked={configuration.enabled} disabled={!canEdit} onChange={(event) => updateConfiguration((current) => ({ ...current, enabled: event.target.checked }))} /> Show section</label></div><div className="grid gap-4 sm:grid-cols-2"><label className="text-xs font-medium text-zinc-700">Heading<input value={configuration.title} disabled={!canEdit} onChange={(event) => updateConfiguration((current) => ({ ...current, title: event.target.value }))} className="mt-1.5 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm font-normal" maxLength={100} /></label>
        </div>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs"><h2 className="font-medium text-zinc-900">Selection method</h2><div className="mt-4 grid gap-3 md:grid-cols-3">{(["AUTOMATIC", "MANUAL", "HYBRID"] as Mode[]).map((mode) => <label key={mode} className={`cursor-pointer rounded-xl border p-4 ${configuration.selectionMode === mode ? "border-zinc-900 bg-zinc-50" : "border-zinc-200"}`}><input className="sr-only" type="radio" name="mode" disabled={!canEdit} checked={configuration.selectionMode === mode} onChange={() => updateConfiguration((current) => ({ ...current, selectionMode: mode }))} /><span className="block text-sm font-medium text-zinc-900">{mode[0]}{mode.slice(1).toLowerCase()}</span><span className="mt-1 block text-xs leading-5 text-zinc-500">{mode === "AUTOMATIC" ? "Ranks eligible cities by live listing count." : mode === "MANUAL" ? "Shows only your pinned cities, in this order." : "Pins your cities first, then fills the remaining slots."}</span></label>)}</div><div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="text-xs font-medium text-zinc-700">Maximum destinations<input type="number" min={1} max={21} disabled={!canEdit} value={configuration.maxDestinations} onChange={(event) => updateConfiguration((current) => ({ ...current, maxDestinations: Math.min(21, Math.max(1, Number(event.target.value) || 1)) }))} className="mt-1.5 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm font-normal" /></label><label className="text-xs font-medium text-zinc-700">Minimum eligible listings <span className="font-normal text-zinc-400">(automatic only)</span><input type="number" min={1} max={1000} disabled={!canEdit} value={configuration.minListingCount} onChange={(event) => updateConfiguration((current) => ({ ...current, minListingCount: Math.min(1000, Math.max(1, Number(event.target.value) || 1)) }))} className="mt-1.5 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm font-normal" /></label></div></section>

        {configuration.selectionMode !== "AUTOMATIC" && <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-medium text-zinc-900">Manual priority</h2><p className="mt-1 text-xs text-zinc-500">Pinned cities stay in this order. Cities with no stays are supported.</p></div><span className="text-xs text-zinc-500">{configuration.cities.length} / {configuration.maxDestinations} selected</span></div><div className="mt-4 space-y-2">{configuration.cities.length === 0 ? <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-sm text-zinc-500">Add a city from the location directory.</p> : configuration.cities.map((city, index) => <div key={cityKey(city)} className="flex items-center gap-3 rounded-xl border border-zinc-200 p-3"><span className="w-5 text-center text-xs text-zinc-400">{index + 1}</span>{city.imageUrl && <img src={city.imageUrl} alt="" className="size-10 rounded-lg object-cover" />}<div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-zinc-900">{city.name}</p><p className="truncate text-xs text-zinc-500">{city.country}{city.region ? ` · ${city.region}` : ""}</p></div>{canEdit && <div className="flex gap-1"><button type="button" onClick={() => moveCity(index, -1)} disabled={index === 0} className="rounded-lg px-2 py-1 text-xs hover:bg-zinc-100 disabled:opacity-30" aria-label={`Move ${city.name} up`}>↑</button><button type="button" onClick={() => moveCity(index, 1)} disabled={index === configuration.cities.length - 1} className="rounded-lg px-2 py-1 text-xs hover:bg-zinc-100 disabled:opacity-30" aria-label={`Move ${city.name} down`}>↓</button><button type="button" onClick={() => removeCity(index)} className="rounded-lg px-2 py-1 text-xs text-rose-700 hover:bg-rose-50">Remove</button></div>}</div>)}</div></section>}

        {configuration.selectionMode !== "AUTOMATIC" && configuration.cities.length > 0 && <section className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs"><div><h2 className="font-medium text-zinc-900">Destination images</h2><p className="mt-1 text-xs text-zinc-500">Choose a cover from the Media Library. It is saved with this draft and applied on Publish.</p></div><div className="mt-4 grid gap-3 sm:grid-cols-2">{configuration.cities.map((city, index) => <div key={`${cityKey(city)}-image`} className="flex items-center gap-3 rounded-xl border border-zinc-200 p-3"><img src={city.imageUrl || DESTINATION_FALLBACK_IMAGE} alt="" className="size-14 rounded-lg object-cover" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-zinc-900">{city.name}</p><p className={`truncate text-xs ${hasDestinationCover(city.imageUrl) ? "text-zinc-500" : "text-amber-700"}`}>{hasDestinationCover(city.imageUrl) ? "Custom cover selected" : "Cover missing — fallback in use"}</p></div>{canEdit && <button type="button" onClick={() => setImageCityIndex(index)} className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50">{hasDestinationCover(city.imageUrl) ? "Replace" : "Choose image"}</button>}</div>)}</div></section>}
      </div>

      <aside className="self-start rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs"><div className="flex items-start justify-between gap-3"><div><h2 className="font-medium text-zinc-900">Location directory</h2><p className="mt-1 text-xs text-zinc-500">{directoryTotal} canonical and marketplace locations.</p></div></div><div className="mt-4"><input value={directoryQuery} onChange={(event) => updateDirectoryFilters({ query: event.target.value })} placeholder="Search city, country, region" className="w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm" /></div><div className="mt-3 space-y-2">{directoryLoading ? <p className="py-8 text-center text-sm text-zinc-500">Loading cities…</p> : directory.map((item) => { const selected = selectedKeys.has(cityKey(item)); const atLimit = configuration.cities.length >= configuration.maxDestinations; const imageUrl = configuration.imageOverrides[cityKey(item)] || item.imageUrl; const missingCover = !hasDestinationCover(imageUrl); return <div key={item.key} className="flex items-center gap-3 rounded-xl border border-zinc-200 p-2.5"><img src={imageUrl} alt="" className="size-10 rounded-lg object-cover" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-zinc-900">{item.displayTitle || item.name}</p><p className="truncate text-xs text-zinc-500">{item.country}{item.region ? ` · ${item.region}` : ""} · {item.listingCount ? `${item.listingCount} ${item.listingCount === 1 ? "stay" : "stays"}` : "No stays yet"}</p>{missingCover && <p className="mt-0.5 text-[11px] font-medium text-amber-700">Cover missing</p>}</div>{canEdit && <div className="flex shrink-0 gap-1"><button type="button" onClick={() => setDirectoryImageItem(item)} className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50">Image</button>{configuration.selectionMode !== "AUTOMATIC" && <button type="button" onClick={() => addCity(item)} disabled={selected || atLimit} className="rounded-lg border border-zinc-200 px-2 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40">{selected ? "Added" : atLimit ? "Limit" : "Add"}</button>}</div>}</div>; })}{!directoryLoading && directory.length === 0 && <p className="py-8 text-center text-sm text-zinc-500">No cities match this view. Add a new city to make it available.</p>}</div>{directoryPages > 1 && <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 text-xs"><button type="button" disabled={directoryPage <= 1} onClick={() => void loadDirectory({ page: directoryPage - 1 })} className="rounded-lg px-2 py-1 text-zinc-600 hover:bg-zinc-100 disabled:opacity-40">Previous</button><span className="text-zinc-500">Page {directoryPage} of {directoryPages}</span><button type="button" disabled={directoryPage >= directoryPages} onClick={() => void loadDirectory({ page: directoryPage + 1 })} className="rounded-lg px-2 py-1 text-zinc-600 hover:bg-zinc-100 disabled:opacity-40">Next</button></div>}</aside>
    </div>

    {showAddCity && <ModalOverlay onClose={() => !creatingCity && setShowAddCity(false)} aria-labelledby="add-city-title" className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/45 p-4"><form onSubmit={createCity} className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl"><div className="flex items-start justify-between gap-4"><div><h2 id="add-city-title" className="text-lg font-medium text-zinc-900">Add new city</h2><p className="mt-1 text-sm text-zinc-500">Creates or reuses a canonical location. A city can be featured even with zero listings.</p></div><button type="button" onClick={() => setShowAddCity(false)} className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100" aria-label="Close">×</button></div><div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="text-xs font-medium text-zinc-700">Country *<input required value={newCity.country} onChange={(event) => setNewCity((current) => ({ ...current, country: event.target.value }))} placeholder="Saudi Arabia or SA" className="mt-1.5 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm font-normal" /></label><label className="text-xs font-medium text-zinc-700">City *<input required value={newCity.cityName} onChange={(event) => setNewCity((current) => ({ ...current, cityName: event.target.value }))} placeholder="Makkah" className="mt-1.5 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm font-normal" /></label><label className="text-xs font-medium text-zinc-700">State / region<input value={newCity.region} onChange={(event) => setNewCity((current) => ({ ...current, region: event.target.value }))} className="mt-1.5 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm font-normal" /></label><label className="text-xs font-medium text-zinc-700">Display title<input value={newCity.displayTitle} onChange={(event) => setNewCity((current) => ({ ...current, displayTitle: event.target.value }))} placeholder="Optional" className="mt-1.5 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm font-normal" /></label><label className="text-xs font-medium text-zinc-700 sm:col-span-2">Cover image URL <span className="font-normal text-zinc-400">(optional; managed media URL)</span><input value={newCity.coverImageUrl} onChange={(event) => setNewCity((current) => ({ ...current, coverImageUrl: event.target.value }))} placeholder="https://…" className="mt-1.5 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm font-normal" /></label><label className="text-xs font-medium text-zinc-700">Latitude<input inputMode="decimal" value={newCity.latitude} onChange={(event) => setNewCity((current) => ({ ...current, latitude: event.target.value }))} className="mt-1.5 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm font-normal" /></label><label className="text-xs font-medium text-zinc-700">Longitude<input inputMode="decimal" value={newCity.longitude} onChange={(event) => setNewCity((current) => ({ ...current, longitude: event.target.value }))} className="mt-1.5 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm font-normal" /></label><label className="text-xs font-medium text-zinc-700 sm:col-span-2">Description<textarea value={newCity.description} onChange={(event) => setNewCity((current) => ({ ...current, description: event.target.value }))} rows={3} className="mt-1.5 w-full rounded-xl border border-zinc-200 px-3 py-2 text-sm font-normal" /></label><label className="inline-flex items-center gap-2 text-sm text-zinc-700 sm:col-span-2"><input type="checkbox" checked={newCity.isActive} onChange={(event) => setNewCity((current) => ({ ...current, isActive: event.target.checked }))} /> Active in location directory</label></div><div className="mt-6 flex justify-end gap-2"><button type="button" onClick={() => setShowAddCity(false)} disabled={creatingCity} className="rounded-xl border border-zinc-300 px-4 py-2 text-xs font-medium text-zinc-700">Cancel</button><button type="submit" disabled={creatingCity} className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white disabled:opacity-50">{creatingCity ? "Adding…" : "Add city"}</button></div></form></ModalOverlay>}
    <CmsMediaPickerModal isOpen={imageCityIndex !== null} onClose={() => setImageCityIndex(null)} currentUrl={imageCityIndex === null ? undefined : configuration.cities[imageCityIndex]?.imageUrl} title="Choose destination cover image" onSelect={(asset) => { if (imageCityIndex === null) return; const cityName = configuration.cities[imageCityIndex]?.name; updateConfiguration((current) => ({ ...current, cities: current.cities.map((city, index) => index === imageCityIndex ? { ...city, imageUrl: asset.url } : city) })); setImageCityIndex(null); setNotice(`${cityName || "Destination"} cover image added to this draft.`); }} />
    <CmsMediaPickerModal isOpen={Boolean(directoryImageItem)} onClose={() => setDirectoryImageItem(null)} currentUrl={directoryImageItem ? configuration.imageOverrides[cityKey(directoryImageItem)] || directoryImageItem.imageUrl : undefined} title={`Choose cover for ${directoryImageItem?.name || "destination"}`} onSelect={(asset) => { if (!directoryImageItem) return; const key = cityKey(directoryImageItem); updateConfiguration((current) => ({ ...current, imageOverrides: { ...current.imageOverrides, [key]: asset.url }, cities: current.cities.map((city) => cityKey(city) === key ? { ...city, imageUrl: asset.url } : city) })); setDirectoryImageItem(null); setNotice(`${directoryImageItem.name} cover image added to this draft.`); }} />
  </div>;
}
