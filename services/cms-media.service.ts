import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@/generated/prisma/client";
import { AppError } from "@/lib/api/errors";
import type { AuthUser } from "@/lib/auth/types";
import {
  savePublicMedia,
  deletePublicMedia,
  readPublicMediaFile,
  parseManagedMediaUrl,
  resolvePublicMediaUrl,
  type PublicMediaKind,
} from "@/lib/storage/media";
import { sanitizePublicSvg, validatePublicImageUpload } from "@/lib/media/public-image-validation";
import { computeBufferSha256, extractImageDimensions } from "@/lib/media/image-dimensions";
import { generateImageVariants } from "@/lib/media/image-variants";
import { auditService } from "@/services/audit.service";
import { CmsContentStatus, CmsScheduledStatus } from "@/generated/prisma/enums";

export interface UploadMediaParams {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  size: number;
  title?: string;
  altText?: string;
  caption?: string;
  /** CMS uploads may use a dedicated public namespace for global assets. */
  kind?: Extract<PublicMediaKind, "cms-media" | "branding" | "homepage">;
}

export interface ListMediaOptions {
  page?: number;
  limit?: number;
  search?: string;
  mimeType?: string;
  status?: string;
}

export interface MediaUsageItem {
  contentId: string;
  contentTitle: string;
  contentType: string;
  versionId: string;
  versionNumber: number;
  isLivePublished: boolean;
  isCurrentDraft: boolean;
  isHistorical: boolean;
  isScheduled: boolean;
  locale: string;
}

export interface MediaUsageSummary {
  assetId: string;
  originalFilename: string;
  url: string;
  totalReferences: number;
  livePublishedCount: number;
  currentDraftCount: number;
  historicalCount: number;
  scheduledCount: number;
  canPermanentlyDelete: boolean;
  canArchive: boolean;
  references: MediaUsageItem[];
}

export interface BulkDeleteResult {
  total: number;
  deleted: string[];
  blocked: {
    id: string;
    originalFilename: string;
    reason: string;
    liveCount: number;
    draftCount: number;
  }[];
  failed: {
    id: string;
    error: string;
  }[];
}

function publicMediaKindForUrl(url: string): PublicMediaKind {
  const parsed = parseManagedMediaUrl(url);
  return parsed?.visibility === "public" ? (parsed.kind as PublicMediaKind) : "cms-media";
}

export interface CompactMediaUsageSummary {
  totalReferences: number;
  activeCount: number;
  livePublishedCount: number;
  currentDraftCount: number;
  historicalCount: number;
  scheduledCount: number;
  canPermanentlyDelete: boolean;
}

async function persistGeneratedVariants(params: {
  mediaAssetId: string;
  baseStorageName: string;
  kind: PublicMediaKind;
  mimeType: string;
  buffer: Buffer;
}) {
  const generated = await generateImageVariants(params.mimeType, params.buffer);
  const savedRows: Array<{
    mediaAssetId: string;
    variantName: string;
    key: string;
    url: string;
    mimeType: string;
    width: number;
    height: number;
    size: number;
  }> = [];

  const stem = params.baseStorageName.replace(/\.[^/.]+$/, "");
  for (const variant of generated.variants) {
    try {
      const fileName = `${stem}_${variant.variantName}${variant.extension}`;
      const saved = await savePublicMedia({
        kind: params.kind,
        fileName,
        body: variant.buffer,
        contentType: variant.mimeType,
      });
      const parsed = parseManagedMediaUrl(saved.url);
      savedRows.push({
        mediaAssetId: params.mediaAssetId,
        variantName: variant.variantName,
        key: parsed?.fileName || fileName,
        url: saved.url,
        mimeType: variant.mimeType,
        width: variant.width,
        height: variant.height,
        size: variant.size,
      });
    } catch (err) {
      console.warn(`[CMS MEDIA] Variant "${variant.variantName}" skipped:`, err);
    }
  }

  if (savedRows.length > 0) {
    await prisma.cmsMediaVariant.createMany({
      data: savedRows,
      skipDuplicates: true,
    });
  }

  return {
    originalWidth: generated.originalWidth,
    originalHeight: generated.originalHeight,
    createdVariants: savedRows,
  };
}

async function deleteStoredVariantFiles(assetUrl: string, mediaAssetId: string) {
  const variants = await prisma.cmsMediaVariant.findMany({
    where: { mediaAssetId },
    select: { key: true, url: true },
  });
  for (const variant of variants) {
    // Skip legacy placeholder rows that pointed at the original file.
    if (!variant.url || variant.url === assetUrl) continue;
    try {
      const parsed = parseManagedMediaUrl(variant.url);
      await deletePublicMedia({
        kind: publicMediaKindForUrl(variant.url),
        fileName: parsed?.fileName || variant.key,
      });
    } catch (err) {
      console.warn(`[CMS MEDIA] Variant cleanup warning for ${variant.key}:`, err);
    }
  }
}

