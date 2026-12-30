import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";

import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import { isValidPageBuilderData } from "@/components/page-builder/adapters/local-draft-adapter";
import { SAMPLE_TEMPLATE_IDS } from "@/components/page-builder/config/sample-templates";
import { COMPONENT_SCHEMA_VERSION, pageBuilderComponentSlots } from "@/components/page-builder/types/schema";
import { collectMediaAssetIds } from "@/components/page-builder/types/media";
import { assertPuckCmsReferences } from "@/services/information-puck-data.service";
import { puckReusableService } from "@/services/puck-reusable.service";
import {
  isSafeCssColor,
  isSafeHref,
  isSafeMediaUrl,
  isUnsafeRichText,
  toSafeVideoEmbedUrl,
} from "@/components/page-builder/types/style-tokens";
import type { PageBuilderData } from "@/components/page-builder/types/data";
import { convertInformationDocumentToPuck } from "@/lib/page-builder/information-migration";
import { loadLegacyDocument } from "@/services/information-puck-migration.service";
import { cmsPageToInformationCreate } from "@/services/cms-static-page-puck-migration.service";
import { createHomepagePuckData, HOMEPAGE_PUCK_DOCUMENT_ID } from "@/lib/page-builder/homepage-puck";

const SCHEMA_VERSION = COMPONENT_SCHEMA_VERSION;
const MAX_DATA_BYTES = 2 * 1024 * 1024;
const ALLOWED_TEMPLATE_IDS = new Set<string>(SAMPLE_TEMPLATE_IDS);

const LINK_KEYS = new Set([
  "href",
  "ctaHref",
  "primaryHref",
  "secondaryHref",
  "logoHref",
  "actionHref",
]);
const MEDIA_KEYS = new Set(["src", "imageUrl", "backgroundImage", "posterUrl"]);
const COLOR_KEYS = new Set([
  "color",
  "backgroundColor",
  "textColor",
  "foregroundColor",
  "primaryColor",
  "secondaryColor",
  "buttonTextColor",
  "accentColor",
  "accent",
  "background",
]);

function assertSafeValue(nodeType: string, key: string, value: unknown): void {
  if (typeof value === "string") {
    if (value !== "" && LINK_KEYS.has(key) && !isSafeHref(value)) {
      throw AppError.validation(`Unsafe ${key} in ${nodeType} component data`);
    }
    if (value !== "" && MEDIA_KEYS.has(key)) {
      if (/^data:/i.test(value.trim())) {
        throw AppError.validation(`Inline base64 images are not allowed for ${key} in ${nodeType}. Upload to the Media Library instead.`);
      }
      if (!isSafeMediaUrl(value)) {
        throw AppError.validation(`Unsafe ${key} in ${nodeType} component data`);
      }
    }
    if (value !== "" && key === "url" && nodeType === "Video") {
      if (toSafeVideoEmbedUrl(value).kind === "invalid") {
        throw AppError.validation("Video URL must be a valid HTTPS YouTube, Vimeo, or MP4/WebM link");
      }
    }
    if (value !== "" && COLOR_KEYS.has(key) && !(key === "background" && (value === "white" || value === "mist"))) {
      if (!isSafeCssColor(value)) {
        throw AppError.validation(`Invalid CSS color for ${key} in ${nodeType}`);
      }
    }
    if (nodeType === "Rich Text" && key === "content" && isUnsafeRichText(value)) {
      throw AppError.validation("Unsafe rich text content");
    }
    return;
  }

  if (Array.isArray(value)) {
    for (const entry of value) {
      if (entry && typeof entry === "object" && !Array.isArray(entry)) {
        for (const [nestedKey, nestedValue] of Object.entries(entry as Record<string, unknown>)) {
          assertSafeValue(nodeType, nestedKey, nestedValue);
        }
      }
    }
    return;
  }

  if (value && typeof value === "object") {
    for (const [nestedKey, nestedValue] of Object.entries(value as Record<string, unknown>)) {
      if (nestedKey === "href" || nestedKey === "src" || nestedKey === "url") {
        assertSafeValue(nodeType, nestedKey, nestedValue);
      }
    }
  }
}

let layoutTablesVerified = false;

