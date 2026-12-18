import { Prisma } from "@/generated/prisma/client";
import {
  InformationApprovalStatus,
  InformationAudience,
  InformationDocumentKind,
  InformationNavigationPlacement,
  InformationPublicationStatus,
  InformationRelationKind,
  InformationSectionKind,
} from "@/generated/prisma/enums";
import type { AuthUser } from "@/lib/auth/types";
import { AppError } from "@/lib/api/errors";
import { prisma } from "@/lib/db/prisma";
import { informationBlocksSchema, isSafeInformationHref, parseInformationBlocks, type InformationBlock } from "@/lib/information/content";
import { auditService } from "@/services/audit.service";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES, normalizeSupportedLocale } from "@/lib/i18n/config";
import { informationCategoryHref, informationDocumentHref } from "@/services/information-public.service";
import { z } from "zod";

export const UNSUPPORTED_SOURCE_DOCUMENTS: Record<string, string> = {
  "27": "Experiences and local tours are not supported on Homyz.",
  "44": "Channel-manager and external partner APIs are not supported.",
  "45": "Sponsored listings and promoted placements are not supported.",
  "58": "Gift cards and travel vouchers policy requires unsupported product flows.",
  "60": "AI assistance and automated translation policy is unsupported.",
  "69": "Service outage and payment-gateway fallback policy is unsupported.",
};

export const REVIEW_REQUIRED_SOURCE_DOCUMENTS = new Set([
  "07", "08", "13", "18", "24", "29", "33", "36", "37", "38", "39", "40", "43", "55", "61", "71", "73",
]);

export type DocumentReviewClassification =
  | "UNSUPPORTED"
  | "LEGAL_POLICY_REVIEW"
  | "BUSINESS_REVIEW"
  | "STANDARD_REVIEW";

export function classifyDocumentForReview(doc: {
  sourceDocumentNumber: string | null;
  kind: InformationDocumentKind;
}): { classification: DocumentReviewClassification; reason: string } {
  if (doc.sourceDocumentNumber && UNSUPPORTED_SOURCE_DOCUMENTS[doc.sourceDocumentNumber]) {
    return {
      classification: "UNSUPPORTED",
      reason: UNSUPPORTED_SOURCE_DOCUMENTS[doc.sourceDocumentNumber],
    };
  }
  if (doc.kind === InformationDocumentKind.POLICY) {
    return {
      classification: "LEGAL_POLICY_REVIEW",
      reason: "Policy document requires legal and compliance approval before publication.",
    };
  }
  if (doc.sourceDocumentNumber && REVIEW_REQUIRED_SOURCE_DOCUMENTS.has(doc.sourceDocumentNumber)) {
    return {
      classification: "BUSINESS_REVIEW",
      reason: "Requires business, product, or financial operations owner approval.",
    };
  }
  return {
    classification: "STANDARD_REVIEW",
    reason: "Editorial review and configured-language translation verification recommended.",
  };
}

function extractBlockLinksAndText(blocks: InformationBlock[]): { links: string[]; textLength: number } {
  const links: string[] = [];
  let textLength = 0;

  const walk = (items: InformationBlock[]) => {
    for (const block of items) {
      if (block.type === "paragraph" || block.type === "heading") {
        for (const inline of block.content) {
          textLength += inline.text.trim().length;
          if (inline.href) links.push(inline.href.trim());
        }
      } else if (block.type === "list") {
        for (const item of block.items) {
          for (const inline of item.content) {
            textLength += inline.text.trim().length;
            if (inline.href) links.push(inline.href.trim());
          }
          if (item.children?.length) walk(item.children);
        }
      } else if (block.type === "table") {
        for (const cell of [...block.headers, ...block.rows.flat()]) {
          textLength += cell.trim().length;
        }
      } else if (block.type === "accordion") {
        for (const entry of block.items) {
          textLength += entry.label.trim().length;
          walk(entry.content);
        }
      } else if (block.type === "image") {
        textLength += (block.alt || block.caption || "").trim().length;
      }
    }
  };

  walk(blocks);
  return { links, textLength };
}

const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase words separated by hyphens")
  .max(180);
const localeSchema = z.string().trim().toLowerCase().min(2).max(12);
export const translationWorkflowStatusSchema = z.enum(["DRAFT", "IN_REVIEW", "APPROVED", "PUBLISHED"]);
export type TranslationWorkflowStatus = z.infer<typeof translationWorkflowStatusSchema>;
const nullableIdSchema = z.string().cuid().nullable().optional();

const translationSchema = z.object({
  locale: localeSchema.default("en"),
  title: z.string().trim().min(1).max(300),
  excerpt: z.string().trim().max(2_000).nullable().optional(),
  heroTitle: z.string().trim().max(300).nullable().optional(),
  heroDescription: z.string().trim().max(2_000).nullable().optional(),
  metaTitle: z.string().trim().max(300).nullable().optional(),
  metaDescription: z.string().trim().max(500).nullable().optional(),
});

const sectionSchema = z.object({
  id: z.string().cuid().optional(),
  key: slugSchema,
  kind: z.nativeEnum(InformationSectionKind).default(InformationSectionKind.RICH_TEXT),
  displayOrder: z.number().int().min(0).max(10_000).default(0),
  imageMediaAssetId: nullableIdSchema,
  heading: z.string().trim().max(300).nullable().optional(),
  content: informationBlocksSchema.default([]),
});

export const informationDocumentMutationSchema = z.object({
  slug: slugSchema,
  kind: z.nativeEnum(InformationDocumentKind),
  audience: z.nativeEnum(InformationAudience),
  displayOrder: z.number().int().min(0).max(10_000).default(0),
  featured: z.boolean().default(false),
  heroMediaAssetId: nullableIdSchema,
  translation: translationSchema,
  sections: z.array(sectionSchema).max(100).default([]),
  categoryIds: z.array(z.string().cuid()).max(30).default([]),
  relatedDocumentIds: z.array(z.string().cuid()).max(30).default([]),
});

export const informationCategoryMutationSchema = z.object({
  slug: slugSchema,
  parentId: nullableIdSchema,
  audience: z.nativeEnum(InformationAudience),
  displayOrder: z.number().int().min(0).max(10_000).default(0),
  featured: z.boolean().default(false),
  icon: z.string().trim().max(160).nullable().optional(),
  translation: z.object({
    locale: localeSchema.default("en"),
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(1_000).nullable().optional(),
  }),
});

export const informationFaqMutationSchema = z.object({
  categoryId: nullableIdSchema,
  documentId: nullableIdSchema,
  audience: z.nativeEnum(InformationAudience),
  displayOrder: z.number().int().min(0).max(10_000).default(0),
  translation: z.object({
    locale: localeSchema.default("en"),
    question: z.string().trim().min(1).max(500),
    answer: informationBlocksSchema.min(1),
  }),
}).refine((value) => Boolean(value.categoryId || value.documentId), {
  message: "Assign the FAQ to an article or category",
  path: ["categoryId"],
});

export const informationNavigationMutationSchema = z.object({
  placement: z.nativeEnum(InformationNavigationPlacement),
  categoryId: nullableIdSchema,
  documentId: nullableIdSchema,
  href: z.string().trim().max(2_048).nullable().optional(),
  audience: z.nativeEnum(InformationAudience),
  displayOrder: z.number().int().min(0).max(10_000).default(0),
  translation: z.object({ locale: localeSchema.default("en"), label: z.string().trim().min(1).max(120) }),
}).superRefine((value, ctx) => {
  if (!value.categoryId && !value.documentId && !value.href) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["href"], message: "Choose a category, article, or internal URL" });
  }
  if (value.href && !isSafeInformationHref(value.href)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["href"], message: "Use a safe internal, mailto, or HTTPS URL" });
  }
});

