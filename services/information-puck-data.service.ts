import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import { parseInformationBlocks, isSafeInformationHref } from "@/lib/information/content";
import { informationCategoryHref, informationDocumentHref } from "@/services/information-public.service";
import { isCmsSource, type CmsEntity, type CmsResolvedItem, type CmsResolvedSource, type CmsSource } from "@/components/page-builder/types/cms-source";

type Visibility = "admin" | "public";
const publicStatus = { status: "PUBLISHED" as const, publishedAt: { lte: new Date() } };
const translation = <T extends { locale: string; metadata?: unknown }>(rows: T[], locale: string, mode: Visibility): T | undefined => {
  const exact = rows.find((row) => row.locale.toLowerCase() === locale.toLowerCase());
  const state = exact?.metadata && typeof exact.metadata === "object" && !Array.isArray(exact.metadata)
    ? (exact.metadata as { translationStatus?: string }).translationStatus : undefined;
  return (exact && (mode === "admin" || locale === "en" || state === "APPROVED" || state === "PUBLISHED") ? exact : undefined)
    ?? rows.find((row) => row.locale === "en");
};
const unique = (values: string[]) => [...new Set(values.filter(Boolean))];

function trimSource(source: CmsSource): CmsSource {
  if (!isCmsSource(source)) throw AppError.validation("Invalid CMS data source");
  return { ...source, ids: unique(source.ids ?? []), limit: source.limit ?? 12 };
}

export async function assertPuckCmsReferences(data: unknown, existing: unknown): Promise<void> {
  const sources: CmsSource[] = [];
  const existingIds = new Set<string>();
  const walk = (value: unknown, collect: Set<string> | CmsSource[], depth = 0) => {
    if (depth > 20 || !value || typeof value !== "object") return;
    if (Array.isArray(value)) { value.forEach((item) => walk(item, collect, depth + 1)); return; }
    for (const [key, child] of Object.entries(value)) {
      if (key === "cmsSource" && child !== undefined && child !== null) {
        if (!isCmsSource(child)) throw AppError.validation("Invalid CMS data source");
        if (collect instanceof Set) (child.ids ?? []).forEach((id) => collect.add(`${child.entity}:${id}`));
        else collect.push(child);
      } else walk(child, collect, depth + 1);
    }
  };
  walk(data, sources);
  walk(existing, existingIds);
  if (!sources.length) return;
  const refs = sources.flatMap((source) => (source.ids ?? []).map((id) => ({ entity: source.entity, id })));
  if (refs.length > 500) throw AppError.validation("Too many CMS references in this layout");
  const byEntity = (entity: CmsEntity) => unique(refs.filter((ref) => ref.entity === entity).map((ref) => ref.id));
  const [documents, categories, faqs, navigation] = await Promise.all([
    prisma.informationDocument.findMany({ where: { id: { in: unique([...byEntity("document"), ...byEntity("article"), ...byEntity("policy")]) } }, select: { id: true, kind: true, status: true } }),
    prisma.informationCategory.findMany({ where: { id: { in: byEntity("category") } }, select: { id: true, status: true } }),
    prisma.informationFaq.findMany({ where: { id: { in: byEntity("faq") } }, select: { id: true, status: true } }),
    prisma.informationNavigationItem.findMany({ where: { id: { in: byEntity("navigation") } }, select: { id: true, status: true } }),
  ]);
  const found = new Map<string, { status: string; kind?: string }>();
  documents.forEach((row) => found.set(`document:${row.id}`, row));
  categories.forEach((row) => found.set(`category:${row.id}`, row));
  faqs.forEach((row) => found.set(`faq:${row.id}`, row));
  navigation.forEach((row) => found.set(`navigation:${row.id}`, row));
  for (const ref of refs) {
    const key = `${ref.entity === "article" || ref.entity === "policy" ? "document" : ref.entity}:${ref.id}`;
    const row = found.get(key);
    if (!row) {
      if (existingIds.has(`${ref.entity}:${ref.id}`)) continue;
      throw AppError.validation(`CMS ${ref.entity} ${ref.id} no longer exists`);
    }
    if (ref.entity === "article" && row.kind !== "ARTICLE" || ref.entity === "policy" && row.kind !== "POLICY") {
      throw AppError.validation(`CMS ${ref.entity} ${ref.id} has the wrong document type`);
    }
    if (row.status === "ARCHIVED" && !existingIds.has(`${ref.entity}:${ref.id}`)) {
      throw AppError.validation(`Archived CMS ${ref.entity} ${ref.id} cannot be newly attached`);
    }
  }
}