async function ensurePageLayoutTablesReady() {
  if (layoutTablesVerified) return;
  try {
    const rows = await prisma.$queryRaw<Array<{
      layout: string | null;
      revision: string | null;
      missingLayoutColumns: string[];
      missingRevisionColumns: string[];
    }>>`
      WITH required(table_name, column_name) AS (
        VALUES
          ('InformationPageLayout', 'hasUnpublishedChanges'),
          ('InformationPageLayout', 'lastPublishedAt'),
          ('InformationPageLayout', 'lastPublishedById'),
          ('InformationPageLayout', 'unpublishedAt'),
          ('InformationPageLayout', 'scheduledPublishAt'),
          ('InformationPageLayout', 'scheduledRevisionId'),
          ('InformationPageLayout', 'scheduledById'),
          ('InformationPageLayout', 'scheduledStatus'),
          ('InformationPageLayout', 'scheduledError'),
          ('InformationPageLayout', 'scheduledAt'),
          ('InformationPageRevision', 'title'),
          ('InformationPageRevision', 'summary'),
          ('InformationPageRevision', 'settingsSnapshot'),
          ('InformationPageRevision', 'translationsSnapshot'),
          ('InformationPageRevision', 'statusSnapshot')
      )
      SELECT
        to_regclass('public."InformationPageLayout"')::text AS layout,
        to_regclass('public."InformationPageRevision"')::text AS revision,
        COALESCE(array_agg(required.column_name) FILTER (
          WHERE required.table_name = 'InformationPageLayout' AND columns.column_name IS NULL
        ), ARRAY[]::text[]) AS "missingLayoutColumns",
        COALESCE(array_agg(required.column_name) FILTER (
          WHERE required.table_name = 'InformationPageRevision' AND columns.column_name IS NULL
        ), ARRAY[]::text[]) AS "missingRevisionColumns"
      FROM required
      LEFT JOIN information_schema.columns AS columns
        ON columns.table_schema = 'public'
        AND columns.table_name = required.table_name
        AND columns.column_name = required.column_name
    `;
    const row = rows[0];
    if (!row?.layout || !row?.revision) {
      throw AppError.serviceUnavailable(
        "Visual Page Builder database tables are not applied to the connected database yet. Run 'npx prisma migrate deploy' against an authorized development database."
      );
    }
    if (row.missingLayoutColumns.length || row.missingRevisionColumns.length) {
      const missing = [
        ...row.missingLayoutColumns.map((column) => `InformationPageLayout.${column}`),
        ...row.missingRevisionColumns.map((column) => `InformationPageRevision.${column}`),
      ];
      throw AppError.serviceUnavailable(
        `Visual Page Builder database schema is out of date. Missing lifecycle columns: ${missing.join(", ")}. Apply the pending Puck lifecycle migration to an authorized database before using the editor. No database changes were attempted by this request.`
      );
    }
    layoutTablesVerified = true;
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2021") {
      throw AppError.serviceUnavailable(
        "Visual Page Builder database tables are not applied to the connected database yet."
      );
    }
    throw error;
  }
}

function assertValidData(value: unknown): asserts value is PageBuilderData {
  const serialized = JSON.stringify(value);
  if (!serialized || Buffer.byteLength(serialized, "utf8") > MAX_DATA_BYTES) {
    throw AppError.validation("Page data exceeds the 2 MB limit");
  }
  if (!isValidPageBuilderData(value)) {
    throw AppError.validation("Invalid Puck component data (check component types, slots, nesting depth, and unique IDs)");
  }
  const rootProps = value.root.props;
  if (
    !rootProps
    || typeof rootProps.title !== "string"
    || !rootProps.title.trim()
    || rootProps.title.length > 200
    || typeof rootProps.description !== "string"
    || rootProps.description.length > 2000
    || (rootProps.background !== "white" && rootProps.background !== "mist")
  ) {
    throw AppError.validation("Invalid page settings");
  }
  for (const [key, val] of Object.entries(rootProps)) {
    assertSafeValue("root", key, val);
  }

  const inspect = (nodes: PageBuilderData["content"]): void => {
    for (const node of nodes) {
      const slotNames = pageBuilderComponentSlots[node.type];
      if (!slotNames) {
        throw AppError.validation(`Unsupported component type: ${node.type}`);
      }
      const props = node.props as Record<string, unknown>;
      for (const [key, val] of Object.entries(props)) {
        if (slotNames.includes(key)) continue;
        assertSafeValue(node.type, key, val);
      }
      for (const slot of slotNames) {
        if (Array.isArray(props[slot])) inspect(props[slot] as PageBuilderData["content"]);
      }
    }
  };
  inspect(value.content);
}

