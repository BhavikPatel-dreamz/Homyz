import type { PageBuilderData } from "@/components/page-builder/types/data";

export type FieldChange = {
  field: string;
  label: string;
  before: unknown;
  after: unknown;
};

export type ComponentDiffItem = {
  id: string;
  type: string;
  label: string;
  changedFields?: string[];
  fromIndex?: number;
  toIndex?: number;
};

export type RevisionComparison = {
  summary: {
    addedCount: number;
    removedCount: number;
    modifiedCount: number;
    reorderedCount: number;
    settingsChangedCount: number;
    translationsChangedCount: number;
    cmsRefsChangedCount: number;
  };
  titleChange: FieldChange | null;
  slugChange: FieldChange | null;
  pageSettingsChanges: FieldChange[];
  seoChanges: FieldChange[];
  socialChanges: FieldChange[];
  addedComponents: ComponentDiffItem[];
  removedComponents: ComponentDiffItem[];
  modifiedComponents: ComponentDiffItem[];
  reorderedComponents: ComponentDiffItem[];
  cmsReferenceChanges: { added: string[]; removed: string[] };
  translationChanges: Array<{ locale: string; status: "added" | "removed" | "modified"; fields: string[] }>;
};

const SEO_KEYS = new Set([
  "seoTitle",
  "metaDescription",
  "canonicalUrl",
  "robotsIndex",
  "robotsFollow",
  "searchVisibility",
  "breadcrumbTitle",
  "structuredData",
  "noindex",
  "nofollow",
]);

const SOCIAL_KEYS = new Set([
  "ogTitle",
  "ogDescription",
  "ogImageAssetId",
  "ogUrl",
  "twitterCard",
  "twitterSite",
  "twitterCreator",
]);

function humanize(key: string): string {
  return key
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

function stableJson(value: unknown): string {
  if (value === undefined) return "undefined";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  const obj = value as Record<string, unknown>;
  return `{${Object.keys(obj).sort().map((k) => `${JSON.stringify(k)}:${stableJson(obj[k])}`).join(",")}}`;
}

function flattenComponents(
  nodes: PageBuilderData["content"] | undefined,
  out: Array<{ id: string; type: string; props: Record<string, unknown>; index: number }> = [],
) {
  if (!Array.isArray(nodes)) return out;
  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    if (!node || typeof node !== "object") continue;
    const props = (node.props ?? {}) as Record<string, unknown>;
    const id = typeof props.id === "string" ? props.id : `${node.type}-${out.length}`;
    out.push({ id, type: String(node.type), props, index: out.length });
    for (const val of Object.values(props)) {
      if (Array.isArray(val) && val.some((item) => item && typeof item === "object" && "type" in item && "props" in item)) {
        flattenComponents(val as PageBuilderData["content"], out);
      }
    }
  }
  return out;
}

function extractCmsRefTokens(value: unknown, out = new Set<string>()): Set<string> {
  if (!value || typeof value !== "object") return out;
  if (Array.isArray(value)) {
    value.forEach((item) => extractCmsRefTokens(item, out));
    return out;
  }
  const obj = value as Record<string, unknown>;
  if ("cmsSource" in obj && obj.cmsSource && typeof obj.cmsSource === "object") {
    const src = obj.cmsSource as Record<string, unknown>;
    if (src.mode && src.mode !== "static") {
      out.add(`${String(src.entity ?? "cms")}:${String(src.mode)}:${JSON.stringify(src.ids ?? src.slugs ?? src.placement ?? "")}`);
    }
  }
  for (const val of Object.values(obj)) {
    if (val && typeof val === "object") extractCmsRefTokens(val, out);
  }
  return out;
}

function componentLabel(type: string, props: Record<string, unknown>): string {
  const title = props.title ?? props.heading ?? props.text ?? props.label ?? props.brandLabel;
  if (typeof title === "string" && title.trim()) {
    const clipped = title.trim().slice(0, 48);
    return `${type}: "${clipped}"`;
  }
  return type;
}

function diffRecord(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
  ignore = new Set<string>(["id", "createdAt", "updatedAt", "createdById", "updatedById", "documentId"]),
): FieldChange[] {
  const b = before ?? {};
  const a = after ?? {};
  const keys = new Set([...Object.keys(b), ...Object.keys(a)]);
  const changes: FieldChange[] = [];
  for (const key of keys) {
    if (ignore.has(key)) continue;
    if (stableJson(b[key]) !== stableJson(a[key])) {
      changes.push({
        field: key,
        label: humanize(key),
        before: b[key] ?? null,
        after: a[key] ?? null,
      });
    }
  }
  return changes;
}