async function computeBatchedUsageCounts(
  assets: Array<{ id: string; url: string; key: string }>,
): Promise<Map<string, CompactMediaUsageSummary>> {
  const map = new Map<string, Set<string>>();
  const detail = new Map<
    string,
    { live: Set<string>; draft: Set<string>; historical: Set<string>; scheduled: Set<string> }
  >();
  const ensure = (id: string) => {
    let all = map.get(id);
    if (!all) {
      all = new Set();
      map.set(id, all);
    }
    let d = detail.get(id);
    if (!d) {
      d = { live: new Set(), draft: new Set(), historical: new Set(), scheduled: new Set() };
      detail.set(id, d);
    }
    return { all, d };
  };

  if (assets.length === 0) return new Map();
  const assetIds = assets.map((a) => a.id);
  const record = (assetId: string, refKey: string, flags: { live?: boolean; draft?: boolean; scheduled?: boolean }) => {
    const { all, d } = ensure(assetId);
    all.add(refKey);
    if (flags.live) d.live.add(refKey);
    else if (flags.draft) d.draft.add(refKey);
    else d.historical.add(refKey);
    if (flags.scheduled) d.scheduled.add(refKey);
  };

  // 1. Batched explicit CmsMediaReference records for the current page
  const cmsRefs = await prisma.cmsMediaReference.findMany({
    where: { mediaAssetId: { in: assetIds } },
    select: {
      mediaAssetId: true,
      version: {
        select: {
          id: true,
          content: {
            select: {
              id: true,
              status: true,
              publishedVersionId: true,
              draftVersionId: true,
              scheduledActions: {
                where: { status: CmsScheduledStatus.PENDING },
                select: { versionId: true },
              },
            },
          },
        },
      },
    },
  });
  for (const ref of cmsRefs) {
    const v = ref.version;
    const c = v.content;
    record(ref.mediaAssetId, `cms_${c.id}_${v.id}`, {
      live: c.publishedVersionId === v.id && c.status === CmsContentStatus.PUBLISHED,
      draft: c.draftVersionId === v.id,
      scheduled: c.scheduledActions.some((a) => a.versionId === v.id),
    });
  }

  // 2. Single read of global branding settings
  const brandingSettings = await prisma.appSettings.findUnique({
    where: { key: "GLOBAL_WEBSITE_SETTINGS" },
    select: { value: true },
  });
  if (brandingSettings?.value) {
    for (const asset of assets) {
      if (
        brandingSettings.value.includes(asset.id)
        || brandingSettings.value.includes(asset.url)
        || (asset.key && brandingSettings.value.includes(asset.key))
      ) {
        record(asset.id, `app-settings_${asset.id}`, { live: true });
      }
    }
  }

  // 3. Single batched query for InformationDocument hero references
  const infoDocs = await prisma.informationDocument.findMany({
    where: { heroMediaAssetId: { in: assetIds } },
    select: { id: true, status: true, heroMediaAssetId: true },
  }).catch(() => []);
  for (const doc of infoDocs) {
    if (!doc.heroMediaAssetId) continue;
    record(doc.heroMediaAssetId, `info-doc_${doc.id}`, {
      live: doc.status === "PUBLISHED",
      draft: doc.status !== "PUBLISHED",
    });
  }

  // 4 & 5. Single batched scan for Puck layouts & revisions (table-existence guarded)
  const puckTableCheck = await prisma.$queryRaw<
    Array<{ layout: string | null; revision: string | null }>
  >`
    SELECT
      to_regclass('public."InformationPageLayout"')::text AS layout,
      to_regclass('public."InformationPageRevision"')::text AS revision
  `.catch(() => [{ layout: null, revision: null }]);

  if (puckTableCheck[0]?.layout) {
    const layouts = await prisma.informationPageLayout.findMany({
      select: {
        id: true,
        workingData: true,
        document: { select: { status: true } },
      },
    }).catch(() => []);
    for (const layout of layouts) {
      const serialized = JSON.stringify(layout.workingData || {});
      const isLive = layout.document.status === "PUBLISHED";
      for (const asset of assets) {
        if (
          serialized.includes(asset.id)
          || serialized.includes(asset.url)
          || (asset.key && serialized.includes(asset.key))
        ) {
          record(asset.id, `puck-layout_${layout.id}`, { live: isLive, draft: !isLive });
        }
      }
    }
  }

  if (puckTableCheck[0]?.revision) {
    const revisions = await prisma.informationPageRevision.findMany({
      select: { id: true, data: true },
    }).catch(() => []);
    for (const rev of revisions) {
      const serialized = JSON.stringify(rev.data || {});
      for (const asset of assets) {
        if (
          serialized.includes(asset.id)
          || serialized.includes(asset.url)
          || (asset.key && serialized.includes(asset.key))
        ) {
          record(asset.id, `puck-rev_${rev.id}`, {});
        }
      }
    }
  }

  const out = new Map<string, CompactMediaUsageSummary>();
  for (const asset of assets) {
    const all = map.get(asset.id);
    const d = detail.get(asset.id);
    const livePublishedCount = d?.live.size ?? 0;
    const currentDraftCount = d?.draft.size ?? 0;
    const historicalCount = d?.historical.size ?? 0;
    const scheduledCount = d?.scheduled.size ?? 0;
    const totalReferences = all?.size ?? 0;
    out.set(asset.id, {
      totalReferences,
      activeCount: livePublishedCount + currentDraftCount + scheduledCount,
      livePublishedCount,
      currentDraftCount,
      historicalCount,
      scheduledCount,
      canPermanentlyDelete: totalReferences === 0,
    });
  }
  return out;
}

