import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { isValidPageBuilderData } from "@/components/page-builder/adapters/local-draft-adapter";
import { COMPONENT_SCHEMA_VERSION } from "@/components/page-builder/types/schema";
import { convertInformationDocumentToPuck, type LegacyDocumentInput } from "@/lib/page-builder/information-migration";
import { loadCmsStaticPageGroup, mapCmsStaticPayloadToInformationBlocks } from "@/services/cms-static-page-puck-migration.service";

export type MigrationAction = "MIGRATE_PHASE_2";

export type MigrationItemReport = {
  documentId: string;
  slug: string;
  kind: string;
  audience: string;
  status: string;
  sourceDocumentNumber: string | null;
  outcome: "migrated" | "would_migrate" | "skipped_existing_layout" | "failed";
  templateId?: string;
  tocCount?: number;
  faqCount?: number;
  tableCount?: number;
  originalTextLength?: number;
  unsupportedBlocks?: string[];
  error?: string;
};

export type MigrationRunReport = {
  mode: "dry_run" | "apply";
  totalDocuments: number;
  sourceDocuments: number;
  migratedCount: number;
  skippedExistingCount: number;
  failedCount: number;
  unsupportedTypes: string[];
  byKind: Record<string, number>;
  durationMs: number;
  items: MigrationItemReport[];
};

const MAX_BYTES = 2 * 1024 * 1024;

function toJson(val: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(val)) as Prisma.InputJsonValue;
}

export async function loadLegacyDocuments(documentId?: string): Promise<Array<LegacyDocumentInput & { existingLayoutId: string | null }>> {
  const docs = await prisma.informationDocument.findMany({
    where: documentId ? { id: documentId } : undefined,
    orderBy: [{ kind: "asc" }, { slug: "asc" }],
    include: {
      translations: { orderBy: { locale: "asc" } },
      sections: {
        orderBy: { displayOrder: "asc" },
        include: { translations: { orderBy: { locale: "asc" } } },
      },
      faqs: {
        orderBy: { displayOrder: "asc" },
        include: { translations: { orderBy: { locale: "asc" } } },
      },
      categories: {
        take: 1,
        include: { category: { select: { slug: true } } },
      },
      outgoingRelations: {
        orderBy: { displayOrder: "asc" },
        include: {
          targetDocument: {
            select: {
              slug: true,
              kind: true,
              audience: true,
              translations: { select: { locale: true, title: true, excerpt: true } },
              categories: { take: 1, select: { category: { select: { slug: true } } } },
            },
          },
        },
      },
      pageLayout: { select: { id: true } },
    },
  });

  return docs.map((d) => ({
    id: d.id,
    slug: d.slug,
    kind: d.kind,
    audience: d.audience,
    status: d.status,
    approvalStatus: d.approvalStatus,
    sourceDocumentNumber: d.sourceDocumentNumber,
    documentNumber: d.sourceDocumentNumber,
    documentVersion: d.sourceDocumentVersion,
    effectiveAt: d.effectiveAt,
    jurisdiction: d.jurisdiction,
    updatedAt: d.lastUpdatedAt ?? d.updatedAt,
    publishedAt: d.publishedAt,
    metadata: d.metadata,
    translations: d.translations.map((t) => ({
      locale: t.locale,
      title: t.title,
      excerpt: t.excerpt,
      heroTitle: t.heroTitle,
      heroDescription: t.heroDescription,
      metaTitle: t.metaTitle,
      metaDescription: t.metaDescription,
      metadata: t.metadata,
    })),
    sections: d.sections.map((s) => ({
      id: s.id,
      kind: s.kind,
      sortOrder: s.displayOrder,
      translations: s.translations.map((st) => ({
        locale: st.locale,
        heading: st.heading,
        content: st.content,
      })),
    })),
    faqs: d.faqs.map((f) => ({
      id: f.id,
      sortOrder: f.displayOrder,
      translations: f.translations.map((ft) => ({
        locale: ft.locale,
        question: ft.question,
        answer: ft.answer,
      })),
    })),
    related: d.outgoingRelations.map((r) => {
      const tt = r.targetDocument.translations.find((x) => x.locale === "en") ?? r.targetDocument.translations[0];
      return {
        targetSlug: r.targetDocument.slug,
        targetKind: r.targetDocument.kind,
        targetAudience: r.targetDocument.audience,
        targetTitle: tt?.title || r.targetDocument.slug,
        targetExcerpt: tt?.excerpt ?? null,
        targetCategorySlug: r.targetDocument.categories[0]?.category.slug ?? null,
      };
    }),
    primaryCategorySlug: d.categories[0]?.category.slug ?? null,
    existingLayoutId: d.pageLayout?.id ?? null,
  }));
}