async function assertMediaReferencesAllowed(
  tx: Prisma.TransactionClient,
  data: PageBuilderData,
  existingAllowedIds?: Set<string>,
): Promise<void> {
  const referencedIds = collectMediaAssetIds(data);
  if (referencedIds.size === 0) return;

  const assets = await tx.cmsMediaAsset.findMany({
    where: { id: { in: Array.from(referencedIds) } },
    select: { id: true, status: true },
  });
  const byId = new Map(assets.map((asset) => [asset.id, asset]));

  for (const assetId of referencedIds) {
    const asset = byId.get(assetId);
    if (!asset) {
      throw AppError.validation(`Referenced media asset "${assetId}" does not exist in the Media Library.`);
    }
    if (asset.status !== "READY" && !existingAllowedIds?.has(assetId)) {
      throw AppError.validation(`Referenced media asset "${assetId}" is ${asset.status.toLowerCase()} and cannot be newly attached.`);
    }
  }
}

function toJson(data: PageBuilderData): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(data)) as Prisma.InputJsonValue;
}

function toResult(layout: {
  id: string;
  documentId: string;
  schemaVersion: number;
  templateId: string;
  workingData: Prisma.JsonValue;
  version: number;
  latestRevisionNumber: number;
  updatedAt: Date;
  document?: {
    slug: string;
    status: string;
    approvalStatus: string;
    translations?: Array<{ locale: string; title: string }>;
    pageSettings?: {
      id: string;
      internalName: string | null;
      publicTitle: string | null;
      slug: string | null;
      description: string | null;
      pageType: string;
      parentDocumentId: string | null;
      categoryId: string | null;
      featuredMediaAssetId: string | null;
      statusDisplay: string | null;
      seoTitle: string | null;
      metaDescription: string | null;
      canonicalUrl: string | null;
      robotsIndex: boolean;
      robotsFollow: boolean;
      searchVisibility: boolean;
      breadcrumbTitle: string | null;
      structuredData: Prisma.JsonValue | null;
      ogTitle: string | null;
      ogDescription: string | null;
      ogImageAssetId: string | null;
      ogUrl: string | null;
      twitterCard: string;
      twitterSite: string | null;
      twitterCreator: string | null;
      headerVisible: boolean;
      footerVisible: boolean;
      breadcrumbVisible: boolean;
      contentWidth: string;
      fullWidthLayout: boolean;
      pageBackground: string | null;
      sectionSpacing: string;
      themeSettings: Prisma.JsonValue | null;
      defaultLocale: string;
      availableLocales: string[];
      localizedSlugs: Prisma.JsonValue | null;
      customCss: string | null;
      customHeadScripts: string | null;
      customBodyScripts: string | null;
      sitemapEnabled: boolean;
      sitemapPriority: number;
      sitemapChangeFreq: string;
      noindex: boolean;
      nofollow: boolean;
    } | null;
  };
}) {
  const data = layout.workingData as PageBuilderData;
  const fallbackTitle = layout.document?.translations?.[0]?.title ?? "Untitled page";
  const title = typeof data?.root?.props?.title === "string" && data.root.props.title.trim()
    ? data.root.props.title.trim()
    : fallbackTitle;

  return {
    id: layout.id,
    documentId: layout.documentId,
    slug: layout.document?.slug ?? null,
    title,
    status: layout.document?.status ?? "DRAFT",
    approvalStatus: layout.document?.approvalStatus ?? "PENDING",
    schemaVersion: layout.schemaVersion,
    templateId: layout.templateId,
    data,
    version: layout.version,
    latestRevisionNumber: layout.latestRevisionNumber,
    updatedAt: layout.updatedAt.toISOString(),
    pageSettings: layout.document?.pageSettings ?? null,
  };
}