type DocumentMutation = z.infer<typeof informationDocumentMutationSchema>;
type CategoryMutation = z.infer<typeof informationCategoryMutationSchema>;
type FaqMutation = z.infer<typeof informationFaqMutationSchema>;
type NavigationMutation = z.infer<typeof informationNavigationMutationSchema>;
type Entity = "document" | "category" | "faq" | "navigation";

const documentInclude = {
  translations: { orderBy: { locale: "asc" } },
  sections: { orderBy: { displayOrder: "asc" }, include: { translations: { orderBy: { locale: "asc" } } } },
  categories: {
    orderBy: { displayOrder: "asc" },
    include: { category: { include: { translations: { orderBy: { locale: "asc" } } } } },
  },
  outgoingRelations: {
    orderBy: { displayOrder: "asc" },
    include: { targetDocument: { include: { translations: { orderBy: { locale: "asc" } } } } },
  },
  faqs: { orderBy: { displayOrder: "asc" }, include: { translations: { orderBy: { locale: "asc" } } } },
  attachments: { orderBy: { displayOrder: "asc" } },
  navigationItems: { orderBy: { displayOrder: "asc" }, include: { translations: { orderBy: { locale: "asc" } } } },
} as const;

function textForLocale<T extends { locale: string }>(entries: T[], locale: string): T | undefined {
  const normalized = locale.toLowerCase();
  return entries.find((entry) => entry.locale.toLowerCase() === normalized)
    ?? entries.find((entry) => entry.locale.toLowerCase() === "en")
    ?? entries[0];
}

function toNullable(value?: string | null) {
  return value?.trim() || null;
}

function metadataRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function translationMetadata(value: unknown, locale: string, status?: TranslationWorkflowStatus, sourceUpdatedAt?: Date) {
  const metadata = metadataRecord(value);
  const nextStatus = status ?? (locale === DEFAULT_LOCALE ? "APPROVED" : "DRAFT");
  return {
    ...metadata,
    translationStatus: nextStatus,
    ...(sourceUpdatedAt ? { sourceUpdatedAt: sourceUpdatedAt.toISOString() } : {}),
  } as Prisma.InputJsonValue;
}

function translationStatus(value: unknown, locale: string): TranslationWorkflowStatus {
  const stored = metadataRecord(value).translationStatus;
  if (typeof stored === "string" && translationWorkflowStatusSchema.safeParse(stored).success) return stored as TranslationWorkflowStatus;
  return locale === DEFAULT_LOCALE ? "APPROVED" : "DRAFT";
}

function audit(actor: AuthUser, action: string, resourceType: string, resourceId: string, description: string, metadata?: Record<string, unknown>) {
  return auditService.record({
    actorId: actor.id,
    actorEmail: actor.email ?? null,
    action,
    resourceType,
    resourceId,
    description,
    metadata: metadata ?? null,
  });
}

function nextCopySlug(slug: string, index: number) {
  return index === 0 ? `${slug}-copy` : `${slug}-copy-${index + 1}`;
}

async function uniqueCopySlug(slug: string) {
  for (let index = 0; index < 100; index += 1) {
    const candidate = nextCopySlug(slug, index);
    const found = await prisma.informationDocument.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!found) return candidate;
  }
  throw AppError.conflict("Unable to create a unique duplicate slug");
}

async function assertCategoryIds(categoryIds: string[], documentId?: string) {
  const unique = [...new Set(categoryIds)];
  if (!unique.length) return unique;
  const categories = await prisma.informationCategory.count({ where: { id: { in: unique } } });
  if (categories !== unique.length) throw AppError.validation("One or more selected categories no longer exist");
  if (documentId) {
    const invalid = await prisma.informationCategory.count({ where: { id: { in: unique }, documents: { some: { documentId } } } });
    void invalid;
  }
  return unique;
}

async function assertRelatedIds(relatedDocumentIds: string[], documentId?: string) {
  const unique = [...new Set(relatedDocumentIds)].filter((id) => id !== documentId);
  if (!unique.length) return unique;
  const count = await prisma.informationDocument.count({ where: { id: { in: unique } } });
  if (count !== unique.length) throw AppError.validation("One or more related resources no longer exist");
  return unique;
}

function sourceProtection(document: { sourceDocumentNumber: string | null; sourceChecksum: string | null }) {
  return Boolean(document.sourceDocumentNumber || document.sourceChecksum);
}

let informationTablesVerified = false;

async function ensureInformationTablesReady() {
  if (informationTablesVerified) return;
  const rows = await prisma.$queryRaw<
    Array<{ doc: string | null; cat: string | null; faq: string | null; nav: string | null }>
  >`
    SELECT
      to_regclass('public."InformationDocument"')::text AS doc,
      to_regclass('public."InformationCategory"')::text AS cat,
      to_regclass('public."InformationFaq"')::text AS faq,
      to_regclass('public."InformationNavigationItem"')::text AS nav
  `;
  const row = rows[0];
  if (!row?.doc || !row?.cat || !row?.faq || !row?.nav) {
    throw AppError.serviceUnavailable(
      "Information CMS tables do not exist in the connected database yet. Run 'npx prisma migrate deploy' against your target DATABASE_URL to create them."
    );
  }
  informationTablesVerified = true;
}

export class InformationAdminService {
  async getSummary() {
    await ensureInformationTablesReady();
    const [documents, sourceDocuments, categories, sections, faqs, navigation, documentStatuses, documentApprovalStatuses, categoryStatuses, faqStatuses, documentKinds, unsupportedDocuments, pendingApproval, inReview] = await Promise.all([
      prisma.informationDocument.count(),
      prisma.informationDocument.count({ where: { sourceDocumentNumber: { not: null } } }),
      prisma.informationCategory.count(),
      prisma.informationSection.count(),
      prisma.informationFaq.count(),
      prisma.informationNavigationItem.count(),
      prisma.informationDocument.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.informationDocument.groupBy({ by: ["approvalStatus"], _count: { _all: true } }),
      prisma.informationCategory.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.informationFaq.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.informationDocument.groupBy({ by: ["kind"], _count: { _all: true } }),
      prisma.informationDocument.count({ where: { sourceDocumentNumber: { in: Object.keys(UNSUPPORTED_SOURCE_DOCUMENTS) } } }),
      prisma.informationDocument.count({ where: { approvalStatus: InformationApprovalStatus.PENDING } }),
      prisma.informationDocument.count({ where: { status: InformationPublicationStatus.IN_REVIEW } }),
    ]);
    return {
      documents,
      sourceDocuments,
      originalDocuments: documents - sourceDocuments,
      categories,
      sections,
      faqs,
      navigation,
      pendingApproval,
      inReview,
      statuses: {
        documents: Object.fromEntries(documentStatuses.map((entry) => [entry.status, entry._count._all])),
        approvals: Object.fromEntries(documentApprovalStatuses.map((entry) => [entry.approvalStatus, entry._count._all])),
        categories: Object.fromEntries(categoryStatuses.map((entry) => [entry.status, entry._count._all])),
        faqs: Object.fromEntries(faqStatuses.map((entry) => [entry.status, entry._count._all])),
      },
      kindCounts: Object.fromEntries(documentKinds.map((entry) => [entry.kind, entry._count._all])),
      unsupportedDocuments,
    };
  }

