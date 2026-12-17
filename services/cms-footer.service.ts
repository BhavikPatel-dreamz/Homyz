import { randomUUID } from "crypto";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import type { AuthUser } from "@/lib/auth/types";
import type { Prisma } from "@/generated/prisma/client";
import { CmsContentStatus, CmsContentTypeEnum, InformationApprovalStatus, InformationDocumentKind, InformationPublicationStatus } from "@/generated/prisma/enums";
import {
  DEFAULT_FOOTER_CONFIG,
  FooterConfigPayloadSchema,
  HOMYZ_INTERNAL_ROUTES,
  applyFooterLocale,
  type FooterConfigPayload,
  type InternalRouteOption,
} from "@/lib/cms/footer-config";
import { invalidateFooterCache } from "@/lib/cms/cache";
import { CACHE_KEYS } from "@/lib/redis/keys";
import { getCounter, getOrSetCache } from "@/lib/redis/cache";
import { auditService } from "@/services/audit.service";

export const MAIN_FOOTER_SLUG = "footer-main";

const FOOTER_CACHE_TTL_SECONDS = 3600;
const lastValidFooterByLocale = new Map<string, FooterConfigPayload>();

function clonePayload<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

function normalizeLocale(locale?: string | null): string {
  return (locale || "en").trim().toLowerCase() || "en";
}

function scoreFooterContentRow(row: {
  slug: string | null;
  status: CmsContentStatus;
  publishedVersionId: string | null;
  updatedAt: Date;
}): number {
  let score = 0;
  if (row.slug === MAIN_FOOTER_SLUG) score += 100;
  if (row.status === CmsContentStatus.PUBLISHED) score += 50;
  if (row.publishedVersionId) score += 20;
  return score;
}

function pickCanonicalFooterRow<
  T extends {
    slug: string | null;
    status: CmsContentStatus;
    publishedVersionId: string | null;
    updatedAt: Date;
  },
>(rows: T[]): T | null {
  if (!rows.length) return null;
  return [...rows].sort((a, b) => {
    const scoreDiff = scoreFooterContentRow(b) - scoreFooterContentRow(a);
    if (scoreDiff !== 0) return scoreDiff;
    return b.updatedAt.getTime() - a.updatedAt.getTime();
  })[0];
}

export interface FooterVersionEntry {
  id: string;
  versionNumber: number;
  createdAt: Date;
  changeSummary: string | null;
  isPublished: boolean;
  isDraft: boolean;
  createdBy: {
    name: string | null;
    email: string | null;
  } | null;
  payload: FooterConfigPayload;
}

export interface FooterAdminState {
  contentId: string | null;
  status: CmsContentStatus;
  versionNumber: number;
  draftVersionId: string | null;
  publishedVersionId: string | null;
  publishedVersionNumber: number | null;
  hasUnpublishedChanges: boolean;
  updatedAt: Date | null;
  publishedAt: Date | null;
  updatedBy: {
    name: string | null;
    email: string | null;
  } | null;
  payload: FooterConfigPayload;
  publishedPayload: FooterConfigPayload;
  versions: FooterVersionEntry[];
  linkTargets: {
    internalRoutes: InternalRouteOption[];
    cmsPages: Array<{ slug: string; title: string; href: string; source?: "cms" | "information" }>;
  };
}

export class CmsFooterService {
  /** Return baseline default footer configuration matching current production design. */
  getDefaultFooter(): FooterConfigPayload {
    return clonePayload(DEFAULT_FOOTER_CONFIG);
  }

