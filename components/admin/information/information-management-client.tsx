"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSession } from "next-auth/react";
import { CmsMediaPickerModal } from "@/components/admin/cms/cms-media-picker-modal";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { PERMISSIONS, hasPermission } from "@/lib/permissions/permissions";

type Tab = "content" | "categories" | "faqs" | "navigation" | "review";
type Entity = "document" | "category" | "faq" | "navigation";
type WorkflowAction =
  | "submit_review"
  | "request_changes"
  | "approve"
  | "reject"
  | "publish"
  | "archive"
  | "restore";

type InlineSpan = { text?: string; href?: string; bold?: boolean; italic?: boolean };
type ListItemNode = { content?: InlineSpan[]; children?: ContentBlock[] };
type AccordionItemNode = { label?: string; content?: ContentBlock[] };
type ContentBlock = {
  type: string;
  level?: number;
  ordered?: boolean;
  alt?: string;
  caption?: string;
  headers?: string[];
  rows?: string[][];
  content?: InlineSpan[];
  items?: ListItemNode[] | AccordionItemNode[];
  [key: string]: unknown;
};

type Category = {
  id: string;
  slug: string;
  title: string;
  parentId: string | null;
  parent?: { id: string; slug: string } | null;
  audience: string;
  status: string;
  displayOrder: number;
  featured: boolean;
  icon: string | null;
  translations: Array<{ locale: string; title: string; description?: string | null }>;
  _count: { documents: number; faqs: number; children: number };
};

type DocumentRow = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  kind: string;
  audience: string;
  status: string;
  approvalStatus: string;
  sourceDocumentNumber: string | null;
  sourceFilename: string | null;
  sourceDocumentVersion: string | null;
  hasArabic: boolean;
  reviewClassification?: string;
  reviewReason?: string;
  categories: Array<{ id: string; slug: string; title: string }>;
  counts: { sections: number; faqs: number; outgoingRelations: number };
};

type Faq = {
  id: string;
  question: string;
  categoryId: string | null;
  documentId: string | null;
  audience: string;
  status: string;
  displayOrder: number;
  translations: Array<{ locale: string; question: string; answer: ContentBlock[] }>;
  category?: { slug: string } | null;
  document?: { slug: string } | null;
};

type Navigation = {
  id: string;
  placement: string;
  categoryId: string | null;
  documentId: string | null;
  href: string | null;
  audience: string;
  status: string;
  displayOrder: number;
  label: string;
  targetTitle: string | null;
  translations: Array<{ locale: string; label: string }>;
};

type SectionDraft = {
  id?: string;
  key: string;
  kind: string;
  displayOrder: number;
  imageMediaAssetId: string | null;
  heading: string;
  content: ContentBlock[];
};

type DocumentFormState = {
  slug: string;
  kind: string;
  audience: string;
  displayOrder: number;
  featured: boolean;
  heroMediaAssetId: string | null;
  translation: {
    locale: "en" | "ar";
    title: string;
    excerpt: string;
    heroTitle: string;
    heroDescription: string;
    metaTitle: string;
    metaDescription: string;
  };
  sections: SectionDraft[];
  categoryIds: string[];
  relatedDocumentIds: string[];
};

type Detail = {
  id: string;
  slug: string;
  kind: string;
  audience: string;
  status: string;
  approvalStatus: string;
  displayOrder: number;
  featured: boolean;
  heroMediaAssetId: string | null;
  sourceDocumentNumber: string | null;
  sourceFilename: string | null;
  sourceStoragePath: string | null;
  sourceDocumentVersion: string | null;
  sourceProtected: boolean;
  reviewClassification?: string;
  reviewReason?: string;
  translations: Array<{
    locale: string;
    title: string;
    excerpt?: string | null;
    heroTitle?: string | null;
    heroDescription?: string | null;
    metaTitle?: string | null;
    metaDescription?: string | null;
  }>;
  sections: Array<{
    id: string;
    key: string;
    kind: string;
    displayOrder: number;
    imageMediaAssetId: string | null;
    translations: Array<{
      locale: string;
      heading?: string | null;
      content?: ContentBlock[] | null;
    }>;
  }>;
  categories: Array<{ categoryId: string; displayOrder: number; category: Category }>;
  outgoingRelations: Array<{
    targetDocumentId: string;
    displayOrder: number;
    targetDocument: {
      id: string;
      slug: string;
      translations: Array<{ locale: string; title: string }>;
    };
  }>;
  faqs: Faq[];
};

type Summary = {
  documents: number;
  sourceDocuments: number;
  originalDocuments: number;
  categories: number;
  faqs: number;
  navigation: number;
  missingArabic: number;
  pendingApproval: number;
  statuses: {
    documents: Record<string, number>;
    categories: Record<string, number>;
    faqs: Record<string, number>;
  };
};

type ReviewAuditData = {
  summary: Summary & {
    unsupportedCount: number;
    brokenLinksCount: number;
    incompleteCount: number;
    provenanceIssuesCount: number;
  };
  pending: Array<{
    id: string;
    slug: string;
    kind: string;
    status: string;
    approvalStatus: string;
    title: string;
    sourceDocumentNumber: string | null;
    reviewClassification: string;
    reviewReason: string;
  }>;
  unsupportedSources: Array<{
    id: string;
    slug: string;
    title: string;
    sourceDocumentNumber: string;
    reason: string;
    status: string;
  }>;
  missingArabic: Array<{
    id: string;
    slug: string;
    title: string;
    sourceDocumentNumber: string | null;
  }>;
  translationGaps: {
    documents: number;
    categories: number;
    sections: number;
    faqs: number;
    navigation: number;
  };
  incompleteContent: Array<{
    id: string;
    slug: string;
    title: string;
    issues: string[];
  }>;
  brokenLinks: Array<{
    sourceType: "document" | "faq";
    id: string;
    slug: string;
    title: string;
    href: string;
    reason: string;
  }>;
  invalidNavigation: Array<{
    id: string;
    href: string | null;
    label: string;
    reason: string;
  }>;
  provenanceIssues: Array<{
    id: string;
    slug: string;
    title: string;
    sourceDocumentNumber: string;
    issue: string;
  }>;
};

type CategoryFormData = {
  slug: string;
  parentId: string | null;
  audience: string;
  displayOrder: number;
  featured: boolean;
  icon: string;
  translation: { locale: "en" | "ar"; title: string; description: string };
};

type FaqFormData = {
  categoryId: string | null;
  documentId: string | null;
  audience: string;
  displayOrder: number;
  translation: { locale: "en" | "ar"; question: string; answer: ContentBlock[] };
};

type NavigationFormData = {
  placement: string;
  categoryId: string | null;
  documentId: string | null;
  href: string;
  audience: string;
  displayOrder: number;
  translation: { locale: "en" | "ar"; label: string };
};

const LANDING_PREVIEW_SLUGS = new Set([
  "help",
  "become-a-host",
  "hosting-resources",
  "cancellation-and-refunds",
  "payments-and-fees",
  "trust-and-safety",
  "contact-support",
  "about",
  "how-it-works",
  "stayelite",
  "referrals",
]);

const PLACEMENT_OPTIONS = [
  "HELP_CENTER",
  "HOSTING_RESOURCES",
  "POLICY_CENTER",
  "SUPPORT",
  "FOOTER",
  "GUEST_NAVIGATION",
  "HOST_NAVIGATION",
] as const;

const statusTone: Record<string, string> = {
  DRAFT: "bg-zinc-100 text-zinc-700",
  IN_REVIEW: "bg-amber-100 text-amber-800",
  PUBLISHED: "bg-emerald-100 text-emerald-800",
  ARCHIVED: "bg-rose-100 text-rose-800",
  APPROVED: "bg-emerald-100 text-emerald-800",
  PENDING: "bg-amber-100 text-amber-800",
  REJECTED: "bg-rose-100 text-rose-800",
  UNSUPPORTED: "bg-rose-100 text-rose-800",
  LEGAL_POLICY_REVIEW: "bg-amber-100 text-amber-900",
  BUSINESS_REVIEW: "bg-amber-100 text-amber-800",
  STANDARD_REVIEW: "bg-zinc-100 text-zinc-700",
};

const inputClass =
  "w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 outline-none transition focus:border-zinc-400 focus:ring-2 focus:ring-zinc-100";
const labelClass = "mb-1 block text-xs font-medium text-zinc-700";

