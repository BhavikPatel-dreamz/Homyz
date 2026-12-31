import {
  InformationApprovalStatus,
  InformationDocumentKind,
  InformationNavigationPlacement,
  InformationPublicationStatus,
  type InformationAudience,
} from "@/generated/prisma/enums";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { headers } from "next/headers";
import { normalizeSupportedLocale } from "@/lib/i18n/config";
import { isSafeInformationHref, parseInformationBlocks, type InformationBlock } from "@/lib/information/content";
import { resolvePublicMediaUrl } from "@/lib/storage/media";

export type InformationLocale = string;

type Translation = { locale: string; title: string; description?: string | null; excerpt?: string | null; heroTitle?: string | null; heroDescription?: string | null; metaTitle?: string | null; metaDescription?: string | null; metadata?: unknown; puckStatus?: string };

export type InformationCard = {
  slug: string;
  title: string;
  description: string | null;
  /** Locale of the stored translation actually rendered, including English fallback. */
  locale?: string;
  audience: InformationAudience;
  kind?: InformationDocumentKind;
  updatedAt?: string;
  categorySlug?: string;
};

export type PolicyGroupKey = "community" | "legal";

export type PolicyDirectoryCategory = {
  slug: string;
  title: string;
  count: number;
};

export type PolicyDirectoryItem = InformationCard & {
  group: PolicyGroupKey | null;
  categories: Array<{ slug: string; title: string }>;
};

export type PolicyDirectory = {
  policies: PolicyDirectoryItem[];
  categories: PolicyDirectoryCategory[];
  counts: {
    all: number;
    community: number;
    legal: number;
  };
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
  sections: Array<{ key: string; kind: string; locale: string; heading: string | null; content: InformationBlock[]; imageUrl: string | null; config: unknown }>;
  categories: InformationCard[];
  related: InformationCard[];
  faqs: Array<{ question: string; answer: InformationBlock[]; locale: string }>;
  attachments: Array<{ id: string; label: string; filename: string; url: string | null }>;
};

// Keep the timestamp dynamic. A module-level `new Date()` made content
// published after server start invisible until the process restarted.
function publicationFilter() {
  return {
    status: InformationPublicationStatus.PUBLISHED,
    publishedAt: { lte: new Date() },
  } as const;
}

function documentPublicationFilter() {
  return {
    status: InformationPublicationStatus.PUBLISHED,
    approvalStatus: InformationApprovalStatus.APPROVED,
    publishedAt: { lte: new Date() },
  } as const;
}

async function publicLocale(locale: string): Promise<string> {
  const fromPath = (await headers()).get("x-homyz-locale");
  return normalizeSupportedLocale(fromPath ?? locale);
}

async function canonicalInformationSlug(slug: string, locale: string): Promise<string> {
  if (locale !== "ar") return slug.toLowerCase();
  const localized = await prisma.pageSettings.findFirst({
    where: { localizedSlugs: { path: ["ar"], equals: slug.toLowerCase() } },
    select: { document: { select: { slug: true } } },
  });
  return localized?.document.slug ?? slug.toLowerCase();
}

function documentFilterForLocale(locale: string) {
  return locale !== "en"
    ? { OR: [documentPublicationFilter(), { status: { not: InformationPublicationStatus.ARCHIVED }, translations: { some: { locale, puckStatus: "PUBLISHED" } } }] }
    : documentPublicationFilter();
}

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

function translationFor<T extends { locale: string }>(items: T[], locale: InformationLocale, allowUnpublished = false): T | undefined {
  const normal = locale.toLowerCase();
  const exact = items.find((item) => item.locale.toLowerCase() === normal);
  const metadata = exact && "metadata" in exact && exact.metadata && typeof exact.metadata === "object" && !Array.isArray(exact.metadata)
    ? exact.metadata as { translationStatus?: unknown }
    : null;
  const exactIsPublic = allowUnpublished || normal === "en" || (exact && "puckStatus" in exact && exact.puckStatus === "PUBLISHED") || metadata?.translationStatus === "APPROVED" || metadata?.translationStatus === "PUBLISHED";
  return (exact && exactIsPublic ? exact : undefined) ?? items.find((item) => item.locale.toLowerCase() === "en");
}