export function compareRevisionSnapshots(
  fromSnap: {
    data: PageBuilderData;
    settings?: Record<string, unknown> | null;
    translations?: Array<{ locale: string; title?: string; excerpt?: string | null; heroTitle?: string | null; heroDescription?: string | null; seoTitle?: string | null; seoDescription?: string | null }> | null;
  },
  toSnap: {
    data: PageBuilderData;
    settings?: Record<string, unknown> | null;
    translations?: Array<{ locale: string; title?: string; excerpt?: string | null; heroTitle?: string | null; heroDescription?: string | null; seoTitle?: string | null; seoDescription?: string | null }> | null;
  },
): RevisionComparison {
  const fromRoot = (fromSnap.data?.root?.props ?? {}) as Record<string, unknown>;
  const toRoot = (toSnap.data?.root?.props ?? {}) as Record<string, unknown>;

  const titleChange =
    stableJson(fromRoot.title) !== stableJson(toRoot.title)
      ? { field: "title", label: "Page title", before: fromRoot.title ?? null, after: toRoot.title ?? null }
      : null;

  const fromSlug = fromSnap.settings?.slug ?? fromRoot.slug ?? null;
  const toSlug = toSnap.settings?.slug ?? toRoot.slug ?? null;
  const slugChange =
    stableJson(fromSlug) !== stableJson(toSlug)
      ? { field: "slug", label: "Slug", before: fromSlug, after: toSlug }
      : null;

  const rawSettingsChanges = [
    ...diffRecord(fromRoot, toRoot, new Set(["title"])),
    ...diffRecord(fromSnap.settings, toSnap.settings),
  ];
  const seenFields = new Set<string>();
  const pageSettingsChanges: FieldChange[] = [];
  const seoChanges: FieldChange[] = [];
  const socialChanges: FieldChange[] = [];

  for (const ch of rawSettingsChanges) {
    if (seenFields.has(ch.field)) continue;
    seenFields.add(ch.field);
    if (SEO_KEYS.has(ch.field)) seoChanges.push(ch);
    else if (SOCIAL_KEYS.has(ch.field)) socialChanges.push(ch);
    else if (ch.field !== "slug") pageSettingsChanges.push(ch);
  }

  const fromComps = flattenComponents(fromSnap.data?.content);
  const toComps = flattenComponents(toSnap.data?.content);
  const fromById = new Map(fromComps.map((c) => [c.id, c]));
  const toById = new Map(toComps.map((c) => [c.id, c]));

  const addedComponents: ComponentDiffItem[] = [];
  const removedComponents: ComponentDiffItem[] = [];
  const modifiedComponents: ComponentDiffItem[] = [];
  const reorderedComponents: ComponentDiffItem[] = [];

  for (const comp of toComps) {
    const prev = fromById.get(comp.id);
    if (!prev) {
      addedComponents.push({ id: comp.id, type: comp.type, label: componentLabel(comp.type, comp.props), toIndex: comp.index });
      continue;
    }
    const changedProps = diffRecord(prev.props, comp.props, new Set(["id", "content", "left", "right", "col1", "col2", "col3", "items", "primary", "secondaryTop", "secondaryBottom", "wideBottom", "contentSlot"]));
    if (changedProps.length > 0) {
      modifiedComponents.push({
        id: comp.id,
        type: comp.type,
        label: componentLabel(comp.type, comp.props),
        changedFields: changedProps.map((c) => c.label),
      });
    }
    if (prev.index !== comp.index) {
      reorderedComponents.push({
        id: comp.id,
        type: comp.type,
        label: componentLabel(comp.type, comp.props),
        fromIndex: prev.index,
        toIndex: comp.index,
      });
    }
  }

  for (const comp of fromComps) {
    if (!toById.has(comp.id)) {
      removedComponents.push({ id: comp.id, type: comp.type, label: componentLabel(comp.type, comp.props), fromIndex: comp.index });
    }
  }

  const fromRefs = extractCmsRefTokens(fromSnap.data);
  const toRefs = extractCmsRefTokens(toSnap.data);
  const cmsAdded = [...toRefs].filter((r) => !fromRefs.has(r));
  const cmsRemoved = [...fromRefs].filter((r) => !toRefs.has(r));

  const fromTrans = new Map((fromSnap.translations ?? []).map((t) => [t.locale, t]));
  const toTrans = new Map((toSnap.translations ?? []).map((t) => [t.locale, t]));
  const allLocales = new Set([...fromTrans.keys(), ...toTrans.keys()]);
  const translationChanges: RevisionComparison["translationChanges"] = [];

  for (const locale of allLocales) {
    const bt = fromTrans.get(locale);
    const at = toTrans.get(locale);
    if (!bt && at) translationChanges.push({ locale, status: "added", fields: ["title"] });
    else if (bt && !at) translationChanges.push({ locale, status: "removed", fields: ["title"] });
    else if (bt && at) {
      const diffs = diffRecord(bt as unknown as Record<string, unknown>, at as unknown as Record<string, unknown>, new Set(["locale"]));
      if (diffs.length > 0) translationChanges.push({ locale, status: "modified", fields: diffs.map((d) => d.label) });
    }
  }

  return {
    summary: {
      addedCount: addedComponents.length,
      removedCount: removedComponents.length,
      modifiedCount: modifiedComponents.length,
      reorderedCount: reorderedComponents.length,
      settingsChangedCount: pageSettingsChanges.length + seoChanges.length + socialChanges.length,
      translationsChangedCount: translationChanges.length,
      cmsRefsChangedCount: cmsAdded.length + cmsRemoved.length,
    },
    titleChange,
    slugChange,
    pageSettingsChanges,
    seoChanges,
    socialChanges,
    addedComponents,
    removedComponents,
    modifiedComponents,
    reorderedComponents,
    cmsReferenceChanges: { added: cmsAdded, removed: cmsRemoved },
    translationChanges,
  };
}