function Label({ value }: { value: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium tracking-wide ${
        statusTone[value] ?? "bg-zinc-100 text-zinc-700"
      }`}
    >
      {value.replaceAll("_", " ")}
    </span>
  );
}

function unwrap<T>(payload: { data?: T } | T): T {
  return (payload as { data?: T }).data ?? (payload as T);
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(json?.error?.message || json?.error || "The request could not be completed");
  }
  return unwrap<T>(json);
}

function exactTranslation<T extends { locale: string }>(entries: T[], locale: string): T | undefined {
  return entries.find((entry) => entry.locale.toLowerCase() === locale.toLowerCase());
}

function resolvePreviewPath(document: {
  slug: string;
  kind: string;
  audience: string;
  categorySlug?: string | null;
}) {
  if (document.kind === "LANDING") {
    return LANDING_PREVIEW_SLUGS.has(document.slug)
      ? `/admin/information-preview/${document.slug}`
      : "/admin/information-preview/help";
  }
  if (document.kind === "POLICY") {
    return `/admin/information-preview/policies/${document.slug}`;
  }
  if (!document.categorySlug) return "/admin/information-preview/help";
  return document.audience === "HOST"
    ? `/admin/information-preview/hosting-resources/${document.categorySlug}/${document.slug}`
    : `/admin/information-preview/help/${document.categorySlug}/${document.slug}`;
}

function previewHref(document: Detail) {
  return resolvePreviewPath({
    slug: document.slug,
    kind: document.kind,
    audience: document.audience,
    categorySlug: document.categories[0]?.category.slug ?? null,
  });
}

function rowPreviewHref(row: DocumentRow) {
  return resolvePreviewPath({
    slug: row.slug,
    kind: row.kind,
    audience: row.audience,
    categorySlug: row.categories[0]?.slug ?? null,
  });
}

function blockText(block: ContentBlock): string {
  if (block.type === "table") {
    return [
      Array.isArray(block.headers) ? block.headers.join("\t") : "",
      ...(Array.isArray(block.rows)
        ? block.rows.map((row) => (Array.isArray(row) ? row.join("\t") : ""))
        : []),
    ].join("\n");
  }
  if (block.type === "list") {
    const items = Array.isArray(block.items) ? (block.items as ListItemNode[]) : [];
    return items
      .map((item) =>
        Array.isArray(item?.content) ? item.content.map((part) => part?.text ?? "").join("") : ""
      )
      .join("\n");
  }
  if (block.type === "accordion") {
    const items = Array.isArray(block.items) ? (block.items as AccordionItemNode[]) : [];
    return items
      .map(
        (item) =>
          `${item?.label ?? ""}\n${
            Array.isArray(item?.content) ? item.content.map((entry) => blockText(entry)).join("\n") : ""
          }`
      )
      .join("\n\n");
  }
  return Array.isArray(block.content)
    ? block.content.map((part) => part?.text ?? "").join("")
    : "";
}

function blockFirstHref(block: ContentBlock): string {
  if (!Array.isArray(block.content)) return "";
  const linked = block.content.find(
    (part) => typeof part?.href === "string" && part.href.trim().length > 0
  );
  return linked?.href ?? "";
}

function replaceBlockText(block: ContentBlock, value: string, href?: string): ContentBlock {
  if (block.type === "table") {
    const rows = value.split("\n").map((row) => row.split("\t").map((cell) => cell.trim()));
    return { type: "table", headers: rows[0] ?? [], rows: rows.slice(1) };
  }
  if (block.type === "list") {
    return {
      ...block,
      items: value
        .split("\n")
        .filter(Boolean)
        .map((text) => ({ content: [{ text }] })),
    };
  }
  const cleanHref = href !== undefined ? href.trim() : blockFirstHref(block);
  return {
    ...block,
    content: [{ text: value, ...(cleanHref ? { href: cleanHref } : {}) }],
  };
}

function updateBlockHref(block: ContentBlock, href: string): ContentBlock {
  if (!Array.isArray(block.content)) return block;
  const text = block.content.map((part) => part?.text ?? "").join("");
  const cleanHref = href.trim();
  return {
    ...block,
    content: [{ text, ...(cleanHref ? { href: cleanHref } : {}) }],
  };
}

function moveArrayItem<T>(items: T[], from: number, to: number): T[] {
  if (to < 0 || to >= items.length || from === to) return items;
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

function ContentBlocksEditor({
  blocks,
  onChange,
}: {
  blocks: ContentBlock[];
  onChange: (blocks: ContentBlock[]) => void;
}) {
  const update = (index: number, block: ContentBlock) =>
    onChange(blocks.map((entry, entryIndex) => (entryIndex === index ? block : entry)));

  return (
    <div className="space-y-3">
      {blocks.map((block, index) => (
        <div key={`${block.type}-${index}`} className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-medium capitalize text-zinc-700">{block.type}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={index === 0}
                onClick={() => onChange(moveArrayItem(blocks, index, index - 1))}
                className="text-xs font-medium text-zinc-600 hover:underline disabled:opacity-40"
              >
                Move up
              </button>
              <button
                type="button"
                disabled={index === blocks.length - 1}
                onClick={() => onChange(moveArrayItem(blocks, index, index + 1))}
                className="text-xs font-medium text-zinc-600 hover:underline disabled:opacity-40"
              >
                Move down
              </button>
              <button
                type="button"
                onClick={() => onChange(blocks.filter((_, itemIndex) => itemIndex !== index))}
                className="text-xs font-medium text-rose-700 hover:underline"
              >
                Remove
              </button>
            </div>
          </div>
          {block.type === "image" ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                className={inputClass}
                value={String(block.alt ?? "")}
                placeholder="Accessible image description"
                onChange={(event) => update(index, { ...block, alt: event.target.value })}
              />
              <input
                className={inputClass}
                value={String(block.caption ?? "")}
                placeholder="Caption"
                onChange={(event) => update(index, { ...block, caption: event.target.value })}
              />
            </div>
          ) : (
            <div className="space-y-2">
              <textarea
                className={`${inputClass} min-h-24`}
                value={blockText(block)}
                onChange={(event) => update(index, replaceBlockText(block, event.target.value))}
                aria-label={`${block.type} content`}
              />
              {(block.type === "paragraph" || block.type === "heading") && (
                <input
                  className={inputClass}
                  value={blockFirstHref(block)}
                  placeholder="Optional safe link (/help/... or https://...)"
                  onChange={(event) => update(index, updateBlockHref(block, event.target.value))}
                />
              )}
            </div>
          )}
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-50"
          onClick={() => onChange([...blocks, { type: "paragraph", content: [{ text: "" }] }])}
        >
          + Paragraph
        </button>
        <button
          type="button"
          className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-50"
          onClick={() => onChange([...blocks, { type: "heading", level: 2, content: [{ text: "" }] }])}
        >
          + Heading
        </button>
        <button
          type="button"
          className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-50"
          onClick={() =>
            onChange([...blocks, { type: "list", ordered: false, items: [{ content: [{ text: "" }] }] }])
          }
        >
          + List
        </button>
        <button
          type="button"
          className="rounded-lg border border-zinc-300 px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-50"
          onClick={() => onChange([...blocks, { type: "table", headers: [""], rows: [[""]] }])}
        >
          + Table
        </button>
      </div>
    </div>
  );
}

function ConfirmDialog({
  title,
  description,
  action,
  busy,
  onClose,
}: {
  title: string;
  description: string;
  action: () => Promise<void>;
  busy: boolean;
  onClose: () => void;
}) {
  return (
    <ModalOverlay className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
        <h2 className="text-lg font-medium text-zinc-950">{title}</h2>
        <p className="mt-2 text-sm leading-6 text-zinc-600">{description}</p>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded-xl border border-zinc-300 px-4 py-2 text-sm font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void action()}
            disabled={busy}
            className="rounded-xl bg-zinc-950 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            {busy ? "Working…" : "Confirm"}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
}

function buildDocumentFormState(source: Detail | null, locale: "en" | "ar"): DocumentFormState {
  if (!source) {
    return {
      slug: "",
      kind: "ARTICLE",
      audience: "PUBLIC",
      displayOrder: 0,
      featured: false,
      heroMediaAssetId: null,
      translation: {
        locale,
        title: "",
        excerpt: "",
        heroTitle: "",
        heroDescription: "",
        metaTitle: "",
        metaDescription: "",
      },
      sections: [
        {
          key: "content",
          kind: "RICH_TEXT",
          displayOrder: 0,
          imageMediaAssetId: null,
          heading: "",
          content: [{ type: "paragraph", content: [{ text: "" }] }],
        },
      ],
      categoryIds: [],
      relatedDocumentIds: [],
    };
  }
  const current = exactTranslation(source.translations, locale);
  return {
    slug: source.slug,
    kind: source.kind,
    audience: source.audience,
    displayOrder: source.displayOrder,
    featured: source.featured,
    heroMediaAssetId: source.heroMediaAssetId,
    translation: {
      locale,
      title: current?.title ?? "",
      excerpt: current?.excerpt ?? "",
      heroTitle: current?.heroTitle ?? "",
      heroDescription: current?.heroDescription ?? "",
      metaTitle: current?.metaTitle ?? "",
      metaDescription: current?.metaDescription ?? "",
    },
    sections: source.sections.map((section) => {
      const currentSection = exactTranslation(section.translations, locale);
      return {
        id: section.id,
        key: section.key,
        kind: section.kind,
        displayOrder: section.displayOrder,
        imageMediaAssetId: section.imageMediaAssetId,
        heading: currentSection?.heading ?? "",
        content: currentSection?.content ?? [],
      };
    }),
    categoryIds: source.categories.map((entry) => entry.categoryId),
    relatedDocumentIds: source.outgoingRelations.map((entry) => entry.targetDocumentId),
  };
}

function DocumentEditor({
  detail,
  categories,
  documents,
  canEdit,
  canCreate,
  canPublish,
  canArchive,
  canPreview,
  onTransition,
  onClose,
  onSaved,
}: {
  detail: Detail | null;
  categories: Category[];
  documents: DocumentRow[];
  canEdit: boolean;
  canCreate: boolean;
  canPublish: boolean;
  canArchive: boolean;
  canPreview: boolean;
  onTransition: (
    entity: Entity,
    item: { id: string; status: string; approvalStatus?: string },
    action: WorkflowAction,
    onDone?: () => Promise<void>
  ) => void;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [locale, setLocale] = useState<"en" | "ar">("en");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [device, setDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [form, setForm] = useState<DocumentFormState>(() =>
    buildDocumentFormState(detail, "en")
  );

  const switchLocale = (nextLocale: "en" | "ar") => {
    setLocale(nextLocale);
    setError(null);
    setSuccess(null);
    if (detail) {
      setForm(buildDocumentFormState(detail, nextLocale));
    } else {
      setForm((current) => ({
        ...current,
        translation: { ...current.translation, locale: nextLocale },
      }));
    }
  };

  const patch = (data: Partial<DocumentFormState>) =>
    setForm((current) => ({ ...current, ...data }));

  const setTranslation = (data: Partial<DocumentFormState["translation"]>) =>
    setForm((current) => ({ ...current, translation: { ...current.translation, ...data } }));

  const moveSection = (from: number, to: number) => {
    patch({
      sections: moveArrayItem(form.sections, from, to).map((section, idx) => ({
        ...section,
        displayOrder: idx,
      })),
    });
  };

  const save = async () => {
    setError(null);
    setSuccess(null);
    if (!form.slug.trim() || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug.trim())) {
      setError("Enter a valid URL slug using lowercase words separated by hyphens (for example, booking-help).");
      return;
    }
    if (!form.translation.title.trim()) {
      setError(
        locale === "ar"
          ? "Enter an Arabic title before saving the Arabic translation."
          : "Enter a page title before saving."
      );
      return;
    }
    if (form.kind === "ARTICLE" && form.categoryIds.length === 0) {
      setError("Assign at least one Help Center or Hosting Resources category for this article.");
      return;
    }
    setSaving(true);
    try {
      const endpoint = detail ? `/api/v1/admin/information/${detail.id}` : "/api/v1/admin/information";
      const method = detail ? "PUT" : "POST";
      await request(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "document", data: form }),
      });
      await onSaved();
      if (detail) {
        setSuccess(`Saved ${locale === "ar" ? "Arabic" : "English"} draft to the database.`);
      } else {
        onClose();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the document");
    } finally {
      setSaving(false);
    }
  };

  const frameUrl = detail ? `${previewHref(detail)}?locale=${locale}` : "";
  const isUnsupported = detail?.reviewClassification === "UNSUPPORTED";

  return (
    <ModalOverlay className="fixed inset-0 z-[100] overflow-y-auto bg-black/40 p-3 sm:p-6">
      <div className="mx-auto my-4 max-w-7xl rounded-2xl bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-white px-5 py-4">
          <div>
            <h2 className="text-lg font-medium text-zinc-950">
              {detail ? "Edit information document" : "Create information document"}
            </h2>
            <p className="text-xs text-zinc-500">
              Changes stay in the database as a draft until separately approved and published.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-300 px-3 py-2 text-sm font-medium"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving || !(detail ? canEdit : canCreate)}
              className="rounded-xl bg-zinc-950 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {saving ? "Saving…" : `Save ${locale === "ar" ? "Arabic " : ""}draft`}
            </button>
          </div>
        </div>

        <div className="grid gap-7 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(360px,0.85fr)]">
          <div className="space-y-6">
            <div className="rounded-2xl border border-zinc-200 p-4">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-medium text-zinc-900">Basics & translation</h3>
                <div className="flex rounded-lg bg-zinc-100 p-1">
                  <button
                    type="button"
                    onClick={() => switchLocale("en")}
                    className={`rounded-md px-3 py-1 text-xs font-medium ${
                      locale === "en" ? "bg-white text-zinc-950 shadow-sm" : "text-zinc-500"
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => switchLocale("ar")}
                    className={`rounded-md px-3 py-1 text-xs font-medium ${
                      locale === "ar" ? "bg-white text-zinc-950 shadow-sm" : "text-zinc-500"
                    }`}
                  >
                    العربية (RTL)
                  </button>
                </div>
              </div>

              {detail?.sourceProtected && (
                <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
                  Authoritative source provenance is locked: source file, SHA-256 checksum, version and stored original cannot be overwritten here.
                </div>
              )}

              {isUnsupported && (
                <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs leading-5 text-rose-900">
                  Unsupported source scope: {detail?.reviewReason ?? "This source document covers a feature Homyz does not support and cannot be approved or published."}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>URL slug</label>
                  <input
                    className={inputClass}
                    value={form.slug}
                    placeholder="for-example-booking-help"
                    onChange={(event) =>
                      patch({ slug: event.target.value.toLowerCase().replace(/\s+/g, "-") })
                    }
                  />
                </div>
                <div>
                  <label className={labelClass}>Audience</label>
                  <select
                    className={inputClass}
                    value={form.audience}
                    onChange={(event) => patch({ audience: event.target.value })}
                  >
                    <option value="PUBLIC">Public</option>
                    <option value="GUEST">Guest</option>
                    <option value="HOST">Host</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Content type</label>
                  <select
                    className={inputClass}
                    value={form.kind}
                    onChange={(event) => patch({ kind: event.target.value })}
                  >
                    <option value="ARTICLE">Article</option>
                    <option value="LANDING">Landing page</option>
                    <option value="POLICY">Policy</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Display order</label>
                  <input
                    className={inputClass}
                    type="number"
                    value={form.displayOrder}
                    onChange={(event) => patch({ displayOrder: Number(event.target.value) })}
                  />
                </div>
              </div>

              <label className="mt-3 flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={form.featured}
                  onChange={(event) => patch({ featured: event.target.checked })}
                />
                Feature this content
              </label>

              <div className="mt-4" dir={locale === "ar" ? "rtl" : "ltr"}>
                <label className={labelClass}>
                  Title ({locale === "ar" ? "Arabic" : "English"})
                </label>
                <input
                  className={inputClass}
                  value={form.translation.title}
                  onChange={(event) => setTranslation({ title: event.target.value })}
                />
                <label className={`${labelClass} mt-3`}>Summary excerpt</label>
                <textarea
                  className={`${inputClass} min-h-20`}
                  value={form.translation.excerpt}
                  onChange={(event) => setTranslation({ excerpt: event.target.value })}
                />
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>Hero title (optional)</label>
                    <input
                      className={inputClass}
                      value={form.translation.heroTitle}
                      onChange={(event) => setTranslation({ heroTitle: event.target.value })}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>SEO meta title (optional)</label>
                    <input
                      className={inputClass}
                      value={form.translation.metaTitle}
                      onChange={(event) => setTranslation({ metaTitle: event.target.value })}
                    />
                  </div>
                </div>
                <label className={`${labelClass} mt-3`}>Hero description (optional)</label>
                <textarea
                  className={`${inputClass} min-h-20`}
                  value={form.translation.heroDescription}
                  onChange={(event) => setTranslation({ heroDescription: event.target.value })}
                />
                <label className={`${labelClass} mt-3`}>SEO meta description (optional)</label>
                <textarea
                  className={`${inputClass} min-h-16`}
                  value={form.translation.metaDescription}
                  onChange={(event) => setTranslation({ metaDescription: event.target.value })}
                />
              </div>

              <div className="mt-4">
                <label className={labelClass}>Hero image</label>
                <div className="flex gap-2">
                  <input
                    readOnly
                    className={`${inputClass} bg-zinc-50`}
                    value={form.heroMediaAssetId ?? "No media selected"}
                  />
                  <button
                    type="button"
                    onClick={() => setMediaOpen(true)}
                    className="shrink-0 rounded-xl border border-zinc-300 px-3 text-sm font-medium"
                  >
                    Choose image
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-zinc-200 p-4">
              <h3 className="font-medium text-zinc-900">Categories & related resources</h3>
              <p className="mt-1 text-xs text-zinc-500">
                Assignments determine where articles appear in Help Center and Hosting Resources. Only approved, published related items appear publicly.
              </p>
              <div className="mt-3 grid max-h-48 gap-2 overflow-y-auto rounded-xl bg-zinc-50 p-3 sm:grid-cols-2">
                {categories.map((category) => (
                  <label key={category.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={form.categoryIds.includes(category.id)}
                      onChange={(event) =>
                        patch({
                          categoryIds: event.target.checked
                            ? [...form.categoryIds, category.id]
                            : form.categoryIds.filter((id) => id !== category.id),
                        })
                      }
                    />
                    <span className="truncate">
                      {category.parentId ? "↳ " : ""}
                      {category.title}
                    </span>
                  </label>
                ))}
              </div>
              <label className={`${labelClass} mt-4`}>Related resources (Ctrl/Cmd + Click for multiple)</label>
              <select
                multiple
                className={`${inputClass} min-h-28`}
                value={form.relatedDocumentIds}
                onChange={(event) =>
                  patch({
                    relatedDocumentIds: Array.from(event.currentTarget.selectedOptions).map(
                      (option) => option.value
                    ),
                  })
                }
              >
                {documents
                  .filter((item) => item.id !== detail?.id)
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title} — /{item.slug}
                    </option>
                  ))}
              </select>
            </div>

            <div className="rounded-2xl border border-zinc-200 p-4">
              <h3 className="font-medium text-zinc-900">Structured content sections</h3>
              <p className="mt-1 text-xs text-zinc-500">
                Reorder sections or edit paragraphs, headings, lists, tables, and safe internal links without modifying source files.
              </p>
              <div className="mt-4 space-y-5" dir={locale === "ar" ? "rtl" : "ltr"}>
                {form.sections.map((section, sectionIndex) => (
                  <div
                    key={section.id ?? `${section.key}-${sectionIndex}`}
                    className="rounded-xl border border-zinc-200 p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium text-zinc-500">
                        Section {sectionIndex + 1}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={sectionIndex === 0}
                          onClick={() => moveSection(sectionIndex, sectionIndex - 1)}
                          className="text-xs font-medium text-zinc-600 hover:underline disabled:opacity-40"
                        >
                          Move up
                        </button>
                        <button
                          type="button"
                          disabled={sectionIndex === form.sections.length - 1}
                          onClick={() => moveSection(sectionIndex, sectionIndex + 1)}
                          className="text-xs font-medium text-zinc-600 hover:underline disabled:opacity-40"
                        >
                          Move down
                        </button>
                        <button
                          type="button"
                          className="text-xs font-medium text-rose-700 hover:underline"
                          onClick={() =>
                            patch({
                              sections: form.sections.filter((_, index) => index !== sectionIndex),
                            })
                          }
                        >
                          Remove section
                        </button>
                      </div>
                    </div>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <input
                        className={inputClass}
                        value={section.key}
                        aria-label="Section identifier"
                        onChange={(event) =>
                          patch({
                            sections: form.sections.map((entry, index) =>
                              index === sectionIndex
                                ? { ...entry, key: event.target.value }
                                : entry
                            ),
                          })
                        }
                      />
                      <input
                        className={inputClass}
                        type="number"
                        value={section.displayOrder}
                        aria-label="Section order"
                        onChange={(event) =>
                          patch({
                            sections: form.sections.map((entry, index) =>
                              index === sectionIndex
                                ? { ...entry, displayOrder: Number(event.target.value) }
                                : entry
                            ),
                          })
                        }
                      />
                    </div>
                    <input
                      className={`${inputClass} mt-2`}
                      value={section.heading}
                      placeholder="Section heading (optional)"
                      onChange={(event) =>
                        patch({
                          sections: form.sections.map((entry, index) =>
                            index === sectionIndex
                              ? { ...entry, heading: event.target.value }
                              : entry
                          ),
                        })
                      }
                    />
                    <div className="mt-3">
                      <ContentBlocksEditor
                        blocks={section.content}
                        onChange={(content) =>
                          patch({
                            sections: form.sections.map((entry, index) =>
                              index === sectionIndex ? { ...entry, content } : entry
                            ),
                          })
                        }
                      />
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() =>
                  patch({
                    sections: [
                      ...form.sections,
                      {
                        key: `section-${form.sections.length + 1}`,
                        kind: "RICH_TEXT",
                        displayOrder: form.sections.length,
                        imageMediaAssetId: null,
                        heading: "",
                        content: [{ type: "paragraph", content: [{ text: "" }] }],
                      },
                    ],
                  })
                }
                className="mt-4 rounded-xl border border-zinc-300 px-3 py-2 text-sm font-medium"
              >
                + Add section
              </button>
            </div>

            {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
            {success && (
              <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{success}</p>
            )}
          </div>

          <aside className="space-y-4">
            <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
              <h3 className="font-medium text-zinc-900">Approval, publication & preview</h3>
              {detail ? (
                <>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Label value={detail.status} />
                    <Label value={detail.approvalStatus} />
                    {detail.reviewClassification && (
                      <Label value={detail.reviewClassification} />
                    )}
                  </div>
                  {detail.reviewReason && (
                    <p className="mt-2 text-xs leading-5 text-zinc-600">{detail.reviewReason}</p>
                  )}
                  <div className="mt-3 border-t border-zinc-200 pt-3">
                    <WorkflowButtons
                      entity="document"
                      item={detail}
                      canPublish={canPublish && !isUnsupported}
                      canArchive={canArchive}
                      onTransition={(entity, item, action) =>
                        onTransition(entity, item, action, async () => {
                          await onSaved();
                        })
                      }
                    />
                  </div>
                  {canPreview && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3">
                      <select
                        className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs"
                        value={device}
                        onChange={(event) => setDevice(event.target.value as typeof device)}
                      >
                        <option value="desktop">Desktop</option>
                        <option value="tablet">Tablet (768px)</option>
                        <option value="mobile">Mobile (390px)</option>
                      </select>
                      <span className="text-xs text-zinc-500">
                        Previewing {locale === "ar" ? "Arabic RTL" : "English LTR"}
                      </span>
                      <a
                        className="rounded-lg bg-zinc-950 px-2.5 py-1.5 text-xs font-medium text-white"
                        href={frameUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open preview
                      </a>
                    </div>
                  )}
                  <div className="mt-3 overflow-hidden rounded-xl border border-zinc-300 bg-white">
                    <div
                      className={`mx-auto origin-top ${
                        device === "desktop"
                          ? "w-full"
                          : device === "tablet"
                          ? "w-[768px] max-w-full"
                          : "w-[390px] max-w-full"
                      }`}
                    >
                      <iframe
                        key={frameUrl}
                        title="Protected document preview"
                        src={frameUrl}
                        className="h-[550px] w-full bg-white"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <p className="mt-2 text-sm text-zinc-600">
                  Save the draft first to enable workflow controls and protected desktop, tablet, mobile, and Arabic RTL previews.
                </p>
              )}
            </div>

            {detail?.sourceProtected && (
              <div className="rounded-2xl border border-zinc-200 p-4 text-xs leading-5 text-zinc-600">
                <h3 className="font-medium text-zinc-900">Source provenance</h3>
                <dl className="mt-2 space-y-1">
                  <div>
                    <dt className="inline font-medium">Document: </dt>
                    <dd className="inline">{detail.sourceDocumentNumber ?? "—"}</dd>
                  </div>
                  <div>
                    <dt className="inline font-medium">Version: </dt>
                    <dd className="inline">{detail.sourceDocumentVersion ?? "Not supplied"}</dd>
                  </div>
                  <div>
                    <dt className="inline font-medium">File: </dt>
                    <dd className="inline break-all">{detail.sourceFilename ?? "—"}</dd>
                  </div>
                </dl>
              </div>
            )}
          </aside>
        </div>
      </div>

      <CmsMediaPickerModal
        isOpen={mediaOpen}
        onClose={() => setMediaOpen(false)}
        currentUrl={undefined}
        title="Select information hero image"
        onSelect={(asset) => patch({ heroMediaAssetId: asset.id })}
      />
    </ModalOverlay>
  );
}

function buildCategoryForm(existing: Category | null, locale: "en" | "ar"): CategoryFormData {
  const tr = existing ? exactTranslation(existing.translations, locale) : undefined;
  return {
    slug: existing?.slug ?? "",
    parentId: existing?.parentId ?? null,
    audience: existing?.audience ?? "PUBLIC",
    displayOrder: existing?.displayOrder ?? 0,
    featured: existing?.featured ?? false,
    icon: existing?.icon ?? "",
    translation: {
      locale,
      title: tr?.title ?? "",
      description: tr?.description ?? "",
    },
  };
}

function buildFaqForm(existing: Faq | null, locale: "en" | "ar"): FaqFormData {
  const tr = existing ? exactTranslation(existing.translations, locale) : undefined;
  return {
    categoryId: existing?.categoryId ?? null,
    documentId: existing?.documentId ?? null,
    audience: existing?.audience ?? "PUBLIC",
    displayOrder: existing?.displayOrder ?? 0,
    translation: {
      locale,
      question: tr?.question ?? "",
      answer: tr?.answer ?? [{ type: "paragraph", content: [{ text: "" }] }],
    },
  };
}

function buildNavForm(existing: Navigation | null, locale: "en" | "ar"): NavigationFormData {
  const tr = existing ? exactTranslation(existing.translations, locale) : undefined;
  return {
    placement: existing?.placement ?? "HELP_CENTER",
    categoryId: existing?.categoryId ?? null,
    documentId: existing?.documentId ?? null,
    href: existing?.href ?? "",
    audience: existing?.audience ?? "PUBLIC",
    displayOrder: existing?.displayOrder ?? 0,
    translation: {
      locale,
      label: tr?.label ?? "",
    },
  };
}

type EntityModalProps =
  | {
      entity: "category";
      item: Category | null;
      categories: Category[];
      documents: DocumentRow[];
      onClose: () => void;
      onSaved: () => Promise<void>;
    }
  | {
      entity: "faq";
      item: Faq | null;
      categories: Category[];
      documents: DocumentRow[];
      onClose: () => void;
      onSaved: () => Promise<void>;
    }
  | {
      entity: "navigation";
      item: Navigation | null;
      categories: Category[];
      documents: DocumentRow[];
      onClose: () => void;
      onSaved: () => Promise<void>;
    };

function EntityModal(props: EntityModalProps) {
  const { entity, categories, documents, onClose, onSaved } = props;
  const [locale, setLocale] = useState<"en" | "ar">("en");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [catData, setCatData] = useState<CategoryFormData>(() =>
    entity === "category" ? buildCategoryForm(props.item, "en") : buildCategoryForm(null, "en")
  );
  const [faqData, setFaqData] = useState<FaqFormData>(() =>
    entity === "faq" ? buildFaqForm(props.item, "en") : buildFaqForm(null, "en")
  );
  const [navData, setNavData] = useState<NavigationFormData>(() =>
    entity === "navigation" ? buildNavForm(props.item, "en") : buildNavForm(null, "en")
  );

  const switchLocale = (nextLocale: "en" | "ar") => {
    setLocale(nextLocale);
    setError(null);
    if (entity === "category") {
      if (props.item) {
        const nextTr = exactTranslation(props.item.translations, nextLocale);
        setCatData((c) => ({
          ...c,
          translation: {
            locale: nextLocale,
            title: nextTr?.title ?? "",
            description: nextTr?.description ?? "",
          },
        }));
      } else {
        setCatData((c) => ({ ...c, translation: { ...c.translation, locale: nextLocale } }));
      }
    } else if (entity === "faq") {
      if (props.item) {
        const nextTr = exactTranslation(props.item.translations, nextLocale);
        setFaqData((c) => ({
          ...c,
          translation: {
            locale: nextLocale,
            question: nextTr?.question ?? "",
            answer: nextTr?.answer ?? [{ type: "paragraph", content: [{ text: "" }] }],
          },
        }));
      } else {
        setFaqData((c) => ({ ...c, translation: { ...c.translation, locale: nextLocale } }));
      }
    } else {
      if (props.item) {
        const nextTr = exactTranslation(props.item.translations, nextLocale);
        setNavData((c) => ({
          ...c,
          translation: { locale: nextLocale, label: nextTr?.label ?? "" },
        }));
      } else {
        setNavData((c) => ({ ...c, translation: { ...c.translation, locale: nextLocale } }));
      }
    }
  };

  const save = async () => {
    setError(null);
    const payloadData = entity === "category" ? catData : entity === "faq" ? faqData : navData;

    if (entity === "category") {
      if (!catData.slug.trim() || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(catData.slug.trim())) {
        setError("Enter a valid lowercase hyphenated slug for the category.");
        return;
      }
      if (!catData.translation.title.trim()) {
        setError("Enter a category title before saving.");
        return;
      }
    } else if (entity === "faq") {
      if (!faqData.categoryId && !faqData.documentId) {
        setError("Assign this FAQ to a category or an article.");
        return;
      }
      if (!faqData.translation.question.trim()) {
        setError("Enter an FAQ question before saving.");
        return;
      }
    } else {
      if (!navData.categoryId && !navData.documentId && !navData.href.trim()) {
        setError("Select a target category, article/page, or enter a safe internal/HTTPS URL.");
        return;
      }
      if (!navData.translation.label.trim()) {
        setError("Enter a navigation label before saving.");
        return;
      }
    }

    setSaving(true);
    try {
      const existingId = props.item?.id;
      await request(
        existingId ? `/api/v1/admin/information/${existingId}` : "/api/v1/admin/information",
        {
          method: existingId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ entity, data: payloadData }),
        }
      );
      await onSaved();
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalOverlay className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/40 p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium">
              {props.item ? "Edit" : "Create"} {entity}
            </h2>
            <p className="text-xs text-zinc-500">
              Changes stay in draft/review until published.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg bg-zinc-100 p-1">
              <button
                type="button"
                onClick={() => switchLocale("en")}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  locale === "en" ? "bg-white text-zinc-950 shadow-sm" : "text-zinc-500"
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => switchLocale("ar")}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  locale === "ar" ? "bg-white text-zinc-950 shadow-sm" : "text-zinc-500"
                }`}
              >
                العربية
              </button>
            </div>
            <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-sm">
              Close
            </button>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          {entity === "category" && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>Slug</label>
                  <input
                    className={inputClass}
                    value={catData.slug}
                    onChange={(event) =>
                      setCatData({
                        ...catData,
                        slug: event.target.value.toLowerCase().replace(/\s+/g, "-"),
                      })
                    }
                  />
                </div>
                <div>
                  <label className={labelClass}>Parent category</label>
                  <select
                    className={inputClass}
                    value={catData.parentId ?? ""}
                    onChange={(event) =>
                      setCatData({ ...catData, parentId: event.target.value || null })
                    }
                  >
                    <option value="">Top-level category</option>
                    {categories
                      .filter((category) => category.id !== props.item?.id)
                      .map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.title}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Audience</label>
                  <select
                    className={inputClass}
                    value={catData.audience}
                    onChange={(event) => setCatData({ ...catData, audience: event.target.value })}
                  >
                    <option value="PUBLIC">Public</option>
                    <option value="GUEST">Guest</option>
                    <option value="HOST">Host</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Icon token (optional)</label>
                  <input
                    className={inputClass}
                    value={catData.icon}
                    placeholder="e.g. shield, book, calendar"
                    onChange={(event) => setCatData({ ...catData, icon: event.target.value })}
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={catData.featured}
                  onChange={(event) => setCatData({ ...catData, featured: event.target.checked })}
                />
                Feature category on landing page
              </label>
              <div dir={locale === "ar" ? "rtl" : "ltr"}>
                <label className={labelClass}>
                  Title ({locale === "ar" ? "Arabic" : "English"})
                </label>
                <input
                  className={inputClass}
                  value={catData.translation.title}
                  onChange={(event) =>
                    setCatData({
                      ...catData,
                      translation: { ...catData.translation, title: event.target.value },
                    })
                  }
                />
                <label className={`${labelClass} mt-3`}>Description</label>
                <textarea
                  className={inputClass}
                  value={catData.translation.description}
                  onChange={(event) =>
                    setCatData({
                      ...catData,
                      translation: { ...catData.translation, description: event.target.value },
                    })
                  }
                />
              </div>
            </>
          )}

          {entity === "faq" && (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className={labelClass}>Category</label>
                  <select
                    className={inputClass}
                    value={faqData.categoryId ?? ""}
                    onChange={(event) =>
                      setFaqData({ ...faqData, categoryId: event.target.value || null })
                    }
                  >
                    <option value="">None</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Article</label>
                  <select
                    className={inputClass}
                    value={faqData.documentId ?? ""}
                    onChange={(event) =>
                      setFaqData({ ...faqData, documentId: event.target.value || null })
                    }
                  >
                    <option value="">None</option>
                    {documents.map((document) => (
                      <option key={document.id} value={document.id}>
                        {document.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Audience</label>
                  <select
                    className={inputClass}
                    value={faqData.audience}
                    onChange={(event) => setFaqData({ ...faqData, audience: event.target.value })}
                  >
                    <option value="PUBLIC">Public</option>
                    <option value="GUEST">Guest</option>
                    <option value="HOST">Host</option>
                  </select>
                </div>
              </div>
              <div dir={locale === "ar" ? "rtl" : "ltr"}>
                <label className={labelClass}>
                  Question ({locale === "ar" ? "Arabic" : "English"})
                </label>
                <input
                  className={inputClass}
                  value={faqData.translation.question}
                  onChange={(event) =>
                    setFaqData({
                      ...faqData,
                      translation: { ...faqData.translation, question: event.target.value },
                    })
                  }
                />
                <label className={`${labelClass} mt-3`}>Answer</label>
                <ContentBlocksEditor
                  blocks={faqData.translation.answer}
                  onChange={(answer) =>
                    setFaqData({ ...faqData, translation: { ...faqData.translation, answer } })
                  }
                />
              </div>
            </>
          )}

          {entity === "navigation" && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={labelClass}>Location</label>
                  <select
                    className={inputClass}
                    value={navData.placement}
                    onChange={(event) => setNavData({ ...navData, placement: event.target.value })}
                  >
                    {PLACEMENT_OPTIONS.map((placement) => (
                      <option key={placement} value={placement}>
                        {placement.replaceAll("_", " ")}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Audience</label>
                  <select
                    className={inputClass}
                    value={navData.audience}
                    onChange={(event) => setNavData({ ...navData, audience: event.target.value })}
                  >
                    <option value="PUBLIC">Public</option>
                    <option value="GUEST">Guest</option>
                    <option value="HOST">Host</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Category target</label>
                  <select
                    className={inputClass}
                    value={navData.categoryId ?? ""}
                    onChange={(event) =>
                      setNavData({ ...navData, categoryId: event.target.value || null })
                    }
                  >
                    <option value="">None</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Article or page target</label>
                  <select
                    className={inputClass}
                    value={navData.documentId ?? ""}
                    onChange={(event) =>
                      setNavData({ ...navData, documentId: event.target.value || null })
                    }
                  >
                    <option value="">None</option>
                    {documents.map((document) => (
                      <option key={document.id} value={document.id}>
                        {document.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <label className={labelClass}>
                Safe internal or HTTPS URL (optional when a category or page target is selected)
              </label>
              <input
                className={inputClass}
                value={navData.href}
                onChange={(event) => setNavData({ ...navData, href: event.target.value })}
                placeholder="/help or https://…"
              />
              <div dir={locale === "ar" ? "rtl" : "ltr"}>
                <label className={labelClass}>
                  Label ({locale === "ar" ? "Arabic" : "English"})
                </label>
                <input
                  className={inputClass}
                  value={navData.translation.label}
                  onChange={(event) =>
                    setNavData({
                      ...navData,
                      translation: { ...navData.translation, label: event.target.value },
                    })
                  }
                />
              </div>
            </>
          )}
        </div>

        {error && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-zinc-300 px-4 py-2 text-sm font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="rounded-xl bg-zinc-950 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            {saving ? "Saving…" : `Save ${locale === "ar" ? "Arabic " : ""}draft`}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
}

export function InformationManagementClient() {
  const { data: session } = useSession();
  const user = session?.user;
  const canCreate = hasPermission(user, PERMISSIONS.CMS_CREATE);
  const canEdit = hasPermission(user, PERMISSIONS.CMS_EDIT);
  const canPublish = hasPermission(user, PERMISSIONS.CMS_PUBLISH);
  const canArchive = hasPermission(user, PERMISSIONS.CMS_UNPUBLISH);
  const canPreview = hasPermission(user, PERMISSIONS.CMS_PREVIEW);

  const [tab, setTab] = useState<Tab>("content");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [navigation, setNavigation] = useState<Navigation[]>([]);
  const [review, setReview] = useState<ReviewAuditData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState("");
  const [audience, setAudience] = useState("");
  const [approvalStatus, setApprovalStatus] = useState("");
  const [translationFilter, setTranslationFilter] = useState("");
  const [source, setSource] = useState("");
  const [placementFilter, setPlacementFilter] = useState("");

  const [detail, setDetail] = useState<Detail | null | undefined>(undefined);
  const [entityModal, setEntityModal] = useState<
    | { entity: "category"; item: Category | null }
    | { entity: "faq"; item: Faq | null }
    | { entity: "navigation"; item: Navigation | null }
    | null
  >(null);
  const [confirm, setConfirm] = useState<{
    title: string;
    description: string;
    run: () => Promise<void>;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const [draggedIds, setDraggedIds] = useState<{
    category: string | null;
    faq: string | null;
    navigation: string | null;
  }>({ category: null, faq: null, navigation: null });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ view: "documents", limit: "250" });
      if (query) params.set("query", query);
      if (status) params.set("status", status);
      if (kind) params.set("kind", kind);
      if (audience) params.set("audience", audience);
      if (approvalStatus) params.set("approvalStatus", approvalStatus);
      if (translationFilter) params.set("translation", translationFilter);
      if (source) params.set("source", source);

      const [nextSummary, nextDocuments, nextCategories, nextFaqs, nextNavigation, nextReview] =
        await Promise.all([
          request<Summary>("/api/v1/admin/information?view=summary"),
          request<DocumentRow[]>(`/api/v1/admin/information?${params.toString()}`),
          request<Category[]>("/api/v1/admin/information?view=categories"),
          request<Faq[]>("/api/v1/admin/information?view=faqs"),
          request<Navigation[]>("/api/v1/admin/information?view=navigation"),
          request<ReviewAuditData>("/api/v1/admin/information?view=review"),
        ]);
      setSummary(nextSummary);
      setDocuments(nextDocuments);
      setCategories(nextCategories);
      setFaqs(nextFaqs);
      setNavigation(nextNavigation);
      setReview(nextReview);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load information management");
    } finally {
      setLoading(false);
    }
  }, [approvalStatus, audience, kind, query, source, status, translationFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 180);
    return () => window.clearTimeout(timer);
  }, [load]);

  const openDocument = async (id?: string) => {
    if (!id) {
      setDetail(null);
      return;
    }
    try {
      setDetail(await request<Detail>(`/api/v1/admin/information/${id}?entity=document`));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load document");
    }
  };

  const transition = (
    entity: Entity,
    item: { id: string; status: string; approvalStatus?: string },
    action: WorkflowAction,
    onDone?: () => Promise<void>
  ) => {
    const requiresConfirm = action === "publish" || action === "archive";
    const run = async () => {
      setBusy(true);
      try {
        await request(`/api/v1/admin/information/${item.id}/workflow`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ entity, action, confirmed: requiresConfirm }),
        });
        await load();
        if (detail && entity === "document" && detail.id === item.id) {
          const updated = await request<Detail>(`/api/v1/admin/information/${item.id}?entity=document`);
          setDetail(updated);
        }
        if (onDone) await onDone();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Workflow update failed");
      } finally {
        setBusy(false);
        setConfirm(null);
      }
    };

    if (requiresConfirm) {
      setConfirm({
        title: action === "publish" ? "Publish this approved content?" : "Archive this content?",
        description:
          action === "publish"
            ? "This makes the content eligible for public display. Articles also require at least one published category to appear on Help Center or Hosting Resources."
            : "Archived content is immediately removed from public routes and search. You can restore it later as a draft.",
        run,
      });
    } else {
      void run();
    }
  };

  const duplicate = (id: string) =>
    setConfirm({
      title: "Duplicate as a protected draft?",
      description:
        "The duplicate creates an unapproved draft copy without copying authoritative source provenance or publication state.",
      run: async () => {
        setBusy(true);
        try {
          const next = await request<Detail>(`/api/v1/admin/information/${id}/duplicate`, {
            method: "POST",
          });
          await load();
          setDetail(next);
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : "Could not duplicate document");
        } finally {
          setBusy(false);
          setConfirm(null);
        }
      },
    });

  const reorderEntities = async (
    entity: "category" | "faq" | "navigation",
    nextIds: string[]
  ) => {
    if (entity === "category") {
      setCategories((current) =>
        nextIds.map((id, displayOrder) => ({ ...current.find((item) => item.id === id)!, displayOrder }))
      );
    } else if (entity === "faq") {
      setFaqs((current) =>
        nextIds.map((id, displayOrder) => ({ ...current.find((item) => item.id === id)!, displayOrder }))
      );
    } else {
      setNavigation((current) =>
        nextIds.map((id, displayOrder) => ({ ...current.find((item) => item.id === id)!, displayOrder }))
      );
    }

    try {
      await request("/api/v1/admin/information/reorder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity, ids: nextIds }),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Could not reorder ${entity}`);
      void load();
    }
  };

  const handleDropReorder = async (
    entity: "category" | "faq" | "navigation",
    targetId: string
  ) => {
    const draggedId = draggedIds[entity];
    setDraggedIds((current) => ({ ...current, [entity]: null }));
    if (!draggedId || draggedId === targetId) return;
    const sourceList =
      entity === "category" ? categories : entity === "faq" ? faqs : navigation;
    const ids = sourceList.map((item) => item.id);
    const from = ids.indexOf(draggedId);
    const to = ids.indexOf(targetId);
    if (from < 0 || to < 0) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    await reorderEntities(entity, ids);
  };

  const handleStepReorder = async (
    entity: "category" | "faq" | "navigation",
    id: string,
    delta: -1 | 1
  ) => {
    const sourceList =
      entity === "category" ? categories : entity === "faq" ? faqs : navigation;
    const ids = sourceList.map((item) => item.id);
    const from = ids.indexOf(id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= ids.length) return;
    const nextIds = moveArrayItem(ids, from, to);
    await reorderEntities(entity, nextIds);
  };

  const tabLabel: Array<{ id: Tab; label: string; count?: number }> = [
    { id: "content", label: "Content", count: summary?.documents },
    { id: "categories", label: "Categories", count: summary?.categories },
    { id: "faqs", label: "FAQs", count: summary?.faqs },
    { id: "navigation", label: "Navigation", count: summary?.navigation },
    { id: "review", label: "Review & Audit", count: summary?.pendingApproval },
  ];

  const filteredNavigation = useMemo(
    () =>
      placementFilter
        ? navigation.filter((item) => item.placement === placementFilter)
        : navigation,
    [navigation, placementFilter]
  );

  return (
    <div className="mx-auto max-w-[1500px] space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm lg:flex-row lg:items-end">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-zinc-500">
            CMS · Information
          </p>
          <h1 className="mt-1 text-2xl font-medium tracking-tight text-zinc-950 sm:text-3xl">
            Information Management
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600">
            Manage Help Center, Hosting Resources, Become a Host, Support & Policies, FAQs, Arabic translations, and navigation assignments. All content remains protected until explicitly approved and published.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canPreview && (
            <>
              <a
                href="/admin/information-preview/help"
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-50"
              >
                Preview Help Center
              </a>
              <a
                href="/admin/information-preview/hosting-resources"
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-zinc-300 px-3 py-2 text-sm font-medium hover:bg-zinc-50"
              >
                Preview Hosting Resources
              </a>
            </>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => openDocument()}
              className="rounded-xl bg-zinc-950 px-3 py-2 text-sm font-medium text-white"
            >
              + New content
            </button>
          )}
        </div>
      </div>

      {summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric
            label="Authoritative sources"
            value={`${summary.sourceDocuments} / ${summary.documents}`}
            detail="Preserved source documents"
          />
          <Metric
            label="Awaiting approval"
            value={summary.pendingApproval}
            detail="No automatic publication"
          />
          <Metric
            label="Arabic coverage"
            value={`${summary.documents - summary.missingArabic} / ${summary.documents}`}
            detail={`${summary.missingArabic} documents missing Arabic`}
          />
          <Metric
            label="Navigation assignments"
            value={summary.navigation}
            detail="Approved & published only when live"
          />
        </div>
      )}

      <div className="rounded-2xl border border-zinc-200 bg-white">
        <div className="flex overflow-x-auto border-b border-zinc-200 px-3">
          {tabLabel.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`shrink-0 border-b-2 px-3 py-3 text-sm font-medium ${
                tab === item.id
                  ? "border-zinc-950 text-zinc-950"
                  : "border-transparent text-zinc-500 hover:text-zinc-900"
              }`}
            >
              {item.label}
              {item.count !== undefined && (
                <span className="ml-1.5 text-xs text-zinc-400">{item.count}</span>
              )}
            </button>
          ))}
        </div>

        {error && <div className="m-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

        {tab === "content" && (
          <ContentTable
            documents={documents}
            loading={loading}
            query={query}
            status={status}
            kind={kind}
            audience={audience}
            approvalStatus={approvalStatus}
            translationFilter={translationFilter}
            source={source}
            canCreate={canCreate}
            canEdit={canEdit}
            canPublish={canPublish}
            canArchive={canArchive}
            canPreview={canPreview}
            onQuery={setQuery}
            onStatus={setStatus}
            onKind={setKind}
            onAudience={setAudience}
            onApprovalStatus={setApprovalStatus}
            onTranslationFilter={setTranslationFilter}
            onSource={setSource}
            onCreate={() => openDocument()}
            onEdit={(id) => void openDocument(id)}
            onDuplicate={duplicate}
            onTransition={transition}
          />
        )}

        {tab === "categories" && (
          <CategoryTable
            items={categories}
            loading={loading}
            canCreate={canCreate}
            canEdit={canEdit}
            canPublish={canPublish}
            canArchive={canArchive}
            onCreate={() => setEntityModal({ entity: "category", item: null })}
            onEdit={(item) => setEntityModal({ entity: "category", item })}
            onTransition={transition}
            onDragStart={(id) => setDraggedIds((c) => ({ ...c, category: id }))}
            onDrop={(id) => void handleDropReorder("category", id)}
            onMove={(id, delta) => void handleStepReorder("category", id, delta)}
          />
        )}

        {tab === "faqs" && (
          <FaqTable
            items={faqs}
            loading={loading}
            canCreate={canCreate}
            canEdit={canEdit}
            canPublish={canPublish}
            canArchive={canArchive}
            onCreate={() => setEntityModal({ entity: "faq", item: null })}
            onEdit={(item) => setEntityModal({ entity: "faq", item })}
            onTransition={transition}
            onDragStart={(id) => setDraggedIds((c) => ({ ...c, faq: id }))}
            onDrop={(id) => void handleDropReorder("faq", id)}
            onMove={(id, delta) => void handleStepReorder("faq", id, delta)}
          />
        )}

        {tab === "navigation" && (
          <NavigationTable
            items={filteredNavigation}
            placementFilter={placementFilter}
            onPlacementFilter={setPlacementFilter}
            loading={loading}
            canCreate={canCreate}
            canEdit={canEdit}
            canPublish={canPublish}
            canArchive={canArchive}
            onCreate={() => setEntityModal({ entity: "navigation", item: null })}
            onEdit={(item) => setEntityModal({ entity: "navigation", item })}
            onTransition={transition}
            onDragStart={(id) => setDraggedIds((c) => ({ ...c, navigation: id }))}
            onDrop={(id) => void handleDropReorder("navigation", id)}
            onMove={(id, delta) => void handleStepReorder("navigation", id, delta)}
          />
        )}

        {tab === "review" && (
          <ReviewPanel
            review={review}
            loading={loading}
            onEdit={(id) => void openDocument(id)}
          />
        )}
      </div>

      {detail !== undefined && (
        <DocumentEditor
          key={detail?.id ?? "new-document"}
          detail={detail}
          categories={categories}
          documents={documents}
          canEdit={canEdit}
          canCreate={canCreate}
          canPublish={canPublish}
          canArchive={canArchive}
          canPreview={canPreview}
          onTransition={transition}
          onClose={() => setDetail(undefined)}
          onSaved={load}
        />
      )}

      {entityModal && entityModal.entity === "category" && (
        <EntityModal
          key={entityModal.item?.id ?? "new-category"}
          entity="category"
          item={entityModal.item}
          categories={categories}
          documents={documents}
          onClose={() => setEntityModal(null)}
          onSaved={load}
        />
      )}

      {entityModal && entityModal.entity === "faq" && (
        <EntityModal
          key={entityModal.item?.id ?? "new-faq"}
          entity="faq"
          item={entityModal.item}
          categories={categories}
          documents={documents}
          onClose={() => setEntityModal(null)}
          onSaved={load}
        />
      )}

      {entityModal && entityModal.entity === "navigation" && (
        <EntityModal
          key={entityModal.item?.id ?? "new-navigation"}
          entity="navigation"
          item={entityModal.item}
          categories={categories}
          documents={documents}
          onClose={() => setEntityModal(null)}
          onSaved={load}
        />
      )}

      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          description={confirm.description}
          action={confirm.run}
          busy={busy}
          onClose={() => !busy && setConfirm(null)}
        />
      )}
    </div>
  );
}

