import { Prisma } from "@/generated/prisma/client";
import { CmsContentTypeEnum, InformationAudience, InformationAttachmentKind, InformationDocumentKind, InformationPublicationStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db/prisma";
import type { InformationBlock } from "@/lib/information/content";
import { INFORMATION_LANDING_ROUTE_OWNERS } from "@/lib/page-builder/route-ownership";

type PagePayload = Record<string, unknown>;
type StaticPageRow = Awaited<ReturnType<typeof loadStaticPages>>[number];

function json(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function mapCmsStaticPayloadToInformationBlocks(payloadValue: unknown, sectionIdPrefix = "cms-section"): InformationBlock[] {
  const payload = asRecord(payloadValue);
  const sections = Array.isArray(payload.sections) ? payload.sections : [];
  return sections.flatMap((sectionValue, index) => {
    const section = asRecord(sectionValue);
    const result: InformationBlock[] = [];
    const heading = typeof section.title === "string" ? section.title : "";
    const body = typeof section.body === "string" ? section.body : "";
    if (heading.trim()) result.push({ type: "heading", level: 2, id: String(section.id || `${sectionIdPrefix}-${index + 1}`), content: [{ text: heading }] });
    // A legacy section body may contain multiple prose paragraphs. Keep their
    // boundaries in the Information model so Puck renders the same structure.
    for (const paragraph of body.split(/\r?\n\s*\r?\n/).filter(Boolean)) {
      result.push({ type: "paragraph", content: [{ text: paragraph }] });
    }
    if (Array.isArray(section.items) && section.items.length) {
      if (section.layout === "ACCORDION") {
        result.push({
          type: "accordion",
          items: section.items.map((value) => {
            const item = asRecord(value);
            return { label: String(item.label ?? ""), content: [{ type: "paragraph", content: [{ text: String(item.text ?? "") }] }] };
          }),
        });
      } else {
        result.push({
          type: "list",
          ordered: false,
          items: section.items.map((value) => {
            const item = asRecord(value);
            return { content: [{ text: [item.label, item.text].filter((part): part is string => typeof part === "string" && Boolean(part)).join(" — ") }] };
          }),
        });
      }
    }
    if (typeof section.imageUrl === "string" && section.imageUrl) {
      result.push({ type: "image", url: section.imageUrl, alt: String(section.imageAlt ?? ""), caption: "" });
    }
    return result;
  });
}

async function loadStaticPages() {
  return prisma.cmsContent.findMany({
    where: { type: CmsContentTypeEnum.STATIC_PAGE },
    orderBy: [{ slug: "asc" }, { locale: "asc" }],
    include: {
      publication: { include: { version: { include: { mediaReferences: { include: { mediaAsset: true } } } } } },
      versions: { orderBy: { versionNumber: "desc" }, include: { mediaReferences: { include: { mediaAsset: true } } } },
    },
  });
}

function pageSource(row: StaticPageRow) {
  const version = row.publication?.version ?? row.versions[0] ?? null;
  const payload = asRecord(version?.payload) as PagePayload;
  return { row, version, payload };
}

function groupBySlug(rows: StaticPageRow[]) {
  const groups = new Map<string, StaticPageRow[]>();
  for (const row of rows) {
    const slug = row.slug?.trim().toLowerCase();
    if (!slug) continue;
    groups.set(slug, [...(groups.get(slug) ?? []), row]);
  }
  return groups;
}

export function cmsPageToInformationCreate(slug: string, rows: StaticPageRow[], actorId: string, documentId?: string) {
  const sources = rows.map(pageSource);
  const allPublished = rows.every((row) => row.status === "PUBLISHED" && row.publication !== null);
  const locales = [...new Set(rows.map((row) => row.locale))].sort();
  const translations = sources.map(({ row, version, payload }) => ({
    locale: row.locale,
    title: version?.title || row.title || slug,
    excerpt: typeof payload.heroSubtitle === "string" ? payload.heroSubtitle : undefined,
    heroTitle: typeof payload.heroTitle === "string" ? payload.heroTitle : undefined,
    heroDescription: typeof payload.heroSubtitle === "string" ? payload.heroSubtitle : undefined,
    metaTitle: typeof payload.metaTitle === "string" ? payload.metaTitle : undefined,
    metaDescription: typeof payload.metaDescription === "string" ? payload.metaDescription : undefined,
    metadata: json({
      migrationSource: "CMS_STATIC_PAGE",
      sourceCmsContentId: row.id,
      sourceCmsStatus: row.status,
      sourceCmsMetadata: row.metadata,
      publishedVersionId: row.publication?.versionId ?? null,
      latestDraftVersion: row.versions[0] ? { id: row.versions[0].id, versionNumber: row.versions[0].versionNumber, title: row.versions[0].title, payload: row.versions[0].payload, createdAt: row.versions[0].createdAt } : null,
      sourcePayload: payload,
    }),
  }));
  const maxSectionCount = Math.max(0, ...sources.map(({ payload }) => Array.isArray(payload.sections) ? payload.sections.length : 0));
  const sections = Array.from({ length: maxSectionCount }, (_, index) => {
    const localeRows = sources.flatMap(({ row, payload }) => {
      const section = Array.isArray(payload.sections) ? asRecord(payload.sections[index]) : {};
      if (!Object.keys(section).length) return [];
      const title = typeof section.title === "string" ? section.title : null;
      const contentSection = { ...section, title: "" };
      return [{
        locale: row.locale,
        heading: title,
        content: mapCmsStaticPayloadToInformationBlocks({ sections: [contentSection] }, `${slug}-${index + 1}`),
        metadata: json({ sourceSection: section, sourceLayout: section.layout ?? "STANDARD", calloutVariant: section.calloutVariant ?? null }),
      }];
    });
    return {
      key: `cms-static-${index + 1}`,
      kind: "RICH_TEXT" as const,
      displayOrder: index,
      config: json({ migrationSource: "CMS_STATIC_PAGE", sourceLayoutByLocale: Object.fromEntries(localeRows.map((row) => [row.locale, (row.metadata as { sourceLayout?: unknown }).sourceLayout])) }),
      translations: { create: localeRows },
    };
  });
  const mediaReferences = sources.flatMap(({ row, version }) => (version?.mediaReferences ?? []).map((reference) => ({
    locale: row.locale,
    mediaAssetId: reference.mediaAssetId,
    fieldPath: reference.fieldPath,
    asset: reference.mediaAsset,
  })));
  const uniqueAssets = [...new Map(mediaReferences.map((reference) => [reference.mediaAssetId, reference])).values()];
  const publishedAt = rows.flatMap((row) => row.publication?.publishedAt ? [row.publication.publishedAt] : []).sort((a, b) => a.getTime() - b.getTime()).at(-1) ?? null;
  const updatedAt = rows.map((row) => row.updatedAt).sort((a, b) => a.getTime() - b.getTime()).at(-1) ?? new Date();
  const metadata = {
    migrationSource: "CMS_STATIC_PAGE",
    sourceCmsContentIds: rows.map((row) => row.id),
    preserveLegacySnapshots: true,
    routeShadowedBy: INFORMATION_LANDING_ROUTE_OWNERS[slug] !== slug ? INFORMATION_LANDING_ROUTE_OWNERS[slug] ?? null : null,
  };
  // Literal routes already owned by another Information document remain
  // recoverable drafts. The original CMS publication and status stay intact.
  const routeShadowed = Boolean(metadata.routeShadowedBy);

  return {
    ...(documentId ? { id: documentId } : {}),
    kind: InformationDocumentKind.LANDING,
    slug,
    audience: InformationAudience.PUBLIC,
    status: allPublished && !routeShadowed ? InformationPublicationStatus.PUBLISHED : InformationPublicationStatus.DRAFT,
    approvalStatus: routeShadowed ? "PENDING" as const : "APPROVED" as const,
    publishedAt: allPublished && !routeShadowed ? publishedAt : null,
    updatedAt,
    metadata: json(metadata),
    translations: { create: translations },
    sections: { create: sections },
    attachments: uniqueAssets.length ? { create: uniqueAssets.map((reference, index) => ({
      kind: InformationAttachmentKind.EMBEDDED_IMAGE,
      mediaAssetId: reference.mediaAssetId,
      filename: reference.asset.originalFilename,
      displayName: reference.asset.title ?? reference.asset.originalFilename,
      mimeType: reference.asset.mimeType,
      size: reference.asset.size,
      locale: reference.locale,
      displayOrder: index,
      metadata: json({ sourceCmsFieldPath: reference.fieldPath }),
    })) } : undefined,
    pageSettings: {
      create: {
        internalName: rows.find((row) => row.locale === "en")?.title ?? rows[0]?.title ?? slug,
        publicTitle: rows.find((row) => row.locale === "en")?.title ?? rows[0]?.title ?? slug,
        slug,
        description: String(sources.find(({ row }) => row.locale === "en")?.payload.heroSubtitle ?? ""),
        pageType: "CUSTOM",
        seoTitle: String(sources.find(({ row }) => row.locale === "en")?.payload.metaTitle ?? "") || null,
        metaDescription: String(sources.find(({ row }) => row.locale === "en")?.payload.metaDescription ?? "") || null,
        defaultLocale: rows.some((row) => row.locale === "en") ? "en" : rows[0]?.locale ?? "en",
        availableLocales: locales,
        localizedSlugs: json(Object.fromEntries(locales.map((locale) => [locale, slug]))),
        createdBy: { connect: { id: actorId } },
        updatedBy: { connect: { id: actorId } },
      },
    },
  } satisfies Prisma.InformationDocumentCreateInput;
}

/** Read a complete legacy static-page locale group without changing its CMS source. */
export async function loadCmsStaticPageGroup(documentId: string): Promise<StaticPageRow[] | null> {
  const row = await prisma.cmsContent.findFirst({
    where: { id: documentId, type: CmsContentTypeEnum.STATIC_PAGE },
    select: { slug: true },
  });
  if (!row?.slug) return null;
  return loadStaticPages().then((rows) => rows.filter((item) => item.slug?.trim().toLowerCase() === row.slug!.trim().toLowerCase()));
}

export type CmsStaticMigrationItem = {
  slug: string;
  sourceIds: string[];
  sourceLocales: string[];
  statuses: string[];
  outcome: "would_import" | "imported" | "already_imported" | "overlap_skipped" | "failed";
  error?: string;
};

export const cmsStaticPagePuckMigrationService = {
  async run(options: { mode: "dry_run" | "apply"; actorId: string }) {
    const cmsPages = await loadStaticPages();
    const existingDocs = await prisma.informationDocument.findMany({ select: { id: true, slug: true, metadata: true } });
    const existingBySlug = new Map(existingDocs.map((doc) => [doc.slug.toLowerCase(), doc]));
    const groups = groupBySlug(cmsPages);
    const items: CmsStaticMigrationItem[] = [];
    for (const [slug, rows] of groups) {
      const existing = existingBySlug.get(slug);
      const item: CmsStaticMigrationItem = {
        slug,
        sourceIds: rows.map((row) => row.id),
        sourceLocales: [...new Set(rows.map((row) => row.locale))].sort(),
        statuses: [...new Set(rows.map((row) => row.status))].sort(),
        outcome: "would_import",
      };
      if (existing) {
        const metadata = asRecord(existing.metadata);
        item.outcome = metadata.migrationSource === "CMS_STATIC_PAGE" ? "already_imported" : "overlap_skipped";
        items.push(item);
        continue;
      }
      if (options.mode === "dry_run") {
        items.push(item);
        continue;
      }
      try {
        const create = cmsPageToInformationCreate(slug, rows, options.actorId);
        await prisma.informationDocument.create({ data: create });
        item.outcome = "imported";
      } catch (error) {
        item.outcome = "failed";
        item.error = error instanceof Error ? error.message : String(error);
      }
      items.push(item);
    }
    return {
      mode: options.mode,
      totalCmsRows: cmsPages.length,
      totalCmsSlugs: groups.size,
      importedCount: items.filter((item) => item.outcome === "imported" || item.outcome === "would_import").length,
      alreadyImportedCount: items.filter((item) => item.outcome === "already_imported").length,
      overlapSkippedCount: items.filter((item) => item.outcome === "overlap_skipped").length,
      failedCount: items.filter((item) => item.outcome === "failed").length,
      items,
    };
  },
};