  async listDocuments(input: { query?: string; status?: string; kind?: string; audience?: string; source?: string; approvalStatus?: string; translation?: string; locale?: string; limit?: number } = {}) {
    await ensureInformationTablesReady();
    const query = input.query?.trim();
    const locale = input.locale?.toLowerCase() || "en";
    const status = Object.values(InformationPublicationStatus).includes(input.status as InformationPublicationStatus)
      ? input.status as InformationPublicationStatus : undefined;
    const kind = Object.values(InformationDocumentKind).includes(input.kind as InformationDocumentKind)
      ? input.kind as InformationDocumentKind : undefined;
    const audience = Object.values(InformationAudience).includes(input.audience as InformationAudience)
      ? input.audience as InformationAudience : undefined;
    const approvalStatus = Object.values(InformationApprovalStatus).includes(input.approvalStatus as InformationApprovalStatus)
      ? input.approvalStatus as InformationApprovalStatus : undefined;
    const where: Prisma.InformationDocumentWhereInput = {
      ...(status ? { status } : {}),
      ...(kind ? { kind } : {}),
      ...(audience ? { audience } : {}),
      ...(approvalStatus ? { approvalStatus } : {}),
      ...(input.source === "source" ? { sourceDocumentNumber: { not: null } } : input.source === "original" ? { sourceDocumentNumber: null } : {}),
      ...(input.translation?.startsWith("missing:") ? { translations: { none: { locale: input.translation.slice("missing:".length) } } } : input.translation?.startsWith("has:") ? { translations: { some: { locale: input.translation.slice("has:".length) } } } : {}),
      ...(query ? { OR: [
        { slug: { contains: query, mode: "insensitive" } },
        { sourceDocumentNumber: { contains: query, mode: "insensitive" } },
        { sourceFilename: { contains: query, mode: "insensitive" } },
        { translations: { some: { OR: [{ title: { contains: query, mode: "insensitive" } }, { excerpt: { contains: query, mode: "insensitive" } }] } } },
      ] } : {}),
    };
    const rows = await prisma.informationDocument.findMany({
      where,
      orderBy: [{ status: "asc" }, { sourceDocumentNumber: "asc" }, { updatedAt: "desc" }],
      take: Math.min(500, Math.max(1, input.limit ?? 250)),
      include: {
        translations: true,
        categories: { orderBy: { displayOrder: "asc" }, include: { category: { include: { translations: true } } } },
        _count: { select: { sections: true, faqs: true, outgoingRelations: true } },
      },
    });
    return rows.map((row) => {
      const translation = textForLocale(row.translations, locale);
      const review = classifyDocumentForReview(row);
      return {
        id: row.id,
        slug: row.slug,
        kind: row.kind,
        audience: row.audience,
        status: row.status,
        approvalStatus: row.approvalStatus,
        displayOrder: row.displayOrder,
        featured: row.featured,
        title: translation?.title ?? row.slug,
        excerpt: translation?.excerpt ?? null,
        sourceDocumentNumber: row.sourceDocumentNumber,
        sourceFilename: row.sourceFilename,
        sourceDocumentVersion: row.sourceDocumentVersion,
        reviewClassification: review.classification,
        reviewReason: review.reason,
        categories: row.categories.map((entry) => ({ id: entry.category.id, slug: entry.category.slug, title: textForLocale(entry.category.translations, locale)?.title ?? entry.category.slug })),
        counts: row._count,
        updatedAt: row.updatedAt,
        publishedAt: row.publishedAt,
      };
    });
  }

  async getDocument(id: string) {
    await ensureInformationTablesReady();
    const document = await prisma.informationDocument.findUnique({ where: { id }, include: documentInclude });
    if (!document) throw AppError.notFound("Information document not found");
    return { ...document, sourceProtected: sourceProtection(document) };
  }

  async createDocument(actor: AuthUser, raw: DocumentMutation) {
    await ensureInformationTablesReady();
    const value = informationDocumentMutationSchema.parse(raw);
    const categoryIds = await assertCategoryIds(value.categoryIds);
    const relatedDocumentIds = await assertRelatedIds(value.relatedDocumentIds);
    const existing = await prisma.informationDocument.findUnique({ where: { slug: value.slug }, select: { id: true } });
    if (existing) throw AppError.conflict("That document URL already exists");
    const document = await prisma.informationDocument.create({
      data: {
        slug: value.slug,
        kind: value.kind,
        audience: value.audience,
        status: InformationPublicationStatus.DRAFT,
        approvalStatus: InformationApprovalStatus.PENDING,
        displayOrder: value.displayOrder,
        featured: value.featured,
        heroMediaAssetId: value.heroMediaAssetId ?? null,
        translations: { create: { ...value.translation, excerpt: toNullable(value.translation.excerpt), heroTitle: toNullable(value.translation.heroTitle), heroDescription: toNullable(value.translation.heroDescription), metaTitle: toNullable(value.translation.metaTitle), metaDescription: toNullable(value.translation.metaDescription), metadata: translationMetadata(null, value.translation.locale) } },
        sections: { create: value.sections.map((section, index) => ({ key: section.key, kind: section.kind, displayOrder: section.displayOrder ?? index, imageMediaAssetId: section.imageMediaAssetId ?? null, translations: { create: { locale: value.translation.locale, heading: toNullable(section.heading), content: section.content as Prisma.InputJsonValue, metadata: translationMetadata(null, value.translation.locale) } } })) },
        categories: { create: categoryIds.map((categoryId, displayOrder) => ({ categoryId, displayOrder })) },
        outgoingRelations: { create: relatedDocumentIds.map((targetDocumentId, displayOrder) => ({ targetDocumentId, displayOrder, kind: InformationRelationKind.RELATED })) },
      },
      include: documentInclude,
    });
    await audit(actor, "INFORMATION_DOCUMENT_CREATED", "InformationDocument", document.id, `Created draft information document ${document.slug}`);
    return { ...document, sourceProtected: false };
  }

  async updateDocument(actor: AuthUser, id: string, raw: DocumentMutation) {
    await ensureInformationTablesReady();
    const value = informationDocumentMutationSchema.parse(raw);
    const current = await prisma.informationDocument.findUnique({ where: { id }, select: { id: true, status: true, updatedAt: true, translations: { select: { id: true, locale: true, metadata: true } } } });
    if (!current) throw AppError.notFound("Information document not found");
    if (current.status === InformationPublicationStatus.ARCHIVED) throw AppError.conflict("Restore this archived document before editing it");
    const categoryIds = await assertCategoryIds(value.categoryIds, id);
    const relatedDocumentIds = await assertRelatedIds(value.relatedDocumentIds, id);
    const conflict = await prisma.informationDocument.findFirst({ where: { slug: value.slug, NOT: { id } }, select: { id: true } });
    if (conflict) throw AppError.conflict("That document URL already exists");
    await prisma.$transaction(async (tx) => {
      await tx.informationDocument.update({ where: { id }, data: { slug: value.slug, kind: value.kind, audience: value.audience, displayOrder: value.displayOrder, featured: value.featured, heroMediaAssetId: value.heroMediaAssetId ?? null } });
      await tx.informationDocumentTranslation.upsert({
        where: { documentId_locale: { documentId: id, locale: value.translation.locale } },
        create: { documentId: id, ...value.translation, excerpt: toNullable(value.translation.excerpt), heroTitle: toNullable(value.translation.heroTitle), heroDescription: toNullable(value.translation.heroDescription), metaTitle: toNullable(value.translation.metaTitle), metaDescription: toNullable(value.translation.metaDescription) },
        update: { title: value.translation.title, excerpt: toNullable(value.translation.excerpt), heroTitle: toNullable(value.translation.heroTitle), heroDescription: toNullable(value.translation.heroDescription), metaTitle: toNullable(value.translation.metaTitle), metaDescription: toNullable(value.translation.metaDescription), metadata: translationMetadata(current.translations.find((item) => item.locale === value.translation.locale)?.metadata, value.translation.locale) },
      });
      for (const [index, section] of value.sections.entries()) {
        const match = section.id
          ? await tx.informationSection.findFirst({ where: { id: section.id, documentId: id }, select: { id: true } })
          : await tx.informationSection.findFirst({ where: { documentId: id, key: section.key }, select: { id: true } });
        const sectionId = match?.id ?? (await tx.informationSection.create({ data: { documentId: id, key: section.key, kind: section.kind, displayOrder: section.displayOrder ?? index, imageMediaAssetId: section.imageMediaAssetId ?? null }, select: { id: true } })).id;
        if (match) await tx.informationSection.update({ where: { id: sectionId }, data: { key: section.key, kind: section.kind, displayOrder: section.displayOrder ?? index, imageMediaAssetId: section.imageMediaAssetId ?? null } });
        await tx.informationSectionTranslation.upsert({
          where: { sectionId_locale: { sectionId, locale: value.translation.locale } },
          create: { sectionId, locale: value.translation.locale, heading: toNullable(section.heading), content: section.content as Prisma.InputJsonValue, metadata: translationMetadata(null, value.translation.locale) },
          update: { heading: toNullable(section.heading), content: section.content as Prisma.InputJsonValue, metadata: translationMetadata(null, value.translation.locale) },
        });
      }
      await tx.informationDocumentCategory.deleteMany({ where: { documentId: id } });
      if (categoryIds.length) await tx.informationDocumentCategory.createMany({ data: categoryIds.map((categoryId, displayOrder) => ({ documentId: id, categoryId, displayOrder })) });
      await tx.informationDocumentRelation.deleteMany({ where: { sourceDocumentId: id, kind: InformationRelationKind.RELATED } });
      if (relatedDocumentIds.length) await tx.informationDocumentRelation.createMany({ data: relatedDocumentIds.map((targetDocumentId, displayOrder) => ({ sourceDocumentId: id, targetDocumentId, displayOrder, kind: InformationRelationKind.RELATED })) });
      if (value.translation.locale === DEFAULT_LOCALE) {
        for (const translation of current.translations.filter((item) => item.locale !== DEFAULT_LOCALE)) {
          await tx.informationDocumentTranslation.update({
            where: { id: translation.id },
            data: { metadata: translationMetadata(translation.metadata, translation.locale, "IN_REVIEW", new Date()) },
          });
        }
      }
    });
    await audit(actor, "INFORMATION_DOCUMENT_UPDATED", "InformationDocument", id, `Updated information document ${value.slug}`, { locale: value.translation.locale });
    return this.getDocument(id);
  }