function cardFromCategory(category: { slug: string; audience: InformationAudience; translations: Translation[] }, locale = "en", allowUnpublished = false): InformationCard {
  const translation = translationFor(category.translations, locale, allowUnpublished);
  return { slug: category.slug, title: translation?.title ?? category.slug, description: translation?.description ?? null, locale: translation?.locale ?? "en", audience: category.audience };
}

function cardFromDocument(document: { slug: string; audience: InformationAudience; kind: InformationDocumentKind; updatedAt: Date; translations: Translation[] }, locale: string, categorySlug?: string, allowUnpublished = false): InformationCard {
  const translation = translationFor(document.translations, locale, allowUnpublished);
  return { slug: document.slug, title: translation?.title ?? document.slug, description: translation?.excerpt ?? translation?.description ?? null, locale: translation?.locale ?? "en", audience: document.audience, kind: document.kind, updatedAt: document.updatedAt.toISOString(), categorySlug };
}

export function informationDocumentHref(document: { slug: string; kind: InformationDocumentKind; audience: InformationAudience; categories?: Array<{ category: { slug: string } }> }) {
  if (document.kind === InformationDocumentKind.LANDING) {
    const knownLandingRoutes: Record<string, string> = {
      help: "/help",
      "hosting-resources": "/hosting-resources",
      "become-a-host": "/become-a-host",
      hosting: "/hosting",
      "host-experiences": "/host-experiences",
      "host-services": "/host-services",
      "find-a-co-host": "/find-a-co-host",
      "neighborhood-support": "/neighborhood-support",
      "accessibility-support": "/accessibility-support",
      giftcards: "/giftcards",
      newsroom: "/newsroom",
      careers: "/careers",
      "cancellation-and-refunds": "/cancellation-policy",
      "payments-and-fees": "/payments-and-fees",
      "trust-and-safety": "/safety",
      "contact-support": "/contact-support",
      about: "/about",
      "how-it-works": "/how-it-works",
      stayelite: "/stayelite",
      referrals: "/referrals",
    };
    // CMS-only projected pages and editor-created landing pages live at the
    // root catch-all. Keep their canonical root URL in discovery/admin links.
    return knownLandingRoutes[document.slug] ?? `/${document.slug}`;
  }
  if (document.kind === InformationDocumentKind.POLICY) return `/policies/${document.slug}`;
  const category = document.categories?.[0]?.category.slug;
  if (!category) return null;
  return document.audience === "HOST"
    ? `/hosting-resources/${category}/${document.slug}`
    : `/help/${category}/${document.slug}`;
}

export function informationCategoryHref(category: { slug: string; audience: InformationAudience }) {
  if (category.slug === "policies") return "/policies";
  return category.audience === "HOST" ? `/hosting-resources/${category.slug}` : `/help/${category.slug}`;
}

async function mediaUrls(ids: Array<string | null | undefined>): Promise<Map<string, string>> {
  const uniqueIds = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (!uniqueIds.length) return new Map();
  const assets = await prisma.cmsMediaAsset.findMany({ where: { id: { in: uniqueIds }, status: "READY" }, select: { id: true, url: true } });
  return new Map(assets.flatMap((asset) => {
    const url = resolvePublicMediaUrl(asset.url);
    return url ? [[asset.id, url] as const] : [];
  }));
}

function blockMediaIds(blocks: InformationBlock[]): string[] {
  return blocks.flatMap((block): string[] => {
    if (block.type === "image") return block.mediaAssetId ? [block.mediaAssetId] : [];
    if (block.type === "list") return block.items.flatMap((item) => blockMediaIds(item.children ?? []));
    if (block.type === "accordion") return block.items.flatMap((item) => blockMediaIds(item.content));
    return [];
  });
}

