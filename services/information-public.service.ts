import { cache } from "react";
import {
  InformationDocumentKind,
  InformationPublicationStatus,
  type InformationAudience,
} from "@/generated/prisma/enums";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { parseInformationBlocks, type InformationBlock } from "@/lib/information/content";

export type InformationLocale = string;

type Translation = { locale: string; title: string; description?: string | null; excerpt?: string | null; heroTitle?: string | null; heroDescription?: string | null; metaTitle?: string | null; metaDescription?: string | null };

export type InformationCard = {
  slug: string;
  title: string;
  description: string | null;
  audience: InformationAudience;
  kind?: InformationDocumentKind;
  updatedAt?: string;
  categorySlug?: string;
};

export type InformationDocumentView = InformationCard & {
  id: string;
  heroTitle: string | null;
  heroDescription: string | null;
  heroMediaUrl: string | null;
  effectiveAt: string | null;
  lastUpdatedAt: string | null;
  jurisdiction: string | null;
  sourceDocumentNumber: string | null;
  sourceDocumentVersion: string | null;
  metadata: unknown;
  sections: Array<{ key: string; kind: string; heading: string | null; content: InformationBlock[]; imageUrl: string | null; config: unknown }>;
  categories: InformationCard[];
  related: InformationCard[];
  faqs: Array<{ question: string; answer: InformationBlock[] }>;
  attachments: Array<{ id: string; label: string; filename: string; url: string | null }>;
};

const publicationFilter = {
  status: InformationPublicationStatus.PUBLISHED,
  publishedAt: { lte: new Date() },
} as const;

// Publication status is evaluated by the repository for each server render.

/**
 * Information content is an additive deployment. Until its migration reaches a
 * given environment, public reads must preserve the established CMS fallback
 * instead of turning otherwise healthy public pages into 500 responses.
 */
function informationTablesAvailable(): boolean {
  const client = prisma as unknown as { informationDocument?: { findFirst?: unknown } };
  return typeof client.informationDocument?.findFirst === "function";
}

async function publishedRead<T>(read: () => Promise<T>, fallback: T): Promise<T> {
  if (!informationTablesAvailable()) return fallback;
  try {
    return await read();
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2021") {
      return fallback;
    }
    throw error;
  }
}

function translationFor<T extends { locale: string }>(items: T[], locale: InformationLocale): T | undefined {
  const normal = locale.toLowerCase();
  return items.find((item) => item.locale.toLowerCase() === normal) ?? items.find((item) => item.locale.toLowerCase() === "en") ?? items[0];
}

function cardFromCategory(category: { slug: string; audience: InformationAudience; translations: Translation[] }): InformationCard {
  const translation = translationFor(category.translations, "en");
  return { slug: category.slug, title: translation?.title ?? category.slug, description: translation?.description ?? null, audience: category.audience };
}

function cardFromDocument(document: { slug: string; audience: InformationAudience; kind: InformationDocumentKind; updatedAt: Date; translations: Translation[] }, locale: string, categorySlug?: string): InformationCard {
  const translation = translationFor(document.translations, locale);
  return { slug: document.slug, title: translation?.title ?? document.slug, description: translation?.excerpt ?? null, audience: document.audience, kind: document.kind, updatedAt: document.updatedAt.toISOString(), categorySlug };
}

async function mediaUrls(ids: Array<string | null | undefined>): Promise<Map<string, string>> {
  const uniqueIds = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (!uniqueIds.length) return new Map();
  const assets = await prisma.cmsMediaAsset.findMany({ where: { id: { in: uniqueIds }, status: "READY" }, select: { id: true, url: true } });
  return new Map(assets.map((asset) => [asset.id, asset.url]));
}

type InformationDocumentWithDetails = Prisma.InformationDocumentGetPayload<{ include: typeof documentInclude }>;