  async duplicateDocument(actor: AuthUser, id: string) {
    await ensureInformationTablesReady();
    const original = await prisma.informationDocument.findUnique({ where: { id }, include: documentInclude });
    if (!original) throw AppError.notFound("Information document not found");
    const slug = await uniqueCopySlug(original.slug);
    const copy = await prisma.informationDocument.create({
      data: {
        slug,
        kind: original.kind,
        audience: original.audience,
        status: InformationPublicationStatus.DRAFT,
        approvalStatus: InformationApprovalStatus.PENDING,
        displayOrder: original.displayOrder,
        featured: false,
        heroMediaAssetId: original.heroMediaAssetId,
        metadata: original.metadata ?? undefined,
        translations: { create: original.translations.map((translation) => ({ locale: translation.locale, title: `${translation.title} (copy)`, excerpt: translation.excerpt, heroTitle: translation.heroTitle, heroDescription: translation.heroDescription, metaTitle: translation.metaTitle, metaDescription: translation.metaDescription, metadata: translation.metadata ?? undefined })) },
        sections: { create: original.sections.map((section) => ({ key: section.key, kind: section.kind, displayOrder: section.displayOrder, imageMediaAssetId: section.imageMediaAssetId, config: section.config ?? undefined, translations: { create: section.translations.map((translation) => ({ locale: translation.locale, heading: translation.heading, content: translation.content ?? Prisma.JsonNull, metadata: translation.metadata ?? undefined })) } })) },
        categories: { create: original.categories.map((entry) => ({ categoryId: entry.categoryId, displayOrder: entry.displayOrder })) },
        outgoingRelations: { create: original.outgoingRelations.map((entry) => ({ targetDocumentId: entry.targetDocumentId, kind: entry.kind, displayOrder: entry.displayOrder })) },
        faqs: { create: original.faqs.map((faq) => ({ categoryId: faq.categoryId, audience: faq.audience, status: InformationPublicationStatus.DRAFT, displayOrder: faq.displayOrder, translations: { create: faq.translations.map((translation) => ({ locale: translation.locale, question: translation.question, answer: translation.answer })) } })) },
      },
      include: documentInclude,
    });
    await audit(actor, "INFORMATION_DOCUMENT_DUPLICATED", "InformationDocument", copy.id, `Duplicated ${original.slug} as safe draft ${copy.slug}`, { sourceDocumentId: id });
    return { ...copy, sourceProtected: false };
  }

  async listCategories(locale = "en") {
    await ensureInformationTablesReady();
    const rows = await prisma.informationCategory.findMany({ orderBy: [{ parentId: "asc" }, { displayOrder: "asc" }, { slug: "asc" }], include: { translations: true, parent: { select: { id: true, slug: true } }, _count: { select: { documents: true, faqs: true, children: true } } } });
    return rows.map((row) => ({ ...row, title: textForLocale(row.translations, locale)?.title ?? row.slug }));
  }

  async createCategory(actor: AuthUser, raw: CategoryMutation) {
    await ensureInformationTablesReady();
    const value = informationCategoryMutationSchema.parse(raw);
    if (value.parentId === undefined) value.parentId = null;
    if (value.parentId) {
      const parent = await prisma.informationCategory.findUnique({ where: { id: value.parentId }, select: { id: true } });
      if (!parent) throw AppError.validation("Selected parent category no longer exists");
    }
    const category = await prisma.informationCategory.create({ data: { slug: value.slug, parentId: value.parentId, audience: value.audience, status: InformationPublicationStatus.DRAFT, displayOrder: value.displayOrder, featured: value.featured, icon: toNullable(value.icon), translations: { create: { locale: value.translation.locale, title: value.translation.title, description: toNullable(value.translation.description), metadata: translationMetadata(null, value.translation.locale) } }, }, include: { translations: true } });
    await audit(actor, "INFORMATION_CATEGORY_CREATED", "InformationCategory", category.id, `Created draft category ${category.slug}`);
    return category;
  }

  async updateCategory(actor: AuthUser, id: string, raw: CategoryMutation) {
    await ensureInformationTablesReady();
    const value = informationCategoryMutationSchema.parse(raw);
    const current = await prisma.informationCategory.findUnique({ where: { id }, select: { id: true, status: true } });
    if (!current) throw AppError.notFound("Information category not found");
    if (current.status === InformationPublicationStatus.ARCHIVED) throw AppError.conflict("Restore this archived category before editing it");
    if (value.parentId === id) throw AppError.validation("A category cannot be its own parent");
    const conflict = await prisma.informationCategory.findFirst({ where: { slug: value.slug, NOT: { id } }, select: { id: true } });
    if (conflict) throw AppError.conflict("That category URL already exists");
    await prisma.$transaction([
      prisma.informationCategory.update({ where: { id }, data: { slug: value.slug, parentId: value.parentId ?? null, audience: value.audience, displayOrder: value.displayOrder, featured: value.featured, icon: toNullable(value.icon) } }),
      prisma.informationCategoryTranslation.upsert({ where: { categoryId_locale: { categoryId: id, locale: value.translation.locale } }, create: { categoryId: id, locale: value.translation.locale, title: value.translation.title, description: toNullable(value.translation.description), metadata: translationMetadata(null, value.translation.locale) }, update: { title: value.translation.title, description: toNullable(value.translation.description), metadata: translationMetadata(null, value.translation.locale) } }),
    ]);
    await audit(actor, "INFORMATION_CATEGORY_UPDATED", "InformationCategory", id, `Updated category ${value.slug}`, { locale: value.translation.locale });
    return prisma.informationCategory.findUniqueOrThrow({ where: { id }, include: { translations: true } });
  }

  async listFaqs(locale = "en") {
    await ensureInformationTablesReady();
    const rows = await prisma.informationFaq.findMany({ orderBy: [{ status: "asc" }, { displayOrder: "asc" }], include: { translations: true, category: { select: { id: true, slug: true } }, document: { select: { id: true, slug: true } } } });
    return rows.map((row) => ({ ...row, question: textForLocale(row.translations, locale)?.question ?? "Untitled FAQ" }));
  }

