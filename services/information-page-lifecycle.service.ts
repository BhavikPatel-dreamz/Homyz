import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import type { AuthUser } from "@/lib/auth/types";
import { Role } from "@/generated/prisma/enums";
import { auditService } from "@/services/audit.service";
import { isValidPageBuilderData } from "@/components/page-builder/adapters/local-draft-adapter";
import { collectMediaAssetIds } from "@/components/page-builder/types/media";
import { isSafeHref, isSafeMediaUrl, isUnsafeRichText, toSafeVideoEmbedUrl } from "@/components/page-builder/types/style-tokens";
import { COMPONENT_SCHEMA_VERSION, pageBuilderComponentSlots } from "@/components/page-builder/types/schema";
import type { PageBuilderData } from "@/components/page-builder/types/data";
import { assertPuckCmsReferences } from "@/services/information-puck-data.service";
import { compareRevisionSnapshots } from "@/lib/page-builder/revision-diff";
import { puckReusableService } from "@/services/puck-reusable.service";
import { ownsReservedInformationLandingRoute } from "@/lib/page-builder/route-ownership";

const RESERVED_SLUGS = new Set([
  "admin",
  "home",
  "api",
  "login",
  "register",
  "forgot-password",
  "reset-password",
  "verify",
  "dashboard",
  "host",
  "bookings",
  "listings",
  "messages",
  "profile",
  "wishlists",
  "help",
  "hosting-resources",
  "policies",
  "contact-support",
  "become-a-host",
  "about",
  "hosting",
  "safety",
  "cancellation-policy",
  "robots.txt",
  "sitemap.xml",
  "uploads",
  "_next",
]);

const SYSTEM_SCHEDULER_ACTOR: AuthUser = {
  id: "system-puck-scheduler",
  role: Role.ADMIN,
  email: "scheduler@system.homyz.co",
  name: "System Puck Scheduler",
  adminRoleSlug: "super_admin",
  permissions: ["*"],
};

export type ValidationIssue = {
  code: string;
  field?: string;
  componentId?: string;
  message: string;
};

export type PrePublishValidationResult = {
  canPublish: boolean;
  blockingErrors: ValidationIssue[];
  warnings: ValidationIssue[];
  requiresApproval: boolean;
};

export type EffectiveLifecycleState =
  | "DRAFT"
  | "IN_REVIEW"
  | "APPROVED"
  | "SCHEDULED"
  | "PUBLISHED"
  | "UNPUBLISHED"
  | "ARCHIVED";

function toJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function safeRevalidate(paths: string[]) {
  for (const path of paths) {
    try {
      revalidatePath(path);
    } catch {
      // Safe no-op outside Next.js request context (e.g. CLI scripts / cron).
    }
  }
}

export function deriveLifecycleState(doc: {
  status: string;
  approvalStatus: string;
  publishedAt: Date | null;
}, layout: {
  publishedRevisionId: string | null;
  unpublishedAt: Date | null;
  scheduledStatus: string | null;
  scheduledPublishAt: Date | null;
}): EffectiveLifecycleState {
  if (doc.status === "ARCHIVED") return "ARCHIVED";
  if (layout.scheduledStatus === "PENDING" && layout.scheduledPublishAt) return "SCHEDULED";
  if (doc.status === "PUBLISHED") return "PUBLISHED";
  if (doc.status === "IN_REVIEW" && doc.approvalStatus === "APPROVED") return "APPROVED";
  if (doc.status === "IN_REVIEW") return "IN_REVIEW";
  if (layout.unpublishedAt && layout.publishedRevisionId) return "UNPUBLISHED";
  return "DRAFT";
}

function walkComponents(
  nodes: PageBuilderData["content"],
  visitor: (node: PageBuilderData["content"][number]) => void,
) {
  for (const node of nodes) {
    visitor(node);
    const slots = pageBuilderComponentSlots[node.type] ?? [];
    const props = (node.props ?? {}) as Record<string, unknown>;
    for (const slot of slots) {
      if (Array.isArray(props[slot])) {
        walkComponents(props[slot] as PageBuilderData["content"], visitor);
      }
    }
  }
}

async function recordAudit(actor: AuthUser, action: string, resourceId: string, description: string, metadata?: Record<string, unknown>) {
  await auditService.record({
    actorId: actor.id,
    actorEmail: actor.email,
    action,
    resourceType: "INFORMATION_PAGE_LAYOUT",
    resourceId,
    description,
    metadata,
  }).catch(() => undefined);
}