function resolveBlockMedia(blocks: InformationBlock[], media: Map<string, string>): InformationBlock[] {
  return blocks.map((block) => {
    if (block.type === "image") return { ...block, url: block.mediaAssetId ? media.get(block.mediaAssetId) ?? null : null };
    if (block.type === "list") return { ...block, items: block.items.map((item) => ({ ...item, children: item.children ? resolveBlockMedia(item.children, media) : undefined })) };
    if (block.type === "accordion") return { ...block, items: block.items.map((item) => ({ ...item, content: resolveBlockMedia(item.content, media) })) };
    return block;
  });
}

type InformationDocumentWithDetails = Prisma.InformationDocumentGetPayload<{ include: ReturnType<typeof documentInclude> }>;

async function documentView(document: InformationDocumentWithDetails | null, locale: string, allowUnpublishedTranslations = false): Promise<InformationDocumentView | null> {
  if (!document) return null;
  const translation = translationFor(document.translations, locale, allowUnpublishedTranslations);
  const sectionBlocks = document.sections.map((section) => parseInformationBlocks(translationFor(section.translations, locale, allowUnpublishedTranslations)?.content));
  const faqBlocks = document.faqs.map((faq) => parseInformationBlocks(translationFor(faq.translations, locale, allowUnpublishedTranslations)?.answer));
  const media = await mediaUrls([
    document.heroMediaAssetId,
    ...document.sections.map((section) => section.imageMediaAssetId),
    ...document.attachments.map((attachment) => attachment.mediaAssetId),
    ...sectionBlocks.flatMap(blockMediaIds),
    ...faqBlocks.flatMap(blockMediaIds),
  ]);
  const categories = document.categories.map((entry) => cardFromCategory(entry.category, locale, allowUnpublishedTranslations));
  const related = document.outgoingRelations.map((entry) => cardFromDocument(entry.targetDocument, locale, entry.targetDocument.categories[0]?.category.slug, allowUnpublishedTranslations));
  return {
    ...cardFromDocument(document, locale, undefined, allowUnpublishedTranslations),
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
    sections: document.sections.map((section, index) => {
      const sectionTranslation = translationFor(section.translations, locale, allowUnpublishedTranslations);
      return { key: section.key, kind: section.kind, locale: sectionTranslation?.locale ?? "en", heading: sectionTranslation?.heading ?? null, content: resolveBlockMedia(sectionBlocks[index], media), imageUrl: section.imageMediaAssetId ? media.get(section.imageMediaAssetId) ?? null : null, config: section.config };
    }),
    faqs: document.faqs.map((faq, index) => {
      const faqTranslation = translationFor(faq.translations, locale, allowUnpublishedTranslations);
      return { question: faqTranslation?.question ?? "", answer: resolveBlockMedia(faqBlocks[index], media), locale: faqTranslation?.locale ?? "en" };
    }).filter((faq) => Boolean(faq.question)),
    attachments: document.attachments.map((attachment) => ({ id: attachment.id, label: attachment.displayName ?? attachment.filename, filename: attachment.filename, url: attachment.mediaAssetId ? media.get(attachment.mediaAssetId) ?? null : null })),
  };
}