  async createFaq(actor: AuthUser, raw: FaqMutation) {
    await ensureInformationTablesReady();
    const value = informationFaqMutationSchema.parse(raw);
    const faq = await prisma.informationFaq.create({ data: { categoryId: value.categoryId ?? null, documentId: value.documentId ?? null, audience: value.audience, status: InformationPublicationStatus.DRAFT, displayOrder: value.displayOrder, translations: { create: { locale: value.translation.locale, question: value.translation.question, answer: value.translation.answer as Prisma.InputJsonValue } } }, include: { translations: true } });
    await audit(actor, "INFORMATION_FAQ_CREATED", "InformationFaq", faq.id, "Created draft information FAQ");
    return faq;
  }

  async updateFaq(actor: AuthUser, id: string, raw: FaqMutation) {
    await ensureInformationTablesReady();
    const value = informationFaqMutationSchema.parse(raw);
    const current = await prisma.informationFaq.findUnique({ where: { id }, select: { id: true, status: true } });
    if (!current) throw AppError.notFound("Information FAQ not found");
    if (current.status === InformationPublicationStatus.ARCHIVED) throw AppError.conflict("Restore this archived FAQ before editing it");
    await prisma.$transaction([
      prisma.informationFaq.update({ where: { id }, data: { categoryId: value.categoryId ?? null, documentId: value.documentId ?? null, audience: value.audience, displayOrder: value.displayOrder } }),
      prisma.informationFaqTranslation.upsert({ where: { faqId_locale: { faqId: id, locale: value.translation.locale } }, create: { faqId: id, locale: value.translation.locale, question: value.translation.question, answer: value.translation.answer as Prisma.InputJsonValue }, update: { question: value.translation.question, answer: value.translation.answer as Prisma.InputJsonValue } }),
    ]);
    await audit(actor, "INFORMATION_FAQ_UPDATED", "InformationFaq", id, "Updated information FAQ", { locale: value.translation.locale });
    return prisma.informationFaq.findUniqueOrThrow({ where: { id }, include: { translations: true } });
  }

  async listNavigation(locale = "en") {
    await ensureInformationTablesReady();
    const rows = await prisma.informationNavigationItem.findMany({ orderBy: [{ placement: "asc" }, { displayOrder: "asc" }], include: { translations: true, category: { include: { translations: true } }, document: { include: { translations: true } } } });
    return rows.map((row) => ({ ...row, resolvedHref: row.href ?? (row.document ? informationDocumentHref(row.document) : row.category ? informationCategoryHref(row.category) : null), label: textForLocale(row.translations, locale)?.label ?? row.href ?? row.document?.slug ?? row.category?.slug ?? "Untitled navigation item", targetTitle: row.document ? textForLocale(row.document.translations, locale)?.title ?? row.document.slug : row.category ? textForLocale(row.category.translations, locale)?.title ?? row.category.slug : null }));
  }

  async createNavigation(actor: AuthUser, raw: NavigationMutation) {
    await ensureInformationTablesReady();
    const value = informationNavigationMutationSchema.parse(raw);
    const navigation = await prisma.informationNavigationItem.create({ data: { placement: value.placement, categoryId: value.categoryId ?? null, documentId: value.documentId ?? null, href: toNullable(value.href), audience: value.audience, status: InformationPublicationStatus.DRAFT, displayOrder: value.displayOrder, translations: { create: { locale: value.translation.locale, label: value.translation.label } } }, include: { translations: true } });
    await audit(actor, "INFORMATION_NAVIGATION_CREATED", "InformationNavigationItem", navigation.id, `Created draft ${value.placement} navigation item`);
    return navigation;
  }

  async updateNavigation(actor: AuthUser, id: string, raw: NavigationMutation) {
    await ensureInformationTablesReady();
    const value = informationNavigationMutationSchema.parse(raw);
    const current = await prisma.informationNavigationItem.findUnique({ where: { id }, select: { id: true, status: true } });
    if (!current) throw AppError.notFound("Information navigation item not found");
    if (current.status === InformationPublicationStatus.ARCHIVED) throw AppError.conflict("Restore this archived navigation item before editing it");
    await prisma.$transaction([
      prisma.informationNavigationItem.update({ where: { id }, data: { placement: value.placement, categoryId: value.categoryId ?? null, documentId: value.documentId ?? null, href: toNullable(value.href), audience: value.audience, displayOrder: value.displayOrder } }),
      prisma.informationNavigationItemTranslation.upsert({ where: { navigationItemId_locale: { navigationItemId: id, locale: value.translation.locale } }, create: { navigationItemId: id, locale: value.translation.locale, label: value.translation.label }, update: { label: value.translation.label } }),
    ]);
    await audit(actor, "INFORMATION_NAVIGATION_UPDATED", "InformationNavigationItem", id, `Updated ${value.placement} navigation item`, { locale: value.translation.locale });
    return prisma.informationNavigationItem.findUniqueOrThrow({ where: { id }, include: { translations: true } });
  }

  async transition(actor: AuthUser, entity: Entity, id: string, action: "submit_review" | "request_changes" | "approve" | "reject" | "publish" | "archive" | "restore", confirmed = false) {
    await ensureInformationTablesReady();
    if ((action === "publish" || action === "archive") && !confirmed) throw AppError.validation("Confirm this irreversible visibility change before continuing");
    const now = new Date();
    if (entity === "document") {
      const item = await prisma.informationDocument.findUnique({ where: { id } });
      if (!item) throw AppError.notFound("Information document not found");
      if ((action === "approve" || action === "publish") && item.sourceDocumentNumber && UNSUPPORTED_SOURCE_DOCUMENTS[item.sourceDocumentNumber]) {
        throw AppError.conflict(`Source document #${item.sourceDocumentNumber} is unsupported on Homyz (${UNSUPPORTED_SOURCE_DOCUMENTS[item.sourceDocumentNumber]}) and must remain unpublished.`);
      }
      let data: Prisma.InformationDocumentUpdateInput;
      if (action === "submit_review" && item.status === InformationPublicationStatus.DRAFT) data = { status: InformationPublicationStatus.IN_REVIEW };
      else if (action === "request_changes" && item.status === InformationPublicationStatus.IN_REVIEW) data = { status: InformationPublicationStatus.DRAFT };
      else if (action === "approve" && item.status === InformationPublicationStatus.IN_REVIEW) data = { approvalStatus: InformationApprovalStatus.APPROVED };
      else if (action === "reject" && item.status === InformationPublicationStatus.IN_REVIEW) data = { status: InformationPublicationStatus.DRAFT, approvalStatus: InformationApprovalStatus.REJECTED };
      else if (action === "publish" && item.status === InformationPublicationStatus.IN_REVIEW && item.approvalStatus === InformationApprovalStatus.APPROVED) data = { status: InformationPublicationStatus.PUBLISHED, publishedAt: now };
      else if (action === "archive" && item.status !== InformationPublicationStatus.ARCHIVED) data = { status: InformationPublicationStatus.ARCHIVED, publishedAt: null };
      else if (action === "restore" && item.status === InformationPublicationStatus.ARCHIVED) data = { status: InformationPublicationStatus.DRAFT, approvalStatus: InformationApprovalStatus.PENDING, publishedAt: null };
      else throw AppError.conflict("That workflow action is not available for the current document state");
      const updated = await prisma.informationDocument.update({ where: { id }, data });
      await audit(actor, `INFORMATION_DOCUMENT_${action.toUpperCase()}`, "InformationDocument", id, `${action} information document ${updated.slug}`);
      return updated;
    }
    const item = entity === "category"
      ? await prisma.informationCategory.findUnique({ where: { id } })
      : entity === "faq"
        ? await prisma.informationFaq.findUnique({ where: { id } })
        : await prisma.informationNavigationItem.findUnique({ where: { id } });
    if (!item) throw AppError.notFound(`Information ${entity} not found`);
    let data: { status: InformationPublicationStatus; publishedAt?: Date | null };
    if (action === "submit_review" && item.status === InformationPublicationStatus.DRAFT) data = { status: InformationPublicationStatus.IN_REVIEW };
    else if (action === "request_changes" && item.status === InformationPublicationStatus.IN_REVIEW) data = { status: InformationPublicationStatus.DRAFT };
    else if (action === "publish" && item.status === InformationPublicationStatus.IN_REVIEW) data = { status: InformationPublicationStatus.PUBLISHED, publishedAt: now };
    else if (action === "archive" && item.status !== InformationPublicationStatus.ARCHIVED) data = { status: InformationPublicationStatus.ARCHIVED, publishedAt: null };
    else if (action === "restore" && item.status === InformationPublicationStatus.ARCHIVED) data = { status: InformationPublicationStatus.DRAFT, publishedAt: null };
    else throw AppError.conflict("That workflow action is not available for the current state");
    const updated = entity === "category"
      ? await prisma.informationCategory.update({ where: { id }, data })
      : entity === "faq"
        ? await prisma.informationFaq.update({ where: { id }, data })
        : await prisma.informationNavigationItem.update({ where: { id }, data });
    await audit(actor, `INFORMATION_${entity.toUpperCase()}_${action.toUpperCase()}`, entity === "navigation" ? "InformationNavigationItem" : `Information${entity[0].toUpperCase()}${entity.slice(1)}`, id, `${action} information ${entity}`);
    return updated;
  }