export async function selectPuckCms(input: { entity: CmsEntity; q?: string; page?: number; limit?: number; locale?: string; categoryId?: string; status?: string; kind?: string }) {
  const { entity } = input;
  const q = (input.q ?? "").trim().slice(0, 100);
  const page = Math.max(1, Math.min(1000, input.page ?? 1));
  const limit = Math.max(1, Math.min(30, input.limit ?? 12));
  const skip = (page - 1) * limit;
  const locale = input.locale ?? "en";
  const allowedStatus = ["DRAFT", "IN_REVIEW", "PUBLISHED"].includes(input.status ?? "") ? input.status : undefined;
  if (entity === "document" || entity === "article" || entity === "policy") {
    const where: Prisma.InformationDocumentWhereInput = {
      status: allowedStatus as Prisma.EnumInformationPublicationStatusFilter | undefined ?? { not: "ARCHIVED" },
      ...(entity === "article" ? { kind: "ARTICLE" } : entity === "policy" ? { kind: "POLICY" } : {}),
      ...(input.kind === "LANDING" || input.kind === "ARTICLE" || input.kind === "POLICY" ? { kind: input.kind } : {}),
      ...(input.categoryId ? { categories: { some: { categoryId: input.categoryId } } } : {}),
      ...(q ? { OR: [{ slug: { contains: q, mode: "insensitive" } }, { translations: { some: { title: { contains: q, mode: "insensitive" } } } }] } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.informationDocument.findMany({ where, skip, take: limit, orderBy: [{ displayOrder: "asc" }, { id: "asc" }], select: { id: true, kind: true, slug: true, status: true, audience: true, updatedAt: true, translations: { select: { locale: true, title: true, excerpt: true, metadata: true } }, categories: { orderBy: { displayOrder: "asc" }, take: 1, select: { category: { select: { slug: true } } } } } }),
      prisma.informationDocument.count({ where }),
    ]);
    return { items: rows.map((row): CmsResolvedItem => ({ id: row.id, entity: row.kind === "ARTICLE" ? "article" : row.kind === "POLICY" ? "policy" : "document", kind: row.kind, status: row.status, audience: row.audience, slug: row.slug, title: translation(row.translations, locale, "admin")?.title ?? row.slug, description: translation(row.translations, locale, "admin")?.excerpt ?? "", href: informationDocumentHref(row) ?? undefined, updatedAt: row.updatedAt.toISOString() })), total, page, limit };
  }
  if (entity === "category") {
    const where: Prisma.InformationCategoryWhereInput = { status: allowedStatus as Prisma.EnumInformationPublicationStatusFilter | undefined ?? { not: "ARCHIVED" }, ...(input.categoryId ? { parentId: input.categoryId } : {}), ...(q ? { OR: [{ slug: { contains: q, mode: "insensitive" } }, { translations: { some: { title: { contains: q, mode: "insensitive" } } } }] } : {}) };
    const [rows, total] = await Promise.all([prisma.informationCategory.findMany({ where, skip, take: limit, orderBy: [{ displayOrder: "asc" }, { id: "asc" }], select: { id: true, slug: true, status: true, audience: true, parentId: true, icon: true, translations: { select: { locale: true, title: true, description: true, metadata: true } }, _count: { select: { documents: true } } } }), prisma.informationCategory.count({ where })]);
    return { items: rows.map((row): CmsResolvedItem => ({ id: row.id, entity, status: row.status, title: translation(row.translations, locale, "admin")?.title ?? row.slug, description: translation(row.translations, locale, "admin")?.description ?? "", slug: row.slug, href: informationCategoryHref(row), parentId: row.parentId ?? undefined, audience: row.audience, count: row._count.documents, icon: row.icon ?? undefined })), total, page, limit };
  }
  if (entity === "faq") {
    const where: Prisma.InformationFaqWhereInput = { status: allowedStatus as Prisma.EnumInformationPublicationStatusFilter | undefined ?? { not: "ARCHIVED" }, ...(input.categoryId ? { categoryId: input.categoryId } : {}), ...(q ? { translations: { some: { question: { contains: q, mode: "insensitive" } } } } : {}) };
    const [rows, total] = await Promise.all([prisma.informationFaq.findMany({ where, skip, take: limit, orderBy: [{ displayOrder: "asc" }, { id: "asc" }], select: { id: true, status: true, categoryId: true, documentId: true, translations: { select: { locale: true, question: true } } } }), prisma.informationFaq.count({ where })]);
    return { items: rows.map((row): CmsResolvedItem => ({ id: row.id, entity, status: row.status, title: translation(row.translations, locale, "admin")?.question ?? "Untitled FAQ", categoryId: row.categoryId ?? undefined })), total, page, limit };
  }
  const where: Prisma.InformationNavigationItemWhereInput = { status: allowedStatus as Prisma.EnumInformationPublicationStatusFilter | undefined ?? { not: "ARCHIVED" }, ...(q ? { translations: { some: { label: { contains: q, mode: "insensitive" } } } } : {}) };
  const [rows, total] = await Promise.all([prisma.informationNavigationItem.findMany({ where, skip, take: limit, orderBy: [{ placement: "asc" }, { displayOrder: "asc" }, { id: "asc" }], select: { id: true, placement: true, status: true, translations: { select: { locale: true, label: true } } } }), prisma.informationNavigationItem.count({ where })]);
  return { items: rows.map((row): CmsResolvedItem => ({ id: row.id, entity, status: row.status, title: translation(row.translations, locale, "admin")?.label ?? row.placement, description: row.placement })), total, page, limit };
}