function Metric({ label, value, detail }: { label: string; value: string | number; detail: string }) {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium text-zinc-500">{label}</p>
      <p className="mt-1 text-2xl font-medium text-zinc-950">{value}</p>
      <p className="mt-1 text-xs text-zinc-500">{detail}</p>
    </div>
  );
}

function WorkflowButtons({
  entity,
  item,
  canPublish,
  canArchive,
  onTransition,
}: {
  entity: Entity;
  item: { id: string; status: string; approvalStatus?: string };
  canPublish: boolean;
  canArchive: boolean;
  onTransition: TransitionHandler;
}) {
  if (item.status === "DRAFT") {
    return (
      <button
        type="button"
        onClick={() => onTransition(entity, item, "submit_review")}
        className="text-xs font-medium text-amber-800 hover:underline"
      >
        Send to review
      </button>
    );
  }

  if (item.status === "IN_REVIEW") {
    return (
      <div className="flex flex-wrap gap-x-2 gap-y-1">
        {entity === "document" && item.approvalStatus !== "APPROVED" && canPublish && (
          <button
            type="button"
            onClick={() => onTransition(entity, item, "approve")}
            className="text-xs font-medium text-emerald-700 hover:underline"
          >
            Approve
          </button>
        )}
        {entity === "document" && item.approvalStatus === "APPROVED" && canPublish && (
          <button
            type="button"
            onClick={() => onTransition(entity, item, "publish")}
            className="text-xs font-medium text-emerald-700 hover:underline"
          >
            Publish
          </button>
        )}
        {entity !== "document" && canPublish && (
          <button
            type="button"
            onClick={() => onTransition(entity, item, "publish")}
            className="text-xs font-medium text-emerald-700 hover:underline"
          >
            Publish
          </button>
        )}
        <button
          type="button"
          onClick={() => onTransition(entity, item, "request_changes")}
          className="text-xs font-medium text-zinc-600 hover:underline"
        >
          Return to draft
        </button>
        {entity === "document" && (
          <button
            type="button"
            onClick={() => onTransition(entity, item, "reject")}
            className="text-xs font-medium text-rose-700 hover:underline"
          >
            Reject
          </button>
        )}
      </div>
    );
  }

  if (item.status === "PUBLISHED") {
    return canArchive ? (
      <button
        type="button"
        onClick={() => onTransition(entity, item, "archive")}
        className="text-xs font-medium text-rose-700 hover:underline"
      >
        Archive
      </button>
    ) : null;
  }

  return (
    <button
      type="button"
      onClick={() => onTransition(entity, item, "restore")}
      className="text-xs font-medium text-zinc-700 hover:underline"
    >
      Restore as draft
    </button>
  );
}