  async reorder(actor: AuthUser, entity: "category" | "faq" | "navigation" | "document", ids: string[]) {
    await ensureInformationTablesReady();
    const uniqueIds = [...new Set(ids)];
    if (!uniqueIds.length || uniqueIds.length !== ids.length) throw AppError.validation("Provide each item once when reordering");
    const count = entity === "document"
      ? await prisma.informationDocument.count({ where: { id: { in: uniqueIds } } })
      : entity === "category"
        ? await prisma.informationCategory.count({ where: { id: { in: uniqueIds } } })
        : entity === "faq"
          ? await prisma.informationFaq.count({ where: { id: { in: uniqueIds } } })
          : await prisma.informationNavigationItem.count({ where: { id: { in: uniqueIds } } });
    if (count !== uniqueIds.length) throw AppError.validation("One or more items no longer exist");
    if (entity === "document") {
      await prisma.$transaction(uniqueIds.map((id, displayOrder) => prisma.informationDocument.update({ where: { id }, data: { displayOrder } })));
    } else if (entity === "category") {
      await prisma.$transaction(uniqueIds.map((id, displayOrder) => prisma.informationCategory.update({ where: { id }, data: { displayOrder } })));
    } else if (entity === "faq") {
      await prisma.$transaction(uniqueIds.map((id, displayOrder) => prisma.informationFaq.update({ where: { id }, data: { displayOrder } })));
    } else {
      await prisma.$transaction(uniqueIds.map((id, displayOrder) => prisma.informationNavigationItem.update({ where: { id }, data: { displayOrder } })));
    }
    await audit(actor, `INFORMATION_${entity.toUpperCase()}_REORDERED`, entity === "navigation" ? "InformationNavigationItem" : `Information${entity[0].toUpperCase()}${entity.slice(1)}`, uniqueIds[0], `Reordered ${uniqueIds.length} information ${entity} records`);
    return { ids: uniqueIds };
  }

  async translationDashboard() {
    await ensureInformationTablesReady();
    const [documents, sections, categories, faqs, navigation] = await Promise.all([
      prisma.informationDocument.findMany({ select: { id: true, updatedAt: true, translations: { select: { locale: true, metadata: true } } } }),
      prisma.informationSection.findMany({ select: { id: true, translations: { select: { locale: true, metadata: true } } } }),
      prisma.informationCategory.findMany({ select: { id: true, translations: { select: { locale: true, metadata: true } } } }),
      prisma.informationFaq.findMany({ select: { id: true, translations: { select: { locale: true } } } }),
      prisma.informationNavigationItem.findMany({ select: { id: true, translations: { select: { locale: true } } } }),
    ]);
    const sources = [
      { key: "documents", rows: documents },
      { key: "sections", rows: sections },
      { key: "categories", rows: categories },
      { key: "faqs", rows: faqs },
      { key: "navigation", rows: navigation },
    ] as const;
    const coverage = SUPPORTED_LOCALES.map(({ code: locale }) => {
      const result: Record<string, unknown> = { locale, total: 0, translated: 0, missing: 0, draft: 0, inReview: 0, approved: 0, published: 0, outdated: 0 };
      for (const source of sources) {
        const total = source.rows.length;
        const translations = (source.rows as Array<{ translations: Array<{ locale: string; metadata?: unknown }> }>).flatMap((row) => row.translations.filter((translation) => translation.locale.toLowerCase() === locale));
        const statuses = translations.map((translation) => translationStatus("metadata" in translation ? translation.metadata : null, locale));
        result[source.key] = { total, translated: translations.length, missing: total - translations.length, draft: statuses.filter((status) => status === "DRAFT").length, inReview: statuses.filter((status) => status === "IN_REVIEW").length, approved: statuses.filter((status) => status === "APPROVED").length, published: statuses.filter((status) => status === "PUBLISHED").length };
        result.total = Number(result.total) + total;
        result.translated = Number(result.translated) + translations.length;
        result.missing = Number(result.missing) + total - translations.length;
        result.draft = Number(result.draft) + statuses.filter((status) => status === "DRAFT").length;
        result.inReview = Number(result.inReview) + statuses.filter((status) => status === "IN_REVIEW").length;
        result.approved = Number(result.approved) + statuses.filter((status) => status === "APPROVED").length;
        result.published = Number(result.published) + statuses.filter((status) => status === "PUBLISHED").length;
      }
      result.completion = result.total ? Math.round((Number(result.translated) / Number(result.total)) * 100) : 100;
      return result;
    });
    return { supportedLocales: SUPPORTED_LOCALES, totals: { documents: documents.length, sections: sections.length, categories: categories.length, faqs: faqs.length, navigation: navigation.length }, coverage };
  }

  async exportTranslations(locale?: string) {
    await ensureInformationTablesReady();
    const target = locale ? normalizeSupportedLocale(locale) : undefined;
    const [documents, categories, sections, faqs, navigation] = await Promise.all([
      prisma.informationDocument.findMany({ orderBy: { slug: "asc" }, include: { translations: true } }),
      prisma.informationCategory.findMany({ orderBy: { slug: "asc" }, include: { translations: true } }),
      prisma.informationSection.findMany({ orderBy: { key: "asc" }, include: { translations: true }, }),
      prisma.informationFaq.findMany({ orderBy: { id: "asc" }, include: { translations: true } }),
      prisma.informationNavigationItem.findMany({ orderBy: { id: "asc" }, include: { translations: true } }),
    ]);
    const rows: Array<Record<string, unknown>> = [];
    const add = (entity: string, id: string, translations: Array<{ locale: string; [key: string]: unknown }>) => {
      for (const translation of translations) {
        if (!target || translation.locale.toLowerCase() === target) rows.push({ entity, id, locale: translation.locale, data: translation });
      }
    };
    documents.forEach((row) => add("document", row.id, row.translations as unknown as Array<{ locale: string; [key: string]: unknown }>));
    sections.forEach((row) => add("section", row.id, row.translations as unknown as Array<{ locale: string; [key: string]: unknown }>));
    categories.forEach((row) => add("category", row.id, row.translations as unknown as Array<{ locale: string; [key: string]: unknown }>));
    faqs.forEach((row) => add("faq", row.id, row.translations as unknown as Array<{ locale: string; [key: string]: unknown }>));
    navigation.forEach((row) => add("navigation", row.id, row.translations as unknown as Array<{ locale: string; [key: string]: unknown }>));
    return { version: 1, exportedAt: new Date().toISOString(), rows };
  }