  /**
   * Idempotently ensure a canonical footer-main row exists for the locale without
   * ever overwriting existing administrator configurations or creating duplicates.
   */
  async ensureDefaultFooterSeeded(locale = "en", actorId?: string | null) {
    const normalizedLocale = normalizeLocale(locale);
    const existingRows = await prisma.cmsContent.findMany({
      where: {
        type: CmsContentTypeEnum.FOOTER_CONFIG,
        locale: normalizedLocale,
      },
      include: {
        versions: { orderBy: { versionNumber: "desc" } },
        publication: true,
      },
    });

    const canonical = pickCanonicalFooterRow(existingRows);
    if (canonical) {
      if (
        canonical.status === CmsContentStatus.PUBLISHED &&
        canonical.publishedVersionId &&
        !canonical.publication
      ) {
        const publication = await prisma.cmsPublication.upsert({
          where: { contentId: canonical.id },
          create: {
            contentId: canonical.id,
            versionId: canonical.publishedVersionId,
            publishedById: canonical.updatedById ?? null,
            publishedAt: canonical.updatedAt,
          },
          update: {
            versionId: canonical.publishedVersionId,
          },
        });
        return { ...canonical, publication };
      }
      return canonical;
    }

    const defaultPayload = this.getDefaultFooter();
    const contentId = randomUUID();
    const versionId = randomUUID();
    const title = `Global Footer (${normalizedLocale.toUpperCase()})`;

    await prisma.$transaction([
      prisma.cmsContent.create({
        data: {
          id: contentId,
          type: CmsContentTypeEnum.FOOTER_CONFIG,
          title,
          slug: MAIN_FOOTER_SLUG,
          locale: normalizedLocale,
          status: CmsContentStatus.PUBLISHED,
          createdById: actorId ?? null,
          updatedById: actorId ?? null,
        },
      }),
      prisma.cmsContentVersion.create({
        data: {
          id: versionId,
          contentId,
          versionNumber: 1,
          title,
          slug: MAIN_FOOTER_SLUG,
          locale: normalizedLocale,
          payload: defaultPayload as unknown as Prisma.InputJsonValue,
          changeSummary: "Initial default footer configuration",
          createdById: actorId ?? null,
        },
      }),
      prisma.cmsPublication.create({
        data: {
          contentId,
          versionId,
          publishedById: actorId ?? null,
          publishedAt: new Date(),
        },
      }),
      prisma.cmsContent.update({
        where: { id: contentId },
        data: {
          draftVersionId: versionId,
          publishedVersionId: versionId,
        },
      }),
    ]);

    const seeded = await prisma.cmsContent.findUniqueOrThrow({
      where: { id: contentId },
      include: { versions: true, publication: true },
    });
    return seeded;
  }

  /**
   * Resolve the published footer payload from cache (L1/Redis) or PostgreSQL.
   * Respects intentionally disabled visibility/sections; on transient failures returns
   * the last valid published configuration or original defaults.
   */
  async getPublishedFooter(locale = "en"): Promise<FooterConfigPayload> {
    const normalizedLocale = normalizeLocale(locale);

    try {
      const ver = await getCounter(CACHE_KEYS.FOOTER_CONFIG_VER());
      const cacheKey = CACHE_KEYS.FOOTER_PUBLIC_BUNDLE(ver, normalizedLocale);

      const resolved = await getOrSetCache<FooterConfigPayload>(
        cacheKey,
        () => this.fetchPublishedFooterFromDb(normalizedLocale),
        { ttl: FOOTER_CACHE_TTL_SECONDS }
      );

      lastValidFooterByLocale.set(normalizedLocale, clonePayload(resolved));
      return clonePayload(resolved);
    } catch (err) {
      console.warn("[CmsFooterService] Error resolving published footer:", err);
      const lastKnown =
        lastValidFooterByLocale.get(normalizedLocale) || lastValidFooterByLocale.get("en");
      if (lastKnown) {
        return clonePayload(lastKnown);
      }
      return this.getDefaultFooter();
    }
  }

  private async fetchPublishedFooterFromDb(normalizedLocale: string): Promise<FooterConfigPayload> {
    const resolveForLocale = async (targetLocale: string) => {
      const rows = await prisma.cmsContent.findMany({
        where: {
          type: CmsContentTypeEnum.FOOTER_CONFIG,
          status: CmsContentStatus.PUBLISHED,
          locale: targetLocale,
        },
        select: {
          id: true,
          slug: true,
          status: true,
          publishedVersionId: true,
          updatedAt: true,
          publication: { select: { version: { select: { payload: true } } } },
        },
      });

      const canonical = pickCanonicalFooterRow(rows);
      if (!canonical) return null;

      if (canonical.publication?.version?.payload) {
        return canonical.publication.version.payload;
      }

      if (canonical.publishedVersionId) {
        const ver = await prisma.cmsContentVersion.findUnique({
          where: { id: canonical.publishedVersionId },
          select: { payload: true },
        });
        return ver?.payload ?? null;
      }

      const latest = await prisma.cmsContentVersion.findFirst({
        where: { contentId: canonical.id },
        orderBy: { versionNumber: "desc" },
        select: { payload: true },
      });
      return latest?.payload ?? null;
    };

    let rawPayload = await resolveForLocale(normalizedLocale);
    if (!rawPayload && normalizedLocale !== "en") {
      rawPayload = await resolveForLocale("en");
    }

    if (rawPayload) {
      const parsed = FooterConfigPayloadSchema.safeParse(rawPayload);
      if (parsed.success) {
        return applyFooterLocale(parsed.data, normalizedLocale);
      }
      console.warn("[CmsFooterService] Stored published footer failed validation; falling back safely");
    }

    return this.getDefaultFooter();
  }

