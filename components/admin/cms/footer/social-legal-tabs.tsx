"use client";

import React, { useState } from "react";
import { FooterSocialIcon } from "@/components/dashboard/footer";
import {
  DEFAULT_FOOTER_CONFIG,
  DEFAULT_FOOTER_DISPLAY_SETTINGS,
  isSafeFooterDestination,
  isSafeSocialUrl,
  normalizeFooterDestination,
  type FooterBottomLinkPayload,
  type FooterConfigPayload,
  type FooterDisplaySettings,
  type FooterLinkType,
  type FooterSocialPayload,
} from "@/lib/cms/footer-config";
import {
  ACTION_KEY_OPTIONS,
  LINK_TYPE_OPTIONS,
  reorderList,
  type ConfirmState,
  type FooterLinkTargets,
} from "./types";
import { SearchablePageSelector } from "./route-picker-popover";

const SOCIAL_PLATFORM_OPTIONS = [
  { value: "facebook", label: "Facebook" },
  { value: "twitter", label: "X (Twitter)" },
  { value: "instagram", label: "Instagram" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "youtube", label: "YouTube" },
  { value: "tiktok", label: "TikTok" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "snapchat", label: "Snapchat" },
];

export function SocialMediaTab({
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
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const socialLinks = payload.socialLinks || [];

  const updateSocialList = (nextList: FooterSocialPayload[]) => {
    onChange({
      ...payload,
      socialLinks: nextList.map((s, idx) => ({ ...s, displayOrder: idx + 1 })),
    });
  };

  const addSocial = () => {
    updateSocialList([
      ...socialLinks,
      {
        id: `soc-${Date.now()}`,
        platform: "tiktok",
        url: "https://tiktok.com",
        label: "TikTok",
        enabled: true,
        openInNewTab: true,
        displayOrder: socialLinks.length + 1,
      },
    ]);
  };

  const updateSocial = (idx: number, patch: Partial<FooterSocialPayload>) => {
    updateSocialList(socialLinks.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const removeSocial = (idx: number) => {
    const item = socialLinks[idx];
    onRequestConfirm({
      title: `Delete ${item.platform} social link?`,
      description: `Remove "${item.url}" from footer social icons in the draft.`,
      confirmLabel: "Delete social icon",
      tone: "danger",
      onConfirm: () => updateSocialList(socialLinks.filter((_, i) => i !== idx)),
    });
  };

  return (
    <div className="p-6 bg-white border border-zinc-200 rounded-2xl shadow-xs space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-medium text-zinc-900 uppercase tracking-wider">
            Social Media Channels
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5">
            Manage brand social icons, destination URLs, accessibility labels, and display order.
          </p>
        </div>
        {canEdit && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                onRequestConfirm({
                  title: "Restore Default Social Icons?",
                  description:
                    "Restores Facebook, X (Twitter), and Instagram to their original default settings in your draft.",
                  confirmLabel: "Restore Social Defaults",
                  onConfirm: () =>
                    updateSocialList(
                      JSON.parse(JSON.stringify(DEFAULT_FOOTER_CONFIG.socialLinks))
                    ),
                })
              }
              className="px-3 py-1.5 text-xs font-medium border border-zinc-200 rounded-xl text-zinc-700 hover:bg-zinc-50"
            >
              Restore Defaults
            </button>
            <button
              type="button"
              onClick={addSocial}
              className="px-3.5 py-1.5 text-xs font-medium bg-zinc-900 text-white rounded-xl hover:bg-zinc-800 transition"
            >
              + Add Social Channel
            </button>
          </div>
        )}
      </div>

      {socialLinks.length === 0 ? (
        <div className="p-8 text-center border border-dashed border-zinc-300 rounded-2xl text-xs text-zinc-500">
          No social media icons configured. Click &ldquo;+ Add Social Channel&rdquo; to add one.
        </div>
      ) : (
        <div className="space-y-3">
          {socialLinks.map((social, idx) => {
            const urlValid = isSafeSocialUrl(social.url);
            return (
              <div
                key={social.id || `soc-${idx}`}
                draggable={canEdit}
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx !== null && dragIdx !== idx) {
                    updateSocialList(reorderList(socialLinks, dragIdx, idx));
                  }
                  setDragIdx(null);
                }}
                className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                  urlValid ? "bg-zinc-50 border-zinc-200" : "bg-rose-50/40 border-rose-300"
                }`}
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
                  <div className="lg:col-span-3 flex items-center gap-2.5">
                    {canEdit && (
                      <span title="Drag to reorder" className="cursor-grab text-zinc-400 select-none">
                        ⋮⋮
                      </span>
                    )}
                    <div className="h-9 w-9 rounded-lg border border-zinc-200 bg-white flex items-center justify-center shrink-0">
                      <FooterSocialIcon
                        platform={social.platform}
                        className="w-5 h-5 fill-[#1F1F1F]"
                      />
                    </div>
                    <select
                      disabled={!canEdit}
                      value={social.platform}
                      onChange={(e) => {
                        const nextPlat = e.target.value;
                        const labelMatch =
                          SOCIAL_PLATFORM_OPTIONS.find((p) => p.value === nextPlat)?.label ||
                          nextPlat;
                        updateSocial(idx, {
                          platform: nextPlat,
                          label: social.label || labelMatch,
                        });
                      }}
                      className="flex-1 px-2.5 py-1.5 border border-zinc-200 rounded-lg bg-white font-medium text-zinc-800"
                    >
                      {SOCIAL_PLATFORM_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-4">
                    <input
                      type="url"
                      disabled={!canEdit}
                      value={social.url}
                      onChange={(e) => updateSocial(idx, { url: e.target.value })}
                      placeholder="https://..."
                      className="w-full px-2.5 py-1.5 border border-zinc-200 rounded-lg bg-white font-mono text-zinc-800"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={social.label || ""}
                      onChange={(e) => updateSocial(idx, { label: e.target.value })}
                      placeholder="Accessible label"
                      className="w-full px-2.5 py-1.5 border border-zinc-200 rounded-lg bg-white text-zinc-800"
                    />
                  </div>

                  <div className="lg:col-span-3 flex flex-wrap items-center justify-end gap-2">
                    <label className="inline-flex items-center gap-1 text-[11px] text-zinc-600 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={social.openInNewTab !== false}
                        onChange={(e) => updateSocial(idx, { openInNewTab: e.target.checked })}
                        className="rounded border-zinc-300 text-zinc-900"
                      />
                      New Tab
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] text-zinc-600 cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={social.enabled !== false}
                        onChange={(e) => updateSocial(idx, { enabled: e.target.checked })}
                        className="rounded border-zinc-300 text-zinc-900"
                      />
                      Active
                    </label>
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => updateSocialList(reorderList(socialLinks, idx, idx - 1))}
                          className="p-1 border border-zinc-200 rounded bg-white text-zinc-600 disabled:opacity-30"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={idx === socialLinks.length - 1}
                          onClick={() => updateSocialList(reorderList(socialLinks, idx, idx + 1))}
                          className="p-1 border border-zinc-200 rounded bg-white text-zinc-600 disabled:opacity-30"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() => removeSocial(idx)}
                          className="p-1 text-rose-600 hover:bg-rose-100 rounded"
                          title="Delete social channel"
                        >
                          🗑
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {!urlValid && (
                  <p className="text-[11px] text-rose-600 font-medium">
                    Social profile URL must start with https:// or http://.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const REQUIRED_LEGAL_SLUGS = new Set(["privacy", "terms", "cookies"]);

export function LegalCopyrightTab({
  payload,
  canEdit,
  linkTargets,
  onChange,
  onRequestConfirm,
}: {
  payload: FooterConfigPayload;
  canEdit: boolean;
  linkTargets: FooterLinkTargets;
  onChange: (next: FooterConfigPayload) => void;
  onRequestConfirm: (confirm: ConfirmState) => void;
}) {
  const bottomLinks = payload.bottomLinks || [];

  const updateBottomList = (nextList: FooterBottomLinkPayload[]) => {
    onChange({
      ...payload,
      bottomLinks: nextList.map((b, idx) => ({ ...b, displayOrder: idx + 1 })),
    });
  };

  const addBottomLink = () => {
    updateBottomList([
      ...bottomLinks,
      {
        id: `bot-${Date.now()}`,
        label: "Legal Notice",
        href: "/privacy",
        linkType: "CMS_PAGE",
        targetPageSlug: "privacy",
        openInNewTab: false,
        enabled: true,
        displayOrder: bottomLinks.length + 1,
        authVisibility: "ALL",
      },
    ]);
  };

  const updateBottomLink = (idx: number, patch: Partial<FooterBottomLinkPayload>) => {
    updateBottomList(bottomLinks.map((b, i) => (i === idx ? { ...b, ...patch } : b)));
  };

  const removeBottomLink = (idx: number) => {
    const item = bottomLinks[idx];
    const isCoreLegal =
      item.targetPageSlug && REQUIRED_LEGAL_SLUGS.has(item.targetPageSlug.toLowerCase());
    onRequestConfirm({
      title: `Remove "${item.label}" legal link?`,
      description: isCoreLegal
        ? "Warning: Removing core regulatory/legal links (Privacy, Terms, Cookies) may affect compliance obligations on public pages."
        : `Remove "${item.label}" from the bottom legal bar.`,
      confirmLabel: "Remove legal link",
      tone: "danger",
      onConfirm: () => updateBottomList(bottomLinks.filter((_, i) => i !== idx)),
    });
  };

  const ds: FooterDisplaySettings = {
    ...DEFAULT_FOOTER_DISPLAY_SETTINGS,
    ...(payload.displaySettings || {}),
  };

  const updateDs = (patch: Partial<FooterDisplaySettings>) => {
    onChange({
      ...payload,
      displaySettings: { ...ds, ...patch },
    });
  };

  const disabledCoreLegalCount = bottomLinks.filter(
    (b) =>
      b.enabled === false &&
      b.targetPageSlug &&
      REQUIRED_LEGAL_SLUGS.has(b.targetPageSlug.toLowerCase())
  ).length;

  return (
    <div className="space-y-6">
      {(disabledCoreLegalCount > 0 || ds.showLegalLinks === false) && (
        <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50 text-amber-900 text-xs flex items-start gap-2.5">
          <span className="text-sm">⚠</span>
          <div>
            <div className="font-medium">Compliance notice</div>
            <p className="mt-0.5 text-amber-800">
              {ds.showLegalLinks === false
                ? "The Bottom Legal Links section is currently disabled in this draft."
                : "One or more core legal links (Privacy, Terms, or Cookies) are currently disabled in this draft."}{" "}
              Verify regulatory requirements before publishing.
            </p>
          </div>
        </div>
      )}

      {/* Bottom Bar Section Placement & Visibility */}
      <div className="p-6 bg-white border border-zinc-200 rounded-2xl shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-medium text-zinc-900 uppercase tracking-wider">
              Bottom Bar Sections: Placement, Order & Visibility
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Control where Copyright, Legal Links (Privacy · Terms · Cookies), and Licensing / CR
              appear (Left, Center, Right, or Inline) and toggle each section on or off with live
              preview below.
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() =>
                updateDs({
                  showCopyright: true,
                  showLegalLinks: true,
                  showLicensingInfo: true,
                  showLegalSeparatorDot: true,
                  copyrightPlacement: "left",
                  legalLinksPlacement: "inline_with_copyright",
                  licensingPlacement: "right",
                  bottomLinksOrder: "after_copyright",
                })
              }
              className="px-3 py-1.5 text-xs font-medium border border-zinc-200 rounded-xl text-zinc-700 hover:bg-zinc-50 shrink-0"
            >
              Reset Bottom Layout
            </button>
          )}
        </div>

        {/* Enable / Disable Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-zinc-200 bg-zinc-50/70 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={ds.showCopyright !== false}
              onChange={(e) => updateDs({ showCopyright: e.target.checked })}
              className="mt-0.5 rounded border-zinc-300 text-zinc-900"
            />
            <div>
              <div className="font-medium text-zinc-900">Show Copyright</div>
              <div className="text-[11px] text-zinc-500">Display copyright statement</div>
            </div>
          </label>

          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-zinc-200 bg-zinc-50/70 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={ds.showLegalLinks !== false}
              onChange={(e) => updateDs({ showLegalLinks: e.target.checked })}
              className="mt-0.5 rounded border-zinc-300 text-zinc-900"
            />
            <div>
              <div className="font-medium text-zinc-900">Show Legal Links</div>
              <div className="text-[11px] text-zinc-500">Privacy, Terms, Cookies row</div>
            </div>
          </label>

          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-zinc-200 bg-zinc-50/70 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={ds.showLicensingInfo !== false}
              onChange={(e) => updateDs({ showLicensingInfo: e.target.checked })}
              className="mt-0.5 rounded border-zinc-300 text-zinc-900"
            />
            <div>
              <div className="font-medium text-zinc-900">Show Licensing / CR</div>
              <div className="text-[11px] text-zinc-500">Display tourism & CR info</div>
            </div>
          </label>

          <label className="flex items-start gap-2.5 p-3 rounded-xl border border-zinc-200 bg-zinc-50/70 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={ds.showLegalSeparatorDot !== false}
              onChange={(e) => updateDs({ showLegalSeparatorDot: e.target.checked })}
              className="mt-0.5 rounded border-zinc-300 text-zinc-900"
            />
            <div>
              <div className="font-medium text-zinc-900">Show Dot Separator (·)</div>
              <div className="text-[11px] text-zinc-500">Divider dots between links</div>
            </div>
          </label>
        </div>

        {/* Placement Selectors */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs pt-2 border-t border-zinc-100">
          <div>
            <label className="block font-medium text-zinc-700 mb-1.5">
              Copyright Placement
            </label>
            <select
              disabled={!canEdit}
              value={ds.copyrightPlacement || "left"}
              onChange={(e) =>
                updateDs({
                  copyrightPlacement: e.target.value as FooterDisplaySettings["copyrightPlacement"],
                })
              }
              className="w-full px-3 py-2 border border-zinc-200 rounded-xl bg-white text-zinc-800"
            >
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-zinc-700 mb-1.5">
              Legal Links Placement
            </label>
            <select
              disabled={!canEdit}
              value={ds.legalLinksPlacement || "inline_with_copyright"}
              onChange={(e) =>
                updateDs({
                  legalLinksPlacement: e.target
                    .value as FooterDisplaySettings["legalLinksPlacement"],
                })
              }
              className="w-full px-3 py-2 border border-zinc-200 rounded-xl bg-white text-zinc-800"
            >
              <option value="inline_with_copyright">Inline with Copyright (Default)</option>
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-zinc-700 mb-1.5">
              Section Order (When Together)
            </label>
            <select
              disabled={!canEdit}
              value={ds.bottomLinksOrder || "after_copyright"}
              onChange={(e) =>
                updateDs({
                  bottomLinksOrder: e.target.value as FooterDisplaySettings["bottomLinksOrder"],
                })
              }
              className="w-full px-3 py-2 border border-zinc-200 rounded-xl bg-white text-zinc-800"
            >
              <option value="after_copyright">Copyright → Legal Links</option>
              <option value="before_copyright">Legal Links → Copyright</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-zinc-700 mb-1.5">
              Licensing & CR Placement
            </label>
            <select
              disabled={!canEdit}
              value={ds.licensingPlacement || "right"}
              onChange={(e) =>
                updateDs({
                  licensingPlacement: e.target.value as FooterDisplaySettings["licensingPlacement"],
                })
              }
              className="w-full px-3 py-2 border border-zinc-200 rounded-xl bg-white text-zinc-800"
            >
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </select>
          </div>
        </div>
      </div>

      {/* Business & Copyright Details */}
      <div className="p-6 bg-white border border-zinc-200 rounded-2xl shadow-xs space-y-5">
        <div>
          <h3 className="text-sm font-medium text-zinc-900 uppercase tracking-wider">
            Copyright, Licensing & Commercial Registration
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5">
            Configure bottom bar copyright text, Saudi Ministry of Tourism licensing details, and
            Commercial Registration info. Existing defaults remain unchanged unless edited.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-medium text-zinc-700 mb-1.5">Copyright Text</label>
            <input
              type="text"
              disabled={!canEdit}
              value={payload.copyrightNotice || ""}
              onChange={(e) => onChange({ ...payload, copyrightNotice: e.target.value })}
              placeholder="© 2026 Homyz Inc. All rights reserved."
              className="w-full px-3 py-2 border border-zinc-200 rounded-xl bg-white text-zinc-900"
            />
          </div>

          <div>
            <label className="block font-medium text-zinc-700 mb-1.5">Company Name</label>
            <input
              type="text"
              disabled={!canEdit}
              value={payload.companyName || ""}
              onChange={(e) => onChange({ ...payload, companyName: e.target.value })}
              placeholder="Homyz Inc."
              className="w-full px-3 py-2 border border-zinc-200 rounded-xl bg-white text-zinc-900"
            />
          </div>

          <div>
            <label className="block font-medium text-zinc-700 mb-1.5">Copyright Year</label>
            <div className="flex items-center gap-3">
              <input
                type="text"
                disabled={!canEdit || !!payload.autoCopyrightYear}
                value={payload.copyrightYear || ""}
                onChange={(e) => onChange({ ...payload, copyrightYear: e.target.value })}
                placeholder="2026"
                className="w-32 px-3 py-2 border border-zinc-200 rounded-xl bg-white text-zinc-900 disabled:bg-zinc-100"
              />
              <label className="inline-flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!canEdit}
                  checked={!!payload.autoCopyrightYear}
                  onChange={(e) => onChange({ ...payload, autoCopyrightYear: e.target.checked })}
                  className="rounded border-zinc-300 text-zinc-900"
                />
                Automatically update year every year
              </label>
            </div>
          </div>

          <div>
            <label className="block font-medium text-zinc-700 mb-1.5">
              Commercial Registration Number
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={payload.commercialRegistration || ""}
              onChange={(e) => onChange({ ...payload, commercialRegistration: e.target.value })}
              placeholder="e.g. CR: 1010892341"
              className="w-full px-3 py-2 border border-zinc-200 rounded-xl bg-white text-zinc-900"
            />
          </div>

          <div>
            <label className="block font-medium text-zinc-700 mb-1.5">
              Licensing Information (e.g. Saudi Ministry of Tourism)
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={payload.licensingInfo || ""}
              onChange={(e) => onChange({ ...payload, licensingInfo: e.target.value })}
              placeholder="e.g. Licensed under Saudi Ministry of Tourism"
              className="w-full px-3 py-2 border border-zinc-200 rounded-xl bg-white text-zinc-900"
            />
          </div>

          <div>
            <label className="block font-medium text-zinc-700 mb-1.5">
              Additional Business / Legal Notice
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={payload.legalNotice || ""}
              onChange={(e) => onChange({ ...payload, legalNotice: e.target.value })}
              placeholder="Optional secondary legal or regulatory statement"
              className="w-full px-3 py-2 border border-zinc-200 rounded-xl bg-white text-zinc-900"
            />
          </div>
        </div>
      </div>

      {/* Bottom Legal Links */}
      <div className="p-6 bg-white border border-zinc-200 rounded-2xl shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-medium text-zinc-900 uppercase tracking-wider">
              Bottom Legal Links
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Horizontal links alongside copyright (Privacy, Terms, Cookies, or Cookie Preferences
              action).
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={addBottomLink}
              className="px-3.5 py-1.5 text-xs font-medium bg-zinc-900 text-white rounded-xl hover:bg-zinc-800 transition"
            >
              + Add Legal Link
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {bottomLinks.map((bLink, idx) => {
            const linkType = (bLink.linkType || "INTERNAL") as FooterLinkType;
            const normalizedDest = normalizeFooterDestination(bLink.href, linkType);
            const isValid =
              Boolean(bLink.label.trim()) && isSafeFooterDestination(normalizedDest, linkType);

            return (
              <div
                key={bLink.id || `bot-${idx}`}
                className={`p-3 rounded-xl border text-xs space-y-2 ${
                  isValid ? "bg-zinc-50 border-zinc-200" : "bg-rose-50/40 border-rose-300"
                }`}
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-2 items-center">
                  <div className="lg:col-span-3">
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={bLink.label}
                      onChange={(e) => updateBottomLink(idx, { label: e.target.value })}
                      placeholder="Label (e.g. Privacy)"
                      className="w-full px-2.5 py-1.5 border border-zinc-200 rounded-lg bg-white font-medium text-zinc-900"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <select
                      disabled={!canEdit}
                      value={linkType}
                      onChange={(e) => {
                        const nextType = e.target.value as FooterLinkType;
                        const patch: Partial<FooterBottomLinkPayload> = { linkType: nextType };
                        if (nextType === "ACTION") {
                          patch.actionKey = "open_cookie_preferences";
                          patch.href = "#action-open_cookie_preferences";
                        }
                        updateBottomLink(idx, patch);
                      }}
                      className="w-full px-2 py-1.5 border border-zinc-200 rounded-lg bg-white text-zinc-700"
                    >
                      {LINK_TYPE_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="lg:col-span-4">
                    {(linkType === "INTERNAL" || linkType === "CMS_PAGE") && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        <SearchablePageSelector
                          linkType={linkType}
                          currentHref={bLink.href}
                          linkTargets={linkTargets}
                          disabled={!canEdit}
                          onSelect={(sel) =>
                            updateBottomLink(idx, {
                              href: sel.href,
                              targetPageSlug: sel.targetPageSlug,
                            })
                          }
                        />
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={bLink.href}
                          onChange={(e) => updateBottomLink(idx, { href: e.target.value })}
                          placeholder="/privacy"
                          className="w-full px-2.5 py-1.5 border border-zinc-200 rounded-lg bg-white font-mono text-zinc-800"
                        />
                      </div>
                    )}

                    {linkType === "ACTION" && (
                      <select
                        disabled={!canEdit}
                        value={bLink.actionKey || "open_cookie_preferences"}
                        onChange={(e) =>
                          updateBottomLink(idx, {
                            actionKey: e.target.value as FooterBottomLinkPayload["actionKey"],
                            href: `#action-${e.target.value}`,
                          })
                        }
                        className="w-full px-2.5 py-1.5 border border-zinc-200 rounded-lg bg-white text-zinc-700"
                      >
                        {ACTION_KEY_OPTIONS.map((a) => (
                          <option key={a.value} value={a.value}>
                            {a.label}
                          </option>
                        ))}
                      </select>
                    )}

                    {(linkType === "EXTERNAL" || linkType === "EMAIL" || linkType === "PHONE") && (
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={bLink.href}
                        onChange={(e) => updateBottomLink(idx, { href: e.target.value })}
                        placeholder="Destination"
                        className="w-full px-2.5 py-1.5 border border-zinc-200 rounded-lg bg-white font-mono text-zinc-800"
                      />
                    )}
                  </div>

                  <div className="lg:col-span-3 flex flex-wrap items-center justify-end gap-1.5">
                    <label className="inline-flex items-center gap-1 text-[11px] text-zinc-600">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={!!bLink.openInNewTab}
                        onChange={(e) => updateBottomLink(idx, { openInNewTab: e.target.checked })}
                        className="rounded border-zinc-300 text-zinc-900"
                      />
                      New Tab
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] text-zinc-600">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={bLink.enabled !== false}
                        onChange={(e) => updateBottomLink(idx, { enabled: e.target.checked })}
                        className="rounded border-zinc-300 text-zinc-900"
                      />
                      Active
                    </label>
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => updateBottomList(reorderList(bottomLinks, idx, idx - 1))}
                          className="p-1 border border-zinc-200 rounded bg-white text-zinc-600 disabled:opacity-30"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={idx === bottomLinks.length - 1}
                          onClick={() => updateBottomList(reorderList(bottomLinks, idx, idx + 1))}
                          className="p-1 border border-zinc-200 rounded bg-white text-zinc-600 disabled:opacity-30"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() => removeBottomLink(idx)}
                          className="p-1 text-rose-600 hover:bg-rose-100 rounded"
                        >
                          🗑
                        </button>
                      </>
                    )}
                  </div>
                </div>
                {!isValid && (
                  <p className="text-[11px] text-rose-600 font-medium">
                    Please provide a valid label and safe destination.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