  async importTranslations(actor: AuthUser, raw: unknown) {
    await ensureInformationTablesReady();
    const value = z.object({ version: z.literal(1).optional(), rows: z.array(z.object({ entity: z.enum(["document", "section", "category", "faq", "navigation"]), id: z.string().cuid(), locale: localeSchema, data: z.record(z.string(), z.unknown()) })).max(5000) }).parse(raw);
    let imported = 0;
    for (const row of value.rows) {
      const locale = normalizeSupportedLocale(row.locale);
      const data = row.data;
      if (row.entity === "document") {
        const document = await prisma.informationDocument.findUnique({ where: { id: row.id }, select: { sourceDocumentNumber: true } });
        if (!document) throw AppError.notFound(`Information document ${row.id} not found`);
        if (locale === DEFAULT_LOCALE && document.sourceDocumentNumber) throw AppError.conflict("Authoritative English source content cannot be replaced through translation import");
        const title = z.string().trim().min(1).max(300).parse(data.title);
        await prisma.informationDocumentTranslation.upsert({ where: { documentId_locale: { documentId: row.id, locale } }, create: { documentId: row.id, locale, title, excerpt: toNullable(typeof data.excerpt === "string" ? data.excerpt : null), heroTitle: toNullable(typeof data.heroTitle === "string" ? data.heroTitle : null), heroDescription: toNullable(typeof data.heroDescription === "string" ? data.heroDescription : null), metaTitle: toNullable(typeof data.metaTitle === "string" ? data.metaTitle : null), metaDescription: toNullable(typeof data.metaDescription === "string" ? data.metaDescription : null), metadata: translationMetadata(null, locale) }, update: { title, excerpt: toNullable(typeof data.excerpt === "string" ? data.excerpt : null), heroTitle: toNullable(typeof data.heroTitle === "string" ? data.heroTitle : null), heroDescription: toNullable(typeof data.heroDescription === "string" ? data.heroDescription : null), metaTitle: toNullable(typeof data.metaTitle === "string" ? data.metaTitle : null), metaDescription: toNullable(typeof data.metaDescription === "string" ? data.metaDescription : null), metadata: translationMetadata(null, locale) } });
      } else if (row.entity === "section") {
        const heading = data.heading == null ? null : z.string().max(300).parse(data.heading);
        const content = informationBlocksSchema.parse(data.content ?? []);
        if (!await prisma.informationSection.findUnique({ where: { id: row.id }, select: { id: true } })) throw AppError.notFound(`Information section ${row.id} not found`);
        await prisma.informationSectionTranslation.upsert({ where: { sectionId_locale: { sectionId: row.id, locale } }, create: { sectionId: row.id, locale, heading, content: content as Prisma.InputJsonValue, metadata: translationMetadata(null, locale) }, update: { heading, content: content as Prisma.InputJsonValue, metadata: translationMetadata(null, locale) } });
      } else if (row.entity === "category") {
        const title = z.string().trim().min(1).max(200).parse(data.title);
        await prisma.informationCategoryTranslation.upsert({ where: { categoryId_locale: { categoryId: row.id, locale } }, create: { categoryId: row.id, locale, title, description: toNullable(typeof data.description === "string" ? data.description : null), metadata: translationMetadata(null, locale) }, update: { title, description: toNullable(typeof data.description === "string" ? data.description : null), metadata: translationMetadata(null, locale) } });
      } else if (row.entity === "faq") {
        const question = z.string().trim().min(1).max(500).parse(data.question);
        const answer = informationBlocksSchema.min(1).parse(data.answer);
        await prisma.informationFaqTranslation.upsert({ where: { faqId_locale: { faqId: row.id, locale } }, create: { faqId: row.id, locale, question, answer: answer as Prisma.InputJsonValue }, update: { question, answer: answer as Prisma.InputJsonValue } });
      } else {
        const label = z.string().trim().min(1).max(120).parse(data.label);
        await prisma.informationNavigationItemTranslation.upsert({ where: { navigationItemId_locale: { navigationItemId: row.id, locale } }, create: { navigationItemId: row.id, locale, label }, update: { label } });
      }
      imported += 1;
    }
    await audit(actor, "INFORMATION_TRANSLATIONS_IMPORTED", "InformationTranslation", actor.id, `Imported ${imported} validated translation records`);
    return { imported };
  }

  async transitionTranslation(actor: AuthUser, entity: "document" | "section" | "category" | "faq" | "navigation", id: string, localeInput: string, action: "submit_review" | "request_changes" | "approve" | "publish", confirmed = false) {
    await ensureInformationTablesReady();
    const locale = normalizeSupportedLocale(localeInput);
    if (locale === DEFAULT_LOCALE) throw AppError.conflict("English source content uses the main information workflow");
    if (entity === "faq" || entity === "navigation") throw AppError.conflict("FAQ and navigation translation statuses use their parent publication workflow; no separate translation metadata field exists");
    if (action === "publish" && !confirmed) throw AppError.validation("Confirm translation publication before continuing");
    const model = (entity === "document" ? prisma.informationDocumentTranslation : entity === "section" ? prisma.informationSectionTranslation : entity === "category" ? prisma.informationCategoryTranslation : entity === "faq" ? prisma.informationFaqTranslation : prisma.informationNavigationItemTranslation) as unknown as {
      findUnique: (args: { where: Record<string, unknown> }) => Promise<{ id: string; metadata?: unknown } | null>;
      update: (args: { where: Record<string, unknown>; data: { metadata: Prisma.InputJsonValue } }) => Promise<unknown>;
    };
    const where = entity === "document" ? { documentId_locale: { documentId: id, locale } } : entity === "section" ? { sectionId_locale: { sectionId: id, locale } } : entity === "category" ? { categoryId_locale: { categoryId: id, locale } } : entity === "faq" ? { faqId_locale: { faqId: id, locale } } : { navigationItemId_locale: { navigationItemId: id, locale } };
    const current = await model.findUnique({ where });
    if (!current) throw AppError.notFound("Translation not found");
    const state = translationStatus(current.metadata, locale);
    const next = action === "submit_review" && state === "DRAFT" ? "IN_REVIEW" : action === "request_changes" && state === "IN_REVIEW" ? "DRAFT" : action === "approve" && state === "IN_REVIEW" ? "APPROVED" : action === "publish" && state === "APPROVED" ? "PUBLISHED" : null;
    if (!next) throw AppError.conflict("That translation workflow action is not available for its current state");
    const updated = await model.update({ where, data: { metadata: translationMetadata(current.metadata, locale, next) } });
    await audit(actor, `INFORMATION_TRANSLATION_${action.toUpperCase()}`, "InformationTranslation", current.id, `${action} ${locale} translation`);
    return updated;
  }