async function documentView(document: InformationDocumentWithDetails | null, locale: string): Promise<InformationDocumentView | null> {
  if (!document) return null;
  const translation = translationFor(document.translations, locale);
  const media = await mediaUrls([
    document.heroMediaAssetId,
    ...document.sections.map((section) => section.imageMediaAssetId),
    ...document.attachments.map((attachment) => attachment.mediaAssetId),
  ]);
  const categories = document.categories.map((entry) => cardFromCategory(entry.category));
  const related = document.outgoingRelations.map((entry) => cardFromDocument(entry.targetDocument, locale, entry.targetDocument.categories[0]?.category.slug));
  return {
    ...cardFromDocument(document, locale),
    id: document.id,
    heroTitle: translation?.heroTitle ?? null,
    heroDescription: translation?.heroDescription ?? null,
    heroMediaUrl: document.heroMediaAssetId ? media.get(document.heroMediaAssetId) ?? null : null,
    effectiveAt: document.effectiveAt?.toISOString().slice(0, 10) ?? null,
    lastUpdatedAt: document.lastUpdatedAt?.toISOString().slice(0, 10) ?? null,
    jurisdiction: document.jurisdiction,
    sourceDocumentNumber: document.sourceDocumentNumber,
    sourceDocumentVersion: document.sourceDocumentVersion,
    metadata: document.metadata,
    categories,
    related,
    sections: document.sections.map((section) => {
      const sectionTranslation = translationFor(section.translations, locale);
      return { key: section.key, kind: section.kind, heading: sectionTranslation?.heading ?? null, content: parseInformationBlocks(sectionTranslation?.content), imageUrl: section.imageMediaAssetId ? media.get(section.imageMediaAssetId) ?? null : null, config: section.config };
    }),
    faqs: document.faqs.map((faq) => {
      const faqTranslation = translationFor(faq.translations, locale);
      return { question: faqTranslation?.question ?? "", answer: parseInformationBlocks(faqTranslation?.answer) };
    }).filter((faq) => Boolean(faq.question)),
    attachments: document.attachments.map((attachment) => ({ id: attachment.id, label: attachment.displayName ?? attachment.filename, filename: attachment.filename, url: attachment.mediaAssetId ? media.get(attachment.mediaAssetId) ?? null : null })),
  };
}

const documentInclude = {
  translations: true,
  sections: { orderBy: { displayOrder: "asc" }, include: { translations: true } },
  categories: { orderBy: { displayOrder: "asc" }, include: { category: { include: { translations: true } } } },
  outgoingRelations: { where: { targetDocument: publicationFilter }, orderBy: { displayOrder: "asc" }, include: { targetDocument: { include: { translations: true, categories: { orderBy: { displayOrder: "asc" }, include: { category: { select: { slug: true } } } } } } } },
  faqs: { where: publicationFilter, orderBy: { displayOrder: "asc" }, include: { translations: true } },
  attachments: { orderBy: { displayOrder: "asc" } },
} as const;

// Review reads intentionally live beside the public service so they reuse the
// same document-to-view mapping. They are only consumed by server pages which
// require CMS_PREVIEW; never expose these methods through a public route/API.
const reviewDocumentInclude = {
  translations: true,
  sections: { orderBy: { displayOrder: "asc" }, include: { translations: true } },
  categories: { orderBy: { displayOrder: "asc" }, include: { category: { include: { translations: true } } } },
  outgoingRelations: { orderBy: { displayOrder: "asc" }, include: { targetDocument: { include: { translations: true, categories: { orderBy: { displayOrder: "asc" }, include: { category: { select: { slug: true } } } } } } } },
  faqs: { orderBy: { displayOrder: "asc" }, include: { translations: true } },
  attachments: { orderBy: { displayOrder: "asc" } },
} as const;