type TransitionHandler = (
  entity: Entity,
  item: { id: string; status: string; approvalStatus?: string },
  action: WorkflowAction
) => void;

function ContentTable({
  documents,
  loading,
  query,
  status,
  kind,
  audience,
  approvalStatus,
  translationFilter,
  source,
  canCreate,
  canEdit,
  canPublish,
  canArchive,
  canPreview,
  onQuery,
  onStatus,
  onKind,
  onAudience,
  onApprovalStatus,
  onTranslationFilter,
  onSource,
  onCreate,
  onEdit,
  onDuplicate,
  onTransition,
}: {
  documents: DocumentRow[];
  loading: boolean;
  query: string;
  status: string;
  kind: string;
  audience: string;
  approvalStatus: string;
  translationFilter: string;
  source: string;
  canCreate: boolean;
  canEdit: boolean;
  canPublish: boolean;
  canArchive: boolean;
  canPreview: boolean;
  onQuery: (value: string) => void;
  onStatus: (value: string) => void;
  onKind: (value: string) => void;
  onAudience: (value: string) => void;
  onApprovalStatus: (value: string) => void;
  onTranslationFilter: (value: string) => void;
  onSource: (value: string) => void;
  onCreate: () => void;
  onEdit: (id: string) => void;
  onDuplicate: (id: string) => void;
  onTransition: TransitionHandler;
}) {
  return (
    <div>
      <div className="grid gap-3 border-b border-zinc-100 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <input
          className={`${inputClass} sm:col-span-2`}
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="Search title, URL slug, source number or filename"
        />
        <select
          className={inputClass}
          aria-label="Filter by status"
          value={status}
          onChange={(event) => onStatus(event.target.value)}
        >
          <option value="">All publication states</option>
          {["DRAFT", "IN_REVIEW", "PUBLISHED", "ARCHIVED"].map((value) => (
            <option key={value} value={value}>
              {value.replaceAll("_", " ")}
            </option>
          ))}
        </select>
        <select
          className={inputClass}
          aria-label="Filter by approval status"
          value={approvalStatus}
          onChange={(event) => onApprovalStatus(event.target.value)}
        >
          <option value="">All approval states</option>
          {["PENDING", "APPROVED", "REJECTED"].map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <select
          className={inputClass}
          aria-label="Filter by content type"
          value={kind}
          onChange={(event) => onKind(event.target.value)}
        >
          <option value="">All types</option>
          <option value="ARTICLE">Article</option>
          <option value="LANDING">Landing page</option>
          <option value="POLICY">Policy</option>
        </select>
        <select
          className={inputClass}
          aria-label="Filter by audience"
          value={audience}
          onChange={(event) => onAudience(event.target.value)}
        >
          <option value="">All audiences</option>
          <option value="PUBLIC">Public</option>
          <option value="GUEST">Guest</option>
          <option value="HOST">Host</option>
        </select>
        <select
          className={inputClass}
          aria-label="Filter by source provenance"
          value={source}
          onChange={(event) => onSource(event.target.value)}
        >
          <option value="">All sources</option>
          <option value="source">Authoritative source (74)</option>
          <option value="original">Original Homyz page</option>
        </select>
        <div className="flex gap-2">
          <select
            className={inputClass}
            aria-label="Filter by Arabic translation"
            value={translationFilter}
            onChange={(event) => onTranslationFilter(event.target.value)}
          >
            <option value="">All translations</option>
            <option value="missing_ar">Missing Arabic</option>
            <option value="has_ar">Has Arabic</option>
          </select>
          {canCreate && (
            <button
              type="button"
              onClick={onCreate}
              className="shrink-0 rounded-xl bg-zinc-950 px-3 py-2 text-sm font-medium text-white"
            >
              + New
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] text-left text-sm">
          <thead className="bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="px-4 py-3 font-medium">Content</th>
              <th className="px-4 py-3 font-medium">Classification</th>
              <th className="px-4 py-3 font-medium">Assignments</th>
              <th className="px-4 py-3 font-medium">Review</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="p-8 text-center text-zinc-500">
                  Loading information records…
                </td>
              </tr>
            ) : (
              documents.map((document) => {
                const isUnsupported = document.reviewClassification === "UNSUPPORTED";
                return (
                  <tr key={document.id} className="align-top hover:bg-zinc-50/70">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onEdit(document.id)}
                        className="text-left font-medium text-zinc-950 hover:underline"
                      >
                        {document.title}
                      </button>
                      <p className="mt-1 max-w-md truncate font-mono text-xs text-zinc-500">
                        /{document.slug}
                      </p>
                      {document.sourceDocumentNumber && (
                        <p className="mt-1 text-xs text-amber-700">
                          Source {document.sourceDocumentNumber} ·{" "}
                          {document.sourceDocumentVersion ?? "version not supplied"}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-medium text-zinc-700">
                        {document.kind} · {document.audience}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        <Label value={document.status} />
                        <Label value={document.approvalStatus} />
                        {document.reviewClassification &&
                          document.reviewClassification !== "STANDARD_REVIEW" && (
                            <Label value={document.reviewClassification} />
                          )}
                      </div>
                      {!document.hasArabic && (
                        <p className="mt-2 text-xs text-amber-700">Arabic draft needed</p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs text-zinc-700">
                        {document.categories.map((category) => category.title).join(", ") ||
                          "No category"}
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">
                        {document.counts.sections} sections · {document.counts.faqs} FAQs ·{" "}
                        {document.counts.outgoingRelations} related
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <WorkflowButtons
                        entity="document"
                        item={document}
                        canPublish={canPublish && !isUnsupported}
                        canArchive={canArchive}
                        onTransition={onTransition}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-x-3 gap-y-2">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => onEdit(document.id)}
                            className="text-xs font-medium text-zinc-800 hover:underline"
                          >
                            Edit
                          </button>
                        )}
                        {canPreview && (
                          <a
                            href={rowPreviewHref(document)}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-medium text-zinc-700 hover:underline"
                          >
                            Preview
                          </a>
                        )}
                        {canCreate && (
                          <button
                            type="button"
                            onClick={() => onDuplicate(document.id)}
                            className="text-xs font-medium text-zinc-800 hover:underline"
                          >
                            Duplicate
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
            {!loading && documents.length === 0 && (
              <tr>
                <td colSpan={5} className="p-8 text-center text-zinc-500">
                  No records match these filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="p-4 text-xs text-zinc-500">
        Source records retain their original document file, SHA-256 checksum, and provenance. Duplicates start as unapproved drafts.
      </p>
    </div>
  );
}

function CategoryTable({
  items,
  loading,
  canCreate,
  canEdit,
  canPublish,
  canArchive,
  onCreate,
  onEdit,
  onTransition,
  onDragStart,
  onDrop,
  onMove,
}: {
  items: Category[];
  loading: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canPublish: boolean;
  canArchive: boolean;
  onCreate: () => void;
  onEdit: (item: Category) => void;
  onTransition: TransitionHandler;
  onDragStart: (id: string) => void;
  onDrop: (id: string) => void;
  onMove: (id: string, delta: -1 | 1) => void;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 p-4">
        <p className="text-sm text-zinc-600">
          Drag categories or use arrows to reorder Help Center and Hosting Resources groupings.
        </p>
        {canCreate && (
          <button
            type="button"
            onClick={onCreate}
            className="rounded-xl bg-zinc-950 px-3 py-2 text-sm font-medium text-white"
          >
            + New category
          </button>
        )}
      </div>
      <div className="divide-y divide-zinc-100">
        {loading && <p className="p-8 text-center text-zinc-500">Loading…</p>}
        {!loading &&
          items.map((item, idx) => (
            <div
              key={item.id}
              draggable={canEdit}
              onDragStart={() => onDragStart(item.id)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => onDrop(item.id)}
              className={`flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center ${
                canEdit ? "cursor-grab active:cursor-grabbing" : ""
              }`}
            >
              <div>
                <p className="font-medium text-zinc-950">
                  {canEdit ? "⠿ " : ""}
                  {item.parentId ? "↳ " : ""}
                  {item.title}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  /{item.slug} · {item.audience} · {item._count.documents} articles ·{" "}
                  {item._count.children} subcategories
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Label value={item.status} />
                {canEdit && (
                  <>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMove(item.id, -1)}
                      className="text-xs font-medium text-zinc-600 hover:underline disabled:opacity-30"
                      title="Move up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === items.length - 1}
                      onClick={() => onMove(item.id, 1)}
                      className="text-xs font-medium text-zinc-600 hover:underline disabled:opacity-30"
                      title="Move down"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(item)}
                      className="text-xs font-medium hover:underline"
                    >
                      Edit
                    </button>
                  </>
                )}
                <WorkflowButtons
                  entity="category"
                  item={item}
                  canPublish={canPublish}
                  canArchive={canArchive}
                  onTransition={onTransition}
                />
              </div>
            </div>
          ))}
        {!loading && items.length === 0 && (
          <p className="p-8 text-center text-zinc-500">No category records yet.</p>
        )}
      </div>
    </div>
  );
}

function FaqTable({
  items,
  loading,
  canCreate,
  canEdit,
  canPublish,
  canArchive,
  onCreate,
  onEdit,
  onTransition,
  onDragStart,
  onDrop,
  onMove,
}: {
  items: Faq[];
  loading: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canPublish: boolean;
  canArchive: boolean;
  onCreate: () => void;
  onEdit: (item: Faq) => void;
  onTransition: TransitionHandler;
  onDragStart: (id: string) => void;
  onDrop: (id: string) => void;
  onMove: (id: string, delta: -1 | 1) => void;
}) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 p-4">
        <p className="text-sm text-zinc-600">
          FAQs are independently reviewed, ordered, and published.
        </p>
        {canCreate && (
          <button
            type="button"
            onClick={onCreate}
            className="rounded-xl bg-zinc-950 px-3 py-2 text-sm font-medium text-white"
          >
            + New faq
          </button>
        )}
      </div>
      <div className="divide-y divide-zinc-100">
        {loading && <p className="p-8 text-center text-zinc-500">Loading…</p>}
        {!loading &&
          items.map((item, idx) => (
            <div
              key={item.id}
              draggable={canEdit}
              onDragStart={() => onDragStart(item.id)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => onDrop(item.id)}
              className={`flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center ${
                canEdit ? "cursor-grab active:cursor-grabbing" : ""
              }`}
            >
              <div>
                <p className="font-medium text-zinc-950">
                  {canEdit ? "⠿ " : ""}
                  {item.question}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  {item.audience} · Attached to{" "}
                  {item.document?.slug ?? item.category?.slug ?? "unassigned"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Label value={item.status} />
                {canEdit && (
                  <>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMove(item.id, -1)}
                      className="text-xs font-medium text-zinc-600 hover:underline disabled:opacity-30"
                      title="Move up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === items.length - 1}
                      onClick={() => onMove(item.id, 1)}
                      className="text-xs font-medium text-zinc-600 hover:underline disabled:opacity-30"
                      title="Move down"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(item)}
                      className="text-xs font-medium hover:underline"
                    >
                      Edit
                    </button>
                  </>
                )}
                <WorkflowButtons
                  entity="faq"
                  item={item}
                  canPublish={canPublish}
                  canArchive={canArchive}
                  onTransition={onTransition}
                />
              </div>
            </div>
          ))}
        {!loading && items.length === 0 && (
          <p className="p-8 text-center text-zinc-500">No faq records yet.</p>
        )}
      </div>
    </div>
  );
}

function NavigationTable({
  items,
  placementFilter,
  onPlacementFilter,
  loading,
  canCreate,
  canEdit,
  canPublish,
  canArchive,
  onCreate,
  onEdit,
  onTransition,
  onDragStart,
  onDrop,
  onMove,
}: {
  items: Navigation[];
  placementFilter: string;
  onPlacementFilter: (value: string) => void;
  loading: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canPublish: boolean;
  canArchive: boolean;
  onCreate: () => void;
  onEdit: (item: Navigation) => void;
  onTransition: TransitionHandler;
  onDragStart: (id: string) => void;
  onDrop: (id: string) => void;
  onMove: (id: string, delta: -1 | 1) => void;
}) {
  return (
    <div>
      <div className="flex flex-col justify-between gap-3 border-b border-zinc-100 p-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-sm text-zinc-600">
            Assign approved pages to Website Footer, Guest Navigation, Host Drawer, Help Center, Hosting Resources, Policy Center, or Support.
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Drag items to reorder. Draft, archived, or unapproved targets are never exposed on public menus. Footer also includes approved information pages in its link picker.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <select
            className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900"
            value={placementFilter}
            onChange={(event) => onPlacementFilter(event.target.value)}
            aria-label="Filter by placement"
          >
            <option value="">All locations</option>
            {PLACEMENT_OPTIONS.map((placement) => (
              <option key={placement} value={placement}>
                {placement.replaceAll("_", " ")}
              </option>
            ))}
          </select>
          {canCreate && (
            <button
              type="button"
              onClick={onCreate}
              className="rounded-xl bg-zinc-950 px-3 py-2 text-sm font-medium text-white"
            >
              + New assignment
            </button>
          )}
        </div>
      </div>
      <div className="divide-y divide-zinc-100">
        {loading && <p className="p-8 text-center text-zinc-500">Loading…</p>}
        {!loading &&
          items.map((item, idx) => (
            <div
              key={item.id}
              draggable={canEdit}
              onDragStart={() => onDragStart(item.id)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => onDrop(item.id)}
              className={`flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center ${
                canEdit ? "cursor-grab active:cursor-grabbing" : ""
              }`}
            >
              <div>
                <p className="font-medium text-zinc-950">
                  {canEdit ? "⠿ " : ""}
                  {item.label}
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  {item.placement.replaceAll("_", " ")} · {item.audience} ·{" "}
                  {item.targetTitle ?? item.href ?? "No target"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Label value={item.status} />
                {canEdit && (
                  <>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMove(item.id, -1)}
                      className="text-xs font-medium text-zinc-600 hover:underline disabled:opacity-30"
                      title="Move up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === items.length - 1}
                      onClick={() => onMove(item.id, 1)}
                      className="text-xs font-medium text-zinc-600 hover:underline disabled:opacity-30"
                      title="Move down"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(item)}
                      className="text-xs font-medium hover:underline"
                    >
                      Edit
                    </button>
                  </>
                )}
                <WorkflowButtons
                  entity="navigation"
                  item={item}
                  canPublish={canPublish}
                  canArchive={canArchive}
                  onTransition={onTransition}
                />
              </div>
            </div>
          ))}
        {!loading && items.length === 0 && (
          <p className="p-8 text-center text-zinc-500">No navigation assignments yet.</p>
        )}
      </div>
    </div>
  );
}

function ReviewPanel({
  review,
  loading,
  onEdit,
}: {
  review: ReviewAuditData | null;
  loading: boolean;
  onEdit: (id: string) => void;
}) {
  if (loading || !review) {
    return <p className="p-8 text-center text-zinc-500">Loading review & audit queue…</p>;
  }

  return (
    <div className="space-y-6 p-4">
      <div role="status" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
        <p className="text-sm font-semibold">Publication readiness: review required</p>
        <p className="mt-1 text-sm leading-6">
          {review.pending.length} documents await approval; {review.unsupportedSources.length} sources describe unsupported features. Arabic is missing for {review.translationGaps.documents} documents, {review.translationGaps.sections} sections, {review.translationGaps.faqs} FAQs, and {review.translationGaps.navigation} navigation labels. Review the issues below before approving any public content.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
          <p className="text-xs text-zinc-500">Pending approval</p>
          <p className="mt-1 text-xl font-medium text-zinc-950">{review.pending.length}</p>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3">
          <p className="text-xs text-rose-800">Unsupported scope</p>
          <p className="mt-1 text-xl font-medium text-rose-950">
            {review.unsupportedSources.length}
          </p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
          <p className="text-xs text-amber-800">Missing Arabic</p>
          <p className="mt-1 text-xl font-medium text-amber-950">{review.missingArabic.length}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
          <p className="text-xs text-amber-800">Incomplete metadata</p>
          <p className="mt-1 text-xl font-medium text-amber-950">
            {review.incompleteContent.length}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
          <p className="text-xs text-zinc-500">Broken / unsafe links</p>
          <p className="mt-1 text-xl font-medium text-zinc-950">
            {review.brokenLinks.length + review.invalidNavigation.length}
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-zinc-200 p-4">
          <h2 className="font-medium text-zinc-950">Approval queue</h2>
          <p className="mt-1 text-xs text-zinc-500">
            Imported documents remain unavailable to the public until an authorized reviewer approves and publishes them.
          </p>
          <div className="mt-4 max-h-[380px] divide-y overflow-y-auto">
            {review.pending.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onEdit(item.id)}
                className="w-full px-1 py-3 text-left hover:bg-zinc-50"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-zinc-950">{item.title}</p>
                  <Label value={item.reviewClassification} />
                </div>
                <p className="mt-1 text-xs text-zinc-500">
                  {item.sourceDocumentNumber ? `Source ${item.sourceDocumentNumber} · ` : ""}
                  {item.status} · {item.approvalStatus}
                </p>
                <p className="mt-1 text-xs text-zinc-600">{item.reviewReason}</p>
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-rose-200 bg-rose-50/30 p-4">
          <h2 className="font-medium text-rose-950">
            Unsupported source documents ({review.unsupportedSources.length})
          </h2>
          <p className="mt-1 text-xs text-rose-800">
            Preserved for source provenance, but blocked from approval or public publication because they describe unsupported product features.
          </p>
          <div className="mt-4 max-h-[380px] divide-y divide-rose-100 overflow-y-auto">
            {review.unsupportedSources.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onEdit(item.id)}
                className="w-full px-1 py-3 text-left hover:bg-rose-50"
              >
                <p className="text-sm font-medium text-zinc-950">
                  Source {item.sourceDocumentNumber}: {item.title}
                </p>
                <p className="mt-1 text-xs text-rose-800">{item.reason}</p>
              </button>
            ))}
            {review.unsupportedSources.length === 0 && (
              <p className="py-4 text-sm text-zinc-500">No unsupported source documents detected.</p>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-zinc-200 p-4">
          <h2 className="font-medium text-zinc-950">
            Arabic translation gaps ({review.missingArabic.length})
          </h2>
          <p className="mt-1 text-xs text-zinc-500">
            Missing Arabic drafts are surfaced for manual legal/editorial translation; no machine translation is auto-published.
          </p>
          <div className="mt-3 max-h-60 divide-y overflow-y-auto">
            {review.missingArabic.slice(0, 40).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onEdit(item.id)}
                className="flex w-full items-center justify-between gap-2 px-1 py-2 text-left text-sm hover:bg-zinc-50"
              >
                <span className="truncate">{item.title}</span>
                {item.sourceDocumentNumber && (
                  <span className="shrink-0 text-xs text-zinc-500">
                    #{item.sourceDocumentNumber}
                  </span>
                )}
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-zinc-200 p-4">
          <h2 className="font-medium text-zinc-950">
            Content, links & provenance diagnostics
          </h2>
          <p className="mt-1 text-xs text-zinc-500">
            Checks source SHA-256 checksums, filenames, required article categories, and internal links.
          </p>
          <div className="mt-3 space-y-3 text-sm">
            {review.provenanceIssues.length === 0 ? (
              <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">
                All authoritative source documents retain SHA-256 checksum and original filename provenance.
              </div>
            ) : (
              <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-800">
                {review.provenanceIssues.length} source documents have provenance issues.
              </div>
            )}

            {review.brokenLinks.length === 0 && review.invalidNavigation.length === 0 ? (
              <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">
                No broken internal information links or unsafe navigation URLs detected.
              </div>
            ) : (
              <div className="max-h-40 space-y-2 overflow-y-auto rounded-xl bg-rose-50 p-3 text-xs text-rose-800">
                {review.brokenLinks.map((link, idx) => (
                  <div key={`${link.id}-${idx}`}>
                    {link.title}: {link.href} ({link.reason})
                  </div>
                ))}
                {review.invalidNavigation.map((nav) => (
                  <div key={nav.id}>
                    Navigation &ldquo;{nav.label}&rdquo;: {nav.reason}
                  </div>
                ))}
              </div>
            )}

            {review.incompleteContent.length > 0 && (
              <div className="max-h-48 divide-y overflow-y-auto rounded-xl border border-amber-200 bg-amber-50/40 p-2">
                {review.incompleteContent.slice(0, 25).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onEdit(item.id)}
                    className="block w-full px-2 py-2 text-left text-xs hover:bg-amber-50"
                  >
                    <span className="font-medium text-zinc-950">{item.title}: </span>
                    <span className="text-amber-900">{item.issues.join(", ")}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