  /** Fetch searchable internal routes and only approved, published CMS/information pages for the Admin link picker. */
  async getLinkTargets(): Promise<FooterAdminState["linkTargets"]> {
    let cmsPages: Array<{ slug: string; title: string; href: string; source?: "cms" | "information" }> = [];
    try {
      const pages = await prisma.cmsContent.findMany({
        where: {
          type: CmsContentTypeEnum.STATIC_PAGE,
          status: CmsContentStatus.PUBLISHED,
        },
        select: { slug: true, title: true },
        orderBy: { title: "asc" },
      });
      cmsPages = pages
        .filter((p): p is { slug: string; title: string } => Boolean(p.slug))
        .map((p) => ({
          slug: p.slug,
          title: p.title,
          href: `/${p.slug}`,
          source: "cms" as const,
        }));
    } catch (err) {
      console.warn("[CmsFooterService] Could not load published CMS pages:", err);
    }

    try {
      const documents = await prisma.informationDocument.findMany({
        where: {
          status: InformationPublicationStatus.PUBLISHED,
          approvalStatus: InformationApprovalStatus.APPROVED,
          publishedAt: { lte: new Date() },
        },
        orderBy: { displayOrder: "asc" },
        include: {
          translations: true,
          categories: { orderBy: { displayOrder: "asc" }, include: { category: { select: { slug: true } } } },
        },
      });
      const landingRoutes: Record<string, string> = {
        help: "/help",
        "hosting-resources": "/hosting-resources",
        "become-a-host": "/hosting",
        "cancellation-and-refunds": "/cancellation-policy",
        "payments-and-fees": "/payments-and-fees",
        "trust-and-safety": "/safety",
        "contact-support": "/contact-support",
        about: "/about",
        "how-it-works": "/how-it-works",
        stayelite: "/stayelite",
        referrals: "/referrals",
      };
      const informationPages = documents.flatMap((document) => {
        const title = document.translations.find((translation) => translation.locale.toLowerCase() === "en")?.title ?? document.slug;
        const category = document.categories[0]?.category.slug;
        const href = document.kind === InformationDocumentKind.LANDING
          ? landingRoutes[document.slug]
          : document.kind === InformationDocumentKind.POLICY
            ? `/policies/${document.slug}`
            : category
              ? document.audience === "HOST"
                ? `/hosting-resources/${category}/${document.slug}`
                : `/help/${category}/${document.slug}`
              : null;
        return href ? [{ slug: document.slug, title, href, source: "information" as const }] : [];
      });
      const informationSlugs = new Set(informationPages.map((page) => page.slug));
      cmsPages = [...cmsPages.filter((page) => !informationSlugs.has(page.slug)), ...informationPages];
    } catch (err) {
      // Information tables are additive. Older environments retain the CMS-only picker.
      console.warn("[CmsFooterService] Could not load published information pages:", err);
    }

    return {
      internalRoutes: HOMYZ_INTERNAL_ROUTES,
      cmsPages,
    };
  }

