"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import { CmsMediaPickerModal } from "@/components/admin/cms/cms-media-picker-modal";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { PERMISSIONS, hasPermission } from "@/lib/permissions/permissions";
import { localeDirection, localeLabel, SUPPORTED_LOCALES, type SupportedLocale } from "@/lib/i18n/config";
import { isSafeInformationHref } from "@/lib/information/content";

type Tab = "overview" | "content" | "categories" | "faqs" | "navigation" | "translations" | "review";
type Entity = "document" | "category" | "faq" | "navigation";
type WorkflowAction =
  | "submit_review"
  | "request_changes"
  | "approve"
  | "reject"
  | "publish"
  | "archive"
  | "restore";

type InlineSpan = { text?: string; href?: string; bold?: boolean; italic?: boolean; underline?: boolean };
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
  translations: Array<{ locale: string; title: string; description?: string | null; metadata?: { seoTitle?: string; seoDescription?: string } | null }>;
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
  reviewClassification?: string;
  reviewReason?: string;
  categories: Array<{ id: string; slug: string; title: string }>;
  counts: { sections: number; faqs: number; outgoingRelations: number };
};
type DocumentChoice = Pick<DocumentRow, "id" | "slug" | "title">;
type CategoryAssignments = {
  articles: Array<{ id: string; title: string; slug: string; status: string; displayOrder: number; previousPublishedVersionId: string | null }>;
  faqs: Array<{ id: string; question: string; status: string }>;
};