export async function loadLegacyDocument(documentId: string) {
  const informationDocument = (await loadLegacyDocuments(documentId))[0];
  if (informationDocument) return informationDocument;

  const cmsRows = await loadCmsStaticPageGroup(documentId);
  if (!cmsRows?.length) return null;
  const slug = cmsRows[0].slug?.trim().toLowerCase();
  if (!slug) return null;
  const sources = cmsRows.map((row) => {
    const version = row.publication?.version ?? row.versions[0] ?? null;
    const payload = version?.payload && typeof version.payload === "object" && !Array.isArray(version.payload)
      ? version.payload as Record<string, unknown>
      : {};
    const sections = Array.isArray(payload.sections) ? payload.sections : [];
    return { row, version, payload, sections };
  });
  const sourceStatus = cmsRows.every((row) => row.status === "PUBLISHED" && row.publication) ? "PUBLISHED" : "DRAFT";
  const maxSections = Math.max(0, ...sources.map((source) => source.sections.length));
  const sectionRows = Array.from({ length: maxSections }, (_, index) => {
    const translations = sources.map(({ row, sections }) => {
      const value = sections[index];
      const section = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
      return {
        locale: row.locale,
        heading: typeof section.title === "string" ? section.title : null,
        content: mapCmsStaticPayloadToInformationBlocks({ sections: [{ ...section, title: "" }] }),
      };
    });
    return { id: `${slug}-legacy-section-${index + 1}`, kind: "RICH_TEXT", sortOrder: index, translations };
  });
  const english = sources.find(({ row }) => row.locale === "en") ?? sources[0];
  const title = english.version?.title || english.row.title || slug;
  const latestUpdated = cmsRows.map((row) => row.updatedAt).sort((a, b) => b.getTime() - a.getTime())[0];
  return {
    id: documentId,
    slug,
    kind: "LANDING" as const,
    audience: "PUBLIC" as const,
    status: sourceStatus,
    approvalStatus: sourceStatus === "PUBLISHED" ? "APPROVED" : "PENDING",
    sourceDocumentNumber: null,
    documentNumber: null,
    documentVersion: null,
    effectiveAt: null,
    jurisdiction: null,
    updatedAt: latestUpdated,
    publishedAt: cmsRows.map((row) => row.publication?.publishedAt).filter((value): value is Date => Boolean(value)).sort((a, b) => b.getTime() - a.getTime())[0] ?? null,
    translations: sources.map(({ row, version, payload }) => ({
      locale: row.locale,
      title: version?.title || row.title || slug,
      excerpt: typeof payload.heroSubtitle === "string" ? payload.heroSubtitle : null,
      heroTitle: typeof payload.heroTitle === "string" ? payload.heroTitle : null,
      heroDescription: typeof payload.heroSubtitle === "string" ? payload.heroSubtitle : null,
      metaTitle: typeof payload.metaTitle === "string" ? payload.metaTitle : null,
      metaDescription: typeof payload.metaDescription === "string" ? payload.metaDescription : null,
      metadata: row.metadata,
    })),
    sections: sectionRows,
    faqs: [],
    related: [],
    primaryCategorySlug: null,
    existingLayoutId: null,
    legacyCmsSourceIds: cmsRows.map((row) => row.id),
    legacyCmsSourceRows: cmsRows,
  };
}