export const informationPublicService = {
  getPublishedLanding: cache(async (slug: string, locale = "en") => {
    return publishedRead(async () => {
      const document = await prisma.informationDocument.findFirst({ where: { slug: slug.toLowerCase(), kind: InformationDocumentKind.LANDING, ...publicationFilter }, include: documentInclude });
      return documentView(document, locale);
    }, null);
  }),

  getPublishedDocument: cache(async (slug: string, locale = "en", kind?: InformationDocumentKind) => {
    return publishedRead(async () => {
      const document = await prisma.informationDocument.findFirst({ where: { slug: slug.toLowerCase(), ...(kind ? { kind } : {}), ...publicationFilter }, include: documentInclude });
      return documentView(document, locale);
    }, null);
  }),

  getPublishedCategory: cache(async (slug: string, locale = "en") => {
    return publishedRead(async () => {
    const category = await prisma.informationCategory.findFirst({
      where: { slug: slug.toLowerCase(), ...publicationFilter },
      include: {
        translations: true,
        children: { where: publicationFilter, orderBy: { displayOrder: "asc" }, include: { translations: true } },
        documents: { orderBy: { displayOrder: "asc" }, where: { document: publicationFilter }, include: { document: { include: { translations: true } } } },
        faqs: { where: publicationFilter, orderBy: { displayOrder: "asc" }, include: { translations: true } },
      },
    });
    if (!category) return null;
    const translation = translationFor(category.translations, locale);
    return {
      ...cardFromCategory(category),
      title: translation?.title ?? category.slug,
      description: translation?.description ?? null,
      children: category.children.map((child) => cardFromCategory({ ...child, translations: child.translations.map((value) => ({ ...value, description: value.description })) })),
      articles: category.documents.map((entry) => cardFromDocument(entry.document, locale)),
      faqs: category.faqs.map((faq) => {
        const item = translationFor(faq.translations, locale);
        return { question: item?.question ?? "", answer: parseInformationBlocks(item?.answer) };
      }).filter((faq) => Boolean(faq.question)),
    };
    }, null);
  }),

  listPublishedCategories: cache(async (locale = "en", audience?: InformationAudience) => {
    return publishedRead(async () => {
    const categories = await prisma.informationCategory.findMany({ where: { ...publicationFilter, parentId: null, ...(audience ? { audience: { in: ["PUBLIC", audience] } } : {}) }, orderBy: { displayOrder: "asc" }, include: { translations: true } });
    return categories.map((category) => {
      const value = cardFromCategory(category);
      const translation = translationFor(category.translations, locale);
      return { ...value, title: translation?.title ?? value.title, description: translation?.description ?? value.description };
    });
    }, []);
  }),

  listPublishedPolicies: cache(async (locale = "en") => {
    return publishedRead(async () => {
    const documents = await prisma.informationDocument.findMany({ where: { kind: InformationDocumentKind.POLICY, ...publicationFilter }, orderBy: [{ displayOrder: "asc" }, { lastUpdatedAt: "desc" }], include: { translations: true } });
    return documents.map((document) => cardFromDocument(document, locale));
    }, []);
  }),

  searchPublished: cache(async (query: string, locale = "en", audience?: InformationAudience) => {
    const normalized = query.trim().slice(0, 100);
    if (normalized.length < 2) return [];
    return publishedRead(async () => {
    // PostgreSQL cannot apply case-insensitive Prisma JSON filtering directly
    // (`lower(jsonb)` is invalid). Find matching section bodies explicitly,
    // with all user text bound as a query parameter, then combine those ids
    // with the normal title/excerpt query.
    const likePattern = `%${normalized.replace(/[\\%_]/g, "\\$&")}%`;
    const audienceClause = audience
      ? Prisma.sql`AND d."audience" IN ('PUBLIC'::"InformationAudience", ${audience}::"InformationAudience")`
      : Prisma.empty;
    const contentMatches = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT DISTINCT d."id"
      FROM "InformationDocument" d
      INNER JOIN "InformationSection" s ON s."documentId" = d."id"
      INNER JOIN "InformationSectionTranslation" st ON st."sectionId" = s."id"
      WHERE d."status" = 'PUBLISHED'::"InformationPublicationStatus"
        AND d."publishedAt" <= CURRENT_TIMESTAMP
        AND st."locale" IN (${locale}, 'en')
        AND st."content"::text ILIKE ${likePattern} ESCAPE '\\'
        ${audienceClause}
      LIMIT 20
    `);
    const documents = await prisma.informationDocument.findMany({
      where: {
        ...publicationFilter,
        ...(audience ? { audience: { in: ["PUBLIC", audience] } } : {}),
        OR: [
          { translations: { some: { locale: { in: [locale, "en"] }, OR: [{ title: { contains: normalized, mode: "insensitive" } }, { excerpt: { contains: normalized, mode: "insensitive" } }] } } },
          ...(contentMatches.length ? [{ id: { in: contentMatches.map((item) => item.id) } }] : []),
        ],
      },
      orderBy: [{ featured: "desc" }, { displayOrder: "asc" }],
      take: 20,
      include: { translations: true, categories: { orderBy: { displayOrder: "asc" }, include: { category: { select: { slug: true } } } } },
    });
    return documents.map((document) => cardFromDocument(document, locale, document.categories[0]?.category.slug));
    }, []);
  }),
};

type ReviewDocumentWithDetails = Prisma.InformationDocumentGetPayload<{ include: typeof reviewDocumentInclude }>;

async function reviewDocumentView(document: ReviewDocumentWithDetails | null, locale: string) {
  // Both query shapes contain the complete relation set read by documentView;
  // review deliberately removes only the public-status relation filters.
  return documentView(document as unknown as InformationDocumentWithDetails | null, locale);
}

export const informationReviewService = {
  getDocument: async (slug: string, locale = "en", kind?: InformationDocumentKind) => {
    if (!informationTablesAvailable()) return null;
    const document = await prisma.informationDocument.findFirst({
      where: { slug: slug.toLowerCase(), ...(kind ? { kind } : {}) },
      include: reviewDocumentInclude,
    });
    return reviewDocumentView(document, locale);
  },

  getCategory: async (slug: string, locale = "en") => {
    if (!informationTablesAvailable()) return null;
    const category = await prisma.informationCategory.findUnique({
      where: { slug: slug.toLowerCase() },
      include: {
        translations: true,
        children: { orderBy: { displayOrder: "asc" }, include: { translations: true } },
        documents: { orderBy: { displayOrder: "asc" }, include: { document: { include: { translations: true } } } },
        faqs: { orderBy: { displayOrder: "asc" }, include: { translations: true } },
      },
    });
    if (!category) return null;
    const translation = translationFor(category.translations, locale);
    return {
      ...cardFromCategory(category),
      title: translation?.title ?? category.slug,
      description: translation?.description ?? null,
      children: category.children.map((child) => {
        const item = translationFor(child.translations, locale);
        return { ...cardFromCategory(child), title: item?.title ?? child.slug, description: item?.description ?? null };
      }),
      articles: category.documents.map((entry) => cardFromDocument(entry.document, locale)),
      faqs: category.faqs.map((faq) => {
        const item = translationFor(faq.translations, locale);
        return { question: item?.question ?? "", answer: parseInformationBlocks(item?.answer) };
      }).filter((faq) => Boolean(faq.question)),
    };
  },

  listCategories: async (locale = "en", audience?: InformationAudience) => {
    if (!informationTablesAvailable()) return [];
    const categories = await prisma.informationCategory.findMany({
      where: { parentId: null, ...(audience ? { audience: { in: ["PUBLIC", audience] } } : {}) },
      orderBy: { displayOrder: "asc" },
      include: { translations: true },
    });
    return categories.map((category) => {
      const translation = translationFor(category.translations, locale);
      return { ...cardFromCategory(category), title: translation?.title ?? category.slug, description: translation?.description ?? null };
    });
  },

  listPolicies: async (locale = "en") => {
    if (!informationTablesAvailable()) return [];
    const documents = await prisma.informationDocument.findMany({
      where: { kind: InformationDocumentKind.POLICY },
      orderBy: [{ displayOrder: "asc" }, { sourceDocumentNumber: "asc" }],
      include: { translations: true },
    });
    return documents.map((document) => cardFromDocument(document, locale));
  },

  search: async (query: string, locale = "en", audience?: InformationAudience) => {
    const normalized = query.trim().slice(0, 100);
    if (normalized.length < 2 || !informationTablesAvailable()) return [];
    const likePattern = `%${normalized.replace(/[\\%_]/g, "\\$&")}%`;
    const audienceClause = audience
      ? Prisma.sql`AND d."audience" IN ('PUBLIC'::"InformationAudience", ${audience}::"InformationAudience")`
      : Prisma.empty;
    const contentMatches = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT DISTINCT d."id"
      FROM "InformationDocument" d
      INNER JOIN "InformationSection" s ON s."documentId" = d."id"
      INNER JOIN "InformationSectionTranslation" st ON st."sectionId" = s."id"
      WHERE st."locale" IN (${locale}, 'en')
        AND st."content"::text ILIKE ${likePattern} ESCAPE '\\'
        ${audienceClause}
      LIMIT 20
    `);
    const documents = await prisma.informationDocument.findMany({
      where: {
        ...(audience ? { audience: { in: ["PUBLIC", audience] } } : {}),
        OR: [
          { translations: { some: { locale: { in: [locale, "en"] }, OR: [{ title: { contains: normalized, mode: "insensitive" } }, { excerpt: { contains: normalized, mode: "insensitive" } }] } } },
          ...(contentMatches.length ? [{ id: { in: contentMatches.map((item) => item.id) } }] : []),
        ],
      },
      orderBy: [{ featured: "desc" }, { displayOrder: "asc" }],
      take: 20,
      include: { translations: true, categories: { orderBy: { displayOrder: "asc" }, include: { category: { select: { slug: true } } } } },
    });
    return documents.map((document) => cardFromDocument(document, locale, document.categories[0]?.category.slug));
  },
};