export const informationPageLifecycleService = {
  async getLifecycleSummary(documentId: string) {
    const layout = await prisma.informationPageLayout.findUnique({
      where: { documentId },
      include: {
        document: {
          select: {
            id: true,
            slug: true,
            kind: true,
            status: true,
            approvalStatus: true,
            publishedAt: true,
            sourceDocumentNumber: true,
            pageSettings: {
              select: { slug: true, defaultLocale: true, availableLocales: true, seoTitle: true, metaDescription: true },
            },
            translations: {
              select: { locale: true, title: true },
            },
          },
        },
        _count: { select: { revisions: true } },
      },
    });
    if (!layout) throw AppError.notFound("Puck page layout not found");

    const publishedRevision = layout.publishedRevisionId
      ? await prisma.informationPageRevision.findUnique({
          where: { id: layout.publishedRevisionId },
          select: { id: true, revisionNumber: true, createdAt: true },
        })
      : null;

    const scheduledRevision = layout.scheduledRevisionId
      ? await prisma.informationPageRevision.findUnique({
          where: { id: layout.scheduledRevisionId },
          select: { id: true, revisionNumber: true, title: true },
        })
      : null;

    const effectiveState = deriveLifecycleState(layout.document, layout);

    return {
      documentId: layout.documentId,
      layoutId: layout.id,
      slug: layout.document.pageSettings?.slug || layout.document.slug,
      kind: layout.document.kind,
      status: layout.document.status,
      approvalStatus: layout.document.approvalStatus,
      effectiveState,
      version: layout.version,
      latestRevisionNumber: layout.latestRevisionNumber,
      revisionCount: layout._count.revisions,
      hasUnpublishedChanges: layout.hasUnpublishedChanges,
      publishedAt: layout.document.publishedAt?.toISOString() ?? null,
      lastPublishedAt: layout.lastPublishedAt?.toISOString() ?? null,
      unpublishedAt: layout.unpublishedAt?.toISOString() ?? null,
      publishedRevision,
      scheduledPublishAt: layout.scheduledPublishAt?.toISOString() ?? null,
      scheduledStatus: layout.scheduledStatus,
      scheduledError: layout.scheduledError,
      scheduledRevision,
      requiresApproval: layout.document.kind === "POLICY",
      sourceProtected: Boolean(layout.document.sourceDocumentNumber),
      availableLocales: layout.document.pageSettings?.availableLocales ?? ["en"],
      defaultLocale: layout.document.pageSettings?.defaultLocale ?? "en",
      translationLocales: layout.document.translations.map((t) => t.locale),
    };
  },

  async validateForPublish(
    documentId: string,
    options?: { dataOverride?: PageBuilderData; skipPermissionCheck?: boolean; actor?: AuthUser },
  ): Promise<PrePublishValidationResult> {
    const blockingErrors: ValidationIssue[] = [];
    const warnings: ValidationIssue[] = [];

    const layout = await prisma.informationPageLayout.findUnique({
      where: { documentId },
      include: {
        document: {
          include: {
            pageSettings: true,
            translations: true,
          },
        },
      },
    });
    if (!layout) throw AppError.notFound("Puck page layout not found");

    const doc = layout.document;
    const data = (options?.dataOverride ?? layout.workingData) as PageBuilderData;
    const requiresApproval = doc.kind === "POLICY";

    // 1. Permission check
    if (!options?.skipPermissionCheck && options?.actor) {
      const perms = options.actor.permissions ?? [];
      if (!perms.includes("*") && !perms.includes("cms.publish")) {
        blockingErrors.push({ code: "PERMISSION_DENIED", message: "You do not have permission (cms.publish) to publish pages." });
      }
    }

    // 2. Mandatory approval for legal & policy pages
    if (requiresApproval && doc.approvalStatus !== "APPROVED") {
      blockingErrors.push({
        code: "POLICY_APPROVAL_REQUIRED",
        message: "Policy and legal pages must be reviewed and approved before publishing.",
      });
    }

    // 3. Title & identity
    const title = data?.root?.props?.title?.trim() || "";
    if (!title) {
      blockingErrors.push({ code: "MISSING_TITLE", field: "root.title", message: "Page title is required before publishing." });
    }

    // 4. Slug uniqueness & reserved routes
    const candidateSlug = (doc.pageSettings?.slug || doc.slug || "").trim().toLowerCase();
    if (candidateSlug) {
      const firstSegment = candidateSlug.split("/")[0];
      const routeOwnedByThisInformationPage = ownsReservedInformationLandingRoute(doc, candidateSlug);
      if ((RESERVED_SLUGS.has(candidateSlug) || RESERVED_SLUGS.has(firstSegment)) && !routeOwnedByThisInformationPage) {
        blockingErrors.push({
          code: "RESERVED_SLUG",
          field: "slug",
          message: `Slug "${candidateSlug}" conflicts with a reserved Homyz route.`,
        });
      }
      if (doc.pageSettings?.slug) {
        const conflictDoc = await prisma.informationDocument.findFirst({
          where: { slug: doc.pageSettings.slug, id: { not: doc.id } },
          select: { id: true },
        });
        if (conflictDoc) {
          blockingErrors.push({
            code: "SLUG_CONFLICT",
            field: "slug",
            message: `Slug "${doc.pageSettings.slug}" is already used by another Information document.`,
          });
        }
      }
    }

    // 5. Structural Puck validation
    if (!isValidPageBuilderData(data)) {
      blockingErrors.push({
        code: "INVALID_LAYOUT",
        message: "Puck layout JSON failed structural validation (component types, slots, depth, or duplicate IDs).",
      });
      return { canPublish: false, blockingErrors, warnings, requiresApproval };
    }

    if (!data.content || data.content.length === 0) {
      warnings.push({ code: "EMPTY_PAGE", message: "This page currently has no content blocks." });
    }

    // 6. Component-level safety & required field checks
    walkComponents(data.content, (node) => {
      const props = (node.props ?? {}) as Record<string, unknown>;
      const cid = typeof props.id === "string" ? props.id : node.type;
      if (node.type === "Heading" && (!props.text || !String(props.text).trim())) {
        warnings.push({ code: "EMPTY_HEADING", componentId: cid, message: "A Heading block is empty." });
      }
      if (node.type === "Video" && props.url && typeof props.url === "string") {
        if (toSafeVideoEmbedUrl(props.url).kind === "invalid") {
          blockingErrors.push({ code: "INVALID_VIDEO_URL", componentId: cid, message: `Video block "${cid}" has an invalid or unsafe embed URL.` });
        }
      }
      if (node.type === "Rich Text" && typeof props.content === "string" && isUnsafeRichText(props.content)) {
        blockingErrors.push({ code: "UNSAFE_RICH_TEXT", componentId: cid, message: `Rich Text block "${cid}" contains disallowed HTML or script content.` });
      }
      for (const [k, v] of Object.entries(props)) {
        if (typeof v !== "string" || !v.trim()) continue;
        if (["href", "ctaHref", "primaryHref", "secondaryHref", "logoHref", "actionHref"].includes(k) && !isSafeHref(v)) {
          blockingErrors.push({ code: "UNSAFE_LINK", componentId: cid, field: k, message: `Unsafe link URL in ${node.type} (${k}).` });
        }
        if (["src", "imageUrl", "backgroundImage", "posterUrl"].includes(k)) {
          if (/^data:/i.test(v.trim())) {
            blockingErrors.push({ code: "BASE64_MEDIA", componentId: cid, field: k, message: `Inline base64 image in ${node.type} (${k}) is not allowed.` });
          } else if (!isSafeMediaUrl(v)) {
            blockingErrors.push({ code: "UNSAFE_MEDIA_URL", componentId: cid, field: k, message: `Unsafe media URL in ${node.type} (${k}).` });
          }
        }
      }
    });

    // 7. Media Library reference verification
    const mediaIds = collectMediaAssetIds(data);
    if (mediaIds.size > 0) {
      const assets = await prisma.cmsMediaAsset.findMany({
        where: { id: { in: Array.from(mediaIds) } },
        select: { id: true, status: true, altText: true },
      });
      const byId = new Map(assets.map((a) => [a.id, a]));
      for (const mid of mediaIds) {
        const asset = byId.get(mid);
        if (!asset) {
          blockingErrors.push({ code: "MISSING_MEDIA_ASSET", field: mid, message: `Referenced media asset "${mid}" no longer exists.` });
        } else if (asset.status !== "READY") {
          blockingErrors.push({ code: "ARCHIVED_MEDIA_ASSET", field: mid, message: `Referenced media asset "${mid}" is ${asset.status.toLowerCase()} and must be replaced before publishing.` });
        } else if (!asset.altText || !asset.altText.trim()) {
          warnings.push({ code: "MISSING_ALT_TEXT", field: mid, message: `Media asset "${mid}" is missing default alternative text.` });
        }
      }
    }

    // 8. CMS source reference validation
    try {
      await assertPuckCmsReferences(data, layout.workingData);
    } catch (err) {
      blockingErrors.push({
        code: "INVALID_CMS_REFERENCE",
        message: err instanceof Error ? err.message : "One or more CMS references are invalid.",
      });
    }

    // 9. SEO & localization warnings (non-blocking — fallbacks exist)
    const ps = doc.pageSettings;
    if (!ps?.seoTitle?.trim()) {
      warnings.push({ code: "SEO_TITLE_FALLBACK", field: "seoTitle", message: "SEO title is empty; page title will be used as fallback." });
    }
    if (!ps?.metaDescription?.trim() && !data.root.props?.description?.trim()) {
      warnings.push({ code: "META_DESC_EMPTY", field: "metaDescription", message: "Meta description is empty; adding one improves search snippets." });
    }
    if (!ps?.ogImageAssetId && !ps?.featuredMediaAssetId) {
      warnings.push({ code: "OG_IMAGE_EMPTY", field: "ogImageAssetId", message: "No social sharing image configured." });
    }
    const availableLocales = ps?.availableLocales ?? ["en"];
    const presentLocales = new Set(doc.translations.map((t) => t.locale));
    for (const loc of availableLocales) {
      if (!presentLocales.has(loc)) {
        warnings.push({ code: "MISSING_TRANSLATION", field: `locale:${loc}`, message: `Locale "${loc}" is enabled but has no translation row yet (falls back to default locale).` });
      }
    }

    return {
      canPublish: blockingErrors.length === 0,
      blockingErrors,
      warnings,
      requiresApproval,
    };
  },

  async submitForReview(actor: AuthUser, documentId: string) {
    const layout = await prisma.informationPageLayout.findUnique({ where: { documentId }, include: { document: true } });
    if (!layout) throw AppError.notFound("Puck page layout not found");
    if (layout.document.status === "ARCHIVED") throw AppError.conflict("Restore archived page before submitting for review.");
    const updated = await prisma.informationDocument.update({
      where: { id: documentId },
      data: { status: "IN_REVIEW", approvalStatus: "PENDING" },
    });
    await recordAudit(actor, "PUCK_PAGE_SUBMIT_REVIEW", documentId, `Submitted "${layout.document.slug}" for review`);
    return { status: updated.status, approvalStatus: updated.approvalStatus };
  },

  async requestChanges(actor: AuthUser, documentId: string, note?: string) {
    const layout = await prisma.informationPageLayout.findUnique({ where: { documentId }, include: { document: true } });
    if (!layout) throw AppError.notFound("Puck page layout not found");
    const updated = await prisma.informationDocument.update({
      where: { id: documentId },
      data: { status: "DRAFT", approvalStatus: "REJECTED" },
    });
    await recordAudit(actor, "PUCK_PAGE_REQUEST_CHANGES", documentId, `Requested changes for "${layout.document.slug}"`, note ? { note } : undefined);
    return { status: updated.status, approvalStatus: updated.approvalStatus };
  },

  async approve(actor: AuthUser, documentId: string) {
    const layout = await prisma.informationPageLayout.findUnique({ where: { documentId }, include: { document: true } });
    if (!layout) throw AppError.notFound("Puck page layout not found");
    if (layout.document.status === "ARCHIVED") throw AppError.conflict("Cannot approve an archived page.");
    const updated = await prisma.informationDocument.update({
      where: { id: documentId },
      data: { approvalStatus: "APPROVED", ...(layout.document.status === "DRAFT" ? { status: "IN_REVIEW" } : {}) },
    });
    await recordAudit(actor, "PUCK_PAGE_APPROVED", documentId, `Approved "${layout.document.slug}" for publication`);
    return { status: updated.status, approvalStatus: updated.approvalStatus };
  },

  async publish(
    actor: AuthUser,
    documentId: string,
    input: { version?: number; summary?: string; pinnedRevisionId?: string; isRollback?: boolean } = {},
  ) {
    const layoutPre = await prisma.informationPageLayout.findUnique({
      where: { documentId },
      include: { document: { include: { pageSettings: true, translations: true } } },
    });
    if (!layoutPre) throw AppError.notFound("Puck page layout not found");

    if (input.version !== undefined && layoutPre.version !== input.version) {
      throw AppError.conflict("This page changed in another session. Reload before publishing.");
    }

    let targetData = layoutPre.workingData as PageBuilderData;
    if (input.pinnedRevisionId) {
      const pinned = await prisma.informationPageRevision.findFirst({
        where: { id: input.pinnedRevisionId, layoutId: layoutPre.id },
      });
      if (!pinned) throw AppError.notFound("Pinned revision not found");
      targetData = pinned.data as PageBuilderData;
    }

    const validation = await this.validateForPublish(documentId, {
      dataOverride: targetData,
      actor,
      skipPermissionCheck: actor.id === SYSTEM_SCHEDULER_ACTOR.id,
    });
    if (!validation.canPublish) {
      throw AppError.validation(
        `Cannot publish: ${validation.blockingErrors.map((e) => e.message).join(" ")}`,
        validation.blockingErrors.map((e) => ({ path: e.field ?? e.componentId ?? e.code, message: e.message })),
      );
    }

    const now = new Date();
    const publishedResult = await prisma.$transaction(async (tx) => {
      const current = await tx.informationPageLayout.findUniqueOrThrow({
        where: { id: layoutPre.id },
        include: { document: { include: { pageSettings: true, translations: true } } },
      });
      if (input.version !== undefined && current.version !== input.version) {
        throw AppError.conflict("This page changed in another session. Reload before publishing.");
      }

      const nextRevNumber = current.latestRevisionNumber + 1;
      const previous = current.publishedRevisionId
        ? { id: current.publishedRevisionId }
        : await tx.informationPageRevision.findUnique({
            where: { layoutId_revisionNumber: { layoutId: current.id, revisionNumber: current.latestRevisionNumber } },
            select: { id: true },
          });

      const title = targetData.root.props?.title?.trim() || current.document.slug;
      const revision = await tx.informationPageRevision.create({
        data: {
          layoutId: current.id,
          revisionNumber: nextRevNumber,
          schemaVersion: COMPONENT_SCHEMA_VERSION,
          templateId: current.templateId,
          data: toJson(targetData),
          action: input.isRollback ? "ROLLBACK_PUBLISH" : "PUBLISH",
          title,
          summary: input.summary?.trim() || (input.isRollback ? "Published rollback revision" : "Published live page"),
          settingsSnapshot: current.document.pageSettings ? toJson(current.document.pageSettings) : Prisma.JsonNull,
          translationsSnapshot: toJson(current.document.translations),
          statusSnapshot: "PUBLISHED",
          previousRevisionId: previous?.id,
          createdById: actor.id,
        },
      });

      const updatedLayout = await tx.informationPageLayout.update({
        where: { id: current.id },
        data: {
          workingData: toJson(targetData),
          publishedRevisionId: revision.id,
          latestRevisionNumber: nextRevNumber,
          version: { increment: 1 },
          hasUnpublishedChanges: false,
          lastPublishedAt: now,
          lastPublishedById: actor.id,
          unpublishedAt: null,
          updatedById: actor.id,
          ...(current.scheduledStatus === "PENDING"
            ? { scheduledStatus: "EXECUTED", scheduledError: null }
            : {}),
        },
      });

      await tx.informationDocument.update({
        where: { id: documentId },
        data: {
          status: "PUBLISHED",
          approvalStatus: "APPROVED",
          publishedAt: now,
        },
      });

      await tx.informationDocumentTranslation.upsert({
        where: { documentId_locale: { documentId, locale: "en" } },
        create: { documentId, locale: "en", title },
        update: { title },
      });

      await puckReusableService.syncPageGlobalUsage(tx, {
        documentId,
        data: targetData,
        scope: "PUBLISHED",
        pageTitle: title,
        pageStatus: "PUBLISHED",
      });

      return { revision, updatedLayout };
    });

    safeRevalidate([
      `/puck-public-fixture/${documentId}`,
      "/sitemap.xml",
      "/admin/information/editor",
    ]);

    await recordAudit(
      actor,
      input.isRollback ? "PUCK_PAGE_ROLLBACK_PUBLISHED" : "PUCK_PAGE_PUBLISHED",
      documentId,
      `${input.isRollback ? "Rolled back and published" : "Published"} "${layoutPre.document.slug}" as revision #${publishedResult.revision.revisionNumber}`,
      { revisionId: publishedResult.revision.id, revisionNumber: publishedResult.revision.revisionNumber },
    );

    return {
      documentId,
      revisionId: publishedResult.revision.id,
      revisionNumber: publishedResult.revision.revisionNumber,
      version: publishedResult.updatedLayout.version,
      publishedAt: now.toISOString(),
      warnings: validation.warnings,
    };
  },

  async schedulePublish(
    actor: AuthUser,
    documentId: string,
    input: { scheduledPublishAt: string; version: number; summary?: string },
  ) {
    const when = new Date(input.scheduledPublishAt);
    if (Number.isNaN(when.getTime()) || when.getTime() <= Date.now() + 5_000) {
      throw AppError.validation("Scheduled publication time must be in the future (UTC).");
    }

    const layout = await prisma.informationPageLayout.findUnique({
      where: { documentId },
      include: { document: { include: { pageSettings: true, translations: true } } },
    });
    if (!layout) throw AppError.notFound("Puck page layout not found");
    if (layout.version !== input.version) {
      throw AppError.conflict("This page changed in another session. Reload before scheduling.");
    }

    const validation = await this.validateForPublish(documentId, { actor });
    if (!validation.canPublish) {
      throw AppError.validation(
        `Cannot schedule: ${validation.blockingErrors.map((e) => e.message).join(" ")}`,
        validation.blockingErrors.map((e) => ({ path: e.field ?? e.componentId ?? e.code, message: e.message })),
      );
    }

    const now = new Date();
    const result = await prisma.$transaction(async (tx) => {
      const nextRevNumber = layout.latestRevisionNumber + 1;
      const title = (layout.workingData as PageBuilderData)?.root?.props?.title?.trim() || layout.document.slug;
      // Pin an immutable snapshot so later working-draft edits cannot silently alter scheduled output.
      const pinnedRevision = await tx.informationPageRevision.create({
        data: {
          layoutId: layout.id,
          revisionNumber: nextRevNumber,
          schemaVersion: COMPONENT_SCHEMA_VERSION,
          templateId: layout.templateId,
          data: layout.workingData as Prisma.InputJsonValue,
          action: "SCHEDULE",
          title,
          summary: input.summary?.trim() || `Scheduled for ${when.toISOString()}`,
          settingsSnapshot: layout.document.pageSettings ? toJson(layout.document.pageSettings) : Prisma.JsonNull,
          translationsSnapshot: toJson(layout.document.translations),
          statusSnapshot: "SCHEDULED",
          createdById: actor.id,
        },
      });

      const updated = await tx.informationPageLayout.update({
        where: { id: layout.id },
        data: {
          latestRevisionNumber: nextRevNumber,
          version: { increment: 1 },
          scheduledPublishAt: when,
          scheduledRevisionId: pinnedRevision.id,
          scheduledById: actor.id,
          scheduledStatus: "PENDING",
          scheduledError: null,
          scheduledAt: now,
          updatedById: actor.id,
        },
      });
      return { pinnedRevision, updated };
    });

    await recordAudit(actor, "PUCK_PAGE_SCHEDULED", documentId, `Scheduled "${layout.document.slug}" for ${when.toISOString()} (rev #${result.pinnedRevision.revisionNumber})`, {
      scheduledPublishAt: when.toISOString(),
      revisionId: result.pinnedRevision.id,
    });

    return {
      documentId,
      scheduledPublishAt: when.toISOString(),
      scheduledRevisionId: result.pinnedRevision.id,
      scheduledRevisionNumber: result.pinnedRevision.revisionNumber,
      scheduledStatus: "PENDING",
      version: result.updated.version,
    };
  },

  async cancelSchedule(actor: AuthUser, documentId: string) {
    const layout = await prisma.informationPageLayout.findUnique({ where: { documentId }, include: { document: true } });
    if (!layout) throw AppError.notFound("Puck page layout not found");
    if (layout.scheduledStatus !== "PENDING") {
      throw AppError.conflict("There is no pending scheduled publication to cancel.");
    }
    const updated = await prisma.informationPageLayout.update({
      where: { id: layout.id },
      data: {
        scheduledStatus: "CANCELLED",
        scheduledPublishAt: null,
        scheduledRevisionId: null,
        scheduledError: null,
        version: { increment: 1 },
        updatedById: actor.id,
      },
    });
    await recordAudit(actor, "PUCK_PAGE_SCHEDULE_CANCELLED", documentId, `Cancelled scheduled publication for "${layout.document.slug}"`);
    return { documentId, scheduledStatus: "CANCELLED", version: updated.version };
  },

  async executeDueScheduledPublications(workerId = `puck_sched_${Date.now()}`) {
    const now = new Date();
    const due = await prisma.informationPageLayout.findMany({
      where: {
        scheduledStatus: "PENDING",
        scheduledPublishAt: { lte: now },
        scheduledRevisionId: { not: null },
      },
      orderBy: { scheduledPublishAt: "asc" },
      take: 20,
      select: { id: true, documentId: true, scheduledRevisionId: true, scheduledById: true, updatedById: true },
    });

    let succeeded = 0;
    let failed = 0;
    const details: Array<{ documentId: string; status: string; error?: string }> = [];

    for (const row of due) {
      const claim = await prisma.informationPageLayout.updateMany({
        where: { id: row.id, scheduledStatus: "PENDING" },
        data: { scheduledStatus: "RUNNING", updatedAt: new Date() },
      });
      if (claim.count === 0) continue;

      // Attribute scheduled revision & audit log to the real authorizing user ID (satisfies FKs).
      const realAuthorId = row.scheduledById || row.updatedById;
      const schedActor: AuthUser = {
        ...SYSTEM_SCHEDULER_ACTOR,
        id: realAuthorId,
      };

      try {
        await this.publish(schedActor, row.documentId, {
          pinnedRevisionId: row.scheduledRevisionId!,
          summary: `Executed scheduled publication (${workerId})`,
        });
        await prisma.informationPageLayout.update({
          where: { id: row.id },
          data: { scheduledStatus: "EXECUTED", scheduledError: null },
        });
        succeeded += 1;
        details.push({ documentId: row.documentId, status: "EXECUTED" });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        await prisma.informationPageLayout.update({
          where: { id: row.id },
          data: { scheduledStatus: "FAILED", scheduledError: msg },
        });
        await recordAudit(schedActor, "PUCK_PAGE_SCHEDULE_FAILED", row.documentId, `Scheduled publish failed: ${msg}`);
        failed += 1;
        details.push({ documentId: row.documentId, status: "FAILED", error: msg });
      }
    }

    return { totalProcessed: due.length, succeeded, failed, details };
  },

  async unpublish(actor: AuthUser, documentId: string) {
    const layout = await prisma.informationPageLayout.findUnique({ where: { documentId }, include: { document: true } });
    if (!layout) throw AppError.notFound("Puck page layout not found");
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.informationDocument.update({
        where: { id: documentId },
        data: { status: "DRAFT", publishedAt: null },
      });
      await tx.informationPageLayout.update({
        where: { id: layout.id },
        data: {
          unpublishedAt: now,
          version: { increment: 1 },
          updatedById: actor.id,
          ...(layout.scheduledStatus === "PENDING" ? { scheduledStatus: "CANCELLED", scheduledPublishAt: null, scheduledRevisionId: null } : {}),
        },
      });
      await puckReusableService.syncPageGlobalUsage(tx, {
        documentId,
        data: { root: { props: { title: "", description: "", background: "white" } }, content: [] },
        scope: "PUBLISHED",
      });
    });
    safeRevalidate([`/puck-public-fixture/${documentId}`, "/sitemap.xml", "/admin/information/editor"]);
    await recordAudit(actor, "PUCK_PAGE_UNPUBLISHED", documentId, `Unpublished "${layout.document.slug}"`);
    return { documentId, status: "DRAFT", unpublishedAt: now.toISOString() };
  },

  async archive(actor: AuthUser, documentId: string) {
    const layout = await prisma.informationPageLayout.findUnique({ where: { documentId }, include: { document: true } });
    if (!layout) throw AppError.notFound("Puck page layout not found");
    await prisma.$transaction([
      prisma.informationDocument.update({
        where: { id: documentId },
        data: { status: "ARCHIVED", publishedAt: null },
      }),
      prisma.informationPageLayout.update({
        where: { id: layout.id },
        data: {
          version: { increment: 1 },
          updatedById: actor.id,
          scheduledStatus: layout.scheduledStatus === "PENDING" ? "CANCELLED" : layout.scheduledStatus,
          scheduledPublishAt: null,
          scheduledRevisionId: null,
        },
      }),
    ]);
    safeRevalidate([`/puck-public-fixture/${documentId}`, "/sitemap.xml", "/admin/information/editor"]);
    await recordAudit(actor, "PUCK_PAGE_ARCHIVED", documentId, `Archived "${layout.document.slug}"`);
    return { documentId, status: "ARCHIVED" };
  },

  async deleteLayout(actor: AuthUser, documentId: string) {
    if (documentId === "homepage") {
      throw AppError.conflict("The homepage cannot be deleted.");
    }
    const document = await prisma.informationDocument.findUnique({
      where: { id: documentId },
      include: { pageLayout: true },
    });
    if (!document) throw AppError.notFound("Page not found");
    if (document.sourceDocumentNumber) {
      throw AppError.conflict(`Original authoritative source document #${document.sourceDocumentNumber} is protected and cannot be deleted.`);
    }
    if (document.status === "PUBLISHED") {
      throw AppError.conflict("Unpublish this page before deleting it.");
    }
    await prisma.$transaction(async (tx) => {
      await tx.puckReusableUsage.deleteMany({ where: { documentId } });
      if (document.pageLayout) {
        await tx.informationPageRevision.deleteMany({ where: { layoutId: document.pageLayout.id } });
        await tx.informationPageLayout.delete({ where: { id: document.pageLayout.id } });
      }
      await tx.informationDocument.delete({ where: { id: documentId } });
    });
    safeRevalidate([`/${document.slug}`, "/sitemap.xml", "/admin/information", "/admin/information/editor"]);
    await recordAudit(actor, "PUCK_PAGE_DELETED", documentId, `Permanently deleted page "${document.slug}" from database`);
    return { documentId, deleted: true };
  },

  async discardWorkingDraft(actor: AuthUser, documentId: string, version: number) {
    const layout = await prisma.informationPageLayout.findUnique({ where: { documentId } });
    if (!layout) throw AppError.notFound("Puck page layout not found");
    if (layout.version !== version) {
      throw AppError.conflict("This draft changed in another session. Reload before discarding.");
    }
    const targetRev = layout.publishedRevisionId
      ? await prisma.informationPageRevision.findUnique({ where: { id: layout.publishedRevisionId } })
      : await prisma.informationPageRevision.findFirst({ where: { layoutId: layout.id }, orderBy: { revisionNumber: "desc" } });
    if (!targetRev) {
      throw AppError.conflict("No published or saved checkpoint revision available to revert to.");
    }
    const updated = await prisma.informationPageLayout.update({
      where: { id: layout.id },
      data: {
        workingData: targetRev.data as Prisma.InputJsonValue,
        hasUnpublishedChanges: false,
        version: { increment: 1 },
        updatedById: actor.id,
      },
    });
    await recordAudit(actor, "PUCK_WORKING_DRAFT_DISCARDED", documentId, `Discarded working draft back to revision #${targetRev.revisionNumber}`);
    return { documentId, version: updated.version, revertedToRevisionNumber: targetRev.revisionNumber, data: targetRev.data };
  },

  async listRevisionsPaginated(documentId: string, page = 1, limit = 20) {
    const layout = await prisma.informationPageLayout.findUnique({
      where: { documentId },
      select: { id: true, publishedRevisionId: true, scheduledRevisionId: true },
    });
    if (!layout) throw AppError.notFound("Puck page layout not found");
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(50, Math.max(1, limit));
    const [items, total] = await Promise.all([
      prisma.informationPageRevision.findMany({
        where: { layoutId: layout.id },
        orderBy: { revisionNumber: "desc" },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
        select: {
          id: true,
          revisionNumber: true,
          schemaVersion: true,
          action: true,
          title: true,
          summary: true,
          statusSnapshot: true,
          createdAt: true,
          createdBy: { select: { id: true, name: true, email: true } },
        },
      }),
      prisma.informationPageRevision.count({ where: { layoutId: layout.id } }),
    ]);

    return {
      items: items.map((rev) => ({
        ...rev,
        isCurrentPublished: rev.id === layout.publishedRevisionId,
        isScheduled: rev.id === layout.scheduledRevisionId,
        createdAt: rev.createdAt.toISOString(),
      })),
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      publishedRevisionId: layout.publishedRevisionId,
    };
  },

  async compareRevisions(documentId: string, fromRevisionId: string, toRevisionId: string) {
    const layout = await prisma.informationPageLayout.findUnique({ where: { documentId }, select: { id: true } });
    if (!layout) throw AppError.notFound("Puck page layout not found");
    const [fromRev, toRev] = await Promise.all([
      prisma.informationPageRevision.findFirst({ where: { id: fromRevisionId, layoutId: layout.id } }),
      prisma.informationPageRevision.findFirst({ where: { id: toRevisionId, layoutId: layout.id } }),
    ]);
    if (!fromRev || !toRev) throw AppError.notFound("One or both revisions were not found.");
    const diff = compareRevisionSnapshots(
      {
        data: fromRev.data as PageBuilderData,
        settings: fromRev.settingsSnapshot as Record<string, unknown> | null,
        translations: fromRev.translationsSnapshot as Array<{ locale: string; title?: string }> | null,
      },
      {
        data: toRev.data as PageBuilderData,
        settings: toRev.settingsSnapshot as Record<string, unknown> | null,
        translations: toRev.translationsSnapshot as Array<{ locale: string; title?: string }> | null,
      },
    );
    return {
      from: { id: fromRev.id, revisionNumber: fromRev.revisionNumber, action: fromRev.action, createdAt: fromRev.createdAt.toISOString() },
      to: { id: toRev.id, revisionNumber: toRev.revisionNumber, action: toRev.action, createdAt: toRev.createdAt.toISOString() },
      diff,
    };
  },

  async getRevisionPreview(documentId: string, revisionId: string) {
    const layout = await prisma.informationPageLayout.findUnique({ where: { documentId }, select: { id: true } });
    if (!layout) throw AppError.notFound("Puck page layout not found");
    const rev = await prisma.informationPageRevision.findFirst({ where: { id: revisionId, layoutId: layout.id } });
    if (!rev) throw AppError.notFound("Revision not found");
    return {
      id: rev.id,
      revisionNumber: rev.revisionNumber,
      action: rev.action,
      title: rev.title || (rev.data as PageBuilderData)?.root?.props?.title || "Untitled",
      summary: rev.summary,
      statusSnapshot: rev.statusSnapshot,
      createdAt: rev.createdAt.toISOString(),
      data: rev.data as PageBuilderData,
      settingsSnapshot: rev.settingsSnapshot,
    };
  },
};