export const informationPageLayoutService = {
  async list(input: { query?: string; limit?: number } = {}) {
    await ensurePageLayoutTablesReady();
    const query = input.query?.trim();
    const limit = Math.min(200, Math.max(1, input.limit ?? 100));

    const layouts = await prisma.informationPageLayout.findMany({
      where: query
        ? {
            OR: [
              { templateId: { contains: query, mode: "insensitive" } },
              { document: { slug: { contains: query, mode: "insensitive" } } },
              {
                document: {
                  translations: {
                    some: { title: { contains: query, mode: "insensitive" } },
                  },
                },
              },
            ],
          }
        : undefined,
      orderBy: { updatedAt: "desc" },
      take: limit,
      include: {
        document: {
          select: {
            slug: true,
            status: true,
            approvalStatus: true,
            publishedAt: true,
            translations: {
              where: { locale: "en" },
              select: { title: true },
            },
          },
        },
        createdBy: { select: { id: true, name: true, email: true } },
        updatedBy: { select: { id: true, name: true, email: true } },
        _count: { select: { revisions: true } },
      },
    });

    return layouts.map((layout) => {
      const data = layout.workingData as PageBuilderData | null;
      const rootTitle = typeof data?.root?.props?.title === "string" ? data.root.props.title.trim() : "";
      const title = rootTitle || layout.document.translations[0]?.title || layout.document.slug;
      const blockCount = Array.isArray(data?.content) ? data.content.length : 0;
      return {
        id: layout.id,
        documentId: layout.documentId,
        slug: layout.document.slug,
        title,
        templateId: layout.templateId,
        status: layout.document.status,
        approvalStatus: layout.document.approvalStatus,
        publishedAt: layout.document.publishedAt?.toISOString() ?? null,
        version: layout.version,
        latestRevisionNumber: layout.latestRevisionNumber,
        revisionCount: layout._count.revisions,
        blockCount,
        createdAt: layout.createdAt.toISOString(),
        updatedAt: layout.updatedAt.toISOString(),
        createdBy: layout.createdBy,
        updatedBy: layout.updatedBy,
      };
    });
  },

  async create(
    actorId: string,
    input: { title: string; templateId: string; data: unknown; checkpoint?: boolean },
    options?: { allowExistingAssetIds?: Set<string>; allowExistingCmsData?: unknown },
  ) {
    await ensurePageLayoutTablesReady();
    assertValidData(input.data);
    const validData = input.data;
    const title = validData.root.props!.title.trim();
    if (input.title.trim() !== title) throw AppError.validation("Page title does not match page settings");
    if (!ALLOWED_TEMPLATE_IDS.has(input.templateId)) throw AppError.validation("Unknown starter template");

    await assertPuckCmsReferences(validData, options?.allowExistingCmsData ?? null);

    return prisma.$transaction(async (tx) => {
      await assertMediaReferencesAllowed(tx, validData, options?.allowExistingAssetIds);
      const document = await tx.informationDocument.create({
        data: {
          kind: "LANDING",
          slug: `puck-draft-${randomUUID()}`,
          status: "DRAFT",
          translations: { create: { locale: "en", title } },
          pageLayout: {
            create: {
              schemaVersion: SCHEMA_VERSION,
              templateId: input.templateId,
              workingData: toJson(validData),
              latestRevisionNumber: input.checkpoint ? 1 : 0,
              createdById: actorId,
              updatedById: actorId,
            },
          },
        },
        include: {
          translations: { where: { locale: "en" }, select: { locale: true, title: true } },
          pageLayout: true,
        },
      });
      if (!document.pageLayout) throw AppError.validation("Draft creation failed");
      if (input.checkpoint) {
        await tx.informationPageRevision.create({
          data: {
            layoutId: document.pageLayout.id,
            revisionNumber: 1,
            schemaVersion: SCHEMA_VERSION,
            templateId: input.templateId,
            data: toJson(validData),
            action: "SAVE",
            createdById: actorId,
          },
        });
      }
      await puckReusableService.syncPageGlobalUsage(tx, {
        documentId: document.id,
        data: validData,
        scope: "DRAFT",
        pageTitle: validData.root.props?.title?.trim() || document.slug,
        pageStatus: document.status,
      });
      return toResult({
        ...document.pageLayout,
        document: {
          slug: document.slug,
          status: document.status,
          approvalStatus: document.approvalStatus,
          translations: document.translations,
        },
      });
    });
  },

  async get(documentId: string) {
    await ensurePageLayoutTablesReady();
    const layout = await prisma.informationPageLayout.findUnique({
      where: { documentId },
      include: {
        document: {
          select: {
            slug: true,
            status: true,
            approvalStatus: true,
            translations: { where: { locale: "en" }, select: { locale: true, title: true } },
            pageSettings: true,
          },
        },
      },
    });
    if (!layout) {
      if (documentId === HOMEPAGE_PUCK_DOCUMENT_ID) {
        const data = createHomepagePuckData();
        return {
          id: documentId, documentId, slug: "home", title: "Home", status: "DRAFT", approvalStatus: "PENDING",
          schemaVersion: SCHEMA_VERSION, templateId: "blank", data, version: 0, latestRevisionNumber: 0,
          updatedAt: new Date().toISOString(), pageSettings: null, isVirtualSource: true,
        };
      }
      const source = await loadLegacyDocument(documentId);
      if (!source) throw AppError.notFound("Information page not found");
      const converted = convertInformationDocumentToPuck(source);
      if (converted.unsupportedBlocks.length || !isValidPageBuilderData(converted.data)) {
        throw AppError.validation(
          `This page cannot be opened in Puck because its source contains unsupported content: ${converted.unsupportedBlocks.join(", ") || "invalid converted layout"}.`,
        );
      }
      const data = converted.data;
      return {
        id: documentId,
        documentId,
        slug: source.slug,
        title: data.root.props?.title || source.slug,
        status: source.status,
        approvalStatus: source.approvalStatus,
        schemaVersion: SCHEMA_VERSION,
        templateId: converted.templateId,
        data,
        version: 0,
        latestRevisionNumber: 0,
        updatedAt: new Date(source.updatedAt).toISOString(),
        pageSettings: null,
        isVirtualSource: true,
      };
    }
    return toResult(layout);
  },

  async duplicate(actorId: string, documentId: string) {
    await ensurePageLayoutTablesReady();
    const source = await prisma.informationPageLayout.findUnique({ where: { documentId } });
    if (!source) throw AppError.notFound("Puck draft not found");
    assertValidData(source.workingData);
    const data = structuredClone(source.workingData) as PageBuilderData;
    const title = `${String(data.root.props?.title || "Untitled page").slice(0, 190)} copy`;
    data.root.props = { ...data.root.props!, title };
    await assertPuckCmsReferences(data, source.workingData);
    return this.create(
      actorId,
      { title, templateId: source.templateId, data, checkpoint: true },
      { allowExistingAssetIds: collectMediaAssetIds(source.workingData), allowExistingCmsData: source.workingData },
    );
  },

  async save(
    actorId: string,
    documentId: string,
    input: { version: number; data: unknown; checkpoint: boolean; action?: "SAVE" | "RESTORE" }
  ) {
    await ensurePageLayoutTablesReady();
    assertValidData(input.data);
    const validData = input.data;
    if (!Number.isSafeInteger(input.version) || input.version < 0) throw AppError.validation("Invalid draft version");

    const referenceBaseline = await prisma.informationPageLayout.findUnique({ where: { documentId }, select: { workingData: true, version: true } });
    if (!referenceBaseline && input.version === 0) {
      if (documentId === HOMEPAGE_PUCK_DOCUMENT_ID) {
        await assertPuckCmsReferences(validData, null);
        try {
          return await prisma.$transaction(async (tx) => {
            const existing = await tx.informationDocument.findUnique({ where: { id: documentId }, select: { id: true } });
            if (existing || await tx.informationDocument.findUnique({ where: { slug: "home" }, select: { id: true } })) {
              throw AppError.conflict("A canonical homepage Puck record already exists. Reload the editor before saving.");
            }
            await assertMediaReferencesAllowed(tx, validData);
            const document = await tx.informationDocument.create({
              data: {
                id: documentId, kind: "LANDING", slug: "home", status: "DRAFT", approvalStatus: "PENDING",
                translations: { create: { locale: "en", title: validData.root.props!.title.trim() } },
              },
            });
            const layout = await tx.informationPageLayout.create({
              data: {
                documentId: document.id, schemaVersion: SCHEMA_VERSION, templateId: "blank", workingData: toJson(validData),
                version: 1, latestRevisionNumber: input.checkpoint ? 1 : 0, hasUnpublishedChanges: true,
                createdById: actorId, updatedById: actorId,
              },
              include: { document: { select: { slug: true, status: true, approvalStatus: true, translations: { where: { locale: "en" }, select: { locale: true, title: true } }, pageSettings: true } } },
            });
            if (input.checkpoint) await tx.informationPageRevision.create({ data: {
              layoutId: layout.id, revisionNumber: 1, schemaVersion: SCHEMA_VERSION, templateId: "blank", data: toJson(validData),
              action: "MIGRATE_AND_SAVE", title: validData.root.props!.title.trim(), summary: "Initial Puck homepage composition", statusSnapshot: "DRAFT", createdById: actorId,
            } });
            await puckReusableService.syncPageGlobalUsage(tx, { documentId: document.id, data: validData, scope: "DRAFT", pageTitle: "Home", pageStatus: document.status });
            return toResult(layout);
          });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw AppError.conflict("A canonical homepage Puck record already exists. Reload the editor before saving.");
          throw error;
        }
      }
      const source = await loadLegacyDocument(documentId);
      if (!source) throw AppError.notFound("Information page not found");
      const converted = convertInformationDocumentToPuck(source);
      if (converted.unsupportedBlocks.length || !isValidPageBuilderData(converted.data)) {
        throw AppError.validation("The original page content cannot be safely converted to Puck. The source page was left unchanged.");
      }
      await assertPuckCmsReferences(validData, converted.data);
      try {
        return await prisma.$transaction(async (tx) => {
          const existing = await tx.informationPageLayout.findUnique({ where: { documentId } });
          if (existing) throw AppError.conflict("Another editor created this Puck draft. Reload the page before saving.");
          if ("legacyCmsSourceRows" in source && Array.isArray(source.legacyCmsSourceRows)) {
            const sourceRows = source.legacyCmsSourceRows;
            if (!await tx.informationDocument.findUnique({ where: { id: documentId }, select: { id: true } })) {
              await tx.informationDocument.create({
                data: cmsPageToInformationCreate(source.slug, sourceRows, actorId, documentId),
              });
            }
          }
          await assertMediaReferencesAllowed(tx, validData, collectMediaAssetIds(converted.data));
          const layout = await tx.informationPageLayout.create({
            data: {
              documentId,
              schemaVersion: SCHEMA_VERSION,
              templateId: converted.templateId,
              workingData: toJson(validData),
              version: 1,
              latestRevisionNumber: input.checkpoint ? 1 : 0,
              hasUnpublishedChanges: true,
              createdById: actorId,
              updatedById: actorId,
            },
            include: {
              document: {
                select: {
                  slug: true,
                  status: true,
                  approvalStatus: true,
                  translations: { where: { locale: "en" }, select: { locale: true, title: true } },
                  pageSettings: true,
                },
              },
            },
          });
          await tx.informationDocumentTranslation.updateMany({
            where: { documentId, locale: "en" },
            data: { title: validData.root.props!.title.trim() },
          });
          if (input.checkpoint) {
            await tx.informationPageRevision.create({
              data: {
                layoutId: layout.id,
                revisionNumber: 1,
                schemaVersion: SCHEMA_VERSION,
                templateId: converted.templateId,
                data: toJson(validData),
                action: "MIGRATE_AND_SAVE",
                title: validData.root.props!.title.trim(),
                summary: "First Puck save from preserved Information source content",
                statusSnapshot: source.status,
                createdById: actorId,
              },
            });
          }
          await puckReusableService.syncPageGlobalUsage(tx, {
            documentId,
            data: validData,
            scope: "DRAFT",
            pageTitle: validData.root.props?.title?.trim() || source.slug,
            pageStatus: source.status,
          });
          return toResult(layout);
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw AppError.conflict("Another editor created this Puck draft. Reload the page before saving.");
        }
        throw error;
      }
    }
    if (!referenceBaseline) throw AppError.notFound("Puck draft not found");
    if (input.version === 0) throw AppError.conflict("This Puck draft already exists. Reload before saving.");
    if (referenceBaseline.version !== input.version) throw AppError.conflict("This draft changed in another session. Reload before saving.");
    await assertPuckCmsReferences(validData, referenceBaseline.workingData);

    return prisma.$transaction(async (tx) => {
      const current = await tx.informationPageLayout.findUnique({ where: { documentId } });
      if (!current) throw AppError.notFound("Puck draft not found");
      if (current.version !== input.version) throw AppError.conflict("This draft changed in another session. Reload before saving.");
      const existingAllowedIds = collectMediaAssetIds(current.workingData);
      await assertMediaReferencesAllowed(tx, validData, existingAllowedIds);

      const result = await tx.informationPageLayout.updateMany({
        where: { id: current.id, version: input.version },
        data: {
          workingData: toJson(validData),
          hasUnpublishedChanges: true,
          version: { increment: 1 },
          updatedById: actorId,
          ...(input.checkpoint ? { latestRevisionNumber: { increment: 1 } } : {}),
        },
      });
      if (result.count !== 1) throw AppError.conflict("This draft changed in another session. Reload before saving.");
      const updated = await tx.informationPageLayout.findUniqueOrThrow({
        where: { id: current.id },
        include: {
          document: {
            select: {
              slug: true,
              status: true,
              approvalStatus: true,
              translations: { where: { locale: "en" }, select: { locale: true, title: true } },
            },
          },
        },
      });
      await tx.informationDocumentTranslation.updateMany({
        where: { documentId, locale: "en" },
        data: { title: validData.root.props!.title.trim() },
      });
      if (input.checkpoint) {
        const [previous, docMeta] = await Promise.all([
          tx.informationPageRevision.findUnique({
            where: { layoutId_revisionNumber: { layoutId: current.id, revisionNumber: current.latestRevisionNumber } },
            select: { id: true },
          }),
          tx.informationDocument.findUnique({
            where: { id: documentId },
            select: { status: true, pageSettings: true, translations: true },
          }),
        ]);
        const revTitle = validData.root.props?.title?.trim() || updated.document.slug;
        await tx.informationPageRevision.create({
          data: {
            layoutId: current.id,
            revisionNumber: updated.latestRevisionNumber,
            schemaVersion: SCHEMA_VERSION,
            templateId: current.templateId,
            data: toJson(validData),
            action: input.action ?? "SAVE",
            title: revTitle,
            summary: input.action === "RESTORE" ? "Restored working draft from revision" : "Manual save checkpoint",
            settingsSnapshot: docMeta?.pageSettings ? (JSON.parse(JSON.stringify(docMeta.pageSettings)) as Prisma.InputJsonValue) : Prisma.JsonNull,
            translationsSnapshot: docMeta?.translations ? (JSON.parse(JSON.stringify(docMeta.translations)) as Prisma.InputJsonValue) : Prisma.JsonNull,
            statusSnapshot: docMeta?.status ?? "DRAFT",
            previousRevisionId: previous?.id,
            createdById: actorId,
          },
        });
      }
      await puckReusableService.syncPageGlobalUsage(tx, {
        documentId,
        data: validData,
        scope: "DRAFT",
        pageTitle: validData.root.props?.title?.trim() || updated.document.slug,
        pageStatus: updated.document.status,
      });
      return toResult(updated);
    });
  },

  async revisions(documentId: string) {
    await ensurePageLayoutTablesReady();
    const layout = await prisma.informationPageLayout.findUnique({ where: { documentId }, select: { id: true } });
    if (!layout) throw AppError.notFound("Puck draft not found");
    return prisma.informationPageRevision.findMany({
      where: { layoutId: layout.id },
      orderBy: { revisionNumber: "desc" },
      select: { id: true, revisionNumber: true, schemaVersion: true, action: true, createdAt: true, createdById: true },
      take: 100,
    });
  },

  async restore(actorId: string, documentId: string, revisionId: string, version: number) {
    await ensurePageLayoutTablesReady();
    const layout = await prisma.informationPageLayout.findUnique({ where: { documentId } });
    if (!layout) throw AppError.notFound("Puck draft not found");
    const revision = await prisma.informationPageRevision.findFirst({ where: { id: revisionId, layoutId: layout.id } });
    if (!revision) throw AppError.notFound("Revision not found");
    assertValidData(revision.data);
    return this.save(actorId, documentId, { version, data: revision.data, checkpoint: true, action: "RESTORE" });
  },
};