  async reviewAudit() {
    await ensureInformationTablesReady();
    const [summary, allDocuments, allCategories, allFaqs, allNavigation] = await Promise.all([
      this.getSummary(),
      prisma.informationDocument.findMany({
        orderBy: [{ sourceDocumentNumber: "asc" }, { slug: "asc" }],
        include: {
          translations: true,
          sections: { include: { translations: true } },
          categories: { select: { categoryId: true } },
        },
      }),
      prisma.informationCategory.findMany({ select: { id: true, slug: true, status: true, translations: { select: { locale: true } } } }),
      prisma.informationFaq.findMany({
        include: {
          translations: true,
          document: { select: { id: true, slug: true } },
          category: { select: { id: true, slug: true } },
        },
      }),
      prisma.informationNavigationItem.findMany({
        include: {
          translations: true,
          category: { select: { id: true, slug: true, status: true } },
          document: { select: { id: true, slug: true, status: true, approvalStatus: true } },
        },
      }),
    ]);

    const docSlugs = new Set(allDocuments.map((d) => d.slug.toLowerCase()));
    const categorySlugs = new Set(allCategories.map((c) => c.slug.toLowerCase()));

    const pending: Array<{
      id: string;
      slug: string;
      kind: InformationDocumentKind;
      status: InformationPublicationStatus;
      approvalStatus: InformationApprovalStatus;
      title: string;
      sourceDocumentNumber: string | null;
      reviewClassification: DocumentReviewClassification;
      reviewReason: string;
    }> = [];
    const unsupportedSources: Array<{
      id: string;
      slug: string;
      title: string;
      sourceDocumentNumber: string;
      reason: string;
      status: InformationPublicationStatus;
    }> = [];
    const incompleteContent: Array<{
      id: string;
      slug: string;
      title: string;
      issues: string[];
    }> = [];
    const brokenLinks: Array<{
      sourceType: "document" | "faq";
      id: string;
      slug: string;
      title: string;
      href: string;
      reason: string;
    }> = [];
    const provenanceIssues: Array<{
      id: string;
      slug: string;
      title: string;
      sourceDocumentNumber: string;
      issue: string;
    }> = [];

    const checkInternalInfoHref = (href: string): string | null => {
      if (!isSafeInformationHref(href)) {
        return "Unsafe URL protocol or malformed link";
      }
      if (!href.startsWith("/")) return null;
      const cleanPath = href.split("?")[0].split("#")[0].replace(/\/+$/, "") || "/";
      if (cleanPath.startsWith("/policies/")) {
        const targetSlug = cleanPath.slice("/policies/".length).toLowerCase();
        if (targetSlug && !docSlugs.has(targetSlug)) {
          return `Target policy "/policies/${targetSlug}" does not exist`;
        }
      } else if (cleanPath.startsWith("/help/") && cleanPath !== "/help/search") {
        const parts = cleanPath.slice("/help/".length).split("/").filter(Boolean);
        if (parts.length === 1 && !categorySlugs.has(parts[0].toLowerCase())) {
          return `Target category "/help/${parts[0]}" does not exist`;
        }
        if (parts.length >= 2 && !docSlugs.has(parts[parts.length - 1].toLowerCase())) {
          return `Target article "${cleanPath}" does not exist`;
        }
      } else if (cleanPath.startsWith("/hosting-resources/") && cleanPath !== "/hosting-resources/search") {
        const parts = cleanPath.slice("/hosting-resources/".length).split("/").filter(Boolean);
        if (parts.length === 1 && !categorySlugs.has(parts[0].toLowerCase())) {
          return `Target topic "/hosting-resources/${parts[0]}" does not exist`;
        }
        if (parts.length >= 2 && !docSlugs.has(parts[parts.length - 1].toLowerCase())) {
          return `Target guide "${cleanPath}" does not exist`;
        }
      }
      return null;
    };

    for (const doc of allDocuments) {
      const title = textForLocale(doc.translations, "en")?.title ?? doc.slug;
      const enTranslation = doc.translations.find((t) => t.locale.toLowerCase() === "en");
      const review = classifyDocumentForReview(doc);

      // Only an explicit review submission belongs in the approval queue. Drafts
      // retain a pending approval status but have not been submitted by an editor.
      if (doc.status === InformationPublicationStatus.IN_REVIEW) {
        pending.push({
          id: doc.id,
          slug: doc.slug,
          kind: doc.kind,
          status: doc.status,
          approvalStatus: doc.approvalStatus,
          title,
          sourceDocumentNumber: doc.sourceDocumentNumber,
          reviewClassification: review.classification,
          reviewReason: review.reason,
        });
      }

      if (doc.sourceDocumentNumber && UNSUPPORTED_SOURCE_DOCUMENTS[doc.sourceDocumentNumber]) {
        unsupportedSources.push({
          id: doc.id,
          slug: doc.slug,
          title,
          sourceDocumentNumber: doc.sourceDocumentNumber,
          reason: UNSUPPORTED_SOURCE_DOCUMENTS[doc.sourceDocumentNumber],
          status: doc.status,
        });
      }

      if (doc.sourceDocumentNumber && (!doc.sourceChecksum || !doc.sourceFilename)) {
        provenanceIssues.push({
          id: doc.id,
          slug: doc.slug,
          title,
          sourceDocumentNumber: doc.sourceDocumentNumber,
          issue: !doc.sourceChecksum ? "Missing SHA-256 source checksum" : "Missing source filename",
        });
      }

      const issues: string[] = [];
      if (!enTranslation?.title?.trim()) issues.push("Missing English title");
      if (!enTranslation?.excerpt?.trim()) issues.push("Missing summary excerpt");
      if (doc.kind === InformationDocumentKind.ARTICLE && doc.categories.length === 0) {
        issues.push("No category assigned (required for article routing)");
      }
      if (doc.kind !== InformationDocumentKind.LANDING) {
        if (doc.sections.length === 0) {
          issues.push("No content sections");
        } else {
          let totalText = 0;
          for (const section of doc.sections) {
            for (const secTr of section.translations) {
              const parsed = parseInformationBlocks(secTr.content);
              const { links, textLength } = extractBlockLinksAndText(parsed);
              totalText += textLength;
              for (const href of links) {
                const reason = checkInternalInfoHref(href);
                if (reason) {
                  brokenLinks.push({ sourceType: "document", id: doc.id, slug: doc.slug, title, href, reason });
                }
              }
            }
          }
          if (totalText === 0) {
            issues.push("Sections contain no body text");
          }
        }
      } else {
        for (const section of doc.sections) {
          for (const secTr of section.translations) {
            const parsed = parseInformationBlocks(secTr.content);
            const { links } = extractBlockLinksAndText(parsed);
            for (const href of links) {
              const reason = checkInternalInfoHref(href);
              if (reason) {
                brokenLinks.push({ sourceType: "document", id: doc.id, slug: doc.slug, title, href, reason });
              }
            }
          }
        }
      }
      if (issues.length > 0) {
        incompleteContent.push({ id: doc.id, slug: doc.slug, title, issues });
      }
    }

    for (const faq of allFaqs) {
      const q = textForLocale(faq.translations, "en")?.question ?? "FAQ";
      for (const tr of faq.translations) {
        const parsed = parseInformationBlocks(tr.answer);
        const { links } = extractBlockLinksAndText(parsed);
        for (const href of links) {
          const reason = checkInternalInfoHref(href);
          if (reason) {
            brokenLinks.push({
              sourceType: "faq",
              id: faq.id,
              slug: faq.document?.slug ?? faq.category?.slug ?? "faq",
              title: q,
              href,
              reason,
            });
          }
        }
      }
    }

    const invalidNavigation = allNavigation
      .filter((item) => {
        if (item.href && !isSafeInformationHref(item.href)) return true;
        if (item.document && item.document.status === InformationPublicationStatus.ARCHIVED) return true;
        if (item.category && item.category.status === InformationPublicationStatus.ARCHIVED) return true;
        return false;
      })
      .map((item) => ({
        id: item.id,
        href: item.href,
        label: textForLocale(item.translations, "en")?.label ?? item.href ?? "Navigation item",
        reason: item.href && !isSafeInformationHref(item.href)
          ? "Unsafe URL"
          : "Points to an archived target",
      }));

    return {
      summary: {
        ...summary,
        unsupportedCount: unsupportedSources.length,
        brokenLinksCount: brokenLinks.length,
        incompleteCount: incompleteContent.length,
        provenanceIssuesCount: provenanceIssues.length,
      },
      pending,
      unsupportedSources,
      incompleteContent,
      brokenLinks,
      invalidNavigation,
      provenanceIssues,
    };
  }
}

export const informationAdminService = new InformationAdminService();