class CmsMediaService {
  /**
   * Upload an image to the CMS media library with signature validation and metadata extraction
   */
  async uploadMedia(actor: AuthUser, params: UploadMediaParams) {
    let uploadBuffer = params.buffer;
    if (params.mimeType === "image/svg+xml") {
      const sanitized = sanitizePublicSvg(params.buffer);
      if (!sanitized.buffer) throw AppError.badRequest(sanitized.message || "Unable to sanitize SVG.");
      uploadBuffer = sanitized.buffer;
    }
    const validation = validatePublicImageUpload({
      fileName: params.fileName,
      mimeType: params.mimeType,
      size: params.size,
      buffer: uploadBuffer,
    });

    if (validation) {
      throw AppError.badRequest(validation.message);
    }

    const extensionByMime: Record<string, string> = {
      "image/jpeg": ".jpg",
      "image/png": ".png",
      "image/webp": ".webp",
      "image/avif": ".avif",
      "image/svg+xml": ".svg",
    };
    const ext = extensionByMime[params.mimeType] || ".jpg";
    const storageFileName = `cms_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;

    // Persist to storage backend (S3, media server, or local disk)
    const saved = await savePublicMedia({
      kind: params.kind || "cms-media",
      fileName: storageFileName,
      body: uploadBuffer,
      contentType: params.mimeType,
    });

    // Extract exact storage key from saved.url (e.g. 2026/10/cms_...jpg)
    const parsed = parseManagedMediaUrl(saved.url);
    const resolvedKey = parsed?.fileName || storageFileName;
    const dimensions = extractImageDimensions(params.mimeType, uploadBuffer);
    const sha256 = computeBufferSha256(uploadBuffer);

    const existingDuplicate = await prisma.cmsMediaAsset.findFirst({
      where: {
        status: "READY",
        metadata: { path: ["sha256"], equals: sha256 },
      },
      select: { id: true, originalFilename: true, url: true },
    }).catch(() => null);

    // Create CmsMediaAsset in database
    let mediaAsset;
    try {
      mediaAsset = await prisma.cmsMediaAsset.create({
        data: {
          key: resolvedKey,
          url: saved.url,
          originalFilename: params.fileName,
          mimeType: params.mimeType,
          size: uploadBuffer.length,
          width: dimensions.width,
          height: dimensions.height,
          title: params.title || params.fileName,
          altText: params.altText || "",
          uploaderId: actor.id,
          status: "READY",
          metadata: {
            sha256,
            ...(params.caption ? { caption: params.caption } : {}),
            ...(existingDuplicate ? { duplicateOfId: existingDuplicate.id } : {}),
          } as Prisma.InputJsonValue,
        },
        include: {
          uploader: { select: { id: true, name: true, email: true } },
        },
      });
    } catch (error) {
      await deletePublicMedia({
        kind: params.kind || "cms-media",
        fileName: resolvedKey,
      }).catch(() => undefined);
      throw error;
    }

    // Generate genuine resized WebP variants via Sharp (skips SVGs, never upscales).
    const variantResult = await persistGeneratedVariants({
      mediaAssetId: mediaAsset.id,
      baseStorageName: storageFileName,
      kind: params.kind || "cms-media",
      mimeType: params.mimeType,
      buffer: uploadBuffer,
    });

    // Audit Log
    await auditService.record({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "CMS_MEDIA_UPLOAD",
      resourceType: "CMS_MEDIA",
      resourceId: mediaAsset.id,
      description: `Uploaded media "${params.fileName}" (${params.mimeType}, ${params.size} bytes, ${variantResult.createdVariants.length} WebP variants)`,
      metadata: { key: resolvedKey, url: saved.url, variantCount: variantResult.createdVariants.length },
    });

    return {
      ...mediaAsset,
      url: resolvePublicMediaUrl(mediaAsset.url) ?? mediaAsset.url,
      variants: variantResult.createdVariants.map((v) => ({
        ...v,
        url: resolvePublicMediaUrl(v.url) ?? v.url,
      })),
      duplicateOf: existingDuplicate
        ? {
            id: existingDuplicate.id,
            originalFilename: existingDuplicate.originalFilename,
            url: resolvePublicMediaUrl(existingDuplicate.url) ?? existingDuplicate.url,
          }
        : null,
    };
  }

  /**
   * List media library items with pagination, search, filters, and usage count
   */
  async listMedia(options: ListMediaOptions = {}) {
    const {
      page = 1,
      limit = 24,
      search,
      mimeType,
      status = "READY",
    } = options;
    const skip = (page - 1) * limit;

    const where: Prisma.CmsMediaAssetWhereInput = {};
    if (status && status !== "ALL") where.status = status;
    if (mimeType && mimeType !== "all") {
      if (mimeType.includes("/")) {
        where.mimeType = mimeType;
      } else if (mimeType === "image") {
        where.mimeType = { startsWith: "image/", mode: "insensitive" };
      } else if (mimeType === "video") {
        where.mimeType = { startsWith: "video/", mode: "insensitive" };
      } else if (mimeType === "document") {
        where.mimeType = { startsWith: "application/", mode: "insensitive" };
      } else {
        where.mimeType = { contains: mimeType, mode: "insensitive" };
      }
    }
    if (search) {
      where.OR = [
        { title: { contains: search, mode: "insensitive" } },
        { originalFilename: { contains: search, mode: "insensitive" } },
        { altText: { contains: search, mode: "insensitive" } },
        { key: { contains: search, mode: "insensitive" } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.cmsMediaAsset.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          uploader: { select: { id: true, name: true, email: true } },
          variants: true,
          _count: { select: { references: true } },
        },
      }),
      prisma.cmsMediaAsset.count({ where }),
    ]);

    const usageCounts = await computeBatchedUsageCounts(
      items.map((item) => ({ id: item.id, url: item.url, key: item.key })),
    );

    return {
      items: items.map((item) => {
        const usage = usageCounts.get(item.id) ?? {
          totalReferences: item._count.references,
          activeCount: item._count.references,
          livePublishedCount: 0,
          currentDraftCount: 0,
          historicalCount: 0,
          scheduledCount: 0,
          canPermanentlyDelete: item._count.references === 0,
        };
        const resolvedOriginal = resolvePublicMediaUrl(item.url) ?? item.url;
        // Filter out legacy fake placeholder variant records pointing to the original file.
        const realVariants = item.variants
          .filter((variant) => variant.url !== item.url && variant.mimeType === "image/webp")
          .map((variant) => ({
            ...variant,
            url: resolvePublicMediaUrl(variant.url) ?? variant.url,
          }));
        return {
          ...item,
          url: resolvedOriginal,
          variants: realVariants,
          usage,
          _count: { references: usage.totalReferences },
        };
      }),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Comprehensive usage detection for a media asset across all CMS content, drafts, publications, and schedules
   */
  async getMediaUsage(id: string): Promise<MediaUsageSummary> {
    const asset = await prisma.cmsMediaAsset.findUnique({
      where: { id },
      include: {
        references: {
          include: {
            version: {
              include: {
                content: {
                  include: {
                    scheduledActions: {
                      where: { status: CmsScheduledStatus.PENDING },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!asset) {
      throw AppError.notFound("Media asset not found");
    }

    const referencesMap = new Map<string, MediaUsageItem>();

    // 1. Process explicit CmsMediaReference records
    for (const ref of asset.references) {
      const v = ref.version;
      const c = v.content;
      const isLivePublished =
        c.publishedVersionId === v.id &&
        c.status === CmsContentStatus.PUBLISHED;
      const isCurrentDraft = c.draftVersionId === v.id;
      const isHistorical = !isLivePublished && !isCurrentDraft;
      const isScheduled =
        c.scheduledActions?.some(
          (a: { versionId: string | null }) => a.versionId === v.id,
        ) ?? false;

      referencesMap.set(`${c.id}_${v.id}`, {
        contentId: c.id,
        contentTitle: c.title,
        contentType: c.type,
        versionId: v.id,
        versionNumber: v.versionNumber,
        locale: c.locale,
        isLivePublished,
        isCurrentDraft,
        isHistorical,
        isScheduled,
      });
    }

    // 2. Deep scan JSON payloads across all non-archived CMS content versions
    const allContents = await prisma.cmsContent.findMany({
      where: {
        status: { not: CmsContentStatus.ARCHIVED },
      },
      include: {
        versions: {
          select: {
            id: true,
            versionNumber: true,
            payload: true,
          },
        },
        scheduledActions: {
          where: { status: CmsScheduledStatus.PENDING },
          select: { versionId: true },
        },
      },
    });

    const urlNeedle = asset.url;
    const keyNeedle = asset.key;

    for (const content of allContents) {
      for (const version of content.versions) {
        const payloadStr = JSON.stringify(version.payload || {});
        if (
          payloadStr.includes(urlNeedle) ||
          (keyNeedle && payloadStr.includes(keyNeedle))
        ) {
          const isLivePublished =
            content.publishedVersionId === version.id &&
            content.status === CmsContentStatus.PUBLISHED;
          const isCurrentDraft = content.draftVersionId === version.id;
          const isHistorical = !isLivePublished && !isCurrentDraft;
          const isScheduled =
            content.scheduledActions?.some(
              (a: { versionId: string | null }) => a.versionId === version.id,
            ) ?? false;

          referencesMap.set(`${content.id}_${version.id}`, {
            contentId: content.id,
            contentTitle: content.title,
            contentType: content.type,
            versionId: version.id,
            versionNumber: version.versionNumber,
            locale: content.locale,
            isLivePublished,
            isCurrentDraft,
            isHistorical,
            isScheduled,
          });
        }
      }
    }

    // Branding assets are referenced in AppSettings rather than CmsContent.
    // Treat the current global configuration as a live reference so selected
    // logos and heroes cannot be deleted from remote storage.
    const brandingSettings = await prisma.appSettings.findUnique({
      where: { key: "GLOBAL_WEBSITE_SETTINGS" },
      select: { value: true },
    });
    if (
      brandingSettings?.value &&
      (brandingSettings.value.includes(asset.id) ||
        brandingSettings.value.includes(urlNeedle) ||
        (keyNeedle && brandingSettings.value.includes(keyNeedle)))
    ) {
      referencesMap.set(`app-settings_${asset.id}`, {
        contentId: "GLOBAL_WEBSITE_SETTINGS",
        contentTitle: "Global website settings",
        contentType: "APP_SETTINGS",
        versionId: "current",
        versionNumber: 1,
        locale: "global",
        isLivePublished: true,
        isCurrentDraft: false,
        isHistorical: false,
        isScheduled: false,
      });
    }

    // Check InformationDocument hero references (active live/draft protection)
    const infoDocs = await prisma.informationDocument.findMany({
      where: { heroMediaAssetId: asset.id },
      select: {
        id: true,
        slug: true,
        kind: true,
        status: true,
        translations: {
          take: 1,
          select: { title: true, locale: true },
        },
      },
    }).catch(() => []);
    for (const doc of infoDocs) {
      const isLive = doc.status === "PUBLISHED";
      referencesMap.set(`info-doc_${doc.id}`, {
        contentId: doc.id,
        contentTitle: doc.translations[0]?.title || doc.slug,
        contentType: `INFORMATION_${doc.kind}`,
        versionId: doc.id,
        versionNumber: 1,
        locale: doc.translations[0]?.locale || "en",
        isLivePublished: isLive,
        isCurrentDraft: !isLive,
        isHistorical: false,
        isScheduled: false,
      });
    }

    // Check Puck InformationPageLayout workingData & InformationPageRevision data
    // (safely skipped if Puck tables are not applied on the connected database).
    const puckTableCheck = await prisma.$queryRaw<
      Array<{ layout: string | null; revision: string | null }>
    >`
      SELECT
        to_regclass('public."InformationPageLayout"')::text AS layout,
        to_regclass('public."InformationPageRevision"')::text AS revision
    `.catch(() => [{ layout: null, revision: null }]);

    if (puckTableCheck[0]?.layout) {
      const puckLayouts = await prisma.informationPageLayout.findMany({
        select: {
          id: true,
          documentId: true,
          version: true,
          workingData: true,
          document: {
            select: {
              slug: true,
              status: true,
              translations: { take: 1, select: { title: true, locale: true } },
            },
          },
        },
      }).catch(() => []);

      for (const layout of puckLayouts) {
        const serialized = JSON.stringify(layout.workingData || {});
        if (
          serialized.includes(asset.id)
          || serialized.includes(urlNeedle)
          || (keyNeedle && serialized.includes(keyNeedle))
        ) {
          const isLive = layout.document.status === "PUBLISHED";
          referencesMap.set(`puck-layout_${layout.id}`, {
            contentId: layout.documentId,
            contentTitle: `${layout.document.translations[0]?.title || layout.document.slug} (Visual Page Builder)`,
            contentType: "PUCK_DRAFT",
            versionId: layout.id,
            versionNumber: layout.version,
            locale: layout.document.translations[0]?.locale || "en",
            isLivePublished: isLive,
            isCurrentDraft: !isLive,
            isHistorical: false,
            isScheduled: false,
          });
        }
      }
    }

    if (puckTableCheck[0]?.revision) {
      const puckRevisions = await prisma.informationPageRevision.findMany({
        select: {
          id: true,
          revisionNumber: true,
          data: true,
          layout: {
            select: {
              documentId: true,
              document: {
                select: {
                  slug: true,
                  translations: { take: 1, select: { title: true, locale: true } },
                },
              },
            },
          },
        },
      }).catch(() => []);

      for (const rev of puckRevisions) {
        const serialized = JSON.stringify(rev.data || {});
        if (
          serialized.includes(asset.id)
          || serialized.includes(urlNeedle)
          || (keyNeedle && serialized.includes(keyNeedle))
        ) {
          referencesMap.set(`puck-rev_${rev.id}`, {
            contentId: rev.layout.documentId,
            contentTitle: `${rev.layout.document.translations[0]?.title || rev.layout.document.slug} (Rev #${rev.revisionNumber})`,
            contentType: "PUCK_REVISION",
            versionId: rev.id,
            versionNumber: rev.revisionNumber,
            locale: rev.layout.document.translations[0]?.locale || "en",
            isLivePublished: false,
            isCurrentDraft: false,
            isHistorical: true,
            isScheduled: false,
          });
        }
      }
    }

    const references = Array.from(referencesMap.values());
    const livePublishedCount = references.filter(
      (r) => r.isLivePublished,
    ).length;
    const currentDraftCount = references.filter((r) => r.isCurrentDraft).length;
    const historicalCount = references.filter((r) => r.isHistorical).length;
    const scheduledCount = references.filter((r) => r.isScheduled).length;
    const totalReferences = references.length;

    return {
      assetId: asset.id,
      originalFilename: asset.originalFilename,
      url: resolvePublicMediaUrl(asset.url) ?? asset.url,
      totalReferences,
      livePublishedCount,
      currentDraftCount,
      historicalCount,
      scheduledCount,
      canPermanentlyDelete: totalReferences === 0,
      canArchive:
        totalReferences > 0 &&
        livePublishedCount === 0 &&
        currentDraftCount === 0 &&
        scheduledCount === 0,
      references,
    };
  }

  /**
   * Get media asset by ID with usage details
   */
  async getMediaById(id: string) {
    const asset = await prisma.cmsMediaAsset.findUnique({
      where: { id },
      include: {
        uploader: { select: { id: true, name: true, email: true } },
        variants: true,
      },
    });

    if (!asset) {
      throw AppError.notFound("Media asset not found");
    }

    const usage = await this.getMediaUsage(id);

    return {
      ...asset,
      url: resolvePublicMediaUrl(asset.url) ?? asset.url,
      variants: asset.variants.map((variant) => ({ ...variant, url: resolvePublicMediaUrl(variant.url) ?? variant.url })),
      usage,
    };
  }

  /**
   * Update media asset metadata (title, alt text, multilingual alt texts)
   */
  async updateMediaMetadata(
    actor: AuthUser,
    id: string,
    data: {
      title?: string;
      altText?: string;
      caption?: string;
      altTexts?: Record<string, string>;
      status?: "READY" | "ARCHIVED";
    },
  ) {
    const asset = await prisma.cmsMediaAsset.findUnique({ where: { id } });
    if (!asset) {
      throw AppError.notFound("Media asset not found");
    }

    const currentMeta = (asset.metadata as Record<string, unknown>) || {};
    const updatedMeta: Record<string, unknown> = {
      ...currentMeta,
      ...(data.altTexts ? { altTexts: data.altTexts } : {}),
      ...(data.caption !== undefined ? { caption: data.caption } : {}),
    };

    const updated = await prisma.cmsMediaAsset.update({
      where: { id },
      data: {
        title: data.title ?? asset.title,
        altText: data.altText ?? asset.altText,
        ...(data.status === "READY" || data.status === "ARCHIVED" ? { status: data.status } : {}),
        metadata: updatedMeta as Prisma.InputJsonValue,
      },
    });

    await auditService.record({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "CMS_MEDIA_UPDATE",
      resourceType: "CMS_MEDIA",
      resourceId: id,
      description: `Updated metadata for media asset "${asset.originalFilename}"`,
      metadata: { title: data.title, altText: data.altText, caption: data.caption, status: data.status },
    });

    return {
      ...updated,
      url: resolvePublicMediaUrl(updated.url) ?? updated.url,
    };
  }

  /**
   * Replace underlying image for an existing media asset (retains asset ID and references)
   */
  async replaceMedia(actor: AuthUser, id: string, params: UploadMediaParams) {
    const asset = await prisma.cmsMediaAsset.findUnique({ where: { id } });
    if (!asset) {
      throw AppError.notFound("Media asset not found");
    }

    let uploadBuffer = params.buffer;
    if (params.mimeType === "image/svg+xml") {
      const sanitized = sanitizePublicSvg(params.buffer);
      if (!sanitized.buffer) throw AppError.badRequest(sanitized.message || "Unable to sanitize SVG.");
      uploadBuffer = sanitized.buffer;
    }

    const validation = validatePublicImageUpload({
      fileName: params.fileName,
      mimeType: params.mimeType,
      size: params.size,
      buffer: uploadBuffer,
    });

    if (validation) {
      throw AppError.badRequest(validation.message);
    }

    const extensionByMime: Record<string, string> = {
      "image/jpeg": ".jpg",
      "image/png": ".png",
      "image/webp": ".webp",
      "image/avif": ".avif",
      "image/svg+xml": ".svg",
    };
    const ext = extensionByMime[params.mimeType] || ".jpg";
    const newStorageFileName = `cms_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;

    // Upload new image
    const saved = await savePublicMedia({
      kind: "cms-media",
      fileName: newStorageFileName,
      body: uploadBuffer,
      contentType: params.mimeType,
    });

    const parsedNew = parseManagedMediaUrl(saved.url);
    const newResolvedKey = parsedNew?.fileName || newStorageFileName;
    const dimensions = extractImageDimensions(params.mimeType, uploadBuffer);
    const sha256 = computeBufferSha256(uploadBuffer);
    const prevMeta = (asset.metadata as Record<string, unknown>) || {};

    // Point the database at the new object before removing the old object.
    // If persistence fails, compensate by removing the newly stored object so
    // an existing asset never becomes a dangling database reference.
    let updated;
    try {
      updated = await prisma.cmsMediaAsset.update({
        where: { id },
        data: {
          key: newResolvedKey,
          url: saved.url,
          originalFilename: params.fileName,
          mimeType: params.mimeType,
          size: uploadBuffer.length,
          width: dimensions.width,
          height: dimensions.height,
          metadata: { ...prevMeta, sha256 } as Prisma.InputJsonValue,
          updatedAt: new Date(),
        },
      });
    } catch (error) {
      await deletePublicMedia({
        kind: "cms-media",
        fileName: newResolvedKey,
      }).catch(() => undefined);
      throw error;
    }

    try {
      const parsedOld = parseManagedMediaUrl(asset.url);
      await deletePublicMedia({
        kind: publicMediaKindForUrl(asset.url),
        fileName: parsedOld?.fileName || asset.key,
      });
    } catch (err) {
      console.warn(
        `[CMS MEDIA] Warning cleaning up replaced file for ${asset.id}:`,
        err,
      );
    }

    // Clean up old real variant files before writing new variants
    await deleteStoredVariantFiles(asset.url, id);
    await prisma.cmsMediaVariant.deleteMany({ where: { mediaAssetId: id } });
    await persistGeneratedVariants({
      mediaAssetId: id,
      baseStorageName: newStorageFileName,
      kind: "cms-media",
      mimeType: params.mimeType,
      buffer: uploadBuffer,
    });

    await auditService.record({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "CMS_MEDIA_REPLACE",
      resourceType: "CMS_MEDIA",
      resourceId: id,
      description: `Replaced media asset file for "${asset.originalFilename}" with "${params.fileName}"`,
      metadata: { oldUrl: asset.url, newUrl: saved.url },
    });

    return updated;
  }

  /**
   * Safe single delete: checks active references across draft, published, and historical content
   */
  async deleteMedia(
    actor: AuthUser,
    id: string,
    options?: { forceArchive?: boolean },
  ) {
    const usage = await this.getMediaUsage(id);
    const asset = await prisma.cmsMediaAsset.findUnique({ where: { id } });

    if (!asset) {
      throw AppError.notFound("Media asset not found");
    }

    // 1. Guard against active live or draft usage
    if (
      usage.livePublishedCount > 0 ||
      usage.currentDraftCount > 0 ||
      usage.scheduledCount > 0
    ) {
      const activeTitles = usage.references
        .filter((r) => r.isLivePublished || r.isCurrentDraft || r.isScheduled)
        .map(
          (r) =>
            `"${r.contentTitle}" (${r.isLivePublished ? "LIVE PUBLISHED" : r.isCurrentDraft ? "CURRENT DRAFT" : "SCHEDULED"})`,
        )
        .slice(0, 3)
        .join(", ");

      throw AppError.conflict(
        `This image is currently used by ${usage.livePublishedCount + usage.currentDraftCount + usage.scheduledCount} active CMS item(s), including ${activeTitles}. Replace or remove those references before deleting it.`,
      );
    }

    // 2. Guard against historical references to protect rollback and version history
    if (usage.historicalCount > 0) {
      if (!options?.forceArchive) {
        throw AppError.conflict(
          `This image is referenced by ${usage.historicalCount} historical CMS revision(s). It cannot be permanently deleted without breaking rollback and historical previews. You may archive it instead.`,
        );
      }

      // Archive asset: hides it from active picker while keeping physical storage intact
      await prisma.cmsMediaAsset.update({
        where: { id },
        data: { status: "ARCHIVED" },
      });

      await auditService.record({
        actorId: actor.id,
        actorEmail: actor.email,
        action: "CMS_MEDIA_ARCHIVE",
        resourceType: "CMS_MEDIA",
        resourceId: id,
        description: `Archived media asset "${asset.originalFilename}" to preserve historical revision previews`,
      });

      return {
        success: true,
        archived: true,
        message: `Archived "${asset.originalFilename}" to preserve historical revision snapshots.`,
      };
    }

    // 3. Unused asset: perform safe physical and database deletion
    try {
      const parsed = parseManagedMediaUrl(asset.url);
      const targetFileName = parsed?.fileName || asset.key;
      await deletePublicMedia({
        kind: publicMediaKindForUrl(asset.url),
        fileName: targetFileName,
      });
    } catch (storageErr) {
      console.warn(
        `[CMS MEDIA] Physical storage cleanup warning for ${asset.id}:`,
        storageErr,
      );
    }

    // Clean up real variant files and DB record
    await deleteStoredVariantFiles(asset.url, id);
    await prisma.cmsMediaVariant.deleteMany({ where: { mediaAssetId: id } });
    await prisma.cmsMediaAsset.delete({ where: { id } });

    await auditService.record({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "CMS_MEDIA_DELETE",
      resourceType: "CMS_MEDIA",
      resourceId: id,
      description: `Permanently deleted unused media asset "${asset.originalFilename}" (${asset.key})`,
    });

    return {
      success: true,
      deleted: true,
      message: `Permanently deleted "${asset.originalFilename}".`,
    };
  }

  /**
   * Bulk delete media assets with per-file usage validation and partial failure isolation
   */
  async bulkDeleteMedia(
    actor: AuthUser,
    ids: string[],
    options?: { forceArchive?: boolean },
  ): Promise<BulkDeleteResult> {
    const deleted: string[] = [];
    const blocked: BulkDeleteResult["blocked"] = [];
    const failed: BulkDeleteResult["failed"] = [];

    for (const id of ids) {
      try {
        const usage = await this.getMediaUsage(id);
        const asset = await prisma.cmsMediaAsset.findUnique({ where: { id } });

        if (!asset) {
          failed.push({ id, error: "Asset not found" });
          continue;
        }

        // Active references block deletion
        if (
          usage.livePublishedCount > 0 ||
          usage.currentDraftCount > 0 ||
          usage.scheduledCount > 0
        ) {
          blocked.push({
            id,
            originalFilename: asset.originalFilename,
            reason: `In use by ${usage.livePublishedCount} published and ${usage.currentDraftCount} draft item(s)`,
            liveCount: usage.livePublishedCount,
            draftCount: usage.currentDraftCount,
          });
          continue;
        }

        // Historical references protect physical file
        if (usage.historicalCount > 0) {
          if (options?.forceArchive) {
            await prisma.cmsMediaAsset.update({
              where: { id },
              data: { status: "ARCHIVED" },
            });
            deleted.push(id);
          } else {
            blocked.push({
              id,
              originalFilename: asset.originalFilename,
              reason: `Referenced by ${usage.historicalCount} historical revision(s)`,
              liveCount: 0,
              draftCount: 0,
            });
          }
          continue;
        }

        // Safe delete
        try {
          const parsed = parseManagedMediaUrl(asset.url);
          const targetFileName = parsed?.fileName || asset.key;
          await deletePublicMedia({
            kind: publicMediaKindForUrl(asset.url),
            fileName: targetFileName,
          });
        } catch (storageErr) {
          console.warn(
            `[CMS MEDIA] Storage delete error for ${id}:`,
            storageErr,
          );
        }

        await deleteStoredVariantFiles(asset.url, id);
        await prisma.cmsMediaVariant.deleteMany({
          where: { mediaAssetId: id },
        });
        await prisma.cmsMediaAsset.delete({ where: { id } });
        deleted.push(id);
      } catch (err: unknown) {
        failed.push({ id, error: err instanceof Error ? err.message : "Failed to process asset" });
      }
    }

    await auditService.record({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "CMS_MEDIA_BULK_DELETE",
      resourceType: "CMS_MEDIA",
      resourceId: "bulk",
      description: `Bulk delete executed: ${deleted.length} deleted, ${blocked.length} blocked by usage, ${failed.length} failed.`,
      metadata: {
        deletedCount: deleted.length,
        blockedCount: blocked.length,
        failedCount: failed.length,
      },
    });

    return {
      total: ids.length,
      deleted,
      blocked,
      failed,
    };
  }

  /**
   * Regenerates real resized WebP variants for an existing asset and removes legacy placeholder rows.
   */
  async regenerateVariantsForAsset(id: string) {
    const asset = await prisma.cmsMediaAsset.findUnique({ where: { id } });
    if (!asset) throw AppError.notFound("Media asset not found");
    const parsed = parseManagedMediaUrl(asset.url);
    if (!parsed || parsed.visibility !== "public") {
      return { id, skipped: true, reason: "Not a managed public asset", variants: [] };
    }
    const file = await readPublicMediaFile(parsed.kind as PublicMediaKind, parsed.fileName);
    if (!file) {
      return { id, skipped: true, reason: "Original file not found", variants: [] };
    }
    await deleteStoredVariantFiles(asset.url, id);
    await prisma.cmsMediaVariant.deleteMany({ where: { mediaAssetId: id } });
    const baseName = parsed.fileName.split("/").pop() || asset.key;
    const result = await persistGeneratedVariants({
      mediaAssetId: id,
      baseStorageName: baseName,
      kind: parsed.kind as PublicMediaKind,
      mimeType: asset.mimeType,
      buffer: file.body,
    });
    if (result.originalWidth && result.originalHeight && (!asset.width || !asset.height)) {
      await prisma.cmsMediaAsset.update({
        where: { id },
        data: { width: result.originalWidth, height: result.originalHeight },
      });
    }
    return {
      id,
      skipped: false,
      originalSize: file.body.length,
      variants: result.createdVariants.map((v) => ({
        name: v.variantName,
        width: v.width,
        height: v.height,
        size: v.size,
        url: resolvePublicMediaUrl(v.url) ?? v.url,
      })),
    };
  }

  /**
   * Scan payload for image URLs and sync CmsMediaReference records for version
   */
  async syncVersionMediaReferences(
    versionId: string,
    payload: Record<string, unknown>,
  ) {
    const payloadStr = JSON.stringify(payload);
    const assets = await prisma.cmsMediaAsset.findMany({
      select: { id: true, url: true, key: true },
    });

    for (const asset of assets) {
      if (
        payloadStr.includes(asset.url) ||
        (asset.key && payloadStr.includes(asset.key))
      ) {
        await prisma.cmsMediaReference.upsert({
          where: {
            mediaAssetId_versionId_fieldPath: {
              mediaAssetId: asset.id,
              versionId,
              fieldPath: "payload",
            },
          },
          create: {
            mediaAssetId: asset.id,
            versionId,
            fieldPath: "payload",
          },
          update: {},
        });
      }
    }
  }
}

export const cmsMediaService = new CmsMediaService();