  /** Fetch draft, published snapshot, version history, and link targets for the admin editor. */
  async getDraftFooter(locale = "en"): Promise<FooterAdminState> {
    const normalizedLocale = normalizeLocale(locale);
    const [rows, linkTargets] = await Promise.all([
      prisma.cmsContent.findMany({
        where: {
          type: CmsContentTypeEnum.FOOTER_CONFIG,
          locale: normalizedLocale,
        },
        include: {
          updatedBy: { select: { name: true, email: true } },
          versions: {
            orderBy: { versionNumber: "desc" },
            take: 25,
            include: {
              createdBy: { select: { name: true, email: true } },
            },
          },
          publication: {
            include: { version: true },
          },
        },
      }),
      this.getLinkTargets(),
    ]);

    const content = pickCanonicalFooterRow(rows);

    if (!content || content.versions.length === 0) {
      const def = this.getDefaultFooter();
      return {
        contentId: null,
        status: CmsContentStatus.DRAFT,
        versionNumber: 0,
        draftVersionId: null,
        publishedVersionId: null,
        publishedVersionNumber: null,
        hasUnpublishedChanges: false,
        updatedAt: null,
        publishedAt: null,
        updatedBy: null,
        payload: def,
        publishedPayload: clonePayload(def),
        versions: [],
        linkTargets,
      };
    }

    const draftVersion =
      content.versions.find((v) => v.id === content.draftVersionId) || content.versions[0];

    const publishedVersion =
      content.publication?.version ||
      content.versions.find((v) => v.id === content.publishedVersionId) ||
      null;

    const parsedDraft = FooterConfigPayloadSchema.safeParse(draftVersion.payload);
    const payload = parsedDraft.success ? parsedDraft.data : this.getDefaultFooter();

    const parsedPublished = publishedVersion
      ? FooterConfigPayloadSchema.safeParse(publishedVersion.payload)
      : null;
    const publishedPayload =
      parsedPublished && parsedPublished.success
        ? parsedPublished.data
        : this.getDefaultFooter();

    const versions: FooterVersionEntry[] = content.versions.map((v) => {
      const vp = FooterConfigPayloadSchema.safeParse(v.payload);
      return {
        id: v.id,
        versionNumber: v.versionNumber,
        createdAt: v.createdAt,
        changeSummary: v.changeSummary,
        isPublished: v.id === content.publishedVersionId,
        isDraft: v.id === content.draftVersionId,
        createdBy: v.createdBy
          ? { name: v.createdBy.name, email: v.createdBy.email }
          : null,
        payload: vp.success ? vp.data : this.getDefaultFooter(),
      };
    });

    const hasUnpublishedChanges =
      !content.publishedVersionId || content.draftVersionId !== content.publishedVersionId;

    return {
      contentId: content.id,
      status: content.status,
      versionNumber: draftVersion.versionNumber,
      draftVersionId: content.draftVersionId ?? draftVersion.id,
      publishedVersionId: content.publishedVersionId ?? publishedVersion?.id ?? null,
      publishedVersionNumber: publishedVersion?.versionNumber ?? null,
      hasUnpublishedChanges,
      updatedAt: content.updatedAt,
      publishedAt: content.publication?.publishedAt ?? null,
      updatedBy: content.updatedBy
        ? { name: content.updatedBy.name, email: content.updatedBy.email }
        : null,
      payload,
      publishedPayload,
      versions,
      linkTargets,
    };
  }

  /** Lightweight canonical content lookup (scalar metadata + latest versionNumber only). */
  private async findCanonicalContentMeta(locale: string) {
    const rows = await prisma.cmsContent.findMany({
      where: {
        type: CmsContentTypeEnum.FOOTER_CONFIG,
        locale,
      },
      select: {
        id: true,
        title: true,
        slug: true,
        status: true,
        draftVersionId: true,
        publishedVersionId: true,
        updatedAt: true,
        versions: {
          orderBy: { versionNumber: "desc" },
          take: 1,
          select: { id: true, versionNumber: true },
        },
      },
    });
    return pickCanonicalFooterRow(rows);
  }

  private async resolveValidActorId(actor: AuthUser): Promise<string | null> {
    if (!actor?.id) return null;
    const u = await prisma.user.findUnique({ where: { id: actor.id }, select: { id: true } });
    return u?.id ?? null;
  }