type Faq = {
  id: string;
  question: string;
  categoryId: string | null;
  documentId: string | null;
  audience: string;
  status: string;
  displayOrder: number;
  updatedAt?: string;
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
    locale: SupportedLocale;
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
  previousPublishedVersionId?: string | null;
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
  sections: number;
  faqs: number;
  navigation: number;
  pendingApproval: number;
  inReview?: number;
  localeCoverage?: Array<{ locale: string; documents: number; sections: number; faqs: number; navigation: number }>;
  statuses: {
    documents: Record<string, number>;
    approvals?: Record<string, number>;
    categories: Record<string, number>;
    faqs: Record<string, number>;
  };
  kindCounts?: Record<string, number>;
  unsupportedDocuments?: number;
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
  localeCoverage?: Array<{ locale: string; documents: number; sections: number; faqs: number; navigation: number }>;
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

type TranslationDashboard = {
  supportedLocales: Array<{ code: SupportedLocale; label: string; nativeLabel: string; direction: "ltr" | "rtl" }>;
  totals: { documents: number; sections: number; categories: number; faqs: number; navigation: number };
  coverage: Array<{
    locale: SupportedLocale;
    total: number;
    translated: number;
    missing: number;
    completion: number;
    draft: number;
    inReview: number;
    approved: number;
    published: number;
    documents: { total: number; translated: number; missing: number };
    sections: { total: number; translated: number; missing: number };
    categories: { total: number; translated: number; missing: number };
    faqs: { total: number; translated: number; missing: number };
    navigation: { total: number; translated: number; missing: number };
  }>;
};

type CategoryFormData = {
  slug: string;
  parentId: string | null;
  audience: string;
  displayOrder: number;
  featured: boolean;
  icon: string;
  translation: { locale: SupportedLocale; title: string; description: string; metaTitle: string; metaDescription: string };
};

type FaqFormData = {
  categoryId: string | null;
  documentId: string | null;
  audience: string;
  displayOrder: number;
  translation: { locale: SupportedLocale; question: string; answer: ContentBlock[] };
};

type NavigationFormData = {
  placement: string;
  categoryId: string | null;
  documentId: string | null;
  href: string;
  audience: string;
  displayOrder: number;
  translation: { locale: SupportedLocale; label: string };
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

function humanize(value: string) {
  return value
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function Label({ value }: { value: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium tracking-wide ${
        statusTone[value] ?? "bg-zinc-100 text-zinc-700"
      }`}
    >
      {humanize(value)}
    </span>
  );
}

function LocaleSelector({ value, onChange }: { value: SupportedLocale; onChange: (locale: SupportedLocale) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs font-medium text-zinc-600">
      <span className="sr-only">Content language</span>
      <select
        aria-label="Content language"
        className="rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs font-medium text-zinc-800"
        value={value}
        onChange={(event) => onChange(event.target.value as SupportedLocale)}
      >
        {SUPPORTED_LOCALES.map((entry) => <option key={entry.code} value={entry.code}>{entry.label}</option>)}
      </select>
      <span className="text-[10px] uppercase tracking-wide text-zinc-400">{localeDirection(value)}</span>
    </label>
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
  id?: string;
  slug: string;
  kind: string;
  audience: string;
  categorySlug?: string | null;
}) {
  if (document.id && document.slug.startsWith("puck-draft-")) {
    return `/admin/information/editor/${document.id}/preview`;
  }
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
    id: document.id,
    slug: document.slug,
    kind: document.kind,
    audience: document.audience,
    categorySlug: document.categories[0]?.category.slug ?? null,
  });
}

function rowPreviewHref(row: DocumentRow) {
  return resolvePreviewPath({
    id: row.id,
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

function mediaSelectionLabel(mediaAssetId: string | null | undefined, emptyLabel: string) {
  return mediaAssetId ? "Existing image selected from the media library" : emptyLabel;
}

function CmsImagePreview({ id, alt = "Selected media" }: { id: string | null | undefined; alt?: string }) {
  const [asset, setAsset] = useState<{ id: string; url: string } | null>(null);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    void fetch(`/api/v1/admin/cms/media/${encodeURIComponent(id)}`, { signal: controller.signal }).then((response) => response.ok ? response.json() : null).then((payload) => { const url = payload?.data?.url ?? payload?.url; if (!controller.signal.aborted && typeof url === "string") setAsset({ id, url }); }).catch(() => {});
    return () => controller.abort();
  }, [id]);
  if (!id || asset?.id !== id) return null;
  return <div className="relative h-44 w-full overflow-hidden rounded-xl bg-zinc-100"><Image src={asset.url} alt={alt} fill unoptimized className="object-cover" /></div>;
}

function sliceInlineSpans(parts: InlineSpan[], start: number, end: number): InlineSpan[] {
  let offset = 0;
  const result: InlineSpan[] = [];
  for (const part of parts) {
    const length = (part.text ?? "").length;
    const from = Math.max(0, start - offset);
    const to = Math.min(length, end - offset);
    if (to > from) result.push({ ...part, text: (part.text ?? "").slice(from, to) });
    offset += length;
  }
  return result;
}

function mergeInlineSpans(parts: InlineSpan[]): InlineSpan[] {
  const result: InlineSpan[] = [];
  for (const part of parts.filter((item) => item.text)) {
    const last = result.at(-1);
    if (last && last.href === part.href && last.bold === part.bold && last.italic === part.italic && last.underline === part.underline) last.text = (last.text ?? "") + part.text;
    else result.push({ ...part });
  }
  return result.length ? result : [{ text: "" }];
}

function formatBlockRange(block: ContentBlock, start: number, end: number, mark: "bold" | "italic" | "underline"): ContentBlock {
  const parts = block.content ?? [{ text: "" }];
  const length = parts.reduce((sum, part) => sum + (part.text ?? "").length, 0);
  const from = start === end ? 0 : start;
  const to = start === end ? length : end;
  const selected = sliceInlineSpans(parts, from, to);
  const enabled = !selected.every((part) => part[mark]);
  return { ...block, content: mergeInlineSpans([...sliceInlineSpans(parts, 0, from), ...selected.map((part) => ({ ...part, [mark]: enabled || undefined })), ...sliceInlineSpans(parts, to, length)]) };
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
        .map((text) => ({ content: [{ text }] }))
        .concat(value.trim() ? [] : [{ content: [{ text: "" }] }]),
    };
  }
  const cleanHref = href !== undefined ? href.trim() : undefined;
  const previous = block.content ?? [{ text: "" }];
  const oldText = previous.map((part) => part.text ?? "").join("");
  let prefix = 0;
  while (prefix < oldText.length && prefix < value.length && oldText[prefix] === value[prefix]) prefix++;
  let suffix = 0;
  while (suffix < oldText.length - prefix && suffix < value.length - prefix && oldText[oldText.length - 1 - suffix] === value[value.length - 1 - suffix]) suffix++;
  const inserted = value.slice(prefix, value.length - suffix);
  const inherited = sliceInlineSpans(previous, Math.max(0, prefix - 1), prefix)[0] ?? previous[0] ?? {};
  return {
    ...block,
    content: mergeInlineSpans([...sliceInlineSpans(previous, 0, prefix), ...(inserted ? [{ ...inherited, text: inserted, ...(cleanHref ? { href: cleanHref } : {}) }] : []), ...sliceInlineSpans(previous, oldText.length - suffix, oldText.length)]),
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
  onSelect,
}: {
  blocks: ContentBlock[];
  onChange: (blocks: ContentBlock[]) => void;
  onSelect?: (index: number) => void;
}) {
  const [imageBlockIndex, setImageBlockIndex] = useState<number | null>(null);
  const [blockQuery, setBlockQuery] = useState("");
  const [insertAfter, setInsertAfter] = useState<number | null>(null);
  const [dragBlock, setDragBlock] = useState<number | null>(null);
  const [removedBlock, setRemovedBlock] = useState<{ block: ContentBlock; index: number } | null>(null);
  const textAreas = useRef<Record<number, HTMLTextAreaElement | null>>({});
  const update = (index: number, block: ContentBlock) =>
    onChange(blocks.map((entry, entryIndex) => (entryIndex === index ? block : entry)));
  const applyMark = (index: number, mark: "bold" | "italic" | "underline") => {
    const field = textAreas.current[index];
    if (!field) return;
    update(index, formatBlockRange(blocks[index], field.selectionStart, field.selectionEnd, mark));
    field.focus();
  };
  const applyLink = (index: number) => {
    const field = textAreas.current[index];
    if (!field || !blocks[index]?.content) return;
    const href = window.prompt("Link destination (internal URL, HTTPS, or email)", blockFirstHref(blocks[index]));
    if (href === null) return;
    if (href.trim() && !isSafeInformationHref(href.trim())) { window.alert("Use an internal URL, HTTPS address, or mailto link."); return; }
    const parts = blocks[index].content ?? [];
    const length = parts.reduce((sum, part) => sum + (part.text ?? "").length, 0);
    const start = field.selectionStart === field.selectionEnd ? 0 : field.selectionStart;
    const end = field.selectionStart === field.selectionEnd ? length : field.selectionEnd;
    update(index, { ...blocks[index], content: mergeInlineSpans([...sliceInlineSpans(parts, 0, start), ...sliceInlineSpans(parts, start, end).map((part) => ({ ...part, href: href.trim() || undefined })), ...sliceInlineSpans(parts, end, length)]) });
  };
  const insert = (block: ContentBlock) => {
    const position = insertAfter === null ? blocks.length : insertAfter + 1;
    onChange([...blocks.slice(0, position), block, ...blocks.slice(position)]);
    setInsertAfter(null);
  };
  const blockOptions: Array<{ label: string; block: ContentBlock }> = [
    { label: "Paragraph", block: { type: "paragraph", content: [{ text: "" }] } },
    { label: "Heading", block: { type: "heading", level: 2, content: [{ text: "" }] } },
    { label: "Bullet list", block: { type: "list", ordered: false, items: [{ content: [{ text: "" }] }] } },
    { label: "Numbered list", block: { type: "list", ordered: true, items: [{ content: [{ text: "" }] }] } },
    { label: "Table", block: { type: "table", headers: ["Column 1", "Column 2"], rows: [["", ""]] } },
    { label: "Image", block: { type: "image", alt: "" } },
    { label: "Accordion", block: { type: "accordion", items: [{ label: "Question", content: [{ type: "paragraph", content: [{ text: "Answer" }] }] }] } },
  ];

  return (
    <div className="space-y-3">
      {blocks.map((block, index) => (
        <div key={`${block.type}-${index}`} onClick={() => { setActiveBlock(index); onSelect?.(index); }} draggable onDragStart={() => setDragBlock(index)} onDragOver={(event) => event.preventDefault()} onDrop={() => { if (dragBlock !== null) onChange(moveArrayItem(blocks, dragBlock, index)); setDragBlock(null); }} onDragEnd={() => setDragBlock(null)} className={`group/block relative rounded-lg border px-3 py-3 transition ${activeBlock === index ? "border-zinc-300 bg-white" : "border-transparent bg-white hover:border-zinc-200"}`}>
          <div className={`absolute -start-2 top-2 z-10 flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-white p-0.5 shadow-sm transition ${activeBlock === index ? "opacity-100" : "opacity-0 group-hover/block:opacity-100 group-focus-within/block:opacity-100"}`}>
            <span className="grid h-7 w-7 cursor-grab place-items-center text-zinc-400" role="img" aria-label="Drag block" title="Drag to reorder">⠿</span>
            <button type="button" onClick={(event) => { event.stopPropagation(); setInsertAfter(index); }} className="grid h-7 w-7 place-items-center rounded text-lg text-zinc-600 hover:bg-zinc-100" aria-label="Insert block below" title="Insert block below">+</button>
            <details className="relative"><summary className="grid h-7 w-7 cursor-pointer list-none place-items-center rounded text-lg text-zinc-600 hover:bg-zinc-100" aria-label="Block actions" title="Block actions">⋯</summary><div className="absolute start-0 top-8 z-20 w-40 rounded-xl border border-zinc-200 bg-white p-1 shadow-xl"><button type="button" disabled={index === 0} onClick={() => onChange(moveArrayItem(blocks, index, index - 1))} className="block w-full rounded-lg px-3 py-2 text-start text-xs hover:bg-zinc-50 disabled:opacity-40">Move up</button><button type="button" disabled={index === blocks.length - 1} onClick={() => onChange(moveArrayItem(blocks, index, index + 1))} className="block w-full rounded-lg px-3 py-2 text-start text-xs hover:bg-zinc-50 disabled:opacity-40">Move down</button><button type="button" onClick={() => onChange([...blocks.slice(0, index + 1), structuredClone(block), ...blocks.slice(index + 1)])} className="block w-full rounded-lg px-3 py-2 text-start text-xs hover:bg-zinc-50">Duplicate</button><button type="button" onClick={() => { setRemovedBlock({ block, index }); onChange(blocks.filter((_, itemIndex) => itemIndex !== index)); setActiveBlock(null); }} className="block w-full rounded-lg px-3 py-2 text-start text-xs text-rose-700 hover:bg-rose-50">Delete</button></div></details>
          </div>
          {block.type === "image" ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="sm:col-span-2"><CmsImagePreview id={typeof block.mediaAssetId === "string" ? block.mediaAssetId : null} alt={block.alt} /></div>
              <div className="flex items-center gap-2 sm:col-span-2">
                <span className="min-w-0 flex-1 truncate text-xs text-zinc-600">{mediaSelectionLabel(typeof block.mediaAssetId === "string" ? block.mediaAssetId : null, "No image selected")}</span>
                <button type="button" onClick={() => setImageBlockIndex(index)} className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium">Choose image</button>
              </div>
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
          ) : block.type === "table" ? (
            <div className="overflow-x-auto"><table className="w-full border-collapse text-sm"><thead><tr>{(block.headers ?? []).map((header, column) => <th key={column} className="border border-zinc-200 p-1"><input className="w-full min-w-24 bg-transparent p-1 font-semibold outline-none" aria-label={`Column ${column + 1} heading`} value={header} onChange={(event) => update(index, { ...block, headers: (block.headers ?? []).map((value, current) => current === column ? event.target.value : value) })} /></th>)}</tr></thead><tbody>{(block.rows ?? []).map((row, rowIndex) => <tr key={rowIndex}>{row.map((cell, column) => <td key={column} className="border border-zinc-200 p-1"><input className="w-full min-w-24 bg-transparent p-1 outline-none" aria-label={`Row ${rowIndex + 1}, column ${column + 1}`} value={cell} onChange={(event) => update(index, { ...block, rows: (block.rows ?? []).map((item, current) => current === rowIndex ? item.map((value, cellIndex) => cellIndex === column ? event.target.value : value) : item) })} /></td>)}</tr>)}</tbody></table><div className="mt-2 flex gap-3 text-xs"><button type="button" onClick={() => update(index, { ...block, headers: [...(block.headers ?? []), `Column ${(block.headers?.length ?? 0) + 1}`], rows: (block.rows ?? []).map((row) => [...row, ""]) })}>+ Column</button><button type="button" onClick={() => update(index, { ...block, rows: [...(block.rows ?? []), Array(block.headers?.length ?? 0).fill("")] })}>+ Row</button></div></div>
          ) : block.type === "accordion" ? (
            <div className="space-y-3">{((block.items ?? []) as AccordionItemNode[]).map((item, itemIndex) => <div key={itemIndex} className="rounded-lg border border-zinc-200 p-3"><input className="w-full bg-transparent font-medium outline-none" aria-label={`Accordion question ${itemIndex + 1}`} value={item.label ?? ""} onChange={(event) => update(index, { ...block, items: ((block.items ?? []) as AccordionItemNode[]).map((entry, current) => current === itemIndex ? { ...entry, label: event.target.value } : entry) })} /><textarea className="mt-2 w-full resize-y bg-transparent text-sm outline-none" aria-label={`Accordion answer ${itemIndex + 1}`} value={(item.content ?? []).map(blockText).join("\n")} onChange={(event) => update(index, { ...block, items: ((block.items ?? []) as AccordionItemNode[]).map((entry, current) => current === itemIndex ? { ...entry, content: [{ type: "paragraph", content: [{ text: event.target.value }] }] } : entry) })} /></div>)}<button type="button" className="text-xs font-medium" onClick={() => update(index, { ...block, items: [...((block.items ?? []) as AccordionItemNode[]), { label: "", content: [{ type: "paragraph", content: [{ text: "" }] }] }] })}>+ Question</button></div>
          ) : (
            <div className="space-y-2">
              <textarea
                ref={(element) => { textAreas.current[index] = element; }}
                className={`w-full resize-y border-0 bg-transparent p-1 leading-7 text-zinc-800 outline-none placeholder:text-zinc-300 ${block.type === "heading" ? "min-h-12 text-xl font-semibold text-zinc-950" : "min-h-16 text-base"}`}
                value={blockText(block)}
                placeholder={block.type === "heading" ? "Heading…" : block.type === "list" ? "One item per line…" : "Start writing…"}
                onChange={(event) => update(index, replaceBlockText(block, event.target.value))}
                onKeyDown={(event) => { if ((event.ctrlKey || event.metaKey) && ["b", "i", "u"].includes(event.key.toLowerCase())) { event.preventDefault(); applyMark(index, event.key.toLowerCase() === "b" ? "bold" : event.key.toLowerCase() === "i" ? "italic" : "underline"); } }}
                aria-label={`${block.type} content`}
              />
              {(block.type === "paragraph" || block.type === "heading") && (
                <><div className="flex flex-wrap gap-1" role="toolbar" aria-label="Text formatting"><button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => applyMark(index, "bold")} className="rounded border border-zinc-200 px-2 py-1 text-xs font-bold" title="Bold (Ctrl+B)">B</button><button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => applyMark(index, "italic")} className="rounded border border-zinc-200 px-2 py-1 text-xs italic" title="Italic (Ctrl+I)">I</button><button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => applyMark(index, "underline")} className="rounded border border-zinc-200 px-2 py-1 text-xs underline" title="Underline (Ctrl+U)">U</button><button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => applyLink(index)} className="rounded border border-zinc-200 px-2 py-1 text-xs" title="Add link">Link</button></div>{(block.content ?? []).some((part) => part.bold || part.italic || part.underline || part.href) && <p className="rounded-lg bg-zinc-50 px-3 py-2 text-sm leading-6" aria-label="Formatted text preview">{(block.content ?? []).map((part, partIndex) => <span key={partIndex} className={`${part.bold ? "font-semibold" : ""} ${part.italic ? "italic" : ""} ${part.underline || part.href ? "underline" : ""}`}>{part.text}</span>)}</p>}</>
              )}
              {block.type === "heading" && <select className="rounded-lg border border-zinc-200 px-2 py-1 text-xs" aria-label="Heading size" value={block.level ?? 2} onChange={(event) => update(index, { ...block, level: Number(event.target.value) })}><option value={2}>Large heading</option><option value={3}>Medium heading</option><option value={4}>Small heading</option></select>}
              {block.type === "list" && <button type="button" className="rounded-lg border border-zinc-200 px-2 py-1 text-xs" onClick={() => update(index, { ...block, ordered: !block.ordered })}>{block.ordered ? "Numbered list" : "Bullet list"} · Switch</button>}
            </div>
          )}
          <button type="button" onClick={() => setInsertAfter(index)} className="mt-2 text-xs font-medium text-zinc-500 hover:text-zinc-950">+ Insert block below</button>
        </div>
      ))}
      {removedBlock && <div role="status" className="flex items-center justify-between rounded-lg bg-zinc-100 px-3 py-2 text-sm">Block removed <button type="button" className="font-semibold underline" onClick={() => { onChange([...blocks.slice(0, removedBlock.index), removedBlock.block, ...blocks.slice(removedBlock.index)]); setRemovedBlock(null); }}>Undo</button></div>}
      <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-3"><input className="w-full bg-transparent text-sm outline-none" value={blockQuery} onChange={(event) => setBlockQuery(event.target.value)} placeholder={insertAfter === null ? "Search blocks to add…" : `Insert below block ${insertAfter + 1}…`} aria-label="Search blocks" /><div className="mt-2 flex flex-wrap gap-2">{blockOptions.filter((option) => option.label.toLowerCase().includes(blockQuery.toLowerCase())).map((option) => <button key={option.label} type="button" className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-zinc-100" onClick={() => { insert(structuredClone(option.block)); setBlockQuery(""); }}>+ {option.label}</button>)}</div></div>
      <CmsMediaPickerModal isOpen={imageBlockIndex !== null} onClose={() => setImageBlockIndex(null)} currentUrl={undefined} title="Select content image" onSelect={(asset) => {
        if (imageBlockIndex !== null && blocks[imageBlockIndex]?.type === "image") update(imageBlockIndex, { ...blocks[imageBlockIndex], mediaAssetId: asset.id });
        setImageBlockIndex(null);
      }} />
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

function buildDocumentFormState(source: Detail | null, locale: SupportedLocale): DocumentFormState {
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

function DocumentFaqRow({ faq, locale, disabled, onSave, onMove, onWorkflow, onRemove, canPublish = false, canArchive = false, first, last }: { faq: Faq | null; locale: SupportedLocale; disabled: boolean; onSave: (question: string, answer: string) => void; onMove?: (direction: number) => void; onWorkflow?: (action: WorkflowAction) => void; onRemove?: () => void; canPublish?: boolean; canArchive?: boolean; first: boolean; last: boolean }) {
  const translated = faq ? exactTranslation(faq.translations, locale) : undefined;
  const [question, setQuestion] = useState(translated?.question ?? "");
  const [answer, setAnswer] = useState((translated?.answer ?? []).map(blockText).join("\n"));
  return <div className="rounded-xl border border-zinc-200 p-4" dir={localeDirection(locale)}><div className="flex gap-2"><input className="min-w-0 flex-1 bg-transparent text-sm font-semibold outline-none placeholder:text-zinc-400" value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Add a question…" aria-label="FAQ question" disabled={disabled} />{faq && onMove && <div className="flex gap-1"><button type="button" disabled={disabled || first} onClick={() => onMove(-1)} className="rounded border border-zinc-200 px-2 text-xs disabled:opacity-30" aria-label="Move FAQ up">↑</button><button type="button" disabled={disabled || last} onClick={() => onMove(1)} className="rounded border border-zinc-200 px-2 text-xs disabled:opacity-30" aria-label="Move FAQ down">↓</button></div>}</div><textarea className="mt-2 min-h-20 w-full resize-y bg-transparent text-sm leading-6 text-zinc-600 outline-none placeholder:text-zinc-400" value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="Write the answer…" aria-label="FAQ answer" disabled={disabled} /><div className="mt-2 flex flex-wrap items-center gap-3"><button type="button" disabled={disabled || !question.trim()} onClick={() => onSave(question, answer)} className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium disabled:opacity-40">{faq ? "Save question" : "+ Add question"}</button>{faq && <span className="text-xs text-zinc-500">{humanize(faq.status)}</span>}{faq?.status === "DRAFT" && onWorkflow && <button type="button" onClick={() => onWorkflow("submit_review")} className="text-xs font-medium underline">Send to review</button>}{faq?.status === "IN_REVIEW" && onWorkflow && canPublish && <button type="button" onClick={() => onWorkflow("publish")} className="text-xs font-medium text-emerald-700 underline">Publish question</button>}{faq && onRemove ? <button type="button" disabled={disabled} onClick={onRemove} className="text-xs font-medium text-rose-700 underline">Remove from draft</button> : faq && faq.status !== "ARCHIVED" && onWorkflow && canArchive && <button type="button" onClick={() => onWorkflow("archive")} className="text-xs font-medium text-rose-700 underline">Archive</button>}</div></div>;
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
  onCreated,
  onDiscard,
}: {
  detail: Detail | null;
  categories: Category[];
  documents: DocumentChoice[];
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
  onCreated: (id: string) => void;
  onDiscard: (id: string) => Promise<void>;
}) {
  const [locale, setLocale] = useState<SupportedLocale>("en");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [mediaTarget, setMediaTarget] = useState<"hero" | number | null>(null);
  const [device, setDevice] = useState<"desktop" | "tablet" | "mobile">("desktop");
  const [mobilePanel, setMobilePanel] = useState<"edit" | "settings">("edit");
  const [previewFullscreen, setPreviewFullscreen] = useState(false);
  const [activeSection, setActiveSection] = useState<number | null>(null);
  const [previewVersion, setPreviewVersion] = useState(0);
  const [collapsedSections, setCollapsedSections] = useState<string[]>([]);
  const [outlineOpen, setOutlineOpen] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(true);
  const [editorTab, setEditorTab] = useState<"content" | "settings" | "relations" | "history">("content");
  const [selectedBlock, setSelectedBlock] = useState<{ section: number; block: number } | null>(null);
  const [categoryQuery, setCategoryQuery] = useState("");
  const [relationQuery, setRelationQuery] = useState("");
  const [faqBusy, setFaqBusy] = useState(false);
  const [faqSearch, setFaqSearch] = useState("");
  const [faqChoices, setFaqChoices] = useState<Faq[]>([]);
  const [dragSection, setDragSection] = useState<number | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "error">("idle");
  const saveLock = useRef(false);
  const saveInFlight = useRef<Promise<boolean> | null>(null);
  const [revisions, setRevisions] = useState<Array<{ id: string; status: string; updatedAt: string; publishedAt: string | null; version: unknown; editorId: unknown; snapshot: boolean }>>([]);
  const [form, setForm] = useState<DocumentFormState>(() =>
    buildDocumentFormState(detail, "en")
  );
  const [savedSnapshot, setSavedSnapshot] = useState(() =>
    JSON.stringify(buildDocumentFormState(detail, "en"))
  );
  const undoStack = useRef<string[]>([]);
  const redoStack = useRef<string[]>([]);
  const lastFormSnapshot = useRef(JSON.stringify(form));
  const historyAction = useRef(false);
  const [historyCounts, setHistoryCounts] = useState({ undo: 0, redo: 0 });
  const hasUnsavedChanges = JSON.stringify(form) !== savedSnapshot;

  useEffect(() => {
    const next = JSON.stringify(form);
    if (next === lastFormSnapshot.current) return;
    if (!historyAction.current) {
      undoStack.current.push(lastFormSnapshot.current);
      if (undoStack.current.length > 60) undoStack.current.shift();
      redoStack.current = [];
    }
    historyAction.current = false;
    lastFormSnapshot.current = next;
    setHistoryCounts({ undo: undoStack.current.length, redo: redoStack.current.length });
  }, [form]);

  const undo = () => {
    const previous = undoStack.current.pop();
    if (!previous) return;
    redoStack.current.push(JSON.stringify(form));
    historyAction.current = true;
    setForm(JSON.parse(previous) as DocumentFormState);
    setHistoryCounts({ undo: undoStack.current.length, redo: redoStack.current.length });
  };
  const redo = () => {
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current.push(JSON.stringify(form));
    historyAction.current = true;
    setForm(JSON.parse(next) as DocumentFormState);
    setHistoryCounts({ undo: undoStack.current.length, redo: redoStack.current.length });
  };

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!hasUnsavedChanges) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    if (editorTab !== "content") return;
    const nodes = form.sections.map((_, index) => document.getElementById(`editor-section-${index}`)).filter((node): node is HTMLElement => Boolean(node));
    if (!nodes.length) return;
    const observer = new IntersectionObserver((entries) => {
      const active = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (active) setActiveSection(Number(active.target.id.replace("editor-section-", "")));
    }, { rootMargin: "-90px 0px -55% 0px", threshold: [0, 0.2, 0.5] });
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [editorTab, form.sections.length]);

  useEffect(() => {
    if (!previewFullscreen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setPreviewFullscreen(false); };
    window.addEventListener("keydown", onKeyDown);
    return () => { document.body.style.overflow = previous; window.removeEventListener("keydown", onKeyDown); };
  }, [previewFullscreen]);

  useEffect(() => {
    const canonicalId = detail?.previousPublishedVersionId || detail?.id;
    if (!canonicalId) return;
    let active = true;
    void request<{ revisions: typeof revisions }>(`/api/v1/admin/information/${encodeURIComponent(canonicalId)}/revisions`).then((result) => { if (active) setRevisions(result.revisions); }).catch(() => {});
    return () => { active = false; };
  }, [detail?.id, detail?.previousPublishedVersionId]);

  useEffect(() => {
    if (editorTab !== "relations" || !detail || faqSearch.trim().length < 2) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void request<{ items: Faq[] }>(`/api/v1/admin/information?view=faqs&page=1&limit=15&query=${encodeURIComponent(faqSearch.trim())}`).then((result) => { if (active) setFaqChoices(result.items.filter((item) => !detail.faqs.some((assigned) => assigned.id === item.id))); }).catch(() => {});
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [editorTab, detail, faqSearch]);

  const switchLocale = (nextLocale: SupportedLocale) => {
    if (nextLocale === locale) return;
    if (saving || faqBusy) return;
    if (hasUnsavedChanges && !window.confirm("Switch language and discard unsaved changes?")) return;
    setLocale(nextLocale);
    setError(null);
    setSuccess(null);
    if (detail) {
      const nextForm = buildDocumentFormState(detail, nextLocale);
      lastFormSnapshot.current = JSON.stringify(nextForm);
      undoStack.current = [];
      redoStack.current = [];
      setHistoryCounts({ undo: 0, redo: 0 });
      setForm(nextForm);
      setSavedSnapshot(JSON.stringify(nextForm));
    } else {
      setForm((current) => ({
        ...current,
        translation: { ...current.translation, locale: nextLocale },
      }));
    }
  };

  const patch = (data: Partial<DocumentFormState>) => {
    setSaveState("idle");
    setForm((current) => ({ ...current, ...data }));
  };

  const setTranslation = (data: Partial<DocumentFormState["translation"]>) => {
    setSaveState("idle");
    setForm((current) => ({ ...current, translation: { ...current.translation, ...data } }));
  };

  const moveSection = (from: number, to: number) => {
    patch({
      sections: moveArrayItem(form.sections, from, to).map((section, idx) => ({
        ...section,
        displayOrder: idx,
      })),
    });
  };

  const saveFaq = async (faq: Faq | null, question: string, answer: string, order: number) => {
    if (!detail || faqBusy || !question.trim()) return;
    setFaqBusy(true);
    setError(null);
    try {
      await request(faq ? `/api/v1/admin/information/${faq.id}` : "/api/v1/admin/information", {
        method: faq ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "faq", data: { documentId: detail.id, categoryId: faq?.categoryId ?? null, audience: detail.audience, displayOrder: order, translation: { locale, question: question.trim(), answer: [{ type: "paragraph", content: [{ text: answer }] }] } } }),
      });
      await onSaved();
      setPreviewVersion((value) => value + 1);
      setSuccess("FAQ saved to the working draft.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not save FAQ"); }
    finally { setFaqBusy(false); }
  };
  const attachFaq = async (faqId: string) => {
    if (!detail || faqBusy || detail.status !== "DRAFT") return;
    setFaqBusy(true);
    try {
      await request(`/api/v1/admin/information/${detail.id}/faqs`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sourceFaqId: faqId }) });
      await onSaved();
      setFaqSearch("");
      setFaqChoices([]);
      setSuccess("Question copied into this private working draft.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not add question"); }
    finally { setFaqBusy(false); }
  };
  const detachFaq = async (faqId: string) => {
    if (!detail || faqBusy || detail.status !== "DRAFT" || !window.confirm("Remove this question from the working draft?")) return;
    setFaqBusy(true);
    try {
      await request(`/api/v1/admin/information/${detail.id}/faqs`, { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ faqId }) });
      await onSaved();
      setSuccess("Question removed from this private draft.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not remove question"); }
    finally { setFaqBusy(false); }
  };
  const moveFaq = async (faq: Faq, direction: number) => {
    if (!detail || faqBusy) return;
    const ordered = detail.faqs.slice().sort((a, b) => a.displayOrder - b.displayOrder);
    const position = ordered.findIndex((item) => item.id === faq.id);
    const other = ordered[position + direction];
    if (!other) return;
    setFaqBusy(true);
    setError(null);
    try {
      for (const [item, displayOrder] of [[faq, other.displayOrder], [other, faq.displayOrder]] as const) {
        const translation = exactTranslation(item.translations, locale) ?? exactTranslation(item.translations, "en");
        await request(`/api/v1/admin/information/${item.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entity: "faq", data: { documentId: detail.id, categoryId: item.categoryId, audience: item.audience, displayOrder, translation: { locale: translation?.locale ?? locale, question: translation?.question ?? item.question, answer: translation?.answer ?? [{ type: "paragraph", content: [{ text: "" }] }] } } }) });
      }
      await onSaved();
      setPreviewVersion((value) => value + 1);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not reorder questions"); }
    finally { setFaqBusy(false); }
  };

  const saveImpl = async (): Promise<boolean> => {
    if (saveLock.current) return false;
    saveLock.current = true;
    setSaveState("idle");
    setError(null);
    setSuccess(null);
    if (detail?.status === "PUBLISHED") {
      setError("This page is live. Create a protected draft copy before editing its content.");
      saveLock.current = false;
      return false;
    }
    if (!form.slug.trim() || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(form.slug.trim())) {
      setError("Enter a valid URL slug using lowercase words separated by hyphens (for example, booking-help).");
      saveLock.current = false;
      return false;
    }
    if (!form.translation.title.trim()) {
      setError(
        `Enter a ${localeLabel(locale)} title before saving this translation.`
      );
      saveLock.current = false;
      return false;
    }
    if (form.kind === "ARTICLE" && form.categoryIds.length === 0) {
      setError("Assign at least one Help Center or Hosting Resources category for this article.");
      saveLock.current = false;
      return false;
    }
    setSaving(true);
    const snapshot = JSON.stringify(form);
    try {
      const endpoint = detail ? `/api/v1/admin/information/${detail.id}` : "/api/v1/admin/information";
      const method = detail ? "PUT" : "POST";
      const saved = await request<Detail>(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "document", data: form }),
      });
      setSavedSnapshot(snapshot);
      await onSaved();
      setPreviewVersion((value) => value + 1);
      if (detail) {
      setSuccess(`Saved ${localeLabel(locale)} draft to the database.`);
      } else {
        onCreated(saved.id);
      }
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the document");
      setSaveState("error");
      return false;
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  };

  const save = (): Promise<boolean> => {
    if (saveInFlight.current) return saveInFlight.current;
    const task = saveImpl();
    saveInFlight.current = task;
    void task.finally(() => { if (saveInFlight.current === task) saveInFlight.current = null; });
    return task;
  };

  const showPreview = async () => {
    if (saveInFlight.current && !(await saveInFlight.current)) return;
    if (hasUnsavedChanges && !(await save())) return;
    setPreviewFullscreen(true);
  };

  useEffect(() => {
    if (!detail || !canEdit || detail.status !== "DRAFT" || !hasUnsavedChanges || saving || saveState === "error" || !form.translation.title.trim() || !form.slug.trim() || (form.kind === "ARTICLE" && !form.categoryIds.length)) return;
    const timer = window.setTimeout(() => { void save(); }, 3500);
    return () => window.clearTimeout(timer);
    // The timer is reset by form and savedSnapshot changes; save runs on the captured draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, savedSnapshot, detail?.id, detail?.status, canEdit, saving, saveState]);

  const frameUrl = detail ? `/admin/information-preview/document/${encodeURIComponent(detail.id)}?locale=${locale}` : "";
  const isUnsupported = detail?.reviewClassification === "UNSUPPORTED";
  const closeEditor = () => {
    if (hasUnsavedChanges && !window.confirm("You have unsaved local changes. Close without saving?")) return;
    onClose();
  };
  const workflowAction: WorkflowAction | null = !detail || isUnsupported ? null : detail.status === "DRAFT" && canEdit ? "submit_review" : detail.status === "IN_REVIEW" && canPublish ? detail.approvalStatus === "APPROVED" ? "publish" : "approve" : null;
  const workflowLabel = workflowAction === "submit_review" ? "Submit for review" : workflowAction === "approve" ? "Approve" : workflowAction === "publish" ? "Publish changes" : null;
  const publicationLabel = !detail ? "New draft" : detail.status === "PUBLISHED" ? "Published" : detail.status === "IN_REVIEW" ? detail.approvalStatus === "APPROVED" ? "Approved for publishing" : "Awaiting review" : detail.status === "ARCHIVED" ? "Archived" : "Draft";
  const showSettings = settingsOpen && (selectedBlock !== null || editorTab !== "content" || mobilePanel === "settings");
  const runWorkflow = async () => {
    if (!detail || !workflowAction) return;
    if (hasUnsavedChanges && !(await save())) return;
    onTransition("document", detail, workflowAction, onSaved);
  };

  return (
    <div className={`fixed inset-0 z-[100] overflow-y-auto bg-zinc-50 ${previewFullscreen ? "overflow-hidden" : ""}`}>
      <div className="min-h-screen bg-white">
        <div className="sticky top-0 z-20 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-zinc-200 bg-white/95 px-3 py-2 backdrop-blur sm:px-5 xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3"><button type="button" onClick={closeEditor} aria-label="Back to content library" title="Back to content library" className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-xl hover:bg-zinc-100">←</button><div className="min-w-0"><h2 className="truncate text-sm font-semibold text-zinc-950">{form.translation.title || "Untitled page"}</h2><p className="flex items-center gap-1.5 text-[11px] text-zinc-500" role="status"><span className="font-medium">{publicationLabel}</span><span aria-hidden>·</span><span>{saving ? "Saving…" : saveState === "error" ? "Save failed" : hasUnsavedChanges ? "Unsaved changes" : "All changes saved"}</span></p></div></div>
          <div className="order-3 col-span-2 flex items-center justify-center gap-1 xl:order-none xl:col-span-1"><button type="button" onClick={undo} disabled={!historyCounts.undo} aria-label="Undo" title="Undo" className="grid h-9 w-9 place-items-center rounded-lg text-xl hover:bg-zinc-100 disabled:opacity-30">↶</button><button type="button" onClick={redo} disabled={!historyCounts.redo} aria-label="Redo" title="Redo" className="grid h-9 w-9 place-items-center rounded-lg text-xl hover:bg-zinc-100 disabled:opacity-30">↷</button><span className="mx-1 h-5 w-px bg-zinc-200" aria-hidden /><LocaleSelector value={locale} onChange={switchLocale} /></div>
          <div className="flex items-center justify-end gap-1.5 sm:gap-2">{canPreview && detail && <button type="button" onClick={() => void showPreview()} className="rounded-lg border border-zinc-300 px-2.5 py-2 text-xs font-medium hover:bg-zinc-50 sm:px-3 sm:text-sm">Preview</button>}<button type="button" onClick={() => void save()} disabled={saving || detail?.status === "PUBLISHED" || !(detail ? canEdit : canCreate)} className="rounded-lg border border-zinc-300 px-2.5 py-2 text-xs font-medium hover:bg-zinc-50 disabled:opacity-40 sm:px-3 sm:text-sm">{saving ? "Saving…" : "Save draft"}</button>{workflowAction && <button type="button" onClick={() => void runWorkflow()} disabled={saving || faqBusy} title={hasUnsavedChanges ? "Current edits will be saved first" : undefined} className="hidden rounded-lg bg-zinc-950 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40 sm:block">{workflowLabel}</button>}<details className="group relative"><summary className="grid h-9 w-9 cursor-pointer list-none place-items-center rounded-lg text-xl hover:bg-zinc-100" aria-label="More editor actions" title="More editor actions">⋯</summary><div className="absolute end-0 top-11 z-30 w-60 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl">{workflowAction && <button type="button" onClick={() => void runWorkflow()} className="block w-full rounded-lg px-3 py-2 text-start text-sm hover:bg-zinc-50 sm:hidden">{workflowLabel}</button>}<button type="button" onClick={() => setOutlineOpen((value) => !value)} className="block w-full rounded-lg px-3 py-2 text-start text-sm hover:bg-zinc-50">{outlineOpen ? "Hide" : "Show"} page outline</button><button type="button" onClick={() => setSettingsOpen((value) => !value)} className="block w-full rounded-lg px-3 py-2 text-start text-sm hover:bg-zinc-50">{settingsOpen ? "Hide" : "Show"} settings</button><button type="button" onClick={() => setEditorTab("history")} className="block w-full rounded-lg px-3 py-2 text-start text-sm hover:bg-zinc-50">Revision history</button>{detail?.previousPublishedVersionId && <a href={`/admin/information-preview/document/${detail.previousPublishedVersionId}`} target="_blank" rel="noreferrer" className="block rounded-lg px-3 py-2 text-sm hover:bg-zinc-50">View published page</a>}{detail?.status === "PUBLISHED" && canEdit && <button type="button" onClick={() => { void request<Detail>(`/api/v1/admin/information/${encodeURIComponent(detail.id)}/working-draft`, { method: "POST" }).then((draft) => onCreated(draft.id)).catch((cause) => setError(cause instanceof Error ? cause.message : "Could not open working draft")); }} className="block w-full rounded-lg px-3 py-2 text-start text-sm hover:bg-zinc-50">Edit as working draft</button>}{detail?.previousPublishedVersionId && detail.status !== "ARCHIVED" && canEdit && <button type="button" onClick={() => { if (window.confirm("Discard this unpublished working draft?")) void onDiscard(detail.id); }} className="block w-full rounded-lg px-3 py-2 text-start text-sm text-rose-700 hover:bg-rose-50">Discard draft</button>}</div></details></div>
        </div>

        <div className="border-b border-zinc-200 px-5 pt-3 lg:hidden">
          <div className="flex rounded-xl bg-zinc-100 p-1" role="tablist" aria-label="Editor and preview">
            <button type="button" role="tab" aria-selected={mobilePanel === "edit"} onClick={() => setMobilePanel("edit")} className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium ${mobilePanel === "edit" ? "bg-white text-zinc-950 shadow-sm" : "text-zinc-600"}`}>Edit</button>
            <button type="button" role="tab" aria-selected={mobilePanel === "settings"} onClick={() => setMobilePanel("settings")} className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium ${mobilePanel === "settings" ? "bg-white text-zinc-950 shadow-sm" : "text-zinc-600"}`}>Settings</button>
          </div>
        </div>

        <div className={`mx-auto grid max-w-[1800px] gap-5 p-4 sm:p-6 ${outlineOpen && showSettings ? "xl:grid-cols-[230px_minmax(0,1fr)_310px]" : outlineOpen ? "xl:grid-cols-[230px_minmax(0,1fr)]" : showSettings ? "xl:grid-cols-[minmax(0,1fr)_310px]" : "xl:grid-cols-1"}`}>
          {outlineOpen && <nav aria-label="Page outline" className="hidden self-start rounded-2xl border border-zinc-200 bg-white p-3 xl:sticky xl:top-24 xl:block">
            <p className="px-2 pb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">Page structure</p>
            <button type="button" onClick={() => { setEditorTab("content"); document.getElementById("editor-hero")?.scrollIntoView({ behavior: "smooth" }); }} className="w-full rounded-lg px-2 py-2 text-start text-sm font-medium hover:bg-zinc-100">Page header</button>
            {form.sections.map((section, index) => <button key={section.id ?? section.key} type="button" draggable onDragStart={() => setDragSection(index)} onDragOver={(event) => event.preventDefault()} onDrop={() => { if (dragSection !== null) moveSection(dragSection, index); setDragSection(null); }} onDragEnd={() => setDragSection(null)} onClick={() => { setEditorTab("content"); setSelectedBlock(null); setSelectedSection(index); setCollapsedSections((current) => current.filter((key) => key !== section.key)); window.setTimeout(() => document.getElementById(`editor-section-${index}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 0); }} className={`flex w-full items-center gap-2 rounded-lg px-2 py-2 text-start text-sm transition ${activeSection === index ? "bg-zinc-100 font-semibold text-zinc-950" : "text-zinc-600 hover:bg-zinc-50"}`}><span className="text-zinc-400" aria-hidden>⠿</span><span className="truncate">{section.heading || `Section ${index + 1}`}</span></button>)}
            <button type="button" onClick={() => patch({ sections: [...form.sections, { key: `section-${crypto.randomUUID().slice(0, 8)}`, kind: "RICH_TEXT", displayOrder: form.sections.length, imageMediaAssetId: null, heading: "", content: [{ type: "paragraph", content: [{ text: "" }] }] }] })} className="mt-3 w-full rounded-lg border border-dashed border-zinc-300 px-2 py-2 text-start text-sm font-medium hover:bg-zinc-50">+ Add section</button>
          </nav>}
          <div className={`${mobilePanel === "settings" ? "hidden lg:block" : "block"} space-y-6`}>
            <div className="flex flex-wrap gap-1 border-b border-zinc-200 pb-3" role="tablist" aria-label="Editor sections">{(["content", "settings", "relations", "history"] as const).map((tab) => <button key={tab} type="button" role="tab" aria-selected={editorTab === tab} onClick={() => setEditorTab(tab)} className={`rounded-lg px-3 py-2 text-sm font-medium capitalize ${editorTab === tab ? "bg-zinc-950 text-white" : "text-zinc-600 hover:bg-zinc-100"}`}>{tab === "relations" ? "Categories & links" : tab}</button>)}</div>
            {editorTab === "content" && <div id="editor-hero" dir={localeDirection(locale)} className="bg-white px-5 py-12 sm:px-10 sm:py-16">
              <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-zinc-500">Page header · {localeLabel(locale)}</p>
              <input className="w-full border-0 bg-transparent p-0 text-3xl font-bold tracking-tight text-zinc-950 outline-none placeholder:text-zinc-300 sm:text-5xl" aria-label="Page title" placeholder="Page title" value={form.translation.title} onChange={(event) => setTranslation({ title: event.target.value })} />
              <textarea className="mt-5 min-h-20 w-full resize-none border-0 bg-transparent p-0 text-base leading-7 text-zinc-600 outline-none placeholder:text-zinc-300" aria-label="Page description" placeholder="Add a page description…" value={form.translation.excerpt} onChange={(event) => setTranslation({ excerpt: event.target.value })} />
              <CmsImagePreview id={form.heroMediaAssetId} alt={form.translation.title} />
              <div className="mt-4 flex flex-wrap items-center gap-3 text-sm opacity-60 transition hover:opacity-100 focus-within:opacity-100"><button type="button" className="rounded-lg border border-zinc-300 px-3 py-2 font-medium" onClick={() => setMediaTarget("hero")}>{form.heroMediaAssetId ? "Change hero image" : "+ Add hero image"}</button>{form.heroMediaAssetId && <button type="button" className="text-rose-700" onClick={() => patch({ heroMediaAssetId: null })}>Remove image</button>}</div>
            </div>}
            {editorTab === "settings" && <div className="rounded-2xl border border-zinc-200 p-4">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-medium text-zinc-900">Page settings and translation</h3>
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

              {detail && locale !== "en" && (
                <aside className="mb-4 rounded-xl border border-sky-200 bg-sky-50/60 p-3 text-sm text-sky-950" aria-label="English source reference">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-sky-700">English source reference</p>
                  <p className="mt-1 font-medium">{exactTranslation(detail.translations, "en")?.title ?? detail.slug}</p>
                  {exactTranslation(detail.translations, "en")?.excerpt ? <p className="mt-1 text-xs leading-5 text-sky-800">{exactTranslation(detail.translations, "en")?.excerpt}</p> : null}
                </aside>
              )}

              <div className="mt-4" dir={localeDirection(locale)}>
                <label className={labelClass}>
                  Title ({localeLabel(locale)})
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
                  <div />
                </div>
                <label className={`${labelClass} mt-3`}>Hero description (optional)</label>
                <textarea
                  className={`${inputClass} min-h-20`}
                  value={form.translation.heroDescription}
                  onChange={(event) => setTranslation({ heroDescription: event.target.value })}
                />
              </div>

              <details className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2">
                <summary className="cursor-pointer text-sm font-medium text-zinc-800">Advanced settings</summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div><label className={labelClass}>URL slug</label><input className={inputClass} value={form.slug} placeholder="for-example-booking-help" onChange={(event) => patch({ slug: event.target.value.toLowerCase().replace(/\s+/g, "-") })} /></div>
                  <div><label className={labelClass}>Audience</label><select className={inputClass} value={form.audience} onChange={(event) => patch({ audience: event.target.value })}><option value="PUBLIC">Public</option><option value="GUEST">Guest</option><option value="HOST">Host</option></select></div>
                  <div><label className={labelClass}>Content type</label><select className={inputClass} value={form.kind} onChange={(event) => patch({ kind: event.target.value })}><option value="ARTICLE">Article</option><option value="LANDING">Landing page</option><option value="POLICY">Policy</option></select></div>
                  <div><label className={labelClass}>Display order</label><input className={inputClass} type="number" value={form.displayOrder} onChange={(event) => patch({ displayOrder: Number(event.target.value) })} /></div>
                  <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2"><input type="checkbox" checked={form.featured} onChange={(event) => patch({ featured: event.target.checked })} />Feature this content</label>
                  <div><label className={labelClass}>SEO meta title (optional)</label><input className={inputClass} value={form.translation.metaTitle} onChange={(event) => setTranslation({ metaTitle: event.target.value })} /></div>
                  <div><label className={labelClass}>SEO meta description (optional)</label><textarea className={`${inputClass} min-h-16`} value={form.translation.metaDescription} onChange={(event) => setTranslation({ metaDescription: event.target.value })} /></div>
                </div>
              </details>

              <div className="mt-4">
                <label className={labelClass}>Hero image</label>
                <div className="flex gap-2">
                  <input
                    readOnly
                    className={`${inputClass} bg-zinc-50`}
                    value={mediaSelectionLabel(form.heroMediaAssetId, "No image selected")}
                  />
                  <button
                    type="button"
                    onClick={() => setMediaTarget("hero")}
                    className="shrink-0 rounded-xl border border-zinc-300 px-3 text-sm font-medium"
                  >
                    Choose image
                  </button>
                  {form.heroMediaAssetId && <button type="button" onClick={() => patch({ heroMediaAssetId: null })} className="shrink-0 text-xs text-rose-700 hover:underline">Remove</button>}
                </div>
              </div>
            </div>}

            {editorTab === "relations" && <div className="rounded-2xl border border-zinc-200 p-4">
              <h3 className="font-medium text-zinc-900">Categories & related resources</h3>
              <p className="mt-1 text-xs text-zinc-500">
                Assignments determine where articles appear in Help Center and Hosting Resources. Only approved, published related items appear publicly.
              </p>
              <input className={`${inputClass} mt-3`} value={categoryQuery} onChange={(event) => setCategoryQuery(event.target.value)} placeholder="Search categories" aria-label="Search categories" />
              <div className="mt-3 grid max-h-48 gap-2 overflow-y-auto rounded-xl bg-zinc-50 p-3 sm:grid-cols-2">
                {categories.filter((category) => category.title.toLowerCase().includes(categoryQuery.toLowerCase()) || form.categoryIds.includes(category.id)).map((category) => (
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
              <label className={`${labelClass} mt-4`}>Related articles and policies</label>
              <input className={inputClass} value={relationQuery} onChange={(event) => setRelationQuery(event.target.value)} placeholder="Search by title or URL" aria-label="Search related resources" />
              <div className="mt-2 max-h-56 space-y-1 overflow-y-auto rounded-xl border border-zinc-200 p-2">{documents.filter((item) => item.id !== detail?.id && (item.title.toLowerCase().includes(relationQuery.toLowerCase()) || item.slug.includes(relationQuery.toLowerCase()) || form.relatedDocumentIds.includes(item.id))).map((item) => <label key={item.id} className="flex gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-zinc-50"><input type="checkbox" checked={form.relatedDocumentIds.includes(item.id)} onChange={(event) => patch({ relatedDocumentIds: event.target.checked ? [...form.relatedDocumentIds, item.id] : form.relatedDocumentIds.filter((id) => id !== item.id) })} /><span className="min-w-0 truncate">{item.title}</span></label>)}</div>
            </div>}

            {editorTab === "relations" && detail && <div className="rounded-2xl border border-zinc-200 p-4"><div className="flex items-center justify-between gap-3"><div><h3 className="font-medium text-zinc-900">Frequently asked questions</h3><p className="mt-1 text-xs text-zinc-500">Questions attached to this page appear in its public FAQ area.</p></div></div><div className="mt-4 space-y-3">{detail.faqs.slice().sort((a, b) => a.displayOrder - b.displayOrder).map((faq, index) => <DocumentFaqRow key={`${faq.id}-${locale}`} faq={faq} locale={locale} disabled={!canEdit || faqBusy || detail.status === "PUBLISHED"} onSave={(question, answer) => saveFaq(faq, question, answer, faq.displayOrder)} onMove={(direction) => moveFaq(faq, direction)} onWorkflow={(action) => onTransition("faq", faq, action, onSaved)} onRemove={detail.status === "DRAFT" ? () => { void detachFaq(faq.id); } : undefined} canPublish={canPublish} canArchive={canArchive} first={index === 0} last={index === detail.faqs.length - 1} />)}{!detail.faqs.length && <p className="text-sm text-zinc-500">No questions assigned yet.</p>}</div>{canCreate && detail.status !== "PUBLISHED" && <DocumentFaqRow key={`new-${locale}`} faq={null} locale={locale} disabled={faqBusy} onSave={(question, answer) => saveFaq(null, question, answer, detail.faqs.length)} first last />}{detail.status === "DRAFT" && <div className="mt-4 rounded-xl border border-dashed border-zinc-300 p-3"><p className="text-sm font-semibold">Add an existing question</p><p className="mt-1 text-xs text-zinc-500">A private copy is added to this page. The source question remains unchanged.</p><input className={`${inputClass} mt-3`} value={faqSearch} onChange={(event) => setFaqSearch(event.target.value)} placeholder="Search existing questions" aria-label="Search existing FAQs" /><div className="mt-2 space-y-1">{faqChoices.map((item) => <button type="button" key={item.id} disabled={faqBusy} onClick={() => void attachFaq(item.id)} className="block w-full rounded-lg px-2 py-2 text-start text-sm hover:bg-zinc-50 disabled:opacity-50">+ {item.question}</button>)}</div></div>}</div>}

            {editorTab === "content" && <div className="bg-white px-5 py-8 sm:px-10 sm:py-12">
              <h3 className="font-medium text-zinc-900">Structured content sections</h3>

              <div className="mt-4 space-y-5" dir={localeDirection(locale)}>
                {form.sections.map((section, sectionIndex) => (
                  <div
                    key={section.id ?? `${section.key}-${sectionIndex}`}
                    id={`editor-section-${sectionIndex}`}
                    className="group/section scroll-mt-28 border-t border-zinc-100 py-10"
                  >
                    <div className="flex items-center justify-between gap-2 text-zinc-500">
                      <button type="button" className="rounded-lg px-2 py-1 text-xs hover:bg-zinc-100" aria-label={`${collapsedSections.includes(section.key) ? "Expand" : "Collapse"} section`} aria-expanded={!collapsedSections.includes(section.key)} onClick={() => { setSelectedBlock(null); setSelectedSection(sectionIndex); setCollapsedSections((current) => current.includes(section.key) ? current.filter((key) => key !== section.key) : [...current, section.key]); }}>{collapsedSections.includes(section.key) ? "▸" : "▾"} {section.heading || "Untitled section"}</button>
                      <details className="relative"><summary className="grid h-8 w-8 cursor-pointer list-none place-items-center rounded-lg hover:bg-zinc-100" aria-label="Section actions" title="Section actions">⋯</summary><div className="absolute end-0 top-9 z-10 w-44 rounded-xl border border-zinc-200 bg-white p-1 shadow-lg"><button type="button" onClick={() => patch({ sections: [...form.sections.slice(0, sectionIndex + 1), { ...structuredClone(section), id: undefined, key: `${section.key}-copy-${Date.now()}` }, ...form.sections.slice(sectionIndex + 1)].map((entry, index) => ({ ...entry, displayOrder: index })) })} className="block w-full rounded-lg px-3 py-2 text-start text-xs hover:bg-zinc-50">Duplicate section</button><button type="button" disabled={sectionIndex === 0} onClick={() => moveSection(sectionIndex, sectionIndex - 1)} className="block w-full rounded-lg px-3 py-2 text-start text-xs hover:bg-zinc-50 disabled:opacity-40">Move up</button><button type="button" disabled={sectionIndex === form.sections.length - 1} onClick={() => moveSection(sectionIndex, sectionIndex + 1)} className="block w-full rounded-lg px-3 py-2 text-start text-xs hover:bg-zinc-50 disabled:opacity-40">Move down</button><button type="button" onClick={() => { if (window.confirm("Remove this section and its blocks?")) patch({ sections: form.sections.filter((_, index) => index !== sectionIndex) }); }} className="block w-full rounded-lg px-3 py-2 text-start text-xs text-rose-700 hover:bg-rose-50">Delete section</button></div></details>
                    </div>
                    {!collapsedSections.includes(section.key) && <>
                    <input
                      className="mt-4 w-full border-0 border-b border-transparent bg-transparent px-0 py-2 text-2xl font-semibold tracking-tight text-zinc-950 outline-none placeholder:text-zinc-300 hover:border-zinc-200 focus:border-zinc-400"
                      value={section.heading}
                      placeholder="Add a section heading…"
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
                    <div className="mt-2 flex items-center gap-2 text-xs opacity-50 transition group-hover/section:opacity-100 focus-within:opacity-100"><button type="button" onClick={() => setMediaTarget(sectionIndex)} className="rounded-lg px-2 py-1 hover:bg-zinc-100">{section.imageMediaAssetId ? "Replace image" : "+ Add image"}</button>{section.imageMediaAssetId && <button type="button" onClick={() => patch({ sections: form.sections.map((entry, index) => index === sectionIndex ? { ...entry, imageMediaAssetId: null } : entry) })} className="text-rose-700 hover:underline">Remove</button>}</div>
                    <div className="mt-3"><CmsImagePreview id={section.imageMediaAssetId} alt={section.heading || "Section image"} /></div>
                    <div className="mt-3">
                      <ContentBlocksEditor
                        blocks={section.content}
                        onSelect={(block) => { setSelectedSection(null); setSelectedBlock({ section: sectionIndex, block }); }}
                        onChange={(content) =>
                          patch({
                            sections: form.sections.map((entry, index) =>
                              index === sectionIndex ? { ...entry, content } : entry
                            ),
                          })
                        }
                      />
                    </div>
                    </>}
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
            </div>}

            {editorTab === "history" && <div className="rounded-2xl border border-zinc-200 p-5"><h3 className="text-lg font-semibold">Revision history</h3><div className="mt-4 space-y-3">{revisions.length ? revisions.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 border-b border-zinc-100 pb-3 text-sm"><span>{item.snapshot ? "Previous public version" : humanize(item.status)} · {new Date(item.updatedAt).toLocaleString()} {typeof item.version === "number" ? `· v${item.version}` : ""}</span><a className="font-medium underline" href={`/admin/information-preview/document/${encodeURIComponent(item.id)}?locale=${locale}`} target="_blank" rel="noreferrer">Preview</a></div>) : <p className="text-zinc-500">No previous revisions.</p>}</div></div>}

            {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
            {success && (
              <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{success}</p>
            )}
          </div>

          {showSettings && <aside className={`${mobilePanel === "edit" ? "hidden lg:block" : "block"} space-y-4`}>
            {editorTab === "content" && selectedBlock && form.sections[selectedBlock.section]?.content[selectedBlock.block] && <div className="rounded-xl border border-zinc-200 bg-white p-4"><div className="flex items-center justify-between"><p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Block settings</p><button type="button" onClick={() => setSelectedBlock(null)} aria-label="Close block settings" className="text-zinc-500">✕</button></div><h3 className="mt-2 text-base font-semibold capitalize">{form.sections[selectedBlock.section].content[selectedBlock.block].type}</h3>{["paragraph", "heading"].includes(form.sections[selectedBlock.section].content[selectedBlock.block].type) && <label className="mt-4 block text-xs font-medium text-zinc-700">Link destination<input className={`${inputClass} mt-1`} value={blockFirstHref(form.sections[selectedBlock.section].content[selectedBlock.block])} onChange={(event) => { const section = form.sections[selectedBlock.section]; const block = section.content[selectedBlock.block]; const href = event.target.value; patch({ sections: form.sections.map((entry, index) => index === selectedBlock.section ? { ...entry, content: section.content.map((item, itemIndex) => itemIndex === selectedBlock.block ? { ...block, content: (block.content ?? []).map((part) => ({ ...part, href: href || undefined })) } : item) } : entry) }); }} placeholder="/help/... or https://..." /></label>}{form.sections[selectedBlock.section].content[selectedBlock.block].type === "image" && <div className="mt-4 space-y-3"><CmsImagePreview id={typeof form.sections[selectedBlock.section].content[selectedBlock.block].mediaAssetId === "string" ? form.sections[selectedBlock.section].content[selectedBlock.block].mediaAssetId as string : null} alt={form.sections[selectedBlock.section].content[selectedBlock.block].alt} /><button type="button" onClick={() => setMediaTarget(selectedBlock)} className="rounded-lg border border-zinc-300 px-3 py-2 text-xs font-medium">Replace image</button><label className="block text-xs font-medium">Alt text<input className={`${inputClass} mt-1`} value={form.sections[selectedBlock.section].content[selectedBlock.block].alt ?? ""} onChange={(event) => { const { section, block } = selectedBlock; patch({ sections: form.sections.map((item, index) => index === section ? { ...item, content: item.content.map((entry, entryIndex) => entryIndex === block ? { ...entry, alt: event.target.value } : entry) } : item) }); }} /></label><label className="block text-xs font-medium">Caption<input className={`${inputClass} mt-1`} value={form.sections[selectedBlock.section].content[selectedBlock.block].caption ?? ""} onChange={(event) => { const { section, block } = selectedBlock; patch({ sections: form.sections.map((item, index) => index === section ? { ...item, content: item.content.map((entry, entryIndex) => entryIndex === block ? { ...entry, caption: event.target.value } : entry) } : item) }); }} /></label></div>}</div>}
            {editorTab === "content" && selectedSection !== null && form.sections[selectedSection] && <div className="rounded-xl border border-zinc-200 bg-white p-4"><div className="flex items-center justify-between"><h3 className="font-semibold">Section settings</h3><button type="button" onClick={() => setSelectedSection(null)} aria-label="Close section settings">✕</button></div><label className="mt-4 block text-xs font-medium">Heading<input className={`${inputClass} mt-1`} value={form.sections[selectedSection].heading} onChange={(event) => patch({ sections: form.sections.map((section, index) => index === selectedSection ? { ...section, heading: event.target.value } : section) })} /></label><button type="button" onClick={() => setMediaTarget(selectedSection)} className="mt-4 rounded-lg border border-zinc-300 px-3 py-2 text-xs font-medium">{form.sections[selectedSection].imageMediaAssetId ? "Replace section image" : "+ Add section image"}</button></div>}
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
                      onTransition={(entity, item, action) => {
                        if (hasUnsavedChanges || saving || faqBusy) { setError("Save all draft changes before changing its review or publication status."); return; }
                        onTransition(entity, item, action, async () => { await onSaved(); });
                      }}
                    />
                  </div>
                </>
              ) : (
                <p className="mt-2 text-sm text-zinc-600">
                  Save the draft first to enable workflow controls and protected desktop, tablet, mobile, and language previews.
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
            {detail && <details className="rounded-2xl border border-zinc-200 p-4 text-sm"><summary className="cursor-pointer font-medium text-zinc-900">Revision history</summary><div className="mt-3 space-y-2">{revisions.length ? revisions.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 border-t border-zinc-100 pt-2"><span className="text-xs text-zinc-600">{item.snapshot ? "Previous public version" : humanize(item.status)} · {new Date(item.updatedAt).toLocaleDateString()} {typeof item.version === "number" ? `· v${item.version}` : ""}</span><a href={`/admin/information-preview/document/${encodeURIComponent(item.id)}?locale=${locale}`} target="_blank" rel="noreferrer" className="text-xs font-medium underline">Preview</a></div>) : <p className="text-xs text-zinc-500">No earlier revisions.</p>}</div></details>}
          </aside>}
        </div>
      </div>

      <CmsMediaPickerModal
        isOpen={mediaTarget !== null}
        onClose={() => setMediaTarget(null)}
        currentUrl={undefined}
        title={mediaTarget === "hero" ? "Select information hero image" : "Select information section image"}
        onSelect={(asset) => {
          if (mediaTarget === "hero") patch({ heroMediaAssetId: asset.id });
          else if (typeof mediaTarget === "number") patch({ sections: form.sections.map((entry, index) => index === mediaTarget ? { ...entry, imageMediaAssetId: asset.id } : entry) });
          setMediaTarget(null);
        }}
      />
      {previewFullscreen && detail && <div className="fixed inset-0 z-[120] flex flex-col bg-zinc-100"><div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-white px-4 py-3"><div><p className="font-semibold">Private preview</p><p className="text-xs text-zinc-500">{localeLabel(locale)} · {hasUnsavedChanges ? "Save the draft to preview current edits" : "Showing saved draft"}</p></div><div className="flex gap-2"><select className="rounded-lg border border-zinc-300 px-2 py-1 text-sm" value={device} onChange={(event) => setDevice(event.target.value as typeof device)} aria-label="Preview device"><option value="desktop">Desktop</option><option value="tablet">Tablet</option><option value="mobile">Mobile</option></select><button type="button" onClick={() => setPreviewFullscreen(false)} className="rounded-lg bg-zinc-950 px-3 py-1.5 text-sm font-medium text-white">Close preview</button></div></div><div className="min-h-0 flex-1 overflow-auto p-3"><iframe key={`${frameUrl}-${previewVersion}-full`} src={frameUrl} title="Full protected preview" className="mx-auto h-full min-h-[700px] max-w-full border border-zinc-200 bg-white shadow-xl" style={{ width: device === "desktop" ? "100%" : device === "tablet" ? 768 : 390 }} /></div></div>}
    </div>
  );
}

function buildCategoryForm(existing: Category | null, locale: SupportedLocale): CategoryFormData {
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
      metaTitle: tr?.metadata?.seoTitle ?? "",
      metaDescription: tr?.metadata?.seoDescription ?? "",
    },
  };
}

function buildFaqForm(existing: Faq | null, locale: SupportedLocale): FaqFormData {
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

function buildNavForm(existing: Navigation | null, locale: SupportedLocale): NavigationFormData {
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
      initialParentId?: string;
      categories: Category[];
      documents: DocumentChoice[];
      onClose: () => void;
      onSaved: () => Promise<void>;
    }
  | {
      entity: "faq";
      item: Faq | null;
      categories: Category[];
      documents: DocumentChoice[];
      onClose: () => void;
      onSaved: () => Promise<void>;
    }
  | {
      entity: "navigation";
      item: Navigation | null;
      categories: Category[];
      documents: DocumentChoice[];
      onClose: () => void;
      onSaved: () => Promise<void>;
    };

function EntityModal(props: EntityModalProps) {
  const { entity, categories, documents, onClose, onSaved } = props;
  const [locale, setLocale] = useState<SupportedLocale>("en");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [catData, setCatData] = useState<CategoryFormData>(() =>
    props.entity === "category" ? { ...buildCategoryForm(props.item, "en"), parentId: props.initialParentId ?? props.item?.parentId ?? null } : buildCategoryForm(null, "en")
  );
  const [faqData, setFaqData] = useState<FaqFormData>(() =>
    entity === "faq" ? buildFaqForm(props.item, "en") : buildFaqForm(null, "en")
  );
  const [navData, setNavData] = useState<NavigationFormData>(() =>
    entity === "navigation" ? buildNavForm(props.item, "en") : buildNavForm(null, "en")
  );
  const [baseline, setBaseline] = useState(() => JSON.stringify(entity === "category" ? catData : entity === "faq" ? faqData : navData));
  const [pickerQuery, setPickerQuery] = useState("");
  const [articleQuery, setArticleQuery] = useState("");
  const [articleChoices, setArticleChoices] = useState<DocumentChoice[]>([]);
  const [assignments, setAssignments] = useState<CategoryAssignments | null>(null);
  const [assignmentBusy, setAssignmentBusy] = useState(false);
  const [assignmentMessage, setAssignmentMessage] = useState<string | null>(null);
  const [assignmentDraftId, setAssignmentDraftId] = useState<string | null>(null);
  const [moveDestination, setMoveDestination] = useState<Record<string, string>>({});
  const currentData = entity === "category" ? catData : entity === "faq" ? faqData : navData;
  const dirty = JSON.stringify(currentData) !== baseline;
  const validParent = (candidate: Category) => {
    if (candidate.id === props.item?.id) return false;
    if (candidate.audience !== "PUBLIC" && candidate.audience !== catData.audience) return false;
    let cursor: string | null = candidate.parentId;
    const visited = new Set<string>();
    while (cursor) {
      if (cursor === props.item?.id || visited.has(cursor)) return false;
      visited.add(cursor);
      cursor = categories.find((item) => item.id === cursor)?.parentId ?? null;
    }
    return true;
  };

  useEffect(() => {
    if (entity !== "category" || !props.item) return;
    let active = true;
    void Promise.all([
      request<DocumentChoice[]>("/api/v1/admin/information?view=document-choices"),
      request<CategoryAssignments>(`/api/v1/admin/information/categories/${encodeURIComponent(props.item.id)}/assignments?locale=${locale}`),
    ]).then(([choices, assigned]) => { if (active) { setArticleChoices(choices); setAssignments(assigned); } }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Could not load category assignments"); });
    return () => { active = false; };
  }, [entity, props.item, locale]);

  const changeAssignment = async (documentId: string, action: "add" | "remove" | "move", destinationCategoryId?: string) => {
    if (entity !== "category" || !props.item || assignmentBusy) return;
    setAssignmentBusy(true);
    setAssignmentMessage(null);
    try {
      const result = await request<{ documentId: string; workingDraft: boolean }>(`/api/v1/admin/information/categories/${props.item.id}/assignments`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ documentId, action, destinationCategoryId }) });
      setAssignments(await request<CategoryAssignments>(`/api/v1/admin/information/categories/${props.item.id}/assignments?locale=${locale}`));
      await onSaved();
      setAssignmentMessage(result.workingDraft ? "Assignment saved in a private working draft. Review and publish that page to make the change public." : "Assignment saved to the draft article.");
      setAssignmentDraftId(result.workingDraft ? result.documentId : null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not change assignment"); }
    finally { setAssignmentBusy(false); }
  };
  const reorderAssignedArticles = async (from: number, to: number) => {
    if (entity !== "category" || !props.item || !assignments || assignmentBusy) return;
    const ids = moveArrayItem(assignments.articles.map((item) => item.id), from, to);
    if (ids.length < 2) return;
    setAssignmentBusy(true);
    try {
      const result = await request<{ workingDraftIds: string[] }>(`/api/v1/admin/information/categories/${props.item.id}/assignments`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids }) });
      setAssignments((current) => current ? { ...current, articles: ids.map((id, displayOrder) => ({ ...current.articles.find((article) => article.id === id)!, displayOrder })) } : current);
      setAssignmentMessage(result.workingDraftIds.length ? "Article order saved in private working drafts. Publish each affected page after review." : "Article order saved.");
      setAssignmentDraftId(result.workingDraftIds[0] ?? null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not reorder assigned articles"); }
    finally { setAssignmentBusy(false); }
  };

  const switchLocale = (nextLocale: SupportedLocale) => {
    if (nextLocale === locale || saving) return;
    if (dirty && !window.confirm("Switch language and discard unsaved edits?")) return;
    setLocale(nextLocale);
    setError(null);
    if (entity === "category") {
      if (props.item) {
        const nextTr = exactTranslation(props.item.translations, nextLocale);
        const next = {
          ...catData,
          translation: { locale: nextLocale, title: nextTr?.title ?? "", description: nextTr?.description ?? "", metaTitle: nextTr?.metadata?.seoTitle ?? "", metaDescription: nextTr?.metadata?.seoDescription ?? "" },
        };
        setBaseline(JSON.stringify(next));
        setCatData(next);
      } else {
        const next = { ...catData, translation: { ...catData.translation, locale: nextLocale } };
        setBaseline(JSON.stringify(next));
        setCatData(next);
      }
    } else if (entity === "faq") {
      if (props.item) {
        const nextTr = exactTranslation(props.item.translations, nextLocale);
        const next = { ...faqData,
          translation: {
            locale: nextLocale,
            question: nextTr?.question ?? "",
            answer: nextTr?.answer ?? [{ type: "paragraph", content: [{ text: "" }] }],
          },
        };
        setBaseline(JSON.stringify(next));
        setFaqData(next);
      } else {
        const next = { ...faqData, translation: { ...faqData.translation, locale: nextLocale } };
        setBaseline(JSON.stringify(next));
        setFaqData(next);
      }
    } else {
      if (props.item) {
        const nextTr = exactTranslation(props.item.translations, nextLocale);
        const next = { ...navData,
          translation: { locale: nextLocale, label: nextTr?.label ?? "" },
        };
        setBaseline(JSON.stringify(next));
        setNavData(next);
      } else {
        const next = { ...navData, translation: { ...navData.translation, locale: nextLocale } };
        setBaseline(JSON.stringify(next));
        setNavData(next);
      }
    }
  };

  const save = async () => {
    setError(null);
    const payloadData = entity === "category" ? catData : entity === "faq" ? faqData : navData;
    if ((entity === "category" || entity === "faq") && props.item?.status === "PUBLISHED" && !window.confirm("Save these changes to published content now? Assigned public pages will update immediately.")) return;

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
    <ModalOverlay className={`fixed inset-0 z-[100] flex overflow-y-auto bg-black/40 ${entity === "navigation" ? "items-center justify-center p-4" : "justify-end"}`}>
      <div className={`w-full bg-white p-5 shadow-2xl ${entity === "navigation" ? "max-w-2xl rounded-2xl" : "min-h-screen max-w-2xl overflow-y-auto sm:p-8"}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-medium">
              {props.item ? "Edit" : "Create"} {entity}
            </h2>
            <p className="text-xs text-zinc-500">
              {props.item?.status === "PUBLISHED" ? "Published changes appear on assigned public pages after saving." : "Changes stay in draft or review until published."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <LocaleSelector value={locale} onChange={switchLocale} />
            <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-sm">
              Close
            </button>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          {entity === "category" && (
            <>
              {props.item?.status === "PUBLISHED" && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">This category is published. Saving its details updates the public category immediately.</p>}
              <div dir={localeDirection(locale)}><label className={labelClass}>Category name ({localeLabel(locale)})</label><input className={`${inputClass} text-lg font-semibold`} value={catData.translation.title} onChange={(event) => setCatData({ ...catData, translation: { ...catData.translation, title: event.target.value }, slug: props.item ? catData.slug : catData.slug || event.target.value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") })} placeholder="Category name" /><label className={`${labelClass} mt-4`}>Description</label><textarea className={`${inputClass} min-h-24`} value={catData.translation.description} onChange={(event) => setCatData({ ...catData, translation: { ...catData.translation, description: event.target.value } })} placeholder="What can people find here?" /></div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div><label className={labelClass}>Parent category</label><select className={inputClass} value={catData.parentId ?? ""} onChange={(event) => setCatData({ ...catData, parentId: event.target.value || null })}><option value="">Top-level category</option>{categories.filter(validParent).map((category) => <option key={category.id} value={category.id}>{category.title}</option>)}</select></div>
                <div><label className={labelClass}>Audience</label><select className={inputClass} value={catData.audience} onChange={(event) => setCatData({ ...catData, audience: event.target.value })}><option value="PUBLIC">Public</option><option value="GUEST">Guest</option><option value="HOST">Host</option></select></div>
              </div>
              <details className="rounded-xl border border-zinc-200 p-4"><summary className="cursor-pointer text-sm font-medium">Advanced settings</summary><div className="mt-4 grid gap-4 sm:grid-cols-2"><div><label className={labelClass}>URL slug</label><input className={inputClass} value={catData.slug} onChange={(event) => setCatData({ ...catData, slug: event.target.value.toLowerCase().replace(/\s+/g, "-") })} /></div><div><label className={labelClass}>Icon name</label><input className={inputClass} value={catData.icon} onChange={(event) => setCatData({ ...catData, icon: event.target.value })} placeholder="For example, shield" /></div><div><label className={labelClass}>Display order</label><input type="number" className={inputClass} value={catData.displayOrder} onChange={(event) => setCatData({ ...catData, displayOrder: Number(event.target.value) })} /></div><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={catData.featured} onChange={(event) => setCatData({ ...catData, featured: event.target.checked })} />Featured category</label><div className="sm:col-span-2"><label className={labelClass}>Search title</label><input className={inputClass} value={catData.translation.metaTitle} onChange={(event) => setCatData({ ...catData, translation: { ...catData.translation, metaTitle: event.target.value } })} placeholder="Defaults to category name" /></div><div className="sm:col-span-2"><label className={labelClass}>Search description</label><textarea className={inputClass} value={catData.translation.metaDescription} onChange={(event) => setCatData({ ...catData, translation: { ...catData.translation, metaDescription: event.target.value } })} placeholder="Defaults to category description" /></div></div></details>
              {props.item && <p className="text-sm text-zinc-500">{props.item._count.documents} directly assigned articles · {props.item._count.faqs} FAQs · {props.item._count.children} subcategories</p>}
              {props.item && <section className="rounded-xl border border-zinc-200 p-4"><h3 className="font-semibold">Assigned articles</h3><p className="mt-1 text-xs text-zinc-500">Changes to a live article are prepared in its private working draft.</p><div className="mt-4 space-y-2">{assignments?.articles.map((article, index) => <div key={article.id} className="rounded-lg border border-zinc-100 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm font-medium">{article.title} <span className="text-xs font-normal text-zinc-500">· {humanize(article.status)}</span></span><div className="flex gap-3 text-xs"><button type="button" disabled={assignmentBusy || index === 0} onClick={() => void reorderAssignedArticles(index, index - 1)} className="disabled:opacity-30" aria-label={`Move ${article.title} up`}>↑</button><button type="button" disabled={assignmentBusy || index === (assignments?.articles.length ?? 0) - 1} onClick={() => void reorderAssignedArticles(index, index + 1)} className="disabled:opacity-30" aria-label={`Move ${article.title} down`}>↓</button><a href={`/admin/information-preview/document/${article.id}`} target="_blank" rel="noreferrer" className="underline">Preview</a><a href={`/admin/information/editor/${article.id}`} className="underline">Edit</a><button type="button" disabled={assignmentBusy} onClick={() => void changeAssignment(article.id, "remove")} className="text-rose-700 underline">Remove</button></div></div><div className="mt-2 flex gap-2"><select className="min-w-0 flex-1 rounded-lg border border-zinc-200 px-2 py-1 text-xs" value={moveDestination[article.id] ?? ""} onChange={(event) => setMoveDestination((current) => ({ ...current, [article.id]: event.target.value }))} aria-label={`Move ${article.title} to category`}><option value="">Move to another category…</option>{categories.filter((category) => category.id !== props.item?.id).map((category) => <option key={category.id} value={category.id}>{category.title}</option>)}</select><button type="button" disabled={assignmentBusy || !moveDestination[article.id]} onClick={() => void changeAssignment(article.id, "move", moveDestination[article.id])} className="rounded-lg border border-zinc-200 px-2 text-xs disabled:opacity-40">Move</button></div></div>)}{assignments && !assignments.articles.length && <p className="text-sm text-zinc-500">No articles directly assigned.</p>}</div><input className={`${inputClass} mt-4`} value={articleQuery} onChange={(event) => setArticleQuery(event.target.value)} placeholder="Search articles to assign" aria-label="Search articles to assign" /><div className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-zinc-200">{articleChoices.filter((article) => !assignments?.articles.some((assigned) => assigned.id === article.id) && `${article.title} ${article.slug}`.toLowerCase().includes(articleQuery.toLowerCase())).slice(0, 30).map((article) => <div key={article.id} className="flex items-center justify-between gap-3 border-b border-zinc-100 px-3 py-2 text-sm"><span className="truncate">{article.title}</span><button type="button" disabled={assignmentBusy} onClick={() => void changeAssignment(article.id, "add")} className="shrink-0 text-xs font-semibold underline">Assign</button></div>)}</div>{assignmentMessage && <p role="status" className="mt-3 rounded-lg bg-emerald-50 p-2 text-xs text-emerald-800">{assignmentMessage} {assignmentDraftId && <a href={`/admin/information/editor/${assignmentDraftId}`} className="font-semibold underline">Open working draft</a>}</p>}</section>}
              {props.item && <section className="rounded-xl border border-zinc-200 p-4"><h3 className="font-semibold">Assigned FAQs</h3><div className="mt-3 space-y-2">{assignments?.faqs.map((faq) => <p key={faq.id} className="border-b border-zinc-100 pb-2 text-sm">{faq.question} <span className="text-xs text-zinc-500">· {humanize(faq.status)}</span></p>)}{assignments && !assignments.faqs.length && <p className="text-sm text-zinc-500">No FAQs directly assigned.</p>}</div></section>}
            </>
          )}

          {entity === "faq" && (
            <>
              {props.item?.status === "PUBLISHED" && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">This FAQ is published. Saving changes here updates its assigned public page or category immediately. Review the affected location before saving.</p>}
              <input className={inputClass} value={pickerQuery} onChange={(event) => setPickerQuery(event.target.value)} placeholder="Search pages and categories" aria-label="Search FAQ assignments" />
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
                    {categories.filter((category) => category.title.toLowerCase().includes(pickerQuery.toLowerCase()) || category.id === faqData.categoryId).map((category) => (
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
                    {documents.filter((document) => document.title.toLowerCase().includes(pickerQuery.toLowerCase()) || document.id === faqData.documentId).map((document) => (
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
              <div dir={localeDirection(locale)}>
                <label className={labelClass}>
                  Question ({localeLabel(locale)})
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
                <details className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-4" open><summary className="cursor-pointer text-sm font-semibold">Live accordion preview</summary><div className="mt-3 rounded-lg bg-white p-4"><p className="font-medium">{faqData.translation.question || "Your question will appear here"}</p><div className="mt-3 space-y-2 text-sm leading-6 text-zinc-700">{faqData.translation.answer.map((block, index) => <p key={index}>{blockText(block)}</p>)}</div></div></details>
              </div>
              <details className="rounded-xl border border-zinc-200 p-4"><summary className="cursor-pointer text-sm font-medium">Advanced settings</summary><label className={`${labelClass} mt-3`}>Display order</label><input type="number" className={inputClass} value={faqData.displayOrder} onChange={(event) => setFaqData({ ...faqData, displayOrder: Number(event.target.value) })} /></details>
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
                        {humanize(placement)}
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
              <div dir={localeDirection(locale)}>
                <label className={labelClass}>
                  Label ({localeLabel(locale)})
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
            {saving ? "Saving…" : `Save ${localeLabel(locale)} draft`}
          </button>
        </div>
      </div>
    </ModalOverlay>
  );
}

export function InformationManagementClient({ initialEditorId }: { initialEditorId?: string } = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const user = session?.user;
  const canCreate = hasPermission(user, PERMISSIONS.CMS_CREATE);
  const canEdit = hasPermission(user, PERMISSIONS.CMS_EDIT);
  const canPublish = hasPermission(user, PERMISSIONS.CMS_PUBLISH);
  const canArchive = hasPermission(user, PERMISSIONS.CMS_UNPUBLISH);
  const canPreview = hasPermission(user, PERMISSIONS.CMS_PREVIEW);

  const tabParam = searchParams.get("section");
  const tab: Tab = ["overview", "content", "categories", "faqs", "navigation", "translations", "review"].includes(tabParam ?? "") ? tabParam as Tab : "overview";
  const [summary, setSummary] = useState<Summary | null>(null);
  const [documents, setDocuments] = useState<DocumentRow[]>([]);
  const [editorChoices, setEditorChoices] = useState<DocumentChoice[]>([]);
  const [documentPage, setDocumentPage] = useState(() => Math.max(1, Number(searchParams.get("page") || 1)));
  const [documentPageSize, setDocumentPageSize] = useState(() => [10, 25, 50, 100].includes(Number(searchParams.get("size"))) ? Number(searchParams.get("size")) : 25);
  const [documentTotal, setDocumentTotal] = useState(0);
  const [documentTotalPages, setDocumentTotalPages] = useState(1);
  const [categories, setCategories] = useState<Category[]>([]);
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [faqTotal, setFaqTotal] = useState(0);
  const [faqPage, setFaqPage] = useState(1);
  const [faqQuery, setFaqQuery] = useState("");
  const [faqCategoryId, setFaqCategoryId] = useState("");
  const [faqDocumentId, setFaqDocumentId] = useState("");
  const [faqAudience, setFaqAudience] = useState("");
  const [faqStatus, setFaqStatus] = useState("");
  const [faqLanguage, setFaqLanguage] = useState("");
  const [faqContentAreaId, setFaqContentAreaId] = useState("");
  const [navigation, setNavigation] = useState<Navigation[]>([]);
  const [review, setReview] = useState<ReviewAuditData | null>(null);
  const [translationDashboard, setTranslationDashboard] = useState<TranslationDashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState(() => searchParams.get("query") || "");
  const [status, setStatus] = useState(() => searchParams.get("status") || "");
  const [kind, setKind] = useState(() => searchParams.get("kind") || "");
  const [audience, setAudience] = useState(() => searchParams.get("audience") || "");
  const [approvalStatus, setApprovalStatus] = useState(() => searchParams.get("approval") || "");
  const [translationFilter, setTranslationFilter] = useState(() => searchParams.get("translation") || "");
  const [source, setSource] = useState(() => searchParams.get("source") || "");
  const [categoryFilter, setCategoryFilter] = useState(() => searchParams.get("category") || "");
  const [sortOrder, setSortOrder] = useState(() => searchParams.get("sort") || "");
  const [placementFilter, setPlacementFilter] = useState("");

  const [detail, setDetail] = useState<Detail | null | undefined>(undefined);
  const [entityModal, setEntityModal] = useState<
    | { entity: "category"; item: Category | null; initialParentId?: string }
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
    if (initialEditorId) return;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ view: "documents", limit: String(documentPageSize), page: String(documentPage) });
      if (query) params.set("query", query);
      if (status) params.set("status", status);
      if (kind) params.set("kind", kind);
      if (audience) params.set("audience", audience);
      if (approvalStatus) params.set("approvalStatus", approvalStatus);
      if (translationFilter) params.set("translation", translationFilter);
      if (source) params.set("source", source);
      if (categoryFilter) params.set("categoryId", categoryFilter);
      if (sortOrder) params.set("sort", sortOrder);
      const faqParams = new URLSearchParams({ view: "faqs", page: String(faqPage), limit: "25", locale: faqLanguage || "en" });
      for (const [key, value] of Object.entries({ query: faqQuery, categoryId: faqCategoryId, documentId: faqDocumentId, audience: faqAudience, status: faqStatus, language: faqLanguage, contentAreaId: faqContentAreaId })) if (value) faqParams.set(key, value);

      const [nextSummary, nextDocuments, nextCategories, nextFaqs, nextChoices, nextNavigation, nextReview, nextTranslationDashboard] =
        await Promise.all([
          tab === "overview" ? request<Summary>("/api/v1/admin/information?view=summary") : Promise.resolve(null),
          tab === "content" ? request<{ items: DocumentRow[]; total: number; totalPages: number }>(`/api/v1/admin/information?${params.toString()}`) : Promise.resolve(null),
          tab === "content" || tab === "categories" || tab === "faqs" ? request<Category[]>("/api/v1/admin/information?view=categories") : Promise.resolve(null),
          tab === "faqs" ? request<{ items: Faq[]; total: number }>(`/api/v1/admin/information?${faqParams}`) : Promise.resolve(null),
          tab === "faqs" || tab === "navigation" ? request<DocumentChoice[]>("/api/v1/admin/information?view=document-choices") : Promise.resolve(null),
          tab === "navigation" ? request<Navigation[]>("/api/v1/admin/information?view=navigation") : Promise.resolve(null),
          tab === "review" ? request<ReviewAuditData>("/api/v1/admin/information?view=review") : Promise.resolve(null),
          tab === "translations" ? request<TranslationDashboard>("/api/v1/admin/information/translations") : Promise.resolve(null),
        ]);
      if (nextSummary) setSummary(nextSummary);
      if (nextDocuments) {
        setDocuments(nextDocuments.items);
        setDocumentTotal(nextDocuments.total);
        setDocumentTotalPages(nextDocuments.totalPages);
      }
      if (nextCategories) setCategories(nextCategories);
      if (nextFaqs) { setFaqs(nextFaqs.items); setFaqTotal(nextFaqs.total); }
      if (nextChoices) setEditorChoices(nextChoices);
      if (nextNavigation) setNavigation(nextNavigation);
      if (nextReview) setReview(nextReview);
      if (nextTranslationDashboard) setTranslationDashboard(nextTranslationDashboard);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load information management");
    } finally {
      setLoading(false);
    }
  }, [approvalStatus, audience, categoryFilter, documentPage, documentPageSize, initialEditorId, kind, query, sortOrder, source, status, tab, translationFilter, faqPage, faqQuery, faqCategoryId, faqDocumentId, faqAudience, faqStatus, faqLanguage, faqContentAreaId]);

  useEffect(() => {
    if (initialEditorId) {
      let active = true;
      void Promise.all([
        initialEditorId === "new" ? Promise.resolve(null) : request<Detail>(`/api/v1/admin/information/${encodeURIComponent(initialEditorId)}?entity=document`),
        request<Category[]>("/api/v1/admin/information?view=categories"),
        request<DocumentChoice[]>("/api/v1/admin/information?view=document-choices"),
      ]).then(([nextDetail, nextCategories, nextDocuments]) => {
        if (!active) return;
        setDetail(nextDetail);
        setCategories(nextCategories);
        setEditorChoices(nextDocuments);
        setLoading(false);
      }).catch((cause) => { if (active) { setError(cause instanceof Error ? cause.message : "Could not load editor"); setLoading(false); } });
      return () => { active = false; };
    }
    const timer = window.setTimeout(() => void load(), 180);
    return () => window.clearTimeout(timer);
  }, [initialEditorId, load]);

  const openDocument = async (id?: string) => {
    if (!initialEditorId) {
      const back = new URLSearchParams({ section: "content", page: String(documentPage), size: String(documentPageSize) });
      for (const [key, value] of Object.entries({ query, status, kind, audience, approval: approvalStatus, translation: translationFilter, source, category: categoryFilter, sort: sortOrder })) if (value) back.set(key, value);
      try {
        const target = id && canEdit ? await request<Detail>(`/api/v1/admin/information/${encodeURIComponent(id)}/working-draft`, { method: "POST" }) : null;
        router.push(`/admin/information/editor/${encodeURIComponent(target?.id ?? id ?? "new")}?return=${encodeURIComponent(`/admin/information?${back}`)}`);
      } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not open editor"); }
      return;
    }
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
        const workflowResult = await request<{ id?: string }>(`/api/v1/admin/information/${item.id}/workflow`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ entity, action, confirmed: requiresConfirm }),
        });
        if (initialEditorId && action === "publish" && workflowResult.id && workflowResult.id !== item.id) {
          router.replace(`/admin/information/editor/${encodeURIComponent(workflowResult.id)}`);
          setConfirm(null);
          return;
        }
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
          router.push(`/admin/information/editor/${encodeURIComponent(next.id)}`);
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
        current.map((item) => nextIds.includes(item.id) ? { ...item, displayOrder: nextIds.indexOf(item.id) } : item)
      );
    } else if (entity === "faq") {
      setFaqs((current) =>
        current.map((item) => nextIds.includes(item.id) ? { ...item, displayOrder: nextIds.indexOf(item.id) } : item)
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
    if (entity === "category") {
      const dragged = categories.find((item) => item.id === draggedId);
      const target = categories.find((item) => item.id === targetId);
      if (!dragged || !target) return;
      if (dragged.parentId !== target.parentId) {
        try {
          await request(`/api/v1/admin/information/${dragged.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entity: "category", data: { ...buildCategoryForm(dragged, "en"), parentId: target.id } }) });
          await load();
        } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not move category"); }
        return;
      }
    }
    if (entity === "faq") {
      const dragged = faqs.find((item) => item.id === draggedId);
      const target = faqs.find((item) => item.id === targetId);
      if (!dragged || !target || dragged.categoryId !== target.categoryId || dragged.documentId !== target.documentId) return;
    }
    const ids = sourceList.filter((item) => entity === "category" ? (item as Category).parentId === categories.find((entry) => entry.id === targetId)?.parentId : entity === "faq" ? (item as Faq).categoryId === faqs.find((entry) => entry.id === targetId)?.categoryId && (item as Faq).documentId === faqs.find((entry) => entry.id === targetId)?.documentId : true).map((item) => item.id);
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
    const current = sourceList.find((item) => item.id === id);
    const ids = sourceList.filter((item) => entity === "category" ? (item as Category).parentId === (current as Category)?.parentId : entity === "faq" ? (item as Faq).categoryId === (current as Faq)?.categoryId && (item as Faq).documentId === (current as Faq)?.documentId : true).sort((a, b) => a.displayOrder - b.displayOrder).map((item) => item.id);
    const from = ids.indexOf(id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= ids.length) return;
    const nextIds = moveArrayItem(ids, from, to);
    await reorderEntities(entity, nextIds);
  };

  const filteredNavigation = useMemo(
    () =>
      placementFilter
        ? navigation.filter((item) => item.placement === placementFilter)
        : navigation,
    [navigation, placementFilter]
  );

  const navigateWorkspace = (destination: { tab: Tab; kind?: string; audience?: string; placement?: string }) => {
    const next = new URLSearchParams(searchParams.toString());
    if (destination.tab === "overview") next.delete("section"); else next.set("section", destination.tab);
    router.push(`/admin/information${next.size ? `?${next.toString()}` : ""}`, { scroll: false });
    if (destination.tab === "content") {
      setDocumentPage(1);
      setKind(destination.kind ?? "");
      setAudience(destination.audience ?? "");
      setQuery("");
      setStatus("");
      setApprovalStatus("");
      setTranslationFilter("");
      setSource("");
    }
    if (destination.tab === "navigation") setPlacementFilter(destination.placement ?? "");
  };

  const handleContentFilter = (filter: { kind?: string; audience?: string }) => {
    navigateWorkspace({ tab: "content", ...filter });
  };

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
            Manage Help Center, Hosting Resources, Become a Host, Support & Policies, FAQs, translations, and navigation assignments. All content remains protected until explicitly approved and published.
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
              <a
                href="/admin/information-preview/navigation"
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 hover:bg-amber-100"
              >
                Preview Footer & Menus
              </a>
            </>
          )}
          <Link
            href="/admin/information/reusable"
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 shadow-sm transition hover:bg-zinc-50"
          >
            <span>Templates &amp; Globals</span>
          </Link>
          <Link
            href="/admin/information/editor"
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-700 bg-emerald-700 px-3.5 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-800"
          >
            <svg
              aria-hidden="true"
              className="size-4 shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              viewBox="0 0 24 24"
            >
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="18" height="7" rx="1" />
            </svg>
            <span>Visual Page Builder</span>
          </Link>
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
        <div className="rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm text-zinc-700">
          <span className="font-medium text-zinc-950">Source and release guardrails:</span>{" "}
          {summary.sourceDocuments} authoritative source documents are preserved. Drafts and review items stay private until an authorized reviewer approves and publishes them.
        </div>
      )}

      <WorkspaceNav
        activeTab={tab}
        onTab={(nextTab) => navigateWorkspace({ tab: nextTab })}
        onContentFilter={handleContentFilter}
        onNavigationFilter={(placement) => navigateWorkspace({ tab: "navigation", placement })}
      />

      <div className="rounded-2xl border border-zinc-200 bg-white">
        {error && <div className="m-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

        {tab === "overview" && summary && (
          <OverviewPanel
            summary={summary}
            review={review}
            canPreview={canPreview}
            onNavigate={navigateWorkspace}
          />
        )}
        {tab === "overview" && !summary && loading && <p className="p-8 text-center text-sm text-zinc-500">Loading your information workspace…</p>}

        {tab === "content" && (
          <ContentTable
            documents={documents}
            total={documentTotal}
            page={documentPage}
            pageSize={documentPageSize}
            totalPages={documentTotalPages}
            onPage={setDocumentPage}
            onPageSize={(value) => { setDocumentPageSize(value); setDocumentPage(1); }}
            loading={loading}
            query={query}
            status={status}
            kind={kind}
            audience={audience}
            approvalStatus={approvalStatus}
            translationFilter={translationFilter}
            source={source}
            categories={categories}
            categoryFilter={categoryFilter}
            sortOrder={sortOrder}
            canCreate={canCreate}
            canEdit={canEdit}
            canPublish={canPublish}
            canArchive={canArchive}
            canPreview={canPreview}
            onQuery={(value) => { setQuery(value); setDocumentPage(1); }}
            onStatus={(value) => { setStatus(value); setDocumentPage(1); }}
            onKind={(value) => { setKind(value); setDocumentPage(1); }}
            onAudience={(value) => { setAudience(value); setDocumentPage(1); }}
            onApprovalStatus={(value) => { setApprovalStatus(value); setDocumentPage(1); }}
            onTranslationFilter={(value) => { setTranslationFilter(value); setDocumentPage(1); }}
            onSource={(value) => { setSource(value); setDocumentPage(1); }}
            onCategoryFilter={(value) => { setCategoryFilter(value); setDocumentPage(1); }}
            onSortOrder={(value) => { setSortOrder(value); setDocumentPage(1); }}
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
            onCreateChild={(initialParentId) => setEntityModal({ entity: "category", item: null, initialParentId })}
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
            total={faqTotal}
            page={faqPage}
            filters={{ query: faqQuery, categoryId: faqCategoryId, documentId: faqDocumentId, contentAreaId: faqContentAreaId, audience: faqAudience, language: faqLanguage, status: faqStatus }}
            onFilter={(key, value) => { setFaqPage(1); if (key === "query") setFaqQuery(value); else if (key === "categoryId") setFaqCategoryId(value); else if (key === "documentId") setFaqDocumentId(value); else if (key === "contentAreaId") setFaqContentAreaId(value); else if (key === "audience") setFaqAudience(value); else if (key === "language") setFaqLanguage(value); else setFaqStatus(value); }}
            onPage={setFaqPage}
            categories={categories}
            documents={editorChoices}
            loading={loading}
            canCreate={canCreate}
            canEdit={canEdit}
            canPublish={canPublish}
            canArchive={canArchive}
            onCreate={() => setEntityModal({ entity: "faq", item: null })}
            onEdit={(item) => setEntityModal({ entity: "faq", item })}
            onDuplicate={(item) => { void request("/api/v1/admin/information", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entity: "faq", data: buildFaqForm(item, "en") }) }).then(() => load()).catch((cause) => setError(cause instanceof Error ? cause.message : "Could not duplicate FAQ")); }}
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
            translationDashboard={translationDashboard}
            loading={loading}
            onEdit={(id) => void openDocument(id)}
            mode="review"
          />
        )}

        {tab === "translations" && (
          <ReviewPanel
            review={review}
            translationDashboard={translationDashboard}
            loading={loading}
            onEdit={(id) => void openDocument(id)}
            mode="translations"
          />
        )}
      </div>

      {detail !== undefined && (
        <DocumentEditor
          key={detail?.id ?? "new-document"}
          detail={detail}
          categories={categories}
          documents={initialEditorId ? editorChoices : documents}
          canEdit={canEdit}
          canCreate={canCreate}
          canPublish={canPublish}
          canArchive={canArchive}
          canPreview={canPreview}
          onTransition={transition}
          onClose={() => { if (initialEditorId) router.push(searchParams.get("return")?.startsWith("/admin/information?") ? searchParams.get("return")! : "/admin/information?section=content"); else setDetail(undefined); }}
          onSaved={async () => { if (initialEditorId && initialEditorId !== "new") setDetail(await request<Detail>(`/api/v1/admin/information/${encodeURIComponent(initialEditorId)}?entity=document`)); else await load(); }}
          onCreated={(id) => router.replace(`/admin/information/editor/${encodeURIComponent(id)}`)}
          onDiscard={async (id) => { const result = await request<{ canonicalId: string }>(`/api/v1/admin/information/${encodeURIComponent(id)}/discard-draft`, { method: "POST" }); router.replace(`/admin/information/editor/${encodeURIComponent(result.canonicalId)}`); }}
        />
      )}

      {entityModal && entityModal.entity === "category" && (
        <EntityModal
          key={entityModal.item?.id ?? "new-category"}
          entity="category"
          item={entityModal.item}
          initialParentId={entityModal.initialParentId}
          categories={categories}
          documents={editorChoices}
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
          documents={editorChoices}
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
          documents={editorChoices}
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

function WorkspaceNav({
  activeTab,
  onTab,
  onContentFilter,
  onNavigationFilter,
}: {
  activeTab: Tab;
  onTab: (tab: Tab) => void;
  onContentFilter: (filter: { kind?: string; audience?: string }) => void;
  onNavigationFilter: (placement: string) => void;
}) {
  const pathname = usePathname();
  const items: Array<{ label: string; tab: Tab; hint?: string }> = [
    { label: "Overview", tab: "overview" },
    { label: "Content", tab: "content" },
    { label: "Categories", tab: "categories" },
    { label: "FAQs", tab: "faqs" },
    { label: "Navigation", tab: "navigation" },
    // { label: "Translations", tab: "translations" },
    // { label: "Review", tab: "review" },
  ];

  return (
    <nav aria-label="Information workspace" className="rounded-2xl border border-zinc-200 bg-white p-2 shadow-sm">
      <div className="flex flex-wrap gap-1">
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => onTab(item.tab)}
            className={`rounded-xl px-3 py-2 text-sm font-medium transition ${
              activeTab === item.tab
                ? "bg-zinc-950 text-white shadow-sm"
                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
            }`}
          >
            {item.label}
          </button>
        ))}
       
      </div>
      {activeTab === "content" && <div className="mt-2 flex flex-wrap gap-2 border-t border-zinc-100 pt-2 text-xs">
        <span className="px-2 py-1 font-medium text-zinc-500">Content view</span>
        {[
          ["Pages", { kind: "LANDING" }],
          ["Articles", { kind: "ARTICLE" }],
          ["Policies", { kind: "POLICY" }],
          ["Hosting resources", { audience: "HOST" }],
        ].map(([label, filter]) => (
          <button
            key={label as string}
            type="button"
            onClick={() => onContentFilter(filter as { kind?: string; audience?: string })}
            className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-medium text-zinc-700 hover:border-zinc-400 hover:bg-white"
          >
            {label as string}
          </button>
        ))}
      </div>}
      {activeTab === "navigation" && <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-zinc-100 pt-2 text-xs">
        <span className="px-2 py-1 font-medium text-zinc-500">Menu placement</span>
        {[
          ["Footer", "FOOTER"],
          ["Guest menu", "GUEST_NAVIGATION"],
          ["Host menu", "HOST_NAVIGATION"],
        ].map(([label, placement]) => (
          <button
            key={label}
            type="button"
            onClick={() => onNavigationFilter(placement)}
            className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-medium text-zinc-700 hover:border-zinc-400 hover:bg-white"
          >
            {label}
          </button>
        ))}
        <Link href="/admin/cms/footer" className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 font-medium text-amber-900 hover:bg-amber-100">Open footer settings</Link>
      </div>}
    </nav>
  );
}

function OverviewPanel({
  summary,
  review,
  canPreview,
  onNavigate,
}: {
  summary: Summary;
  review: ReviewAuditData | null;
  canPreview: boolean;
  onNavigate: (destination: { tab: Tab; kind?: string; audience?: string; placement?: string }) => void;
}) {
  const documentStatuses = summary.statuses.documents;
  const approvalStatuses = summary.statuses.approvals ?? {};
  const kindCounts = summary.kindCounts ?? {};
  const inReview = summary.inReview ?? 0;
  const published = documentStatuses.PUBLISHED ?? 0;
  const approved = approvalStatuses.APPROVED ?? 0;
  const blocked = summary.unsupportedDocuments ?? review?.unsupportedSources.length ?? 0;

  return (
    <section aria-labelledby="information-overview-heading" className="space-y-5 p-4 sm:p-6">
      <div>
        <h2 id="information-overview-heading" className="text-lg font-semibold text-zinc-950">Your information workspace</h2>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-zinc-600">
          Start with a simple view below. Every number comes from the information database; drafts stay private until an authorized reviewer approves and publishes them.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="All content" value={summary.documents} detail={`${kindCounts.LANDING ?? 0} pages · ${kindCounts.ARTICLE ?? 0} articles · ${kindCounts.POLICY ?? 0} policies`} />
        <Metric label="Drafts" value={documentStatuses.DRAFT ?? 0} detail="Saved but not sent for review" />
        <Metric label="Awaiting review" value={inReview} detail="Submitted for review; drafts excluded" />
        <Metric label="Published" value={published} detail="Eligible for public display" />
        <Metric label="Approved" value={approved} detail="Still unpublished until released" />
        <Metric label="Categories" value={summary.categories} detail="Topics and subtopics" />
        <Metric label="FAQs" value={summary.faqs} detail="Frequently asked questions" />
        <Metric label="Navigation assignments" value={summary.navigation} detail="Footer, guest, host and support placements" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
          <h3 className="font-semibold text-zinc-950">Common tasks</h3>
          <p className="mt-1 text-xs leading-5 text-zinc-600">Choose a safe starting point instead of searching internal records.</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
            <Link href="/admin/information/editor" className="rounded-xl border border-emerald-700 bg-emerald-700 px-3 py-2 text-left text-sm font-medium text-white hover:bg-emerald-800">Open Visual Page Builder</Link>
            <button type="button" onClick={() => onNavigate({ tab: "content" })} className="rounded-xl bg-zinc-950 px-3 py-2 text-left text-sm font-medium text-white hover:bg-zinc-800">Find a page or article</button>
            <button type="button" onClick={() => onNavigate({ tab: "review" })} className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-left text-sm font-medium text-zinc-800 hover:bg-zinc-100">Review content before approval</button>
            <button type="button" onClick={() => onNavigate({ tab: "navigation", placement: "FOOTER" })} className="rounded-xl border border-zinc-300 bg-white px-3 py-2 text-left text-sm font-medium text-zinc-800 hover:bg-zinc-100">Manage footer and menus</button>
            {canPreview && <a href="/admin/information-preview/navigation" target="_blank" rel="noreferrer" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-left text-sm font-medium text-amber-900 hover:bg-amber-100">Preview navigation safely</a>}
          </div>
        </section>
        <section className="rounded-2xl border border-zinc-200 p-4">
          <h3 className="font-semibold text-zinc-950">Safety checks</h3>
          <p className="mt-1 text-xs leading-5 text-zinc-600">Use these signals before sending content to review.</p>
          <ul className="mt-4 space-y-2 text-sm text-zinc-700">
            <li className="flex justify-between gap-3"><span>Unsupported content</span><strong className={blocked ? "text-rose-700" : "text-emerald-700"}>{blocked}</strong></li>
            <li className="flex justify-between gap-3"><span>Broken or unsafe links</span><strong className={review && review.brokenLinks.length + review.invalidNavigation.length ? "text-rose-700" : "text-emerald-700"}>{review ? review.brokenLinks.length + review.invalidNavigation.length : "—"}</strong></li>
            <li className="flex justify-between gap-3"><span>Provenance issues</span><strong className={review?.provenanceIssues.length ? "text-rose-700" : "text-emerald-700"}>{review ? review.provenanceIssues.length : "—"}</strong></li>
            <li className="flex justify-between gap-3"><span>Incomplete records</span><strong className={review?.incompleteContent.length ? "text-amber-700" : "text-emerald-700"}>{review ? review.incompleteContent.length : "—"}</strong></li>
          </ul>
        </section>
      </div>
    </section>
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
  total,
  page,
  pageSize,
  totalPages,
  onPage,
  onPageSize,
  loading,
  query,
  status,
  kind,
  audience,
  approvalStatus,
  translationFilter,
  source,
  categories,
  categoryFilter,
  sortOrder,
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
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  onPage: (value: number) => void;
  onPageSize: (value: number) => void;
  loading: boolean;
  query: string;
  status: string;
  kind: string;
  audience: string;
  approvalStatus: string;
  translationFilter: string;
  source: string;
  categories: Category[];
  categoryFilter: string;
  sortOrder: string;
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
  onCategoryFilter: (value: string) => void;
  onSortOrder: (value: string) => void;
  onCreate: () => void;
  onEdit: (id: string) => void;
  onDuplicate: (id: string) => void;
  onTransition: TransitionHandler;
}) {
  const [advancedOpen, setAdvancedOpen] = useState(false);

  return (
    <div>
      <div className="space-y-3 border-b border-zinc-100 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2" aria-label="Quick content filters">
          <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Show</span>
          {[
            ["Everything", ""],
            ["Pages", "LANDING"],
            ["Articles", "ARTICLE"],
            ["Policies", "POLICY"],
          ].map(([label, value]) => (
            <button
              key={label}
              type="button"
              onClick={() => onKind(value)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium ${kind === value ? "border-zinc-950 bg-zinc-950 text-white" : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400"}`}
            >
              {label}
            </button>
          ))}
          <button type="button" onClick={() => onSource("source")} className={`rounded-full border px-3 py-1.5 text-xs font-medium ${source === "source" ? "border-amber-700 bg-amber-50 text-amber-900" : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400"}`}>Authoritative sources</button>
          </div>
          {canCreate && <button type="button" onClick={onCreate} className="shrink-0 rounded-xl bg-zinc-950 px-3 py-2 text-sm font-medium text-white">+ New content</button>}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            className={`${inputClass} min-w-0 flex-1`}
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            placeholder="Search title, URL slug, source number or filename"
          />
          <button type="button" onClick={() => setAdvancedOpen((value) => !value)} aria-expanded={advancedOpen} className="rounded-xl border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50">{advancedOpen ? "Hide advanced filters" : "Advanced filters"}</button>
        </div>
        {advancedOpen && <div className="grid gap-3 rounded-xl border border-zinc-200 bg-zinc-50/60 p-3 sm:grid-cols-2 lg:grid-cols-4">
          <select
            className={inputClass}
            aria-label="Filter by status"
            value={status}
            onChange={(event) => onStatus(event.target.value)}
          >
            <option value="">All publication states</option>
            {["DRAFT", "IN_REVIEW", "PUBLISHED", "ARCHIVED"].map((value) => (
              <option key={value} value={value}>{humanize(value)}</option>
            ))}
          </select>
          <select className={inputClass} aria-label="Filter by approval status" value={approvalStatus} onChange={(event) => onApprovalStatus(event.target.value)}>
            <option value="">All approval states</option>
            {["PENDING", "APPROVED", "REJECTED"].map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          <select className={inputClass} aria-label="Filter by content type" value={kind} onChange={(event) => onKind(event.target.value)}>
            <option value="">All types</option><option value="ARTICLE">Article</option><option value="LANDING">Landing page</option><option value="POLICY">Policy</option>
          </select>
          <select className={inputClass} aria-label="Filter by audience" value={audience} onChange={(event) => onAudience(event.target.value)}>
            <option value="">All audiences</option><option value="PUBLIC">Public</option><option value="GUEST">Guest</option><option value="HOST">Host</option>
          </select>
          <select className={inputClass} aria-label="Filter by source provenance" value={source} onChange={(event) => onSource(event.target.value)}>
            <option value="">All sources</option><option value="source">Authoritative source (74)</option><option value="original">Original Homyz page</option>
          </select>
          <select className={inputClass} aria-label="Filter by translation language" value={translationFilter} onChange={(event) => onTranslationFilter(event.target.value)}>
            <option value="">All translations</option>
            {SUPPORTED_LOCALES.map((entry) => <React.Fragment key={entry.code}><option value={`missing:${entry.code}`}>Missing {entry.label}</option><option value={`has:${entry.code}`}>Has {entry.label}</option></React.Fragment>)}
          </select>
          <select className={inputClass} aria-label="Filter by category" value={categoryFilter} onChange={(event) => onCategoryFilter(event.target.value)}><option value="">All categories</option>{categories.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}</select>
          <select className={inputClass} aria-label="Sort content" value={sortOrder} onChange={(event) => onSortOrder(event.target.value)}><option value="">Default order</option><option value="createdAt">Recently created</option><option value="updatedAt">Recently updated</option></select>
        </div>}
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
                        {humanize(document.kind)} · {humanize(document.audience)}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1">
                        <Label value={document.status} />
                        <Label value={document.approvalStatus} />
                        {document.reviewClassification &&
                          document.reviewClassification !== "STANDARD_REVIEW" && (
                            <Label value={document.reviewClassification} />
                          )}
                      </div>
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
                        {canEdit && document.slug.startsWith("puck-draft-") && (
                          <Link
                            href={`/admin/information/editor/${document.id}`}
                            className="text-xs font-medium text-emerald-700 hover:underline"
                          >
                            Visual Builder
                          </Link>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => onEdit(document.id)}
                            className="text-xs font-medium text-zinc-800 hover:underline"
                          >
                            Edit
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => onEdit(document.id)}
                            className="text-xs font-medium text-zinc-800 hover:underline"
                          >
                            Translations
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
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 px-4 py-3 text-sm">
        <span className="text-zinc-600">{total === 0 ? "No records" : `Showing ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} of ${total}`}</span>
        <div className="flex items-center gap-2">
          <label className="text-xs text-zinc-600">Rows <select className="ms-1 rounded-lg border border-zinc-300 px-2 py-1" value={pageSize} onChange={(event) => onPageSize(Number(event.target.value))}>{[10, 25, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}</select></label>
          <button type="button" className="rounded-lg border px-3 py-1.5 disabled:opacity-40" disabled={page <= 1 || loading} onClick={() => onPage(page - 1)}>Previous</button>
          <span className="min-w-20 text-center text-xs text-zinc-600">Page {page} of {totalPages}</span>
          <button type="button" className="rounded-lg border px-3 py-1.5 disabled:opacity-40" disabled={page >= totalPages || loading} onClick={() => onPage(page + 1)}>Next</button>
        </div>
      </div>
    </div>
  );
}

function CategoryTable({ items, loading, canCreate, canEdit, canPublish, canArchive, onCreate, onCreateChild, onEdit, onTransition, onDragStart, onDrop, onMove }: {
  items: Category[]; loading: boolean; canCreate: boolean; canEdit: boolean; canPublish: boolean; canArchive: boolean;
  onCreate: () => void; onCreateChild: (parentId: string) => void; onEdit: (item: Category) => void;
  onTransition: TransitionHandler; onDragStart: (id: string) => void; onDrop: (id: string) => void; onMove: (id: string, delta: -1 | 1) => void;
}) {
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const byParent = useMemo(() => {
    const map = new Map<string, Category[]>();
    const known = new Set(items.map((item) => item.id));
    for (const item of items) {
      const key = item.parentId && known.has(item.parentId) ? item.parentId : "root";
      map.set(key, [...(map.get(key) ?? []), item]);
    }
    for (const list of map.values()) list.sort((a, b) => a.displayOrder - b.displayOrder || a.title.localeCompare(b.title));
    return map;
  }, [items]);
  const visible = useMemo(() => {
    const search = query.trim().toLowerCase();
    const results: Array<{ item: Category; depth: number; group: string; siblingIndex: number; siblingCount: number }> = [];
    const groupFor = (item: Category) => {
      const name = `${item.slug} ${item.title}`.toLowerCase();
      if (/(polic|legal|terms)/.test(name)) return "Policies and Legal";
      if (/(support|safety|accessibility)/.test(name)) return "General Support";
      if (item.audience === "HOST") return /(resource|hosting)/.test(name) ? "Hosting Resources" : "Host Help";
      if (item.audience === "GUEST") return "Guest Help";
      return "Other content areas";
    };
    const matches = (item: Category, visited = new Set<string>()): boolean => {
      if (visited.has(item.id)) return false;
      visited.add(item.id);
      return `${item.title} ${item.slug}`.toLowerCase().includes(search) || (byParent.get(item.id) ?? []).some((child) => matches(child, new Set(visited)));
    };
    const walk = (list: Category[], depth: number, group?: string, ancestors = new Set<string>()) => {
      list.forEach((item, siblingIndex) => {
        if (ancestors.has(item.id) || (search && !matches(item))) return;
        const rootGroup = group ?? groupFor(item);
        results.push({ item, depth, group: rootGroup, siblingIndex, siblingCount: list.length });
        if (search || !collapsed.includes(item.id)) walk(byParent.get(item.id) ?? [], depth + 1, rootGroup, new Set([...ancestors, item.id]));
      });
    };
    walk(byParent.get("root") ?? [], 0);
    return results;
  }, [byParent, collapsed, query]);
  const groups = ["Guest Help", "Host Help", "Hosting Resources", "Policies and Legal", "General Support", "Other content areas"];
  const previewHref = (item: Category) => item.slug === "policies" ? "/policies" : item.audience === "HOST" ? `/hosting-resources/${item.slug}` : `/help/${item.slug}`;
  return <div>
    <div className="flex flex-wrap items-center gap-2 border-b border-zinc-100 p-4"><input className={`${inputClass} min-w-48 flex-1`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search categories and subcategories" aria-label="Search categories" /><button type="button" className="rounded-lg border border-zinc-300 px-3 py-2 text-xs font-medium" onClick={() => setCollapsed([])}>Expand all</button><button type="button" className="rounded-lg border border-zinc-300 px-3 py-2 text-xs font-medium" onClick={() => setCollapsed(items.map((item) => item.id))}>Collapse all</button>{canCreate && <button type="button" onClick={onCreate} className="rounded-xl bg-zinc-950 px-3 py-2 text-sm font-medium text-white">+ New category</button>}</div>
    {loading ? <p className="p-8 text-center text-zinc-500">Loading…</p> : groups.map((group) => {
      const rows = visible.filter((entry) => entry.group === group);
      if (!rows.length) return null;
      return <section key={group} className="border-b border-zinc-200"><h3 className="bg-zinc-50 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-zinc-600">{group}</h3><div className="divide-y divide-zinc-100">{rows.map(({ item, depth, siblingIndex, siblingCount }) => <div key={item.id} draggable={canEdit} onDragStart={() => onDragStart(item.id)} onDragOver={(event) => event.preventDefault()} onDrop={() => onDrop(item.id)} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-zinc-50"><div className="flex min-w-0 flex-1 items-center gap-2" style={{ paddingInlineStart: Math.min(depth, 8) * 20 }}><button type="button" disabled={!item._count.children} aria-label={`${collapsed.includes(item.id) ? "Expand" : "Collapse"} ${item.title}`} onClick={() => setCollapsed((current) => current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id])} className="w-6 shrink-0 text-sm text-zinc-500 disabled:opacity-20">{collapsed.includes(item.id) ? "▸" : "▾"}</button><span className="min-w-0"><span className="block truncate text-sm font-semibold text-zinc-950">{canEdit && <span className="me-2 cursor-grab text-zinc-400">⠿</span>}{item.title}</span><span className="block text-xs text-zinc-500">{item._count.documents} articles · {item._count.faqs} FAQs · {item._count.children} subcategories</span></span></div><div className="flex flex-wrap items-center gap-2"><Label value={item.status} />{item.status === "PUBLISHED" && <a className="text-xs font-medium underline" href={previewHref(item)} target="_blank" rel="noreferrer">Preview</a>}{canEdit && <><button type="button" disabled={siblingIndex === 0} onClick={() => onMove(item.id, -1)} className="rounded border border-zinc-200 px-2 text-xs disabled:opacity-30" aria-label={`Move ${item.title} up`}>↑</button><button type="button" disabled={siblingIndex === siblingCount - 1} onClick={() => onMove(item.id, 1)} className="rounded border border-zinc-200 px-2 text-xs disabled:opacity-30" aria-label={`Move ${item.title} down`}>↓</button><button type="button" className="text-xs font-medium underline" onClick={() => onEdit(item)}>Edit</button></>}{canCreate && <button type="button" className="text-xs font-medium underline" onClick={() => onCreateChild(item.id)}>+ Subcategory</button>}<WorkflowButtons entity="category" item={item} canPublish={canPublish} canArchive={canArchive} onTransition={onTransition} /></div></div>)}</div></section>;
    })}
    {!loading && !visible.length && <p className="p-8 text-center text-sm text-zinc-500">No matching categories.</p>}
  </div>;
}

type FaqTableFilters = { query: string; categoryId: string; documentId: string; contentAreaId: string; audience: string; language: string; status: string };

function FaqTable({ items, total, page, filters, onFilter, onPage, categories, documents, loading, canCreate, canEdit, canPublish, canArchive, onCreate, onEdit, onDuplicate, onTransition, onDragStart, onDrop, onMove }: {
  items: Faq[]; total: number; page: number; filters: FaqTableFilters; onFilter: (key: keyof FaqTableFilters, value: string) => void; onPage: (page: number) => void;
  categories: Category[]; documents: DocumentChoice[]; loading: boolean; canCreate: boolean; canEdit: boolean; canPublish: boolean; canArchive: boolean;
  onCreate: () => void; onEdit: (item: Faq) => void; onDuplicate: (item: Faq) => void; onTransition: TransitionHandler;
  onDragStart: (id: string) => void; onDrop: (id: string) => void; onMove: (id: string, delta: -1 | 1) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / 25));
  return <div>
    <div className="border-b border-zinc-100 p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Frequently asked questions</h2><p className="text-xs text-zinc-500">Search and manage questions across pages and categories.</p></div>{canCreate && <button type="button" onClick={onCreate} className="rounded-xl bg-zinc-950 px-3 py-2 text-sm font-medium text-white">+ New FAQ</button>}</div><div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4"><input className={`${inputClass} sm:col-span-2`} value={filters.query} onChange={(event) => onFilter("query", event.target.value)} placeholder="Search questions" aria-label="Search FAQs" /><select className={inputClass} value={filters.contentAreaId} onChange={(event) => onFilter("contentAreaId", event.target.value)} aria-label="Content area"><option value="">All content areas</option>{categories.filter((item) => !item.parentId).map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select><select className={inputClass} value={filters.categoryId} onChange={(event) => onFilter("categoryId", event.target.value)} aria-label="Category"><option value="">All categories</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select><select className={inputClass} value={filters.documentId} onChange={(event) => onFilter("documentId", event.target.value)} aria-label="Page"><option value="">All pages</option>{documents.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select><select className={inputClass} value={filters.audience} onChange={(event) => onFilter("audience", event.target.value)} aria-label="Audience"><option value="">All audiences</option><option value="PUBLIC">Public</option><option value="GUEST">Guest</option><option value="HOST">Host</option></select><select className={inputClass} value={filters.language} onChange={(event) => onFilter("language", event.target.value)} aria-label="Language"><option value="">All languages</option>{SUPPORTED_LOCALES.map((locale) => <option key={locale.code} value={locale.code}>{locale.label}</option>)}</select><select className={inputClass} value={filters.status} onChange={(event) => onFilter("status", event.target.value)} aria-label="Publication status"><option value="">All statuses</option><option value="DRAFT">Draft</option><option value="IN_REVIEW">In review</option><option value="PUBLISHED">Published</option><option value="ARCHIVED">Archived</option></select></div></div>
    <div className="divide-y divide-zinc-100">{loading ? <p className="p-8 text-center text-zinc-500">Loading…</p> : items.map((item, index) => { const translation = exactTranslation(item.translations, filters.language || "en") ?? exactTranslation(item.translations, "en"); const answer = translation?.answer ?? []; const href = item.document ? `/admin/information-preview/document/${item.documentId}` : item.category ? item.audience === "HOST" ? `/admin/information-preview/hosting-resources/${item.category.slug}` : `/admin/information-preview/help/${item.category.slug}` : null; return <div key={item.id} draggable={canEdit} onDragStart={() => onDragStart(item.id)} onDragOver={(event) => event.preventDefault()} onDrop={() => onDrop(item.id)} className="p-4 hover:bg-zinc-50"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><p className="font-semibold text-zinc-950">{canEdit && <span className="me-2 cursor-grab text-zinc-400">⠿</span>}{translation?.question ?? item.question}</p><p className="mt-1 text-xs text-zinc-500">{item.document?.slug ? `Page: ${item.document.slug}` : ""}{item.document?.slug && item.category?.slug ? " · " : ""}{item.category?.slug ? `Category: ${item.category.slug}` : ""} · {item.audience} · {item.translations.map((entry) => entry.locale.toUpperCase()).join(", ")}{item.updatedAt ? ` · Updated ${new Date(item.updatedAt).toLocaleDateString()}` : ""}</p></div><div className="flex flex-wrap items-center gap-2"><Label value={item.status} />{href && <a href={href} target="_blank" rel="noreferrer" className="text-xs font-medium underline">Preview page</a>}{canEdit && <><button type="button" onClick={() => onEdit(item)} className="text-xs font-medium underline">Edit</button><button type="button" onClick={() => onDuplicate(item)} className="text-xs font-medium underline">Duplicate</button><button type="button" disabled={index === 0} onClick={() => onMove(item.id, -1)} className="text-xs disabled:opacity-30">↑</button><button type="button" disabled={index === items.length - 1} onClick={() => onMove(item.id, 1)} className="text-xs disabled:opacity-30">↓</button></>}<WorkflowButtons entity="faq" item={item} canPublish={canPublish} canArchive={canArchive} onTransition={onTransition} /></div></div><details className="mt-2"><summary className="cursor-pointer text-xs font-medium text-zinc-600">Show answer</summary><div className="mt-2 rounded-lg bg-white p-3 text-sm leading-6 text-zinc-700" dir={localeDirection((translation?.locale ?? "en") as SupportedLocale)}>{answer.length ? answer.map((block, blockIndex) => <p key={blockIndex}>{blockText(block)}</p>) : "No answer for this language."}</div></details></div>; })}{!loading && !items.length && <p className="p-8 text-center text-sm text-zinc-500">No FAQs match these filters.</p>}</div>
    <div className="flex items-center justify-between border-t border-zinc-200 p-4 text-sm"><span>{total} FAQs · Page {page} of {totalPages}</span><div className="flex gap-2"><button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className="rounded-lg border border-zinc-300 px-3 py-1.5 disabled:opacity-40">Previous</button><button type="button" disabled={page >= totalPages} onClick={() => onPage(page + 1)} className="rounded-lg border border-zinc-300 px-3 py-1.5 disabled:opacity-40">Next</button></div></div>
  </div>;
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
                {humanize(placement)}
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
                  {humanize(item.placement)} · {humanize(item.audience)} ·{" "}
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
  translationDashboard,
  loading,
  onEdit,
  mode,
}: {
  review: ReviewAuditData | null;
  translationDashboard: TranslationDashboard | null;
  loading: boolean;
  onEdit: (id: string) => void;
  mode: "review" | "translations";
}) {
  const [transferMessage, setTransferMessage] = useState<string | null>(null);
  const importFile = async (file: File) => {
    try {
      const payload = JSON.parse(await file.text());
      const result = await request<{ imported: number }>("/api/v1/admin/information/translations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "import", payload }),
      });
      setTransferMessage(`Imported ${result.imported} draft translation records. Review and approve them before publication.`);
    } catch (cause) {
      setTransferMessage(cause instanceof Error ? cause.message : "Translation import failed");
    }
  };
  if (loading || !review) {
    return <p className="p-8 text-center text-zinc-500">Loading review & audit queue…</p>;
  }

  return (
    <div className="space-y-6 p-4">
      {mode === "review" && <div role="status" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
        <p className="text-sm font-semibold">Publication readiness: review required</p>
        <p className="mt-1 text-sm leading-6">
          {review.pending.length} documents await approval; {review.unsupportedSources.length} sources describe unsupported features. Review the issues below before approving any public content.
        </p>
      </div>}
      {mode === "review" && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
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
      </div>}
      {mode === "translations" && <div role="status" className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sky-950"><p className="text-sm font-semibold">Translation workspace</p><p className="mt-1 text-sm leading-6">Review stored language coverage and open a document to author a missing translation. No machine translation is generated or published.</p></div>}

      <div className="grid gap-6 lg:grid-cols-2">
        {mode === "translations" && translationDashboard && <section className="rounded-2xl border border-zinc-200 p-4 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-medium text-zinc-950">Translation dashboard</h2>
              <p className="mt-1 text-xs text-zinc-500">Coverage is calculated from stored database translations. Missing content is never filled with invented or machine-published text.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-medium hover:bg-zinc-50" onClick={() => window.open("/api/v1/admin/information/translations?action=export", "_blank", "noopener,noreferrer")}>Export translations</button>
              <label className="cursor-pointer rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-medium text-white">
                Import validated JSON
                <input className="sr-only" type="file" accept="application/json,.json" onChange={(event) => { const file = event.target.files?.[0]; if (file) void importFile(file); event.currentTarget.value = ""; }} />
              </label>
            </div>
          </div>
          {transferMessage && <p role="status" className="mt-3 rounded-lg bg-zinc-50 p-2 text-xs text-zinc-700">{transferMessage}</p>}
          <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b border-zinc-200 text-xs uppercase tracking-wide text-zinc-500"><tr><th className="px-2 py-2">Language</th><th className="px-2 py-2">Completion</th><th className="px-2 py-2">Documents</th><th className="px-2 py-2">Sections</th><th className="px-2 py-2">FAQs</th><th className="px-2 py-2">Categories</th><th className="px-2 py-2">Nav</th><th className="px-2 py-2">Workflow</th></tr></thead><tbody>{translationDashboard.coverage.map((item) => <tr key={item.locale} className="border-b border-zinc-100"><td className="px-2 py-2 font-medium">{localeLabel(item.locale)}</td><td className="px-2 py-2">{item.completion}%</td><td className="px-2 py-2">{item.documents.translated}/{item.documents.total}</td><td className="px-2 py-2">{item.sections.translated}/{item.sections.total}</td><td className="px-2 py-2">{item.faqs.translated}/{item.faqs.total}</td><td className="px-2 py-2">{item.categories.translated}/{item.categories.total}</td><td className="px-2 py-2">{item.navigation.translated}/{item.navigation.total}</td><td className="px-2 py-2 text-xs text-zinc-600">{item.draft} draft · {item.inReview} review · {item.approved + item.published} approved</td></tr>)}</tbody></table></div>
        </section>}
        {mode === "review" && <>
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
        </>}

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
