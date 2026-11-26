"use client";

/* The campaign assets are administrator-provided remote URLs, surfaced only in this compact admin preview. */
/* eslint-disable @next/next/no-img-element */

import { useEffect, useMemo, useState } from "react";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import type { CampaignModalItem } from "@/components/admin/cms/campaign-modal";

type Presentation = "CAMPAIGN_HERO" | "CAMPAIGN_PROPERTY_CAROUSEL" | "CAMPAIGN_DESTINATION_SPOTLIGHT" | "CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL";
type PlacementAvailability = {
  status: "VISIBLE" | "MANUALLY_HIDDEN" | "CAMPAIGN_PAUSED" | "CAMPAIGN_UNPUBLISHED" | "CAMPAIGN_EXPIRED" | "CAMPAIGN_SCHEDULED" | "AWAITING_ELIGIBILITY" | "AUDIENCE_RESTRICTED";
  message?: string;
};
type Placement = {
  id: string;
  templateId: Presentation;
  title?: string;
  subtitle?: string;
  maxProperties?: number;
  isVisible: boolean;
  displayOrder: number;
  publicationState: "DRAFT" | "PUBLISHED";
  availability?: PlacementAvailability;
  position?: { mode: "TOP" | "BOTTOM" | "BEFORE" | "AFTER"; referenceSectionId?: string };
};
type PositionOption = { id: string; label: string };
type PlacementState = {
  placements: Placement[];
  savedPlacementId?: string;
  positionOptions: PositionOption[];
  draftRevisionNumber: number | null;
  revisionNumber?: number | null;
  recommendedPresentation?: Presentation;
};

const PRESENTATIONS: Array<{ id: Presentation; label: string; description: string; usesProperties: boolean }> = [
  { id: "CAMPAIGN_HERO", label: "Campaign Hero Banner", description: "A full campaign cover, copy, badge and CTA.", usesProperties: false },
  { id: "CAMPAIGN_PROPERTY_CAROUSEL", label: "Campaign Property Carousel", description: "Eligible campaign properties in a carousel.", usesProperties: true },
  { id: "CAMPAIGN_DESTINATION_SPOTLIGHT", label: "Destination Spotlight", description: "A campaign feature linked to its destination CTA.", usesProperties: false },
  { id: "CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL", label: "Hero Banner + Property Carousel", description: "The campaign banner followed by eligible properties.", usesProperties: true },
];

function cleanError(data: unknown, fallback: string) {
  const value = data as { error?: { message?: string }; message?: string } | null;
  return value?.error?.message || value?.message || fallback;
}

function placementLabel(templateId: Presentation) {
  return PRESENTATIONS.find((item) => item.id === templateId)?.label || templateId;
}

function recommendedPresentation(campaign: CampaignModalItem): Presentation {
  if (campaign.campaignType === "COUPON") return "CAMPAIGN_HERO_AND_PROPERTY_CAROUSEL";
  if (campaign.campaignType === "AUTOMATIC_DISCOUNT") return "CAMPAIGN_PROPERTY_CAROUSEL";
  if (campaign.cta?.targetType === "DESTINATION" && campaign.cta.targetReference.trim()) {
    return "CAMPAIGN_DESTINATION_SPOTLIGHT";
  }
  return "CAMPAIGN_HERO";
}

function samePlacement(left: Placement | null, right: Placement | null) {
  if (!left || !right) return left === right;
  return left.id === right.id
    && left.templateId === right.templateId
    && (left.title || "") === (right.title || "")
    && (left.subtitle || "") === (right.subtitle || "")
    && (left.maxProperties || 12) === (right.maxProperties || 12)
    && left.isVisible === right.isVisible
    && left.displayOrder === right.displayOrder
    && left.publicationState === right.publicationState;
}