const documentInclude = () => ({
  translations: true,
  sections: { orderBy: { displayOrder: "asc" }, include: { translations: true } },
  categories: { orderBy: { displayOrder: "asc" }, include: { category: { include: { translations: true } } } },
  outgoingRelations: { where: { targetDocument: documentPublicationFilter() }, orderBy: { displayOrder: "asc" }, include: { targetDocument: { include: { translations: true, categories: { orderBy: { displayOrder: "asc" }, include: { category: { select: { slug: true } } } } } } } },
  faqs: { where: publicationFilter(), orderBy: { displayOrder: "asc" }, include: { translations: true } },
  attachments: { orderBy: { displayOrder: "asc" } },
} as const);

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
  getPublishedLanding: async (slug: string, locale = "en") => {
    return publishedRead(async () => {
      const selectedLocale = await publicLocale(locale);
      const canonicalSlug = await canonicalInformationSlug(slug, selectedLocale);
      const document = await prisma.informationDocument.findFirst({ where: { slug: canonicalSlug, kind: InformationDocumentKind.LANDING, ...documentFilterForLocale(selectedLocale) }, include: documentInclude() });
      return documentView(document, selectedLocale);
    }, null);
  },

  getPublishedDocument: async (slug: string, locale = "en", kind?: InformationDocumentKind) => {
    return publishedRead(async () => {
      const selectedLocale = await publicLocale(locale);
      const canonicalSlug = await canonicalInformationSlug(slug, selectedLocale);
      const document = await prisma.informationDocument.findFirst({ where: { slug: canonicalSlug, ...(kind ? { kind } : {}), ...documentFilterForLocale(selectedLocale) }, include: documentInclude() });
      return documentView(document, selectedLocale);
    }, null);
  },

  getPublishedCategory: async (slug: string, locale = "en") => {
    return publishedRead(async () => {
    const category = await prisma.informationCategory.findFirst({
      where: { slug: slug.toLowerCase(), ...publicationFilter() },
      include: {
        translations: true,
        children: { where: publicationFilter(), orderBy: { displayOrder: "asc" }, include: { translations: true } },
        documents: { orderBy: { displayOrder: "asc" }, where: { document: documentPublicationFilter() }, include: { document: { include: { translations: true } } } },
        faqs: { where: publicationFilter(), orderBy: { displayOrder: "asc" }, include: { translations: true } },
      },
    });
    if (!category) return null;
    const translation = translationFor(category.translations, locale);
    return {
      ...cardFromCategory(category, locale),
      title: translation?.title ?? category.slug,
      description: translation?.description ?? null,
      seoTitle: translation?.metadata && typeof translation.metadata === "object" && !Array.isArray(translation.metadata) && typeof (translation.metadata as Record<string, unknown>).seoTitle === "string" ? (translation.metadata as Record<string, string>).seoTitle : null,
      seoDescription: translation?.metadata && typeof translation.metadata === "object" && !Array.isArray(translation.metadata) && typeof (translation.metadata as Record<string, unknown>).seoDescription === "string" ? (translation.metadata as Record<string, string>).seoDescription : null,
      children: category.children.map((child) => cardFromCategory({ ...child, translations: child.translations.map((value) => ({ ...value, description: value.description })) }, locale)),
      articles: category.documents.map((entry) => cardFromDocument(entry.document, locale, category.slug)),
      faqs: category.faqs.map((faq) => {
        const item = translationFor(faq.translations, locale);
        return { question: item?.question ?? "", answer: parseInformationBlocks(item?.answer), locale: item?.locale ?? "en" };
      }).filter((faq) => Boolean(faq.question)),
    };
    }, null);
  },

  listPublishedCategories: async (locale = "en", audience?: InformationAudience, rootOnly = true) => {
    return publishedRead(async () => {
    const categories = await prisma.informationCategory.findMany({ where: { ...publicationFilter(), ...(rootOnly ? { parentId: null } : {}), ...(audience ? { audience: { in: ["PUBLIC", audience] } } : {}) }, orderBy: { displayOrder: "asc" }, include: { translations: true } });
    return categories.map((category) => {
      const value = cardFromCategory(category, locale);
      const translation = translationFor(category.translations, locale);
      return { ...value, title: translation?.title ?? value.title, description: translation?.description ?? value.description };
    });
    }, []);
  },

  listPublishedPolicies: async (locale = "en", group?: "community" | "legal") => {
    return publishedRead(async () => {
    const selectedLocale = await publicLocale(locale);
    const documents = await prisma.informationDocument.findMany({ where: { kind: InformationDocumentKind.POLICY, ...documentFilterForLocale(selectedLocale) }, orderBy: [{ displayOrder: "asc" }, { lastUpdatedAt: "desc" }], include: { translations: true } });
    return documents.filter((document) => !group || (document.metadata && typeof document.metadata === "object" && !Array.isArray(document.metadata) && (document.metadata as Record<string, unknown>).phase2ContentGroup === (group === "legal" ? "LEGAL_TERMS" : "COMMUNITY_POLICIES"))).map((document) => cardFromDocument(document, selectedLocale));
    }, []);
  },

  listPublishedPoliciesDirectory: async (locale = "en"): Promise<PolicyDirectory> => {
    return publishedRead(async () => {
      locale = await publicLocale(locale);
      const documents = await prisma.informationDocument.findMany({
        where: { kind: InformationDocumentKind.POLICY, ...documentFilterForLocale(locale) },
        orderBy: [{ displayOrder: "asc" }, { lastUpdatedAt: "desc" }],
        include: {
          translations: true,
          categories: {
            orderBy: { displayOrder: "asc" },
            include: { category: { include: { translations: true } } },
          },
        },
      });

      const categoryMap = new Map<string, PolicyDirectoryCategory>();
      let legal = 0;
      let community = 0;

      const policies: PolicyDirectoryItem[] = documents.map((document) => {
        const meta =
          document.metadata && typeof document.metadata === "object" && !Array.isArray(document.metadata)
            ? (document.metadata as Record<string, unknown>)
            : null;
        const rawGroup = meta?.phase2ContentGroup;
        const group: PolicyGroupKey | null =
          rawGroup === "LEGAL_TERMS"
            ? "legal"
            : rawGroup === "COMMUNITY_POLICIES"
              ? "community"
              : null;

        if (group === "legal") legal += 1;
        if (group === "community") community += 1;

        const categories = document.categories.map((entry) => {
          const translation = translationFor(entry.category.translations, locale);
          const item = { slug: entry.category.slug, title: translation?.title ?? entry.category.slug };
          const existing = categoryMap.get(item.slug);
          if (existing) {
            existing.count += 1;
          } else {
            categoryMap.set(item.slug, { slug: item.slug, title: item.title, count: 1 });
          }
          return item;
        });

        const base = cardFromDocument(document, locale, categories[0]?.slug);
        return {
          ...base,
          group,
          categories,
        };
      });

      const categories = [...categoryMap.values()].sort((a, b) => a.title.localeCompare(b.title));

      return {
        policies,
        categories,
        counts: {
          all: policies.length,
          community,
          legal,
        },
      };
    }, { policies: [], categories: [], counts: { all: 0, community: 0, legal: 0 } });
  },

  listPublishedArticles: async (locale = "en", audience?: InformationAudience) => {
    return publishedRead(async () => {
      locale = await publicLocale(locale);
      const documents = await prisma.informationDocument.findMany({
        where: { kind: InformationDocumentKind.ARTICLE, ...documentFilterForLocale(locale), ...(audience ? { audience: { in: ["PUBLIC", audience] } } : {}) },
        orderBy: [{ featured: "desc" }, { displayOrder: "asc" }, { lastUpdatedAt: "desc" }],
        take: 8,
        include: { translations: true, categories: { orderBy: { displayOrder: "asc" }, include: { category: { select: { slug: true } } } } },
      });
      return documents.map((document) => cardFromDocument(document, locale, document.categories[0]?.category.slug));
    }, []);
  },

  searchPublished: async (query: string, locale = "en", audience?: InformationAudience) => {
    const normalized = query.trim().slice(0, 100);
    if (normalized.length < 2) return [];
    return publishedRead(async () => {
    // Only approved translations may contribute public search hits. An
    // unpublished translation must not be discoverable through its text.
    const publicTranslation = locale.toLowerCase() === "en"
      ? { locale: "en" }
      : { OR: [
          { locale: "en" },
          { locale, metadata: { path: ["translationStatus"], equals: "APPROVED" } },
          { locale, metadata: { path: ["translationStatus"], equals: "PUBLISHED" } },
        ] };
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
      LEFT JOIN "InformationPageLayout" pl ON pl."documentId" = d."id"
      LEFT JOIN "InformationPageRevision" pr ON pr."id" = pl."publishedRevisionId" AND pr."layoutId" = pl."id"
      LEFT JOIN "InformationSection" s ON s."documentId" = d."id" AND pr."id" IS NULL
      LEFT JOIN "InformationSectionTranslation" st ON st."sectionId" = s."id"
      WHERE d."status" = 'PUBLISHED'::"InformationPublicationStatus"
        AND d."approvalStatus" = 'APPROVED'::"InformationApprovalStatus"
        AND d."publishedAt" <= CURRENT_TIMESTAMP
        AND ((pr."id" IS NOT NULL AND pr."data"::text ILIKE ${likePattern} ESCAPE '\\')
          OR ((st."locale" = 'en' OR (st."locale" = ${locale} AND st."metadata"->>'translationStatus' IN ('APPROVED', 'PUBLISHED')))
            AND st."content"::text ILIKE ${likePattern} ESCAPE '\\'))
        ${audienceClause}
      LIMIT 20
    `);
    const documents = await prisma.informationDocument.findMany({
      where: {
        ...documentPublicationFilter(),
        kind: { in: [InformationDocumentKind.ARTICLE, InformationDocumentKind.POLICY] },
        ...(audience ? { audience: { in: ["PUBLIC", audience] } } : {}),
        OR: [
          { translations: { some: { AND: [publicTranslation, { OR: [{ title: { contains: normalized, mode: "insensitive" } }, { excerpt: { contains: normalized, mode: "insensitive" } }] }] } } },
          { faqs: { some: { ...publicationFilter(), translations: { some: { locale: "en", question: { contains: normalized, mode: "insensitive" } } } } } },
          { categories: { some: { category: { ...publicationFilter(), translations: { some: { AND: [publicTranslation, { OR: [{ title: { contains: normalized, mode: "insensitive" } }, { description: { contains: normalized, mode: "insensitive" } }] }] } } } } } },
          ...(contentMatches.length ? [{ id: { in: contentMatches.map((item) => item.id) } }] : []),
        ],
      },
      orderBy: [{ featured: "desc" }, { displayOrder: "asc" }],
      take: 20,
      include: { translations: true, categories: { orderBy: { displayOrder: "asc" }, include: { category: { select: { slug: true } } } } },
    });
    return documents.map((document) => cardFromDocument(document, locale, document.categories[0]?.category.slug));
    }, []);
  },

  listPublishedNavigation: async (placement: InformationNavigationPlacement, locale = "en", audience?: InformationAudience) => {
    return publishedRead(async () => {
      const rows = await prisma.informationNavigationItem.findMany({
        where: {
          placement,
          ...publicationFilter(),
          ...(audience ? { audience: { in: ["PUBLIC", audience] } } : {}),
        },
        orderBy: { displayOrder: "asc" },
        include: {
          translations: true,
          category: { include: { translations: true } },
          document: {
            include: {
              translations: true,
              categories: { orderBy: { displayOrder: "asc" }, include: { category: { select: { slug: true } } } },
            },
          },
        },
      });
      const currentTime = Date.now();
      return rows.flatMap((row) => {
        const category = row.category;
        const document = row.document;
        const targetIsPublished =
          (!category || (category.status === InformationPublicationStatus.PUBLISHED && Boolean(category.publishedAt && category.publishedAt.getTime() <= currentTime))) &&
          (!document || (document.status === InformationPublicationStatus.PUBLISHED && document.approvalStatus === InformationApprovalStatus.APPROVED && Boolean(document.publishedAt && document.publishedAt.getTime() <= currentTime)));
        const href = row.href || (document ? informationDocumentHref(document) : category ? informationCategoryHref(category) : null);
        if (!targetIsPublished || !href || !isSafeInformationHref(href)) return [];
        const translation = translationFor(row.translations, locale);
        const fallback = document
          ? translationFor(document.translations, locale)?.title ?? document.slug
          : category
            ? translationFor(category.translations, locale)?.title ?? category.slug
            : href;
        return [{ id: row.id, label: translation?.label ?? fallback, href, audience: row.audience, locale: translation?.locale ?? "en" }];
      });
    }, []);
  },
};

type ReviewDocumentWithDetails = Prisma.InformationDocumentGetPayload<{ include: typeof reviewDocumentInclude }>;

async function reviewDocumentView(document: ReviewDocumentWithDetails | null, locale: string) {
  // Both query shapes contain the complete relation set read by documentView;
  // review deliberately removes only the public-status relation filters.
  return documentView(document as unknown as InformationDocumentWithDetails | null, locale, true);
}

export const informationReviewService = {
  getDocumentById: async (id: string, locale = "en") => {
    if (!informationTablesAvailable()) return null;
    const document = await prisma.informationDocument.findUnique({ where: { id }, include: reviewDocumentInclude });
    const view = await reviewDocumentView(document, locale);
    if (!view || !document?.previousPublishedVersionId) return view;
    const canonical = await prisma.informationDocument.findUnique({ where: { id: document.previousPublishedVersionId }, select: { slug: true } });
    return canonical ? { ...view, slug: canonical.slug } : view;
  },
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
    const translation = translationFor(category.translations, locale, true);
    return {
      ...cardFromCategory(category, locale, true),
      title: translation?.title ?? category.slug,
      description: translation?.description ?? null,
      children: category.children.map((child) => {
        const item = translationFor(child.translations, locale, true);
        return { ...cardFromCategory(child, locale, true), title: item?.title ?? child.slug, description: item?.description ?? null };
      }),
      articles: category.documents.map((entry) => cardFromDocument(entry.document, locale, undefined, true)),
      faqs: category.faqs.map((faq) => {
        const item = translationFor(faq.translations, locale, true);
        return { question: item?.question ?? "", answer: parseInformationBlocks(item?.answer) };
      }).filter((faq) => Boolean(faq.question)),
    };
  },

  listCategories: async (locale = "en", audience?: InformationAudience, rootOnly = true) => {
    if (!informationTablesAvailable()) return [];
    const categories = await prisma.informationCategory.findMany({
      where: { ...(rootOnly ? { parentId: null } : {}), ...(audience ? { audience: { in: ["PUBLIC", audience] } } : {}) },
      orderBy: { displayOrder: "asc" },
      include: { translations: true },
    });
    return categories.map((category) => {
      const translation = translationFor(category.translations, locale, true);
      return { ...cardFromCategory(category, locale, true), title: translation?.title ?? category.slug, description: translation?.description ?? null };
    });
  },

  listPolicies: async (locale = "en") => {
    if (!informationTablesAvailable()) return [];
    const documents = await prisma.informationDocument.findMany({
      where: { kind: InformationDocumentKind.POLICY },
      orderBy: [{ displayOrder: "asc" }, { sourceDocumentNumber: "asc" }],
      include: { translations: true },
    });
    return documents.map((document) => cardFromDocument(document, locale, undefined, true));
  },

  listArticles: async (locale = "en", audience?: InformationAudience) => {
    if (!informationTablesAvailable()) return [];
    const documents = await prisma.informationDocument.findMany({
      where: { kind: InformationDocumentKind.ARTICLE, ...(audience ? { audience: { in: ["PUBLIC", audience] } } : {}) },
      orderBy: [{ featured: "desc" }, { displayOrder: "asc" }, { lastUpdatedAt: "desc" }],
      take: 8,
      include: { translations: true, categories: { orderBy: { displayOrder: "asc" }, include: { category: { select: { slug: true } } } } },
    });
    return documents.map((document) => cardFromDocument(document, locale, document.categories[0]?.category.slug, true));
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
        kind: { in: [InformationDocumentKind.ARTICLE, InformationDocumentKind.POLICY] },
        ...(audience ? { audience: { in: ["PUBLIC", audience] } } : {}),
        OR: [
          { translations: { some: { locale: { in: [locale, "en"] }, OR: [{ title: { contains: normalized, mode: "insensitive" } }, { excerpt: { contains: normalized, mode: "insensitive" } }] } } },
          { faqs: { some: { translations: { some: { locale: { in: [locale, "en"] }, question: { contains: normalized, mode: "insensitive" } } } } } },
          { categories: { some: { category: { translations: { some: { locale: { in: [locale, "en"] }, OR: [{ title: { contains: normalized, mode: "insensitive" } }, { description: { contains: normalized, mode: "insensitive" } }] } } } } } },
          ...(contentMatches.length ? [{ id: { in: contentMatches.map((item) => item.id) } }] : []),
        ],
      },
      orderBy: [{ featured: "desc" }, { displayOrder: "asc" }],
      take: 20,
      include: { translations: true, categories: { orderBy: { displayOrder: "asc" }, include: { category: { select: { slug: true } } } } },
    });
    return documents.map((document) => cardFromDocument(document, locale, document.categories[0]?.category.slug, true));
  },
};