  /**
   * Save a draft revision using an atomic batch transaction (zero interactive timeout risk).
   */
  async saveDraft(
    actor: AuthUser,
    payload: unknown,
    changeSummary = "Updated footer configuration draft",
    locale = "en",
    expectedDraftVersionId?: string | null
  ) {
    const normalizedLocale = normalizeLocale(locale);
    const validated = FooterConfigPayloadSchema.parse(payload);

    const [validActorId, existingMeta] = await Promise.all([
      this.resolveValidActorId(actor),
      this.findCanonicalContentMeta(normalizedLocale),
    ]);

    if (
      existingMeta &&
      expectedDraftVersionId &&
      existingMeta.draftVersionId &&
      existingMeta.draftVersionId !== expectedDraftVersionId
    ) {
      throw AppError.conflict(
        "Another administrator updated the footer draft while you were editing. Reload the latest version before saving to avoid overwriting their work."
      );
    }

    const newVersionId = randomUUID();
    let targetContentId: string;
    let nextVersionNumber: number;
    let createdVersion;

    if (!existingMeta) {
      targetContentId = randomUUID();
      nextVersionNumber = 1;
      const title = `Global Footer (${normalizedLocale.toUpperCase()})`;

      const [, ver] = await prisma.$transaction([
        prisma.cmsContent.create({
          data: {
            id: targetContentId,
            type: CmsContentTypeEnum.FOOTER_CONFIG,
            title,
            slug: MAIN_FOOTER_SLUG,
            locale: normalizedLocale,
            status: CmsContentStatus.DRAFT,
            createdById: validActorId,
            updatedById: validActorId,
          },
        }),
        prisma.cmsContentVersion.create({
          data: {
            id: newVersionId,
            contentId: targetContentId,
            versionNumber: 1,
            title,
            slug: MAIN_FOOTER_SLUG,
            locale: normalizedLocale,
            payload: validated as unknown as Prisma.InputJsonValue,
            changeSummary,
            createdById: validActorId,
          },
        }),
        prisma.cmsContent.update({
          where: { id: targetContentId },
          data: { draftVersionId: newVersionId },
        }),
      ]);
      createdVersion = ver;
    } else {
      targetContentId = existingMeta.id;
      nextVersionNumber = (existingMeta.versions[0]?.versionNumber ?? 0) + 1;

      const [ver, updateRes] = await prisma.$transaction([
        prisma.cmsContentVersion.create({
          data: {
            id: newVersionId,
            contentId: targetContentId,
            versionNumber: nextVersionNumber,
            title: existingMeta.title,
            slug: existingMeta.slug,
            locale: normalizedLocale,
            payload: validated as unknown as Prisma.InputJsonValue,
            changeSummary,
            createdById: validActorId,
          },
        }),
        prisma.cmsContent.updateMany({
          where: {
            id: targetContentId,
            ...(expectedDraftVersionId && existingMeta.draftVersionId
              ? { draftVersionId: expectedDraftVersionId }
              : {}),
          },
          data: {
            draftVersionId: newVersionId,
            updatedById: validActorId,
            status:
              existingMeta.status === CmsContentStatus.PUBLISHED
                ? CmsContentStatus.PUBLISHED
                : CmsContentStatus.DRAFT,
          },
        }),
      ]);

      if (updateRes.count === 0) {
        await prisma.cmsContentVersion.delete({ where: { id: newVersionId } }).catch(() => {});
        throw AppError.conflict(
          "Another administrator updated the footer draft while you were saving. Reload the latest version."
        );
      }
      createdVersion = ver;
    }

    await this.safeAudit(actor, validActorId, {
      action: "CMS_FOOTER_DRAFT_SAVE",
      resourceId: targetContentId,
      description: `Saved footer draft revision #${createdVersion.versionNumber}`,
      metadata: {
        locale: normalizedLocale,
        versionNumber: createdVersion.versionNumber,
        versionId: createdVersion.id,
      },
    });

    return {
      contentId: targetContentId,
      version: createdVersion,
    };
  }

