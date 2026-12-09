"use client";

import React from "react";
import {
  DEFAULT_FOOTER_APPEARANCE,
  DEFAULT_FOOTER_DISPLAY_SETTINGS,
  resolveEffectiveCopyrightText,
  resolveEffectiveLicensingParts,
  type FooterAppearance,
  type FooterAuthVisibility,
  type FooterConfigPayload,
  type FooterDisplaySettings,
} from "@/lib/cms/footer-config";
import type { ConfirmState, FooterAdminResponse, FooterAdminTab, FooterVersionItem } from "./types";

export function OverviewTab({
  state,
  payload,
  onNavigateTab,
}: {
  state: FooterAdminResponse;
  payload: FooterConfigPayload;
  onNavigateTab: (tab: FooterAdminTab) => void;
}) {
  const activeSections = (payload.columns || []).filter((c) => c.enabled !== false);
  const totalLinks = (payload.columns || []).reduce((acc, c) => acc + (c.links || []).length, 0);
  const activeLinks = activeSections.reduce(
    (acc, c) => acc + (c.links || []).filter((l) => l.enabled !== false).length,
    0
  );
  const activeSocials = (payload.socialLinks || []).filter((s) => s.enabled !== false).length;
  const ds = payload.displaySettings ?? DEFAULT_FOOTER_DISPLAY_SETTINGS;

  return (
    <div className="space-y-6">
      {/* Status Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 bg-white border border-zinc-200 rounded-2xl shadow-xs space-y-1.5">
          <div className="text-xs text-zinc-500">Publication Status</div>
          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-0.5 text-xs font-medium rounded-full border ${
                state.hasUnpublishedChanges
                  ? "bg-amber-50 border-amber-200 text-amber-800"
                  : "bg-emerald-50 border-emerald-200 text-emerald-700"
              }`}
            >
              {state.hasUnpublishedChanges ? "Draft Pending Publish" : "Synced & Published"}
            </span>
          </div>
          <div className="text-[11px] text-zinc-500 pt-1">
            Live v{state.publishedVersionNumber ?? 0} · Draft v{state.versionNumber}
          </div>
        </div>

        <div className="p-5 bg-white border border-zinc-200 rounded-2xl shadow-xs space-y-1.5">
          <div className="text-xs text-zinc-500">Sections & Navigation Links</div>
          <div className="text-2xl font-medium text-zinc-900">
            {activeSections.length} <span className="text-sm text-zinc-500">/ {payload.columns.length} sections</span>
          </div>
          <div className="text-[11px] text-zinc-500">
            {activeLinks} active of {totalLinks} links configured
          </div>
        </div>

        <div className="p-5 bg-white border border-zinc-200 rounded-2xl shadow-xs space-y-1.5">
          <div className="text-xs text-zinc-500">Social & Legal Elements</div>
          <div className="text-2xl font-medium text-zinc-900">
            {activeSocials} <span className="text-sm text-zinc-500">social icons</span>
          </div>
          <div className="text-[11px] text-zinc-500">
            {(payload.bottomLinks || []).filter((b) => b.enabled !== false).length} legal links ·{" "}
            {ds.footerVisible !== false ? "Footer visible" : "Footer hidden"}
          </div>
        </div>

        <div className="p-5 bg-white border border-zinc-200 rounded-2xl shadow-xs space-y-1.5">
          <div className="text-xs text-zinc-500">Last Updated / Published</div>
          <div className="text-xs font-medium text-zinc-900 truncate">
            {state.updatedBy?.name || state.updatedBy?.email || "System"}
          </div>
          <div className="text-[11px] text-zinc-500">
            {state.publishedAt
              ? `Published ${new Date(state.publishedAt).toLocaleString()}`
              : state.updatedAt
                ? `Updated ${new Date(state.updatedAt).toLocaleString()}`
                : "Using default baseline"}
          </div>
        </div>
      </div>

      {/* Quick Actions Grid */}
      <div className="p-6 bg-white border border-zinc-200 rounded-2xl shadow-xs space-y-4">
        <h3 className="text-sm font-medium text-zinc-900 uppercase tracking-wider">
          Management Quick Access
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onNavigateTab("sections")}
            className="p-4 text-left border border-zinc-200 rounded-xl hover:border-zinc-900 hover:bg-zinc-50/70 transition space-y-1"
          >
            <div className="text-sm font-medium text-zinc-900">Sections & Links</div>
            <p className="text-xs text-zinc-500">
              Reorder columns via drag-and-drop, add internal or CMS routes, and manage link badges.
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab("social")}
            className="p-4 text-left border border-zinc-200 rounded-xl hover:border-zinc-900 hover:bg-zinc-50/70 transition space-y-1"
          >
            <div className="text-sm font-medium text-zinc-900">Social Media</div>
            <p className="text-xs text-zinc-500">
              Manage Facebook, X, Instagram, TikTok, WhatsApp, Snapchat, LinkedIn, and YouTube.
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab("legal")}
            className="p-4 text-left border border-zinc-200 rounded-xl hover:border-zinc-900 hover:bg-zinc-50/70 transition space-y-1"
          >
            <div className="text-sm font-medium text-zinc-900">Legal & Copyright</div>
            <p className="text-xs text-zinc-500">
              Edit copyright year rules, Privacy/Terms/Cookies links, licensing text, and CR number.
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab("display")}
            className="p-4 text-left border border-zinc-200 rounded-xl hover:border-zinc-900 hover:bg-zinc-50/70 transition space-y-1"
          >
            <div className="text-sm font-medium text-zinc-900">Display Settings</div>
            <p className="text-xs text-zinc-500">
              Toggle footer visibility per surface, audience rules, route rules, spacing, and colors.
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab("preview")}
            className="p-4 text-left border border-zinc-200 rounded-xl hover:border-zinc-900 hover:bg-zinc-50/70 transition space-y-1"
          >
            <div className="text-sm font-medium text-zinc-900">Preview & Publish</div>
            <p className="text-xs text-zinc-500">
              Compare live vs draft footer across Desktop, Tablet, and Mobile viewports before
              publishing.
            </p>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab("history")}
            className="p-4 text-left border border-zinc-200 rounded-xl hover:border-zinc-900 hover:bg-zinc-50/70 transition space-y-1"
          >
            <div className="text-sm font-medium text-zinc-900">Version History</div>
            <p className="text-xs text-zinc-500">
              Audit past revisions ({state.versions.length} saved) and restore previous configurations.
            </p>
          </button>
        </div>
      </div>
    </div>
  );
}