export function CampaignHomepagePlacementModal({
  isOpen,
  campaign,
  initialPlacementId,
  canPublish,
  onClose,
  onChanged,
}: {
  isOpen: boolean;
  campaign: CampaignModalItem | null;
  initialPlacementId?: string | null;
  canPublish: boolean;
  onClose: () => void;
  onChanged: (message: string) => void;
}) {
  const [placements, setPlacements] = useState<Placement[]>([]);
  const [positionOptions, setPositionOptions] = useState<PositionOption[]>([]);
  const [revision, setRevision] = useState<number | null>(null);
  const [selectedPlacementId, setSelectedPlacementId] = useState<string | null>(initialPlacementId || null);
  const [tab, setTab] = useState<"CONFIG" | "PREVIEW">("CONFIG");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState<"SAVE_DRAFT" | "PUBLISH" | "UNPUBLISH" | "REMOVE" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [presentation, setPresentation] = useState<Presentation>("CAMPAIGN_HERO");
  const [recommendedStyle, setRecommendedStyle] = useState<Presentation | null>(null);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [maxProperties, setMaxProperties] = useState(12);
  const [visible, setVisible] = useState(true);
  const [positionMode, setPositionMode] = useState<"TOP" | "BOTTOM" | "BEFORE" | "AFTER">("BOTTOM");
  const [referenceSectionId, setReferenceSectionId] = useState("");
  const [previewProperties, setPreviewProperties] = useState<Array<{ id: string; title: string; city: string | null; country: string | null; photos: string[] }>>([]);
  const [previewTotal, setPreviewTotal] = useState<number | null>(null);
  const selected = placements.find((item) => item.id === selectedPlacementId) || null;
  const presentationMeta = PRESENTATIONS.find((item) => item.id === presentation)!;
  const appearance = campaign?.payload?.appearance || {
    headlineColor: "#FFFFFF", subtitleColor: "#FFFFFF", descriptionColor: "#FFFFFF",
    ctaTextColor: "#111827", ctaBackgroundColor: "#FFFFFF", badgeTextColor: "#111827",
    badgeBackgroundColor: "#FBBF24", overlayColor: "#000000", overlayOpacity: 55,
  };
  const recommended = recommendedStyle || (campaign ? recommendedPresentation(campaign) : "CAMPAIGN_HERO");

  const hydrate = (placement: Placement | null, recommendedStyleOverride?: Presentation) => {
    setSelectedPlacementId(placement?.id || null);
    setPresentation(placement?.templateId || recommendedStyleOverride || recommended);
    setTitle(placement?.title || "");
    setSubtitle(placement?.subtitle || "");
    setMaxProperties(placement?.maxProperties || 12);
    setVisible(placement?.isVisible ?? true);
    setPositionMode(placement?.position?.mode || "BOTTOM");
    setReferenceSectionId(placement?.position?.referenceSectionId || "");
  };

  const load = async () => {
    if (!campaign) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/admin/cms/campaigns/${campaign.id}/placements`);
      const json = await response.json();
      if (!response.ok) throw new Error(cleanError(json, "Unable to load homepage placements."));
      const state = json.data as PlacementState;
      setPlacements(state.placements || []);
      setPositionOptions(state.positionOptions || []);
      setRevision(state.revisionNumber ?? state.draftRevisionNumber);
      setRecommendedStyle(state.recommendedPresentation || null);
      const wanted = (state.placements || []).find((item) => item.id === initialPlacementId) || state.placements?.[0] || null;
      hydrate(wanted, state.recommendedPresentation);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load homepage placements.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const task = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(task);
  // The modal is intentionally refreshed each time it opens, including after
  // an external Homepage Sections edit.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, campaign?.id, initialPlacementId]);

  const placementPayload = useMemo(() => ({
    ...(selectedPlacementId ? { id: selectedPlacementId } : {}),
    presentation,
    title,
    subtitle,
    maxProperties: presentationMeta.usesProperties ? maxProperties : undefined,
    isVisible: visible,
    position: { mode: positionMode, referenceSectionId: referenceSectionId || undefined },
  }), [selectedPlacementId, presentation, title, subtitle, maxProperties, visible, positionMode, referenceSectionId, presentationMeta.usesProperties]);

  const fetchLatestState = async (): Promise<PlacementState> => {
    if (!campaign) throw new Error("Campaign is no longer available.");
    const response = await fetch(`/api/v1/admin/cms/campaigns/${campaign.id}/placements`);
    const json = await response.json();
    if (!response.ok) throw new Error(cleanError(json, "Unable to refresh homepage placement state."));
    return json.data as PlacementState;
  };

  const save = async (action: "SAVE_DRAFT" | "PUBLISH") => {
    if (!campaign) return;
    setSaving(action);
    setError(null);
    try {
      const send = (expectedRevisionNumber: number | null) => fetch(`/api/v1/admin/cms/campaigns/${campaign.id}/placements`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, placement: placementPayload, expectedRevisionNumber: expectedRevisionNumber ?? undefined }),
      });
      const originalPlacement = selected;
      let response = await send(revision);
      let json = await response.json();

      // A scoped mutation is merged into the latest configuration server-side.
      // Retry once only when another admin changed an unrelated homepage row.
      if (response.status === 409) {
        const latest = await fetchLatestState();
        const remotePlacement = selectedPlacementId
          ? latest.placements.find((item) => item.id === selectedPlacementId) || null
          : null;
        const sameStyleWasAdded = !selectedPlacementId && latest.placements.some((item) => item.templateId === presentation);
        if (!samePlacement(originalPlacement, remotePlacement) || sameStyleWasAdded) {
          throw new Error("This campaign placement was changed by another admin. Your edits are still open; review the latest placement before saving.");
        }
        response = await send(latest.revisionNumber ?? latest.draftRevisionNumber);
        json = await response.json();
      }

      if (!response.ok) throw new Error(cleanError(json, `Unable to ${action === "PUBLISH" ? "publish" : "save"} placement.`));
      const state = json.data as PlacementState;
      setPlacements(state.placements || []);
      setPositionOptions(state.positionOptions || []);
      setRevision(state.revisionNumber ?? state.draftRevisionNumber);
      const updated = (state.savedPlacementId ? state.placements.find((item) => item.id === state.savedPlacementId) : null)
        || state.placements.find((item) => item.id === selectedPlacementId)
        || state.placements.find((item) => item.templateId === presentation)
        || state.placements[0]
        || null;
      hydrate(updated);
      if (action === "PUBLISH") {
        const availability = updated?.availability;
        const message = availability && availability.status !== "VISIBLE" && availability.message
          ? `Placement published (${availability.message})`
          : "Campaign placement published to the homepage.";
        onChanged(message);
        onClose();
      } else {
        onChanged("Campaign placement saved as a draft.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save campaign placement.");
    } finally {
      setSaving(null);
    }
  };

  const mutateExisting = async (action: "UNPUBLISH" | "REMOVE") => {
    if (!campaign || !selectedPlacementId) return;
    if (action === "REMOVE" && !window.confirm("Remove this placement from the homepage? The campaign and its financial records will be preserved.")) return;
    setSaving(action);
    setError(null);
    try {
      const response = await fetch(`/api/v1/admin/cms/campaigns/${campaign.id}/placements/${selectedPlacementId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, expectedRevisionNumber: revision ?? undefined }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(cleanError(json, `Unable to ${action.toLowerCase()} placement.`));
      const state = json.data as PlacementState;
      setPlacements(state.placements || []);
      setPositionOptions(state.positionOptions || []);
      setRevision(state.revisionNumber ?? state.draftRevisionNumber);
      hydrate(state.placements[0] || null);
      onChanged(action === "REMOVE" ? "Campaign placement removed from the homepage." : "Campaign placement unpublished.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update campaign placement.");
    } finally {
      setSaving(null);
    }
  };

  const loadPreview = async () => {
    if (!campaign) return;
    setTab("PREVIEW");
    try {
      const response = await fetch("/api/v1/admin/cms/sections/campaign-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId: campaign.id, maxProperties }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(cleanError(json, "Unable to load the real campaign preview."));
      setPreviewProperties(json.data?.properties || []);
      setPreviewTotal(json.data?.total ?? 0);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load the real campaign preview.");
    }
  };

  if (!campaign) return null;
  const effectiveTitle = title.trim() || campaign.publicHeading;
  const effectiveSubtitle = subtitle.trim() || campaign.subtitle;

  return <ModalOverlay isOpen={isOpen} onClose={() => !saving && onClose()} className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4">
    <div className="flex max-h-[calc(100vh-2rem)] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
      <header className="flex items-start justify-between border-b border-zinc-200 p-5">
        <div><h2 className="text-lg font-medium text-zinc-900">{selected ? "Manage Campaign Homepage Placement" : "Add Campaign to Homepage"}</h2><p className="mt-1 text-xs text-zinc-500">This placement inherits the published campaign’s content, appearance, audience, offers and eligibility.</p></div>
        <button type="button" onClick={onClose} className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100" aria-label="Close campaign homepage placement">×</button>
      </header>
      <div className="flex border-b border-zinc-200 px-5"><button onClick={() => setTab("CONFIG")} className={`border-b-2 px-3 py-3 text-sm font-medium ${tab === "CONFIG" ? "border-zinc-900 text-zinc-900" : "border-transparent text-zinc-500"}`}>Placement Configuration</button><button onClick={loadPreview} className={`border-b-2 px-3 py-3 text-sm font-medium ${tab === "PREVIEW" ? "border-zinc-900 text-zinc-900" : "border-transparent text-zinc-500"}`}>Live Preview</button></div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        {loading ? <div className="h-64 animate-pulse rounded-xl bg-zinc-100" /> : tab === "CONFIG" ? <div className="space-y-5">
          <div className="flex gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3"><div className="size-16 shrink-0 overflow-hidden rounded-lg bg-zinc-200">{campaign.coverImageUrl && <img src={campaign.coverImageUrl} alt="" className="h-full w-full object-cover" />}</div><div className="min-w-0"><p className="font-medium text-zinc-900">{campaign.campaignName}</p><p className="mt-0.5 text-xs text-zinc-500">{campaign.campaignType.replaceAll("_", " ")} · {campaign.publicationState} · {campaign.financialReadiness.replaceAll("_", " ")}</p><p className="mt-1 text-xs text-zinc-600">Campaign content, colors, CTA and property/audience rules are inherited—not copied.</p></div></div>
          {selected?.availability && selected.availability.status !== "VISIBLE" && selected.availability.message && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              {selected.availability.message}
            </div>
          )}
          {placements.length > 0 && <div className="rounded-xl border border-zinc-200 p-3"><p className="text-xs font-medium text-zinc-700">Existing placements</p><div className="mt-2 flex flex-wrap gap-2">{placements.map((item) => <button key={item.id} type="button" onClick={() => hydrate(item)} className={`rounded-lg border px-2.5 py-1.5 text-xs ${selectedPlacementId === item.id ? "border-indigo-500 bg-indigo-50 text-indigo-800" : "border-zinc-200 text-zinc-700"}`}>{placementLabel(item.templateId)} · {item.publicationState === "PUBLISHED" ? item.isVisible ? "Published" : "Hidden" : "Draft"}</button>)}<button type="button" onClick={() => hydrate(null)} className="rounded-lg border border-dashed border-zinc-300 px-2.5 py-1.5 text-xs text-zinc-600">+ New placement</button></div></div>}
          <div><p className="text-sm font-medium text-zinc-900">Presentation style</p><div className="mt-2 grid gap-2 sm:grid-cols-2">{PRESENTATIONS.map((item) => <button key={item.id} type="button" onClick={() => setPresentation(item.id)} className={`rounded-xl border p-3 text-left ${presentation === item.id ? "border-indigo-500 bg-indigo-50" : "border-zinc-200 hover:bg-zinc-50"}`}><div className="flex items-center justify-between gap-2"><p className="text-sm font-medium text-zinc-900">{item.label}</p>{item.id === recommended && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">Recommended</span>}</div><p className="mt-1 text-xs text-zinc-500">{item.description}</p></button>)}</div></div>
          <div className="grid gap-4 sm:grid-cols-2"><label className="text-xs font-medium text-zinc-700">Section heading override <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder={campaign.publicHeading} className="mt-1.5 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm" /></label><label className="text-xs font-medium text-zinc-700">Subtitle override <input value={subtitle} onChange={(event) => setSubtitle(event.target.value)} placeholder={campaign.subtitle || "Inherit campaign subtitle"} className="mt-1.5 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm" /></label>{presentationMeta.usesProperties && <label className="text-xs font-medium text-zinc-700">Maximum displayed properties <input type="number" min="1" max="50" value={maxProperties} onChange={(event) => setMaxProperties(Number(event.target.value) || 1)} className="mt-1.5 w-full rounded-lg border border-zinc-200 px-3 py-2 text-sm" /></label>}<label className="flex items-end gap-2 text-sm text-zinc-700"><input type="checkbox" checked={visible} onChange={(event) => setVisible(event.target.checked)} /> Visible on homepage</label></div>
          <div className="grid gap-4 sm:grid-cols-2"><label className="text-xs font-medium text-zinc-700">Homepage position <select value={positionMode} onChange={(event) => setPositionMode(event.target.value as typeof positionMode)} className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm"><option value="TOP">After main homepage banner</option><option value="BOTTOM">Bottom of homepage sections</option><option value="BEFORE">Before an existing section</option><option value="AFTER">After an existing section</option></select></label>{(positionMode === "BEFORE" || positionMode === "AFTER") && <label className="text-xs font-medium text-zinc-700">Existing section <select value={referenceSectionId} onChange={(event) => setReferenceSectionId(event.target.value)} className="mt-1.5 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm"><option value="">Choose a section</option>{positionOptions.filter((item) => item.id !== selectedPlacementId).map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>}</div>
        </div> : <div className="space-y-5"><p className="text-xs text-zinc-500">Preview uses the selected campaign’s actual cover, published copy and eligible properties. {campaign.publicationState !== "PUBLISHED" && "This campaign is not published, so guests cannot see it yet."}</p><div className="overflow-hidden rounded-2xl bg-zinc-950"><div className="relative min-h-64 p-6 sm:p-9">{campaign.coverImageUrl && <img src={campaign.coverImageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />}<div className="absolute inset-0" style={{ backgroundColor: appearance.overlayColor, opacity: appearance.overlayOpacity / 100 }} /><div className="relative z-10 flex min-h-48 max-w-xl flex-col justify-end">{campaign.promotionalLabel && <span className="mb-3 w-fit rounded-full px-3 py-1 text-xs font-semibold" style={{ backgroundColor: appearance.badgeBackgroundColor, color: appearance.badgeTextColor }}>{campaign.promotionalLabel}</span>}<h3 className="text-3xl font-semibold" style={{ color: appearance.headlineColor }}>{effectiveTitle}</h3>{effectiveSubtitle && <p className="mt-2" style={{ color: appearance.subtitleColor }}>{effectiveSubtitle}</p>}{campaign.description && <p className="mt-2 text-sm" style={{ color: appearance.descriptionColor }}>{campaign.description}</p>}{campaign.cta?.label && <span className="mt-5 w-fit rounded-xl px-4 py-2 text-sm font-semibold" style={{ backgroundColor: appearance.ctaBackgroundColor, color: appearance.ctaTextColor }}>{campaign.cta.label}</span>}</div></div></div>{presentationMeta.usesProperties && <div><div className="flex items-center justify-between"><h3 className="font-medium text-zinc-900">Eligible campaign properties</h3><span className="text-xs text-zinc-500">{previewTotal ?? "…"} eligible</span></div><div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{previewProperties.slice(0, maxProperties).map((property) => <div key={property.id} className="overflow-hidden rounded-xl border border-zinc-200"><div className="aspect-[4/3] bg-zinc-100">{property.photos?.[0] && <img src={property.photos[0]} alt="" className="h-full w-full object-cover" />}</div><p className="truncate p-2 text-xs font-medium text-zinc-800">{property.title}</p></div>)}</div></div>}</div>}
        {error && <p className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{error}</p>}
      </div>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 p-4"><div>{selected?.publicationState === "PUBLISHED" && <button type="button" disabled={Boolean(saving)} onClick={() => mutateExisting("UNPUBLISH")} className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 disabled:opacity-50">Unpublish Placement</button>}{selected && <button type="button" disabled={Boolean(saving)} onClick={() => mutateExisting("REMOVE")} className="ml-2 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 disabled:opacity-50">Remove from Homepage</button>}</div><div className="flex gap-2"><button type="button" onClick={onClose} disabled={Boolean(saving)} className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700">Cancel</button><button type="button" onClick={() => save("SAVE_DRAFT")} disabled={Boolean(saving)} className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700">{saving === "SAVE_DRAFT" ? "Saving…" : "Save Placement as Draft"}</button>{canPublish && <button type="button" onClick={() => save("PUBLISH")} disabled={Boolean(saving)} className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white disabled:opacity-50">{saving === "PUBLISH" ? "Publishing…" : "Publish to Homepage"}</button>}</div></footer>
    </div>
  </ModalOverlay>;
}