  /**
   * Save a new revision AND publish it atomically in one pipelined batch transaction.
   */
  async saveAndPublishFooter(
    actor: AuthUser,
    payload: unknown,
    changeSummary = "Updated & published footer configuration",
    locale = "en",
    expectedDraftVersionId?: string | null,
    expectedPublishedVersionId?: string | null
  ) {
    const normalizedLocale = normalizeLocale(locale);
    const validated = FooterConfigPayloadSchema.parse(payload);

    const [validActorId, existingMeta] = await Promise.all([
      this.resolveValidActorId(actor),
      this.findCanonicalContentMeta(normalizedLocale),
    ]);

    if (
      existingMeta &&
      expectedDraftVersionId &&
      existingMeta.draftVersionId &&
      existingMeta.draftVersionId !== expectedDraftVersionId
    ) {
      throw AppError.conflict(
        "Another administrator updated the footer draft while you were editing. Reload before publishing."
      );
    }

    if (
      existingMeta &&
      expectedPublishedVersionId &&
      existingMeta.publishedVersionId &&
      existingMeta.publishedVersionId !== expectedPublishedVersionId
    ) {
      throw AppError.conflict(
        "Another administrator published a newer footer revision. Refresh before publishing."
      );
    }

    const newVersionId = randomUUID();
    const now = new Date();
    let targetContentId: string;
    let versionNumber: number;

    if (!existingMeta) {
      targetContentId = randomUUID();
      versionNumber = 1;
      const title = `Global Footer (${normalizedLocale.toUpperCase()})`;

      await prisma.$transaction([
        prisma.cmsContent.create({
          data: {
            id: targetContentId,
            type: CmsContentTypeEnum.FOOTER_CONFIG,
            title,
            slug: MAIN_FOOTER_SLUG,
            locale: normalizedLocale,
            status: CmsContentStatus.PUBLISHED,
            createdById: validActorId,
            updatedById: validActorId,
          },
        }),
        prisma.cmsContentVersion.create({
          data: {
            id: newVersionId,
            contentId: targetContentId,
            versionNumber: 1,
            title,
            slug: MAIN_FOOTER_SLUG,
            locale: normalizedLocale,
            payload: validated as unknown as Prisma.InputJsonValue,
            changeSummary,
            createdById: validActorId,
          },
        }),
        prisma.cmsPublication.create({
          data: {
            contentId: targetContentId,
            versionId: newVersionId,
            publishedById: validActorId,
            publishedAt: now,
          },
        }),
        prisma.cmsContent.update({
          where: { id: targetContentId },
          data: {
            draftVersionId: newVersionId,
            publishedVersionId: newVersionId,
          },
        }),
      ]);
    } else {
      targetContentId = existingMeta.id;
      versionNumber = (existingMeta.versions[0]?.versionNumber ?? 0) + 1;

      const [, updateRes] = await prisma.$transaction([
        prisma.cmsContentVersion.create({
          data: {
            id: newVersionId,
            contentId: targetContentId,
            versionNumber,
            title: existingMeta.title,
            slug: existingMeta.slug,
            locale: normalizedLocale,
            payload: validated as unknown as Prisma.InputJsonValue,
            changeSummary,
            createdById: validActorId,
          },
        }),
        prisma.cmsContent.updateMany({
          where: {
            id: targetContentId,
            ...(expectedPublishedVersionId && existingMeta.publishedVersionId
              ? { publishedVersionId: expectedPublishedVersionId }
              : {}),
          },
          data: {
            status: CmsContentStatus.PUBLISHED,
            publishedVersionId: newVersionId,
            draftVersionId: newVersionId,
            updatedById: validActorId,
          },
        }),
        prisma.cmsPublication.upsert({
          where: { contentId: targetContentId },
          create: {
            contentId: targetContentId,
            versionId: newVersionId,
            publishedById: validActorId,
            publishedAt: now,
          },
          update: {
            versionId: newVersionId,
            publishedById: validActorId,
            publishedAt: now,
          },
        }),
      ]);

      if (updateRes.count === 0) {
        if (existingMeta.publishedVersionId) {
          await prisma.cmsPublication
            .updateMany({
              where: { contentId: targetContentId },
              data: { versionId: existingMeta.publishedVersionId },
            })
            .catch(() => {});
        }
        await prisma.cmsContentVersion.delete({ where: { id: newVersionId } }).catch(() => {});
        throw AppError.conflict(
          "Another administrator published a newer footer revision. Refresh to review changes."
        );
      }
    }

    await Promise.all([
      invalidateFooterCache(),
      this.safeAudit(actor, validActorId, {
        action: "CMS_FOOTER_PUBLISH",
        resourceId: targetContentId,
        description: `Published footer revision #${versionNumber}`,
        metadata: {
          locale: normalizedLocale,
          versionNumber,
          versionId: newVersionId,
        },
      }),
    ]);

    return { contentId: targetContentId, versionId: newVersionId, versionNumber };
  }