export function DisplaySettingsTab({
  payload,
  canEdit,
  onChange,
  onRequestConfirm,
}: {
  payload: FooterConfigPayload;
  canEdit: boolean;
  onChange: (next: FooterConfigPayload) => void;
  onRequestConfirm: (confirm: ConfirmState) => void;
}) {
  const ds: FooterDisplaySettings = {
    ...DEFAULT_FOOTER_DISPLAY_SETTINGS,
    ...(payload.displaySettings || {}),
  };
  const app: FooterAppearance = {
    ...DEFAULT_FOOTER_APPEARANCE,
    ...(payload.appearance || {}),
  };

  const updateDs = (patch: Partial<FooterDisplaySettings>) => {
    onChange({ ...payload, displaySettings: { ...ds, ...patch } });
  };

  const updateApp = (patch: Partial<FooterAppearance>) => {
    onChange({ ...payload, appearance: { ...app, ...patch } });
  };

  const parseRoutesInput = (raw: string) =>
    raw
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);

  return (
    <div className="space-y-6">
      {/* Visibility & Surface Placement */}
      <div className="p-6 bg-white border border-zinc-200 rounded-2xl shadow-xs space-y-5">
        <div>
          <h3 className="text-sm font-medium text-zinc-900 uppercase tracking-wider">
            Visibility & Placement Rules
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5">
            Control which footer elements appear globally, on client/host surfaces, and for guest
            or signed-in visitors.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {[
            {
              label: "Master Footer Visibility",
              desc: "Show footer across enabled site pages",
              checked: ds.footerVisible !== false,
              onToggle: (v: boolean) => updateDs({ footerVisible: v }),
            },
            {
              label: "Social Media Icons",
              desc: "Show social channels strip",
              checked: payload.showSocialIcons !== false,
              onToggle: (v: boolean) => onChange({ ...payload, showSocialIcons: v }),
            },
            {
              label: "Legal Links Row",
              desc: "Show Privacy, Terms, and Cookies links",
              checked: ds.showLegalLinks !== false,
              onToggle: (v: boolean) => updateDs({ showLegalLinks: v }),
            },
            {
              label: "Copyright Notice",
              desc: "Show company copyright statement",
              checked: ds.showCopyright !== false,
              onToggle: (v: boolean) => updateDs({ showCopyright: v }),
            },
            {
              label: "Licensing & CR Text",
              desc: "Show tourism license / CR when populated",
              checked: ds.showLicensingInfo !== false,
              onToggle: (v: boolean) => updateDs({ showLicensingInfo: v }),
            },
            {
              label: "Back-to-Top Button",
              desc: "Show floating scroll-to-top button",
              checked: payload.showBackToTop !== false,
              onToggle: (v: boolean) => onChange({ ...payload, showBackToTop: v }),
            },
            {
              label: "Top Divider Line",
              desc: "Show top border separating content and footer",
              checked: ds.showDividers !== false,
              onToggle: (v: boolean) => updateDs({ showDividers: v }),
            },
            {
              label: "Client-Side Placement",
              desc: "Render on guest/public marketplace pages",
              checked: ds.clientEnabled !== false,
              onToggle: (v: boolean) => updateDs({ clientEnabled: v }),
            },
            {
              label: "Host-Side Placement",
              desc: "Render on host workspace & dashboard routes",
              checked: ds.hostEnabled !== false,
              onToggle: (v: boolean) => updateDs({ hostEnabled: v }),
            },
          ].map((item) => (
            <label
              key={item.label}
              className="flex items-start gap-2.5 p-3 rounded-xl border border-zinc-200 bg-zinc-50/70 cursor-pointer hover:bg-zinc-50"
            >
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={item.checked}
                onChange={(e) => item.onToggle(e.target.checked)}
                className="mt-0.5 rounded border-zinc-300 text-zinc-900"
              />
              <div>
                <div className="font-medium text-zinc-900">{item.label}</div>
                <div className="text-[11px] text-zinc-500 mt-0.5">{item.desc}</div>
              </div>
            </label>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs pt-2 border-t border-zinc-100">
          <div>
            <label className="block font-medium text-zinc-700 mb-1.5">Audience Visibility</label>
            <select
              disabled={!canEdit}
              value={ds.authVisibility || "ALL"}
              onChange={(e) =>
                updateDs({ authVisibility: e.target.value as FooterAuthVisibility })
              }
              className="w-full px-3 py-2 border border-zinc-200 rounded-xl bg-white text-zinc-800"
            >
              <option value="ALL">All visitors (Guests & Authenticated)</option>
              <option value="GUEST">Guests / Signed-out only</option>
              <option value="AUTHENTICATED">Signed-in users only</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-zinc-700 mb-1.5">
              Host Reporting Dashboard Placement Mode
            </label>
            <select
              disabled={!canEdit}
              value={ds.hostMode || "workspace_bar"}
              onChange={(e) =>
                updateDs({
                  hostMode: e.target.value as FooterDisplaySettings["hostMode"],
                })
              }
              className="w-full px-3 py-2 border border-zinc-200 rounded-xl bg-white text-zinc-800"
            >
              <option value="workspace_bar">Compact Host Workspace Bar (Default)</option>
              <option value="full_footer">Full Dynamic Footer</option>
              <option value="hidden">Hidden on Host Reporting Pages</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-zinc-700 mb-1.5">
              Hide Footer on Specific Routes (comma or newline separated)
            </label>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={(ds.hiddenRoutes || []).join(", ")}
              onChange={(e) => updateDs({ hiddenRoutes: parseRoutesInput(e.target.value) })}
              placeholder="/book/*, /checkout"
              className="w-full px-3 py-2 border border-zinc-200 rounded-xl bg-white font-mono text-zinc-800"
            />
          </div>

          <div>
            <label className="block font-medium text-zinc-700 mb-1.5">
              Restrict Footer Only to Specific Routes (leave empty for all)
            </label>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={(ds.visibleRoutes || []).join(", ")}
              onChange={(e) => updateDs({ visibleRoutes: parseRoutesInput(e.target.value) })}
              placeholder="Leave empty to display across all non-hidden pages"
              className="w-full px-3 py-2 border border-zinc-200 rounded-xl bg-white font-mono text-zinc-800"
            />
          </div>
        </div>
      </div>

      {/* Controlled Appearance Settings */}
      <div className="p-6 bg-white border border-zinc-200 rounded-2xl shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-medium text-zinc-900 uppercase tracking-wider">
              Controlled Appearance & Layout Tokens
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Customize design-system colors, column grid layout, spacing, and padding safely.
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() =>
                onRequestConfirm({
                  title: "Reset Appearance to Default?",
                  description:
                    "Resets colors, column layout, section spacing, and footer padding back to the original Homyz values.",
                  confirmLabel: "Reset Appearance",
                  onConfirm: () =>
                    onChange({
                      ...payload,
                      appearance: { ...DEFAULT_FOOTER_APPEARANCE },
                    }),
                })
              }
              className="px-3.5 py-1.5 text-xs font-medium border border-zinc-200 rounded-xl text-zinc-700 hover:bg-zinc-50"
            >
              Reset Appearance to Default
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          {[
            { key: "backgroundColor" as const, label: "Background Color" },
            { key: "headingColor" as const, label: "Heading Color" },
            { key: "linkColor" as const, label: "Link Color" },
            { key: "textColor" as const, label: "Copyright & Body Text Color" },
            { key: "mutedTextColor" as const, label: "Licensing / Muted Color" },
            { key: "borderColor" as const, label: "Divider Border Color" },
            { key: "accentColor" as const, label: "Back-to-Top Accent Color" },
          ].map((c) => {
            const val = app[c.key] || "";
            const colorPickerVal = val.startsWith("#") && (val.length === 4 || val.length === 7)
              ? val
              : "#1F1F1F";
            return (
              <div key={c.key}>
                <label className="block font-medium text-zinc-700 mb-1.5">{c.label}</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    disabled={!canEdit}
                    value={colorPickerVal}
                    onChange={(e) => updateApp({ [c.key]: e.target.value })}
                    className="h-9 w-10 border border-zinc-200 rounded-lg cursor-pointer p-0.5 bg-white"
                  />
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={val}
                    onChange={(e) => updateApp({ [c.key]: e.target.value })}
                    className="flex-1 px-2.5 py-1.5 border border-zinc-200 rounded-lg font-mono bg-white"
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs pt-2 border-t border-zinc-100">
          <div>
            <label className="block font-medium text-zinc-700 mb-1.5">Column Layout</label>
            <select
              disabled={!canEdit}
              value={app.columnLayout || "3-col"}
              onChange={(e) =>
                updateApp({ columnLayout: e.target.value as FooterAppearance["columnLayout"] })
              }
              className="w-full px-3 py-2 border border-zinc-200 rounded-xl bg-white"
            >
              <option value="3-col">3 Columns (Default)</option>
              <option value="4-col">4 Columns (Wide Desktop)</option>
              <option value="auto">Auto (Expands to 4 when &gt; 3 sections)</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-zinc-700 mb-1.5">Section Spacing</label>
            <select
              disabled={!canEdit}
              value={app.sectionSpacing || "default"}
              onChange={(e) =>
                updateApp({ sectionSpacing: e.target.value as FooterAppearance["sectionSpacing"] })
              }
              className="w-full px-3 py-2 border border-zinc-200 rounded-xl bg-white"
            >
              <option value="compact">Compact</option>
              <option value="default">Default</option>
              <option value="relaxed">Relaxed</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-zinc-700 mb-1.5">Footer Padding</label>
            <select
              disabled={!canEdit}
              value={app.footerPadding || "default"}
              onChange={(e) =>
                updateApp({ footerPadding: e.target.value as FooterAppearance["footerPadding"] })
              }
              className="w-full px-3 py-2 border border-zinc-200 rounded-xl bg-white"
            >
              <option value="compact">Compact</option>
              <option value="default">Default</option>
              <option value="spacious">Spacious</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PreviewPublishTab({
  state,
  draftPayload,
  changeSummary,
  canEdit,
  canPublish,
  saving,
  hasValidationError,
  hasLocalUnsavedEdits,
  onChangeSummary,
  onSaveDraft,
  onPublish,
  onDiscardDraft,
  onRestoreDefaults,
  onPreviewModeSwitch,
}: {
  state: FooterAdminResponse;
  draftPayload: FooterConfigPayload;
  changeSummary: string;
  canEdit: boolean;
  canPublish: boolean;
  saving: boolean;
  hasValidationError: boolean;
  hasLocalUnsavedEdits: boolean;
  onChangeSummary: (val: string) => void;
  onSaveDraft: () => void;
  onPublish: () => void;
  onDiscardDraft: () => void;
  onRestoreDefaults: (mode: "draft" | "publish") => void;
  onPreviewModeSwitch: (mode: "draft" | "published") => void;
}) {
  const draftSections = (draftPayload.columns || []).filter((c) => c.enabled !== false);
  const draftLinks = draftSections.reduce(
    (sum, c) => sum + (c.links || []).filter((l) => l.enabled !== false).length,
    0
  );
  const draftSocials = (draftPayload.socialLinks || []).filter((s) => s.enabled !== false).length;
  const draftLegalLinks = (draftPayload.bottomLinks || []).filter((b) => b.enabled !== false).length;
  const ds = draftPayload.displaySettings ?? DEFAULT_FOOTER_DISPLAY_SETTINGS;

  return (
    <div className="space-y-5">
      {/* Publish Controls & Summary */}
      <div className="p-6 bg-white border border-zinc-200 rounded-2xl shadow-xs space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-medium text-zinc-900 uppercase tracking-wider">
              Publish Readiness & Release Controls
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Compare your active draft against the live published footer below, save revisions,
              or publish updates to visitors.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onPreviewModeSwitch("draft")}
              className="px-3 py-2 text-xs font-medium border border-zinc-200 rounded-xl text-zinc-700 hover:bg-zinc-50"
            >
              Show Draft Below
            </button>
            <button
              type="button"
              onClick={() => onPreviewModeSwitch("published")}
              className="px-3 py-2 text-xs font-medium border border-zinc-200 rounded-xl text-zinc-700 hover:bg-zinc-50"
            >
              Show Live Published Below
            </button>
            {canEdit && (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onRestoreDefaults("draft")}
                  className="px-3 py-2 text-xs font-medium border border-zinc-200 rounded-xl text-zinc-700 hover:bg-zinc-50 disabled:opacity-50"
                >
                  Restore Original Default
                </button>
                {(hasLocalUnsavedEdits || state.hasUnpublishedChanges) && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={onDiscardDraft}
                    className="px-3 py-2 text-xs font-medium border border-rose-200 rounded-xl text-rose-700 bg-rose-50 hover:bg-rose-100 disabled:opacity-50"
                  >
                    Discard Changes
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving || hasValidationError}
                  onClick={onSaveDraft}
                  className="px-4 py-2 text-xs font-medium border border-zinc-300 rounded-xl bg-white text-zinc-900 hover:bg-zinc-50 disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Draft"}
                </button>
              </>
            )}
            {canPublish && (
              <button
                type="button"
                disabled={saving || hasValidationError}
                onClick={onPublish}
                className="px-4 py-2 text-xs font-medium bg-zinc-900 text-white rounded-xl hover:bg-zinc-800 disabled:opacity-50"
              >
                {saving ? "Publishing..." : "Publish Changes"}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-1">
            <div className="text-zinc-500">Draft Composition</div>
            <div className="text-sm font-medium text-zinc-900">
              {draftSections.length} sections · {draftLinks} links
            </div>
            <div className="text-[11px] text-zinc-500">
              {draftSocials} social channels · {draftLegalLinks} legal links
            </div>
          </div>

          <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-1">
            <div className="text-zinc-500">Copyright & Licensing Preview</div>
            <div className="text-xs font-medium text-zinc-900 truncate">
              {resolveEffectiveCopyrightText(draftPayload)}
            </div>
            <div className="text-[11px] text-zinc-500 truncate">
              {resolveEffectiveLicensingParts(draftPayload).join(" · ") || "No extra CR / licensing text"}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-1">
            <div className="text-zinc-500">Surface & Visibility</div>
            <div className="text-xs font-medium text-zinc-900">
              {ds.footerVisible !== false ? "Footer Enabled" : "Footer Hidden"}
            </div>
            <div className="text-[11px] text-zinc-500">
              Client: {ds.clientEnabled !== false ? "On" : "Off"} · Host:{" "}
              {ds.hostEnabled !== false ? ds.hostMode : "Off"} · Audience: {ds.authVisibility}
            </div>
          </div>
        </div>

        {canEdit && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 text-xs pt-2 border-t border-zinc-100">
            <label className="font-medium text-zinc-700 shrink-0">Revision Note:</label>
            <input
              type="text"
              value={changeSummary}
              onChange={(e) => onChangeSummary(e.target.value)}
              placeholder="Describe what changed (recorded in Version History)"
              className="flex-1 px-3 py-2 border border-zinc-200 rounded-xl bg-zinc-50 focus:bg-white"
            />
          </div>
        )}
      </div>
    </div>
  );
}

export function VersionHistoryTab({
  versions,
  canRollback,
  saving,
  activePreviewVersionId,
  onPreviewVersion,
  onRestoreVersion,
}: {
  versions: FooterVersionItem[];
  canRollback: boolean;
  saving: boolean;
  activePreviewVersionId: string | null;
  onPreviewVersion: (version: FooterVersionItem | null) => void;
  onRestoreVersion: (version: FooterVersionItem) => void;
}) {
  return (
    <div className="p-6 bg-white border border-zinc-200 rounded-2xl shadow-xs space-y-4">
      <div>
        <h3 className="text-sm font-medium text-zinc-900 uppercase tracking-wider">
          Version History & Rollback
        </h3>
        <p className="text-xs text-zinc-500 mt-0.5">
          Inspect saved revisions in the persistent live preview below, and restore any prior
          version atomically.
        </p>
      </div>

      {versions.length === 0 ? (
        <div className="p-8 text-center text-xs text-zinc-500 border border-dashed border-zinc-200 rounded-xl">
          No saved revisions yet. Save a draft or publish changes to begin tracking version
          history.
        </div>
      ) : (
        <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-xl overflow-hidden">
          {versions.map((v) => {
            const isPreviewing = activePreviewVersionId === v.id;
            return (
              <div
                key={v.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                  isPreviewing ? "bg-sky-50/70" : "bg-white hover:bg-zinc-50/60"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-zinc-900">
                      Revision #{v.versionNumber}
                    </span>
                    {v.isPublished && (
                      <span className="px-2 py-0.5 text-[10px] font-medium bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-full">
                        Live Published
                      </span>
                    )}
                    {v.isDraft && (
                      <span className="px-2 py-0.5 text-[10px] font-medium bg-amber-50 border border-amber-200 text-amber-800 rounded-full">
                        Active Draft
                      </span>
                    )}
                    {isPreviewing && (
                      <span className="px-2 py-0.5 text-[10px] font-medium bg-sky-100 border border-sky-200 text-sky-800 rounded-full">
                        Showing in Preview Below
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-zinc-700">
                    {v.changeSummary || "Configuration update"}
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    By {v.createdBy?.name || v.createdBy?.email || "Admin"} ·{" "}
                    {new Date(v.createdAt).toLocaleString()}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPreviewVersion(isPreviewing ? null : v)}
                    className={`px-3 py-1.5 text-xs font-medium border rounded-xl transition ${
                      isPreviewing
                        ? "border-sky-300 bg-sky-100 text-sky-900"
                        : "border-zinc-200 text-zinc-700 hover:bg-zinc-50"
                    }`}
                  >
                    {isPreviewing ? "Exit Preview" : "Preview"}
                  </button>
                  {!v.isPublished && canRollback && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => onRestoreVersion(v)}
                      className="px-3 py-1.5 text-xs font-medium bg-zinc-900 text-white rounded-xl hover:bg-zinc-800 disabled:opacity-50"
                    >
                      Restore & Publish
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

