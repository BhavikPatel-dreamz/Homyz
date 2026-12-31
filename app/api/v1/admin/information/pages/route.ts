import { Prisma } from "@/generated/prisma/client";
import { CmsContentTypeEnum } from "@/generated/prisma/enums";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { prisma } from "@/lib/db/prisma";
import { informationDocumentHref } from "@/services/information-public.service";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";

type LayoutCapabilities = {
  hasTable: boolean;
  hasUnpublishedCol: boolean;
};

let cachedCaps: LayoutCapabilities | null = null;

async function getLayoutCapabilities(): Promise<LayoutCapabilities> {
  if (cachedCaps) return cachedCaps;
  try {
    const rows = await prisma.$queryRaw<Array<{ column_name: string }>>`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'InformationPageLayout'
    `;
    const cols = new Set(rows.map((r) => r.column_name));
    cachedCaps = {
      hasTable: cols.has("id") && cols.has("documentId"),
      hasUnpublishedCol: cols.has("hasUnpublishedChanges"),
    };
    return cachedCaps;
  } catch {
    return { hasTable: false, hasUnpublishedCol: false };
  }
}

export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const sp = req.nextUrl.searchParams;
  const q = sp.get("q")?.trim() || "";
  const typeFilter = (sp.get("type") || "ALL").toUpperCase();
  const statusFilter = (sp.get("status") || "ALL").toUpperCase();
  const sort = sp.get("sort") || "updated_desc";
  const page = Math.max(1, Number.parseInt(sp.get("page") || "1", 10) || 1);
  const limit = Math.min(50, Math.max(5, Number.parseInt(sp.get("limit") || "20", 10) || 20));

  const caps = await getLayoutCapabilities();
  const layoutsReady = caps.hasTable;
  if (typeFilter === "PUCK" && !layoutsReady) {
    return ok({ items: [], total: 0, page, limit, totalPages: 1, layoutsReady });
  }

  const docs = await prisma.informationDocument.findMany({
      select: {
        id: true,
        slug: true,
        kind: true,
        audience: true,
        status: true,
        approvalStatus: true,
        sourceDocumentNumber: true,
        publishedAt: true,
        updatedAt: true,
        translations: {
          select: { locale: true, title: true, puckStatus: true, puckDraft: true, puckPublished: true },
          orderBy: { locale: "asc" },
        },
        categories: {
          take: 1,
          select: { category: { select: { slug: true } } },
        },
      },
    });

  // Query layout metadata via raw SQL so it works identically even before
  // Phase 1.7 columns (e.g. hasUnpublishedChanges) are migrated or if the
  // in-memory Prisma client is stale across dev hot reloads.
  const layoutByDocId = new Map<string, { hasUnpublishedChanges: boolean; updatedAt: Date }>();
  if (layoutsReady && docs.length > 0) {
    const docIds = docs.map((d) => d.id);
    const selectUnpublished = caps.hasUnpublishedCol
      ? Prisma.sql`"hasUnpublishedChanges"`
      : Prisma.sql`false AS "hasUnpublishedChanges"`;
    const layoutRows = await prisma.$queryRaw<
      Array<{ documentId: string; hasUnpublishedChanges: boolean; updatedAt: Date }>
    >`
      SELECT "documentId", ${selectUnpublished}, "updatedAt"
      FROM "InformationPageLayout"
      WHERE "documentId" IN (${Prisma.join(docIds)})
    `;
    for (const lr of layoutRows) {
      layoutByDocId.set(lr.documentId, {
        hasUnpublishedChanges: Boolean(lr.hasUnpublishedChanges),
        updatedAt: new Date(lr.updatedAt),
      });
    }
  }

  const items = docs.map((doc) => {
    const enTitle = doc.translations.find((t) => t.locale === "en")?.title;
    const anyTitle = doc.translations[0]?.title;
    const title = enTitle || anyTitle || doc.slug;
    const layout = layoutByDocId.get(doc.id) ?? null;
    const hasPuckLayout = Boolean(layout);
    const primaryCatSlug = doc.categories[0]?.category.slug ?? null;
    const latestUpdated = layout && layout.updatedAt > doc.updatedAt ? layout.updatedAt : doc.updatedAt;
    const publicHref = doc.slug === "home" ? "/" : informationDocumentHref({ ...doc, categories: primaryCatSlug ? [{ category: { slug: primaryCatSlug } }] : [] });
    const arabic = doc.translations.find((translation) => translation.locale === "ar");

    return {
      id: doc.id,
      slug: doc.slug,
      title,
      kind: doc.kind,
      audience: doc.audience,
      status: doc.status,
      approvalStatus: doc.approvalStatus,
      sourceDocumentNumber: doc.sourceDocumentNumber,
      updatedAt: latestUpdated.toISOString(),
      hasPuckLayout,
      hasUnpublishedChanges: Boolean(layout?.hasUnpublishedChanges),
      publicHref,
      enStatus: doc.status,
      arStatus: arabic?.puckPublished ? "PUBLISHED" : arabic?.puckDraft ? arabic.puckStatus : "MISSING",
      locales: doc.translations.map((t) => t.locale),
      editorHref: `/admin/information/editor/${doc.id}`,
      previewHref: `/admin/information/editor/${doc.id}/preview`,
    };
  });

  const infoSlugs = new Set(docs.map((doc) => doc.slug.toLowerCase()));
  const staticSources = await prisma.cmsContent.findMany({
    where: { type: CmsContentTypeEnum.STATIC_PAGE, slug: { not: null } },
    orderBy: [{ slug: "asc" }, { locale: "asc" }],
    include: {
      publication: { include: { version: { select: { title: true } } } },
      versions: { orderBy: { versionNumber: "desc" }, take: 1, select: { title: true } },
    },
  });
  const groupedStatic = new Map<string, typeof staticSources>();
  for (const source of staticSources) {
    const slug = source.slug?.trim().toLowerCase();
    if (!slug || slug === "home" || infoSlugs.has(slug)) continue;
    groupedStatic.set(slug, [...(groupedStatic.get(slug) ?? []), source]);
  }
  for (const [slug, sources] of groupedStatic) {
    const primary = sources.find((source) => source.locale === "en") ?? sources[0];
    const title = primary.publication?.version.title || primary.versions[0]?.title || primary.title || slug;
    const status = primary.status === "PUBLISHED"
      ? (primary.publication ? "PUBLISHED" : "DRAFT")
      : primary.status === "ARCHIVED"
        ? "ARCHIVED"
        : primary.status === "SCHEDULED"
          ? "IN_REVIEW"
          : "DRAFT";
    const updatedAt = sources.reduce((latest, source) => source.updatedAt > latest ? source.updatedAt : latest, sources[0].updatedAt);
    items.push({
      id: primary.id,
      slug,
      title,
      kind: "LANDING",
      audience: "PUBLIC",
      status,
      approvalStatus: status === "PUBLISHED" ? "APPROVED" : "PENDING",
      sourceDocumentNumber: null,
      updatedAt: updatedAt.toISOString(),
      hasPuckLayout: false,
      hasUnpublishedChanges: false,
      publicHref: `/${slug}`,
      enStatus: status,
      arStatus: "MISSING",
      locales: sources.map((source) => source.locale).sort(),
      editorHref: `/admin/information/editor/${primary.id}`,
      previewHref: `/admin/information/editor/${primary.id}/preview`,
    });
  }

  if (!docs.some((doc) => doc.slug === "home")) {
    items.push({
      id: "homepage", slug: "home", title: "Home", kind: "LANDING", audience: "PUBLIC",
      status: "DRAFT", approvalStatus: "PENDING", sourceDocumentNumber: null,
      updatedAt: new Date(0).toISOString(), hasPuckLayout: false, hasUnpublishedChanges: false,
      publicHref: "/", enStatus: "DRAFT", arStatus: "MISSING", locales: ["en"],
      editorHref: "/admin/information/editor/homepage", previewHref: "/admin/information/editor/homepage/preview",
    });
  }

  const filtered = items.filter((item) => {
    if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
    if (typeFilter === "LANDING" || typeFilter === "ARTICLE" || typeFilter === "POLICY") {
      if (item.kind !== typeFilter) return false;
    } else if (typeFilter === "PUCK" && !item.hasPuckLayout) return false;
    else if (typeFilter === "LEGACY" && item.hasPuckLayout) return false;
    if (q && !`${item.slug} ${item.title} ${item.sourceDocumentNumber ?? ""}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });

  if (sort === "title_asc") {
    filtered.sort((a, b) => a.title.localeCompare(b.title));
  } else {
    filtered.sort((a, b) => sort === "updated_asc"
      ? a.updatedAt.localeCompare(b.updatedAt)
      : b.updatedAt.localeCompare(a.updatedAt));
  }
  const total = filtered.length;
  const paginatedItems = filtered.slice((page - 1) * limit, page * limit);

  return ok({
    items: paginatedItems,
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    layoutsReady,
  });
});