  /** Atomically publish the specified revision (or current draft) and invalidate caches. */
  async publishFooter(
    actor: AuthUser,
    versionId?: string,
    locale = "en",
    expectedPublishedVersionId?: string | null
  ) {
    const normalizedLocale = normalizeLocale(locale);
    const [validActorId, meta] = await Promise.all([
      this.resolveValidActorId(actor),
      this.findCanonicalContentMeta(normalizedLocale),
    ]);

    if (!meta) {
      throw AppError.notFound(`No footer configuration found for locale "${normalizedLocale}"`);
    }

    if (
      expectedPublishedVersionId &&
      meta.publishedVersionId &&
      meta.publishedVersionId !== expectedPublishedVersionId
    ) {
      throw AppError.conflict(
        "Another administrator published a newer footer revision. Refresh to review changes before publishing."
      );
    }

    const targetIdToLoad = versionId || meta.draftVersionId || meta.versions[0]?.id;
    const targetVersion = targetIdToLoad
      ? await prisma.cmsContentVersion.findFirst({
          where: { id: targetIdToLoad, contentId: meta.id },
        })
      : null;

    if (!targetVersion) {
      throw AppError.badRequest("Target revision not found for publication");
    }

    FooterConfigPayloadSchema.parse(targetVersion.payload);

    const now = new Date();
    const [updateRes] = await prisma.$transaction([
      prisma.cmsContent.updateMany({
        where: {
          id: meta.id,
          ...(expectedPublishedVersionId && meta.publishedVersionId
            ? { publishedVersionId: expectedPublishedVersionId }
            : {}),
        },
        data: {
          status: CmsContentStatus.PUBLISHED,
          publishedVersionId: targetVersion.id,
          draftVersionId: targetVersion.id,
          updatedById: validActorId,
        },
      }),
      prisma.cmsPublication.upsert({
        where: { contentId: meta.id },
        create: {
          contentId: meta.id,
          versionId: targetVersion.id,
          publishedById: validActorId,
          publishedAt: now,
        },
        update: {
          versionId: targetVersion.id,
          publishedById: validActorId,
          publishedAt: now,
        },
      }),
    ]);

    if (updateRes.count === 0) {
      if (meta.publishedVersionId) {
        await prisma.cmsPublication
          .updateMany({
            where: { contentId: meta.id },
            data: { versionId: meta.publishedVersionId },
          })
          .catch(() => {});
      }
      throw AppError.conflict(
        "Another administrator published a newer footer revision. Refresh before publishing."
      );
    }

    const publishedRow = await prisma.cmsContent.findUnique({ where: { id: meta.id } });

    await Promise.all([
      invalidateFooterCache(),
      this.safeAudit(actor, validActorId, {
        action: "CMS_FOOTER_PUBLISH",
        resourceId: meta.id,
        description: `Published footer revision #${targetVersion.versionNumber}`,
        metadata: {
          locale: normalizedLocale,
          versionNumber: targetVersion.versionNumber,
          versionId: targetVersion.id,
        },
      }),
    ]);

    return publishedRow;
  }

  /** Discard unpublished draft edits atomically and revert draftVersionId to publishedVersionId. */
  async discardDraft(
    actor: AuthUser,
    locale = "en",
    expectedDraftVersionId?: string | null
  ) {
    const normalizedLocale = normalizeLocale(locale);
    const [validActorId, meta] = await Promise.all([
      this.resolveValidActorId(actor),
      this.findCanonicalContentMeta(normalizedLocale),
    ]);

    if (!meta) {
      throw AppError.notFound(`No footer configuration found for locale "${normalizedLocale}"`);
    }

    if (
      expectedDraftVersionId &&
      meta.draftVersionId &&
      meta.draftVersionId !== expectedDraftVersionId
    ) {
      throw AppError.conflict(
        "Another administrator modified the footer draft. Reload before discarding."
      );
    }

    if (!meta.publishedVersionId) {
      throw AppError.badRequest("No published footer revision exists to revert the draft to");
    }

    const res = await prisma.cmsContent.updateMany({
      where: {
        id: meta.id,
        ...(expectedDraftVersionId && meta.draftVersionId
          ? { draftVersionId: expectedDraftVersionId }
          : {}),
      },
      data: {
        draftVersionId: meta.publishedVersionId,
        updatedById: validActorId,
      },
    });

    if (res.count === 0) {
      throw AppError.conflict(
        "Another administrator modified the footer draft. Reload before discarding."
      );
    }

    const updated = await prisma.cmsContent.findUnique({ where: { id: meta.id } });

    await this.safeAudit(actor, validActorId, {
      action: "CMS_FOOTER_DISCARD_DRAFT",
      resourceId: meta.id,
      description: `Discarded unpublished footer draft and restored published revision`,
      metadata: {
        locale: normalizedLocale,
        revertedToVersionId: meta.publishedVersionId,
      },
    });

    return updated;
  }