export async function resolvePuckCmsSources(sourcesInput: CmsSource[], options: { mode: Visibility; locale?: string; currentDocumentId?: string }): Promise<CmsResolvedSource[]> {
  const sources = sourcesInput.map(trimSource);
  if (sources.length > 70) throw AppError.validation("Too many CMS sources in one request");
  const locale = options.locale ?? "en";
  const publicOnly = options.mode === "public";
  const docIds = unique(sources.flatMap((source) => source.entity === "document" || source.entity === "article" || source.entity === "policy" ? [...source.ids ?? [], source.documentId ?? ""] : []));
  const categoryIds = unique(sources.flatMap((source) => source.entity === "category" ? source.ids ?? [] : []).concat(sources.map((source) => source.categoryId ?? "")));
  const faqIds = unique(sources.flatMap((source) => source.entity === "faq" ? source.ids ?? [] : []));
  const navIds = unique(sources.flatMap((source) => source.entity === "navigation" ? source.ids ?? [] : []));
  const recursiveRoots = unique(sources.filter((source) => source.includeSubcategories && source.categoryId).map((source) => source.categoryId ?? ""));
  const descendants = recursiveRoots.length ? await prisma.$queryRaw<Array<{ rootId: string; id: string }>>(Prisma.sql`
    WITH RECURSIVE tree AS (
      SELECT c."id" AS "rootId", c."id", ARRAY[c."id"] AS path, 0 AS depth
      FROM "InformationCategory" c WHERE c."id" IN (${Prisma.join(recursiveRoots)})
      UNION ALL
      SELECT tree."rootId", child."id", tree.path || child."id", tree.depth + 1
      FROM tree JOIN "InformationCategory" child ON child."parentId" = tree."id"
      WHERE tree.depth < 6 AND NOT child."id" = ANY(tree.path)
    ) SELECT "rootId", "id" FROM tree
  `) : [];
  const categoryDescendants = (rootId?: string) => unique(descendants.filter((row) => row.rootId === rootId).map((row) => row.id));
  const candidateCategoryIds = unique([...categoryIds, ...descendants.map((row) => row.id)]);
  const relationSources = unique(sources.filter((source) => source.mode === "related").map((source) => source.documentId ?? options.currentDocumentId ?? ""));
  const relations = await prisma.informationDocumentRelation.findMany({ where: { sourceDocumentId: { in: relationSources } }, orderBy: [{ displayOrder: "asc" }, { targetDocumentId: "asc" }], select: { sourceDocumentId: true, targetDocumentId: true, displayOrder: true } });
  const relatedIds = unique(relations.map((row) => row.targetDocumentId));
  const wantsLatest = sources.some((source) => (source.entity === "article" || source.entity === "document") && source.mode === "latest");
  const wantsRootCategories = sources.some((source) => source.entity === "category" && (source.mode === "latest" || source.mode === "featured"));
  const [documents, categories, faqs, navigation] = await Promise.all([
    prisma.informationDocument.findMany({ where: { OR: [{ id: { in: unique([...docIds, ...relatedIds, options.currentDocumentId ?? ""]) } }, ...(sources.some((source) => source.mode === "featured") ? [{ kind: "ARTICLE" as const, featured: true }] : []), ...(wantsLatest ? [{ kind: "ARTICLE" as const }] : []), ...(candidateCategoryIds.length ? [{ categories: { some: { categoryId: { in: candidateCategoryIds } } } }] : [])], ...(publicOnly ? { ...publicStatus, approvalStatus: "APPROVED" } : {}) }, take: 1000, orderBy: [{ updatedAt: "desc" }, { id: "asc" }], select: { id: true, kind: true, slug: true, status: true, approvalStatus: true, publishedAt: true, audience: true, featured: true, displayOrder: true, updatedAt: true, effectiveAt: true, heroMediaAssetId: true, translations: { select: { locale: true, title: true, excerpt: true, metadata: true } }, categories: { orderBy: { displayOrder: "asc" }, select: { categoryId: true, category: { select: { slug: true } } } }, outgoingRelations: { orderBy: { displayOrder: "asc" }, select: { targetDocumentId: true } }, sections: { orderBy: { displayOrder: "asc" }, select: { id: true, key: true, translations: { select: { locale: true, heading: true, content: true, metadata: true } } } } } }),
    prisma.informationCategory.findMany({ where: { OR: [{ id: { in: categoryIds } }, { parentId: { in: categoryIds } }, ...(wantsRootCategories ? [{ parentId: null }] : [])], ...(publicOnly ? publicStatus : {}) }, take: 1000, orderBy: [{ displayOrder: "asc" }, { id: "asc" }], select: { id: true, slug: true, status: true, audience: true, parentId: true, featured: true, icon: true, displayOrder: true, translations: { select: { locale: true, title: true, description: true, metadata: true } }, _count: { select: { documents: true } } } }),
    prisma.informationFaq.findMany({ where: { OR: [{ id: { in: faqIds } }, { categoryId: { in: candidateCategoryIds } }, { documentId: { in: unique([options.currentDocumentId ?? "", ...docIds]) } }], ...(publicOnly ? publicStatus : {}) }, take: 1000, orderBy: [{ displayOrder: "asc" }, { id: "asc" }], select: { id: true, status: true, categoryId: true, documentId: true, displayOrder: true, translations: { select: { locale: true, question: true, answer: true } } } }),
    prisma.informationNavigationItem.findMany({ where: { OR: [{ id: { in: navIds } }, { placement: { in: sources.filter((s) => s.entity === "navigation" && s.mode === "navigation").map((s) => (s.placement ?? "HELP_CENTER") as never) } }], ...(publicOnly ? publicStatus : {}) }, take: 1000, orderBy: [{ displayOrder: "asc" }, { id: "asc" }], select: { id: true, status: true, placement: true, displayOrder: true, href: true, documentId: true, categoryId: true, document: { select: { id: true, kind: true, slug: true, status: true, approvalStatus: true, publishedAt: true, audience: true, categories: { orderBy: { displayOrder: "asc" }, take: 1, select: { category: { select: { slug: true } } } } } }, category: { select: { slug: true, audience: true, status: true, publishedAt: true } }, translations: { select: { locale: true, label: true } } } }),
  ]);
  const mediaIds = unique(documents.map((doc) => doc.heroMediaAssetId ?? ""));
  const media = new Map((await prisma.cmsMediaAsset.findMany({ where: { id: { in: mediaIds }, status: "READY" }, select: { id: true, url: true } })).map((row) => [row.id, row.url]));
  const publishedCounts = await prisma.informationDocumentCategory.groupBy({ by: ["categoryId"], where: { categoryId: { in: categories.map((row) => row.id) }, document: { status: "PUBLISHED", approvalStatus: "APPROVED", publishedAt: { lte: new Date() } } }, _count: { documentId: true } });
  const countByCategory = new Map(publishedCounts.map((row) => [row.categoryId, row._count.documentId]));
  const docMap = new Map(documents.map((row) => [row.id, row]));
  const categoryMap = new Map(categories.map((row) => [row.id, row]));
  const faqMap = new Map(faqs.map((row) => [row.id, row]));
  const navMap = new Map(navigation.map((row) => [row.id, row]));
  const missing = (id: string, entity: CmsEntity): CmsResolvedItem => ({ id, entity, status: "MISSING", missing: true, title: "Missing or unavailable reference" });
  const documentItem = (row: typeof documents[number]): CmsResolvedItem => {
    const value = translation(row.translations, locale, options.mode);
    return { id: row.id, entity: row.kind === "ARTICLE" ? "article" : row.kind === "POLICY" ? "policy" : "document", status: row.status, kind: row.kind, slug: row.slug, audience: row.audience, title: value?.title ?? row.slug, description: value?.excerpt ?? "", locale: value?.locale ?? "en", href: informationDocumentHref(row) ?? undefined, categoryId: row.categories[0]?.categoryId, imageUrl: row.heroMediaAssetId ? media.get(row.heroMediaAssetId) : undefined, updatedAt: row.updatedAt.toISOString(), effectiveAt: row.effectiveAt?.toISOString().slice(0, 10), sections: row.kind === "POLICY" ? row.sections.map((section) => { const text = translation(section.translations, locale, options.mode); return { id: section.key, heading: text?.heading ?? "", content: parseInformationBlocks(text?.content) }; }) : undefined };
  };
  const categoryItem = (row: typeof categories[number]): CmsResolvedItem => { const value = translation(row.translations, locale, options.mode); return { id: row.id, entity: "category", status: row.status, title: value?.title ?? row.slug, description: value?.description ?? "", slug: row.slug, href: informationCategoryHref(row), locale: value?.locale ?? "en", audience: row.audience, parentId: row.parentId ?? undefined, count: countByCategory.get(row.id) ?? 0, icon: row.icon ?? undefined }; };
  const faqItem = (row: typeof faqs[number]): CmsResolvedItem => { const value = translation(row.translations, locale, options.mode); return { id: row.id, entity: "faq", status: row.status, title: value?.question ?? "Untitled FAQ", answer: parseInformationBlocks(value?.answer), locale: value?.locale ?? "en", categoryId: row.categoryId ?? undefined }; };
  const navItem = (row: typeof navigation[number]): CmsResolvedItem => { const doc = row.document; const category = row.category; const targetPublic = !publicOnly || (doc ? doc.status === "PUBLISHED" && doc.approvalStatus === "APPROVED" && Boolean(doc.publishedAt && doc.publishedAt <= new Date()) : category ? category.status === "PUBLISHED" && Boolean(category.publishedAt && category.publishedAt <= new Date()) : true); const href = targetPublic ? doc ? informationDocumentHref(doc) : category ? informationCategoryHref(category) : row.href : null; return { id: row.id, entity: "navigation", status: row.status, title: translation(row.translations, locale, options.mode)?.label ?? "Navigation item", href: href && isSafeInformationHref(href) ? href : undefined }; };
  return sources.map((source) => {
    if (source.mode === "static") return { mode: source.mode, items: [] };
    let rows: CmsResolvedItem[] = [];
    if (source.entity === "document" || source.entity === "article" || source.entity === "policy") {
      const current = source.documentId ?? options.currentDocumentId;
      const selected = source.mode === "manual" ? (source.ids ?? []).map((id) => docMap.get(id)).filter((row): row is typeof documents[number] => Boolean(row)) : documents.filter((row) => source.mode === "featured" ? row.featured : source.mode === "related" ? relations.some((relation) => relation.sourceDocumentId === current && relation.targetDocumentId === row.id) : source.mode === "current" ? row.id === current : source.mode === "category" ? row.categories.some((entry) => entry.categoryId === source.categoryId || (source.includeSubcategories && categoryDescendants(source.categoryId).includes(entry.categoryId))) : true);
      rows = selected.filter((row) => source.entity === "document" || row.kind === (source.entity === "article" ? "ARTICLE" : "POLICY")).filter((row) => source.mode === "manual" || source.mode === "current" || row.id !== options.currentDocumentId).map(documentItem);
    } else if (source.entity === "category") {
      rows = (source.mode === "manual" ? (source.ids ?? []).map((id) => categoryMap.get(id)).filter((row): row is typeof categories[number] => Boolean(row)) : categories.filter((row) => source.mode === "children" ? row.parentId === (source.categoryId ?? undefined) : source.mode === "current" ? row.id === source.categoryId : source.mode === "featured" ? row.featured : !row.parentId)).map(categoryItem);
    } else if (source.entity === "faq") {
      const current = source.documentId ?? options.currentDocumentId;
      rows = (source.mode === "manual" ? (source.ids ?? []).map((id) => faqMap.get(id)).filter((row): row is typeof faqs[number] => Boolean(row)) : faqs.filter((row) => source.mode === "category" ? row.categoryId === source.categoryId || (source.includeSubcategories && categoryDescendants(source.categoryId).includes(row.categoryId ?? "")) : row.documentId === current)).map(faqItem);
    } else {
      rows = (source.mode === "manual" ? (source.ids ?? []).map((id) => navMap.get(id)).filter((row): row is typeof navigation[number] => Boolean(row)) : navigation.filter((row) => row.placement === (source.placement ?? "HELP_CENTER"))).map(navItem).filter((item) => !publicOnly || Boolean(item.href));
    }
    if (source.mode === "manual" && options.mode === "admin") rows = (source.ids ?? []).map((id) => rows.find((row) => row.id === id) ?? missing(id, source.entity));
    if (source.mode !== "manual") rows = rows.filter((row) => row.status !== "ARCHIVED");
    if (source.order === "newest") rows.sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
    if (source.order === "alphabetical") rows.sort((a, b) => a.title.localeCompare(b.title, locale));
    if (source.mode !== "manual" && (!source.order || source.order === "display" || source.order === "custom")) {
      const displayOrder = (id: string) => source.mode === "related" ? relations.find((relation) => relation.sourceDocumentId === (source.documentId ?? options.currentDocumentId) && relation.targetDocumentId === id)?.displayOrder ?? 0 : docMap.get(id)?.displayOrder ?? categoryMap.get(id)?.displayOrder ?? faqMap.get(id)?.displayOrder ?? navMap.get(id)?.displayOrder ?? 0;
      rows.sort((a, b) => displayOrder(a.id) - displayOrder(b.id) || a.id.localeCompare(b.id));
    }
    return { mode: source.mode, items: rows.slice(0, source.limit) };
  });
}