export const informationPuckMigrationService = {
  async run(options: { mode: "dry_run" | "apply"; actorId: string }): Promise<MigrationRunReport> {
    const t0 = Date.now();
    const docs = await loadLegacyDocuments();
    const unsupportedSet = new Set<string>();
    const byKind: Record<string, number> = {};
    const items: MigrationItemReport[] = [];
    let migratedCount = 0;
    let skippedExistingCount = 0;
    let failedCount = 0;

    for (const doc of docs) {
      byKind[doc.kind] = (byKind[doc.kind] ?? 0) + 1;

      // Never overwrite an existing admin-created or previously migrated Puck layout.
      if (doc.existingLayoutId) {
        skippedExistingCount += 1;
        items.push({
          documentId: doc.id,
          slug: doc.slug,
          kind: doc.kind,
          audience: doc.audience,
          status: doc.status,
          sourceDocumentNumber: doc.sourceDocumentNumber,
          outcome: "skipped_existing_layout",
        });
        continue;
      }

      try {
        const converted = convertInformationDocumentToPuck(doc);
        converted.unsupportedBlocks.forEach((b) => unsupportedSet.add(b));
        if (converted.unsupportedBlocks.length) {
          throw new Error(`Unsupported source content blocks: ${converted.unsupportedBlocks.join(", ")}. Conversion stopped for this document.`);
        }

        const bytes = Buffer.byteLength(JSON.stringify(converted.data), "utf8");
        if (bytes > MAX_BYTES) {
          throw new Error(`Converted Puck JSON exceeds 2 MB limit (${bytes} bytes).`);
        }
        if (!isValidPageBuilderData(converted.data)) {
          throw new Error("Converted layout failed Puck schema validation (IDs, slots, or component types).");
        }

        if (options.mode === "apply") {
          const isPublished = doc.status === "PUBLISHED" && doc.approvalStatus === "APPROVED";
          const localizedPuckByLocale = new Map<string, ReturnType<typeof convertInformationDocumentToPuck>>();
          for (const translation of doc.translations.filter(item => item.locale !== "en")) {
            if (!doc.sections.some(section => section.translations.some(item => item.locale === translation.locale))) continue;
            const localized = convertInformationDocumentToPuck(doc, translation.locale);
            if (!localized.unsupportedBlocks.length && isValidPageBuilderData(localized.data)) localizedPuckByLocale.set(translation.locale, localized);
          }
          await prisma.$transaction(async (tx) => {
            const layout = await tx.informationPageLayout.create({
              data: {
                documentId: doc.id,
                schemaVersion: COMPONENT_SCHEMA_VERSION,
                templateId: converted.templateId,
                workingData: toJson(converted.data),
                version: 1,
                latestRevisionNumber: 1,
                hasUnpublishedChanges: false,
                lastPublishedAt: isPublished ? (doc.publishedAt ?? new Date()) : null,
                lastPublishedById: isPublished ? options.actorId : null,
                createdById: options.actorId,
                updatedById: options.actorId,
              },
            });
            const localizedSnapshots = doc.translations.map(translation => {
              const localized = localizedPuckByLocale.get(translation.locale);
              const metadata = translation.metadata && typeof translation.metadata === "object" && !Array.isArray(translation.metadata)
                ? translation.metadata as Record<string, unknown>
                : {};
              if (!localized || metadata.puckDraft) return translation;
              return { ...translation, metadata: { ...metadata, puckDraft: toJson(localized.data) } };
            });
            const rev = await tx.informationPageRevision.create({
              data: {
                layoutId: layout.id,
                revisionNumber: 1,
                schemaVersion: COMPONENT_SCHEMA_VERSION,
                templateId: converted.templateId,
                action: "MIGRATE_PHASE_2",
                title: converted.data.root.props?.title || doc.slug,
                summary: `Safe Phase 2.0 migration from structured content (${doc.kind}${doc.sourceDocumentNumber !== null ? ` · Source #${doc.sourceDocumentNumber}` : ""})`,
                data: toJson(converted.data),
                translationsSnapshot: toJson(localizedSnapshots),
                statusSnapshot: doc.status,
                createdById: options.actorId,
              },
            });
            for (const translation of localizedSnapshots) {
              const source = doc.translations.find(item => item.locale === translation.locale);
              if (source && translation !== source) await tx.informationDocumentTranslation.update({ where: { documentId_locale: { documentId: doc.id, locale: translation.locale } }, data: { metadata: toJson(translation.metadata) } });
            }
            if (isPublished) {
              await tx.informationPageLayout.update({
                where: { id: layout.id },
                data: { publishedRevisionId: rev.id },
              });
            }
          });
          migratedCount += 1;
        } else {
          migratedCount += 1;
        }

        items.push({
          documentId: doc.id,
          slug: doc.slug,
          kind: doc.kind,
          audience: doc.audience,
          status: doc.status,
          sourceDocumentNumber: doc.sourceDocumentNumber,
          outcome: options.mode === "apply" ? "migrated" : "would_migrate",
          templateId: converted.templateId,
          tocCount: converted.tocCount,
          faqCount: converted.faqCount,
          tableCount: converted.tableCount,
          originalTextLength: converted.originalTextLength,
          unsupportedBlocks: converted.unsupportedBlocks,
        });
      } catch (err) {
        failedCount += 1;
        items.push({
          documentId: doc.id,
          slug: doc.slug,
          kind: doc.kind,
          audience: doc.audience,
          status: doc.status,
          sourceDocumentNumber: doc.sourceDocumentNumber,
          outcome: "failed",
          error: err instanceof Error ? err.message : "Conversion failed",
        });
      }
    }

    return {
      mode: options.mode,
      totalDocuments: docs.length,
      sourceDocuments: docs.filter((d) => d.sourceDocumentNumber !== null).length,
      migratedCount,
      skippedExistingCount,
      failedCount,
      unsupportedTypes: Array.from(unsupportedSet),
      byKind,
      durationMs: Date.now() - t0,
      items,
    };
  },

  async verify() {
    const docs = await prisma.informationDocument.findMany({
      select: {
        id: true,
        slug: true,
        kind: true,
        sourceDocumentNumber: true,
        pageLayout: {
          select: {
            id: true,
            workingData: true,
            publishedRevisionId: true,
            latestRevisionNumber: true,
          },
        },
      },
    });
    let withLayout = 0;
    let invalidLayouts = 0;
    let sourceWithLayout = 0;
    const missingIds: string[] = [];

    for (const d of docs) {
      if (!d.pageLayout) {
        missingIds.push(d.id);
        continue;
      }
      withLayout += 1;
      if (d.sourceDocumentNumber !== null) sourceWithLayout += 1;
      if (!isValidPageBuilderData(d.pageLayout.workingData)) invalidLayouts += 1;
    }

    return {
      totalDocs: docs.length,
      sourceDocs: docs.filter((d) => d.sourceDocumentNumber !== null).length,
      withLayout,
      sourceWithLayout,
      missingCount: missingIds.length,
      invalidLayouts,
      allValid: missingIds.length === 0 && invalidLayouts === 0,
    };
  },

  /**
   * Safely rolls back ONLY untouched Phase 2.0 migrated layouts (version === 1 & action === "MIGRATE_PHASE_2").
   * Never touches original InformationDocument records or admin-edited Puck layouts!
   */
  async rollbackUntouched(documentIds?: string[]) {
    const candidates = await prisma.informationPageLayout.findMany({
      where: {
        version: 1,
        latestRevisionNumber: 1,
        ...(documentIds?.length ? { documentId: { in: documentIds } } : {}),
        revisions: {
          some: { action: "MIGRATE_PHASE_2", revisionNumber: 1 },
        },
      },
      select: { id: true, documentId: true },
    });

    if (candidates.length === 0) return { rolledBack: 0, protected: 0 };

    const layoutIds = candidates.map((c) => c.id);
    await prisma.$transaction([
      prisma.informationPageLayout.updateMany({
        where: { id: { in: layoutIds } },
        data: { publishedRevisionId: null },
      }),
      prisma.informationPageRevision.deleteMany({
        where: { layoutId: { in: layoutIds } },
      }),
      prisma.informationPageLayout.deleteMany({
        where: { id: { in: layoutIds } },
      }),
    ]);

    return { rolledBack: candidates.length };
  },
};