  /** Restore the original production default footer configuration as a draft or published revision. */
  async restoreDefaultFooter(
    actor: AuthUser,
    mode: "draft" | "publish" = "draft",
    locale = "en"
  ) {
    const normalizedLocale = normalizeLocale(locale);
    const defaultPayload = this.getDefaultFooter();

    if (mode === "publish") {
      const res = await this.saveAndPublishFooter(
        actor,
        defaultPayload,
        "Restored original default footer configuration",
        normalizedLocale
      );
      return prisma.cmsContent.findUnique({ where: { id: res.contentId } });
    }

    const saved = await this.saveDraft(
      actor,
      defaultPayload,
      "Restored original default footer configuration",
      normalizedLocale
    );

    return prisma.cmsContent.findUnique({ where: { id: saved.contentId } });
  }

  /** Atomically rollback and publish a previous revision as a new audit-tracked version. */
  async rollbackFooter(actor: AuthUser, targetVersionId: string, locale = "en") {
    const normalizedLocale = normalizeLocale(locale);
    const [validActorId, meta] = await Promise.all([
      this.resolveValidActorId(actor),
      this.findCanonicalContentMeta(normalizedLocale),
    ]);

    if (!meta) {
      throw AppError.notFound(`No footer configuration found for locale "${normalizedLocale}"`);
    }

    const targetVersion = await prisma.cmsContentVersion.findFirst({
      where: { id: targetVersionId, contentId: meta.id },
    });
    if (!targetVersion) {
      throw AppError.notFound("Target revision not found for rollback");
    }

    FooterConfigPayloadSchema.parse(targetVersion.payload);
    const nextVersionNumber = (meta.versions[0]?.versionNumber ?? 0) + 1;
    const restoredVersionId = randomUUID();
    const now = new Date();

    const [, , publishedRow] = await prisma.$transaction([
      prisma.cmsContentVersion.create({
        data: {
          id: restoredVersionId,
          contentId: meta.id,
          versionNumber: nextVersionNumber,
          title: meta.title,
          slug: meta.slug,
          locale: normalizedLocale,
          payload: targetVersion.payload as unknown as Prisma.InputJsonValue,
          changeSummary: `Rolled back to revision #${targetVersion.versionNumber}`,
          createdById: validActorId,
        },
      }),
      prisma.cmsPublication.upsert({
        where: { contentId: meta.id },
        create: {
          contentId: meta.id,
          versionId: restoredVersionId,
          publishedById: validActorId,
          publishedAt: now,
        },
        update: {
          versionId: restoredVersionId,
          publishedById: validActorId,
          publishedAt: now,
        },
      }),
      prisma.cmsContent.update({
        where: { id: meta.id },
        data: {
          status: CmsContentStatus.PUBLISHED,
          publishedVersionId: restoredVersionId,
          draftVersionId: restoredVersionId,
          updatedById: validActorId,
        },
      }),
    ]);

    await Promise.all([
      invalidateFooterCache(),
      this.safeAudit(actor, validActorId, {
        action: "CMS_FOOTER_ROLLBACK",
        resourceId: meta.id,
        description: `Rolled back footer to revision as new revision #${nextVersionNumber}`,
        metadata: {
          locale: normalizedLocale,
          targetVersionId,
          restoredVersionNumber: nextVersionNumber,
        },
      }),
    ]);

    return publishedRow;
  }

  private async safeAudit(
    actor: AuthUser,
    validActorId: string | null,
    entry: {
      action: string;
      resourceId: string;
      description: string;
      metadata: Record<string, unknown>;
    }
  ) {
    try {
      await auditService.record({
        actorId: validActorId || undefined,
        actorEmail: actor.email,
        action: entry.action,
        resourceType: "CMS_CONTENT",
        resourceId: entry.resourceId,
        description: entry.description,
        metadata: entry.metadata,
      });
    } catch (auditErr) {
      console.warn("[CmsFooterService] Audit recording warning:", auditErr);
    }
  }
}

export const cmsFooterService = new CmsFooterService();
