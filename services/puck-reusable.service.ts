import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import type { PuckReusableKind, PuckReusableStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import type { AuthUser } from "@/lib/auth/types";
import { auditService } from "@/services/audit.service";
import { COMPONENT_SCHEMA_VERSION, pageBuilderComponentSlots } from "@/components/page-builder/types/schema";
import type { PageBuilderData } from "@/components/page-builder/types/data";
import { isValidPageBuilderData } from "@/components/page-builder/adapters/local-draft-adapter";
import { compareRevisionSnapshots } from "@/lib/page-builder/revision-diff";
import {
  applyLocaleOverrides,
  cloneNodesWithNewIds,
  containsGlobalSection,
  ensureEnvelope,
  extractGlobalSectionIds,
  replaceGlobalNodeWithClone,
  stripPageSpecificRootProps,
  toReusableSlug,
  type PuckNode,
} from "@/lib/page-builder/reusable-utils";

const MAX_PAYLOAD_BYTES = 2 * 1024 * 1024;

let reusableTablesVerified = false;

async function ensureReusableTablesReady(): Promise<void> {
  const client = prisma as unknown as {
    puckReusableItem?: unknown;
    $queryRaw?: typeof prisma.$queryRaw;
  };
  if (!client.puckReusableItem) {
    throw AppError.serviceUnavailable(
      "Prisma client is stale (PuckReusableItem is missing). Restart your Next.js dev server so it loads the regenerated Prisma client.",
    );
  }
  if (reusableTablesVerified) return;
  try {
    const rows = await prisma.$queryRaw<Array<{ item: string | null; rev: string | null; usage: string | null }>>`
      SELECT
        to_regclass('public."PuckReusableItem"')::text AS item,
        to_regclass('public."PuckReusableRevision"')::text AS rev,
        to_regclass('public."PuckReusableUsage"')::text AS usage
    `;
    const row = rows[0];
    if (!row?.item || !row?.rev || !row?.usage) {
      throw AppError.serviceUnavailable(
        "Reusable Templates & Global Sections database tables are not applied to the connected database yet. Apply migration '20261222170000_puck_phase18_reusable' to an authorized database or connect to the isolated 'homyz_puck_phase12' database.",
      );
    }
    reusableTablesVerified = true;
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2021") {
      throw AppError.serviceUnavailable(
        "Reusable Templates & Global Sections database tables are not applied to the connected database yet.",
      );
    }
    throw error;
  }
}

function toJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

function safeRevalidate(paths: string[]) {
  for (const path of paths) {
    try {
      revalidatePath(path);
    } catch {
      // Safe no-op outside Next.js request context
    }
  }
}

function assertValidReusableData(kind: PuckReusableKind, raw: unknown, fallbackTitle: string): PageBuilderData {
  const env = ensureEnvelope(raw, fallbackTitle);
  const bytes = Buffer.byteLength(JSON.stringify(env), "utf8");
  if (bytes > MAX_PAYLOAD_BYTES) {
    throw AppError.validation("Reusable content payload exceeds the 2 MB limit.");
  }
  if (!isValidPageBuilderData(env)) {
    throw AppError.validation("Invalid Puck component data (check component types, slots, nesting depth, and unique IDs).");
  }
  const inspect = (nodes: PuckNode[]) => {
    for (const node of nodes) {
      if (!pageBuilderComponentSlots[String(node.type)]) {
        throw AppError.validation(`Unsupported component type: ${String(node.type)}`);
      }
      const slots = pageBuilderComponentSlots[String(node.type)] ?? [];
      const props = (node.props ?? {}) as Record<string, unknown>;
      for (const slot of slots) {
        if (Array.isArray(props[slot])) inspect(props[slot] as PuckNode[]);
      }
    }
  };
  inspect(env.content);

  // Prevent circular / nested GlobalSection references inside global or saved sections.
  if (kind === "GLOBAL_SECTION" && containsGlobalSection(env.content)) {
    throw AppError.validation("Global sections cannot contain nested GlobalSection references (circular reference protection).");
  }
  if (kind === "SAVED_SECTION" && containsGlobalSection(env.content)) {
    throw AppError.validation("Saved sections must be standalone copies and cannot embed GlobalSection references.");
  }
  return env;
}

export type ListReusableInput = {
  kind?: PuckReusableKind;
  status?: PuckReusableStatus | "ALL";
  category?: string;
  q?: string;
  sort?: "updated_desc" | "updated_asc" | "title_asc" | "usage_desc";
  page?: number;
  limit?: number;
};

export type ResolvedGlobalSection = {
  id: string;
  slug: string;
  title: string;
  status: string;
  version: number;
  publishedRevisionId: string | null;
  hasUnpublishedChanges: boolean;
  isDraftPreview: boolean;
  nodes: PuckNode[];
};

export const puckReusableService = {
  async list(input: ListReusableInput) {
    await ensureReusableTablesReady();
    const page = Math.max(1, input.page ?? 1);
    const limit = Math.min(50, Math.max(1, input.limit ?? 12));
    const where: Prisma.PuckReusableItemWhereInput = {};

    if (input.kind) where.kind = input.kind;
    if (input.status && input.status !== "ALL") where.status = input.status;
    else if (!input.status) where.status = { not: "ARCHIVED" };
    if (input.category && input.category !== "all") where.category = input.category;
    if (input.q?.trim()) {
      const q = input.q.trim();
      where.OR = [
        { title: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { slug: { contains: q, mode: "insensitive" } },
        { category: { contains: q, mode: "insensitive" } },
      ];
    }

    const orderBy: Prisma.PuckReusableItemOrderByWithRelationInput =
      input.sort === "updated_asc"
        ? { updatedAt: "asc" }
        : input.sort === "title_asc"
          ? { title: "asc" }
          : input.sort === "usage_desc"
            ? { usageCount: "desc" }
            : { updatedAt: "desc" };

    const [items, total, categoriesRaw] = await Promise.all([
      prisma.puckReusableItem.findMany({
        where,
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          kind: true,
          slug: true,
          title: true,
          description: true,
          category: true,
          tags: true,
          thumbnailUrl: true,
          thumbnailAssetId: true,
          status: true,
          isStarter: true,
          version: true,
          latestRevisionNumber: true,
          publishedRevisionId: true,
          hasUnpublishedChanges: true,
          lastPublishedAt: true,
          scheduledPublishAt: true,
          scheduledStatus: true,
          usageCount: true,
          schemaVersion: true,
          createdAt: true,
          updatedAt: true,
          archivedAt: true,
          createdBy: { select: { id: true, name: true, email: true } },
          updatedBy: { select: { id: true, name: true, email: true } },
        },
      }),
      prisma.puckReusableItem.count({ where }),
      prisma.puckReusableItem.findMany({
        where: input.kind ? { kind: input.kind, status: { not: "ARCHIVED" } } : { status: { not: "ARCHIVED" } },
        distinct: ["category"],
        select: { category: true },
        orderBy: { category: "asc" },
      }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      categories: categoriesRaw.map((c) => c.category),
    };
  },

  async getById(id: string) {
    await ensureReusableTablesReady();
    const item = await prisma.puckReusableItem.findUnique({
      where: { id },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        updatedBy: { select: { id: true, name: true, email: true } },
        _count: { select: { revisions: true, usages: true } },
      },
    });
    if (!item) throw AppError.notFound("Reusable item not found.");
    return item;
  },

  async create(
    actor: AuthUser,
    input: {
      kind: PuckReusableKind;
      title: string;
      slug?: string;
      description?: string;
      category?: string;
      tags?: string[];
      thumbnailUrl?: string;
      thumbnailAssetId?: string;
      data: unknown;
      translations?: unknown;
      publishImmediately?: boolean;
      isStarter?: boolean;
    },
  ) {
    await ensureReusableTablesReady();
    const title = input.title.trim();
    if (!title) throw AppError.validation("Title is required.");
    const data = assertValidReusableData(input.kind, input.data, title);
    data.root = {
      ...data.root,
      props: {
        ...(data.root?.props ?? { description: "", background: "white" }),
        title,
      },
    };
    const slug = input.slug?.trim()
      ? toReusableSlug(input.slug)
      : toReusableSlug(title, randomUUID().slice(0, 6));

    const existing = await prisma.puckReusableItem.findUnique({ where: { slug }, select: { id: true } });
    const uniqueSlug = existing ? toReusableSlug(slug, randomUUID().slice(0, 6)) : slug;

    const created = await prisma.$transaction(async (tx) => {
      const item = await tx.puckReusableItem.create({
        data: {
          kind: input.kind,
          slug: uniqueSlug,
          title,
          description: input.description?.trim() || null,
          category: input.category?.trim() || "general",
          tags: input.tags ?? [],
          thumbnailUrl: input.thumbnailUrl?.trim() || null,
          thumbnailAssetId: input.thumbnailAssetId?.trim() || null,
          schemaVersion: COMPONENT_SCHEMA_VERSION,
          status: input.publishImmediately ? "PUBLISHED" : "DRAFT",
          isStarter: Boolean(input.isStarter),
          workingData: toJson(data),
          publishedData: input.publishImmediately ? toJson(data) : Prisma.JsonNull,
          translations: input.translations ? toJson(input.translations) : Prisma.JsonNull,
          version: 1,
          latestRevisionNumber: 1,
          hasUnpublishedChanges: !input.publishImmediately,
          lastPublishedAt: input.publishImmediately ? new Date() : null,
          lastPublishedById: input.publishImmediately ? actor.id : null,
          createdById: actor.id,
          updatedById: actor.id,
        },
      });
      const rev = await tx.puckReusableRevision.create({
        data: {
          itemId: item.id,
          revisionNumber: 1,
          schemaVersion: COMPONENT_SCHEMA_VERSION,
          action: input.publishImmediately ? "PUBLISH" : "INIT",
          title,
          summary: input.publishImmediately ? "Initial published version" : "Initial draft",
          data: toJson(data),
          translationsSnapshot: input.translations ? toJson(input.translations) : Prisma.JsonNull,
          statusSnapshot: item.status,
          createdById: actor.id,
        },
      });
      if (input.publishImmediately) {
        return tx.puckReusableItem.update({
          where: { id: item.id },
          data: { publishedRevisionId: rev.id },
        });
      }
      return item;
    });

    await auditService.record({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "PUCK_REUSABLE_CREATE",
      resourceType: "PuckReusableItem",
      resourceId: created.id,
      description: `Created ${created.kind} "${created.title}" (${created.status})`,
      metadata: { kind: created.kind, slug: created.slug, title: created.title, status: created.status },
    });

    return created;
  },

  async createTemplateFromPage(
    actor: AuthUser,
    documentId: string,
    input: { title: string; description?: string; category?: string; tags?: string[]; thumbnailUrl?: string },
  ) {
    // Some CMS pages are rendered in Puck from a virtual legacy conversion and
    // do not have a persisted InformationPageLayout until the first save.
    const { informationPageLayoutService } = await import("@/services/information-page-layout.service");
    const source = await informationPageLayoutService.get(documentId);
    if (source.version === 0) {
      await informationPageLayoutService.save(actor.id, documentId, {
        version: 0,
        data: source.data,
        checkpoint: true,
      });
    }

    const layout = await prisma.informationPageLayout.findUnique({
      where: { documentId },
      select: { workingData: true },
    });
    if (!layout) throw AppError.notFound("Page layout not found.");

    const raw = ensureEnvelope(layout.workingData, input.title);
    const cleanedData: PageBuilderData = {
      root: { props: stripPageSpecificRootProps(raw.root.props, input.title) },
      content: cloneNodesWithNewIds(raw.content, "tpl"),
    };

    const created = await this.create(actor, {
      kind: "PAGE_TEMPLATE",
      title: input.title,
      description: input.description,
      category: input.category || "custom",
      tags: input.tags,
      thumbnailUrl: input.thumbnailUrl,
      data: cleanedData,
    });
    return created;
  },

  async update(
    actor: AuthUser,
    id: string,
    input: {
      expectedVersion: number;
      title?: string;
      description?: string;
      category?: string;
      tags?: string[];
      thumbnailUrl?: string | null;
      thumbnailAssetId?: string | null;
      data?: unknown;
      translations?: unknown;
      createRevision?: boolean;
      summary?: string;
    },
  ) {
    const current = await prisma.puckReusableItem.findUnique({ where: { id } });
    if (!current) throw AppError.notFound("Reusable item not found.");
    if (current.version !== input.expectedVersion) {
      throw AppError.conflict("This reusable item was modified in another session. Reload before saving.");
    }

    const nextTitle = input.title?.trim() || current.title;
    const nextData = input.data !== undefined
      ? assertValidReusableData(current.kind, input.data, nextTitle)
      : ensureEnvelope(current.workingData, nextTitle);

    const updated = await prisma.$transaction(async (tx) => {
      const nextRevNum = input.createRevision ? current.latestRevisionNumber + 1 : current.latestRevisionNumber;
      const locked = await tx.puckReusableItem.updateMany({
        where: { id, version: input.expectedVersion },
        data: {
          title: nextTitle,
          description: input.description !== undefined ? (input.description.trim() || null) : current.description,
          category: input.category !== undefined ? (input.category.trim() || "general") : current.category,
          tags: input.tags !== undefined ? input.tags : current.tags,
          thumbnailUrl: input.thumbnailUrl !== undefined ? (input.thumbnailUrl?.trim() || null) : current.thumbnailUrl,
          thumbnailAssetId: input.thumbnailAssetId !== undefined ? (input.thumbnailAssetId?.trim() || null) : current.thumbnailAssetId,
          workingData: toJson(nextData),
          translations: input.translations !== undefined ? toJson(input.translations) : (current.translations ?? Prisma.JsonNull),
          version: { increment: 1 },
          latestRevisionNumber: nextRevNum,
          hasUnpublishedChanges: true,
          updatedById: actor.id,
        },
      });
      if (locked.count !== 1) {
        throw AppError.conflict("Concurrent modification detected. Reload before saving.");
      }

      if (input.createRevision) {
        await tx.puckReusableRevision.create({
          data: {
            itemId: id,
            revisionNumber: nextRevNum,
            schemaVersion: COMPONENT_SCHEMA_VERSION,
            action: "SAVE",
            title: nextTitle,
            summary: input.summary?.trim() || "Saved draft checkpoint",
            data: toJson(nextData),
            translationsSnapshot: input.translations !== undefined ? toJson(input.translations) : (current.translations ?? Prisma.JsonNull),
            statusSnapshot: current.status,
            previousRevisionId: current.publishedRevisionId,
            createdById: actor.id,
          },
        });
      }

      return tx.puckReusableItem.findUniqueOrThrow({ where: { id } });
    });

    return updated;
  },

  async duplicate(actor: AuthUser, id: string, titleOverride?: string) {
    const source = await prisma.puckReusableItem.findUnique({ where: { id } });
    if (!source) throw AppError.notFound("Reusable item not found.");
    const raw = ensureEnvelope(source.workingData, source.title);
    const clonedData: PageBuilderData = {
      root: { props: { ...(raw.root.props ?? { description: "", background: "white" }), title: titleOverride?.trim() || `${source.title} (Copy)` } },
      content: cloneNodesWithNewIds(raw.content, "dup"),
    };
    return this.create(actor, {
      kind: source.kind,
      title: titleOverride?.trim() || `${source.title} (Copy)`,
      description: source.description ?? undefined,
      category: source.category,
      tags: source.tags,
      thumbnailUrl: source.thumbnailUrl ?? undefined,
      data: clonedData,
      translations: source.translations ?? undefined,
      publishImmediately: false,
    });
  },

  async publish(
    actor: AuthUser,
    id: string,
    opts: { expectedVersion?: number; summary?: string; pinnedRevisionId?: string; isRollback?: boolean } = {},
  ) {
    const current = await prisma.puckReusableItem.findUnique({ where: { id } });
    if (!current) throw AppError.notFound("Reusable item not found.");
    if (opts.expectedVersion !== undefined && current.version !== opts.expectedVersion) {
      throw AppError.conflict("Stale version detected. Reload before publishing.");
    }

    let snapshotData: PageBuilderData;
    let translationsSnap: unknown = current.translations;
    if (opts.pinnedRevisionId) {
      const rev = await prisma.puckReusableRevision.findFirst({
        where: { id: opts.pinnedRevisionId, itemId: id },
      });
      if (!rev) throw AppError.notFound("Revision snapshot not found.");
      snapshotData = assertValidReusableData(current.kind, rev.data, rev.title || current.title);
      translationsSnap = rev.translationsSnapshot ?? current.translations;
    } else {
      snapshotData = assertValidReusableData(current.kind, current.workingData, current.title);
    }

    const result = await prisma.$transaction(async (tx) => {
      const nextRevNum = current.latestRevisionNumber + 1;
      const rev = await tx.puckReusableRevision.create({
        data: {
          itemId: id,
          revisionNumber: nextRevNum,
          schemaVersion: COMPONENT_SCHEMA_VERSION,
          action: opts.isRollback ? "ROLLBACK_PUBLISH" : "PUBLISH",
          title: current.title,
          summary: opts.summary?.trim() || (opts.isRollback ? "Rollback published" : "Published live update"),
          data: toJson(snapshotData),
          translationsSnapshot: translationsSnap ? toJson(translationsSnap) : Prisma.JsonNull,
          statusSnapshot: "PUBLISHED",
          previousRevisionId: current.publishedRevisionId,
          createdById: actor.id,
        },
      });

      const updated = await tx.puckReusableItem.update({
        where: { id },
        data: {
          status: "PUBLISHED",
          workingData: toJson(snapshotData),
          publishedData: toJson(snapshotData),
          publishedRevisionId: rev.id,
          latestRevisionNumber: nextRevNum,
          hasUnpublishedChanges: false,
          lastPublishedAt: new Date(),
          lastPublishedById: actor.id,
          scheduledStatus: null,
          scheduledPublishAt: null,
          scheduledRevisionId: null,
          scheduledError: null,
          version: { increment: 1 },
          updatedById: actor.id,
        },
      });

      const usages = await tx.puckReusableUsage.findMany({
        where: { reusableId: id, documentId: { not: null } },
        select: { documentId: true },
        distinct: ["documentId"],
      });

      return { item: updated, revision: rev, affectedDocumentIds: usages.map((u) => u.documentId!).filter(Boolean) };
    });

    // Invalidate referencing public pages immediately!
    const paths = [
      ...result.affectedDocumentIds.map((docId) => `/puck-public-fixture/${docId}`),
      "/help",
      "/hosting-resources",
      "/policies",
    ];
    safeRevalidate(paths);

    await auditService.record({
      actorId: actor.id,
      actorEmail: actor.email,
      action: opts.isRollback ? "PUCK_REUSABLE_ROLLBACK_PUBLISH" : "PUCK_REUSABLE_PUBLISH",
      resourceType: "PuckReusableItem",
      resourceId: id,
      description: `Published ${current.kind} "${current.title}" revision #${result.revision.revisionNumber} (affected ${result.affectedDocumentIds.length} page(s))`,
      metadata: {
        kind: current.kind,
        revisionNumber: result.revision.revisionNumber,
        affectedPages: result.affectedDocumentIds.length,
      },
    });

    return {
      ...result.item,
      revision: result.revision,
      affectedPagesCount: result.affectedDocumentIds.length,
    };
  },

  async schedulePublish(
    actor: AuthUser,
    id: string,
    input: { scheduledPublishAt: string; expectedVersion: number; summary?: string },
  ) {
    const when = new Date(input.scheduledPublishAt);
    if (Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
      throw AppError.validation("Scheduled publish time must be a valid future UTC timestamp.");
    }
    const current = await prisma.puckReusableItem.findUnique({ where: { id } });
    if (!current) throw AppError.notFound("Reusable item not found.");
    if (current.version !== input.expectedVersion) {
      throw AppError.conflict("Stale version detected. Reload before scheduling.");
    }
    const snap = assertValidReusableData(current.kind, current.workingData, current.title);

    return prisma.$transaction(async (tx) => {
      const nextRevNum = current.latestRevisionNumber + 1;
      const rev = await tx.puckReusableRevision.create({
        data: {
          itemId: id,
          revisionNumber: nextRevNum,
          schemaVersion: COMPONENT_SCHEMA_VERSION,
          action: "SCHEDULE",
          title: current.title,
          summary: input.summary?.trim() || `Scheduled for ${when.toISOString()}`,
          data: toJson(snap),
          translationsSnapshot: current.translations ?? Prisma.JsonNull,
          statusSnapshot: "SCHEDULED",
          previousRevisionId: current.publishedRevisionId,
          createdById: actor.id,
        },
      });
      return tx.puckReusableItem.update({
        where: { id },
        data: {
          scheduledPublishAt: when,
          scheduledRevisionId: rev.id,
          scheduledById: actor.id,
          scheduledStatus: "PENDING",
          scheduledError: null,
          latestRevisionNumber: nextRevNum,
          version: { increment: 1 },
          updatedById: actor.id,
        },
      });
    });
  },

  async cancelSchedule(actor: AuthUser, id: string) {
    return prisma.puckReusableItem.update({
      where: { id },
      data: {
        scheduledStatus: "CANCELLED",
        scheduledPublishAt: null,
        scheduledRevisionId: null,
        updatedById: actor.id,
      },
    });
  },

  async executeDueScheduledGlobalPublications() {
    const due = await prisma.puckReusableItem.findMany({
      where: {
        scheduledStatus: "PENDING",
        scheduledPublishAt: { lte: new Date() },
      },
      take: 25,
    });
    let succeeded = 0;
    let failed = 0;
    for (const row of due) {
      const claimed = await prisma.puckReusableItem.updateMany({
        where: { id: row.id, scheduledStatus: "PENDING" },
        data: { scheduledStatus: "RUNNING" },
      });
      if (claimed.count !== 1) continue;
      try {
        const actor = {
          id: row.scheduledById || row.updatedById,
          role: "ADMIN",
          email: "scheduler@homyz.local",
          permissions: ["*"],
        } as AuthUser;
        await this.publish(actor, row.id, {
          pinnedRevisionId: row.scheduledRevisionId ?? undefined,
          summary: "Scheduled publication executed",
        });
        succeeded += 1;
      } catch (err) {
        failed += 1;
        await prisma.puckReusableItem.update({
          where: { id: row.id },
          data: {
            scheduledStatus: "FAILED",
            scheduledError: err instanceof Error ? err.message : "Scheduled publish failed",
          },
        });
      }
    }
    return { totalProcessed: due.length, succeeded, failed };
  },

  async archive(actor: AuthUser, id: string) {
    const current = await prisma.puckReusableItem.findUnique({ where: { id } });
    if (!current) throw AppError.notFound("Reusable item not found.");
    const updated = await prisma.puckReusableItem.update({
      where: { id },
      data: { status: "ARCHIVED", archivedAt: new Date(), updatedById: actor.id },
    });
    await auditService.record({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "PUCK_REUSABLE_ARCHIVE",
      resourceType: "PuckReusableItem",
      resourceId: id,
      description: `Archived ${current.kind} "${current.title}"`,
    });
    return updated;
  },

  async deleteItem(actor: AuthUser, id: string) {
    const current = await prisma.puckReusableItem.findUnique({
      where: { id },
      include: { _count: { select: { usages: true } } },
    });
    if (!current) throw AppError.notFound("Reusable item not found.");
    if (current.kind === "GLOBAL_SECTION" && current._count.usages > 0) {
      throw AppError.conflict(
        `Cannot delete global section "${current.title}" while it is referenced by ${current._count.usages} page(s). Detach it first or archive instead.`,
      );
    }
    await prisma.puckReusableItem.delete({ where: { id } });
    await auditService.record({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "PUCK_REUSABLE_DELETE",
      resourceType: "PuckReusableItem",
      resourceId: id,
      description: `Deleted ${current.kind} "${current.title}"`,
      metadata: { kind: current.kind, slug: current.slug, title: current.title },
    });
    return { deleted: true, id };
  },

  async getUsage(id: string) {
    await ensureReusableTablesReady();
    const item = await prisma.puckReusableItem.findUnique({
      where: { id },
      select: { id: true, title: true, kind: true, status: true, usageCount: true },
    });
    if (!item) throw AppError.notFound("Reusable item not found.");

    const usages = await prisma.puckReusableUsage.findMany({
      where: { reusableId: id },
      orderBy: [{ usageScope: "asc" }, { updatedAt: "desc" }],
    });

    const draftCount = usages.filter((u) => u.usageScope === "DRAFT").length;
    const publishedCount = usages.filter((u) => u.usageScope === "PUBLISHED").length;
    const uniquePages = new Set(usages.map((u) => u.documentId).filter(Boolean)).size;

    return {
      item,
      summary: { totalRecords: usages.length, uniquePages, draftCount, publishedCount },
      usages: usages.map((u) => ({
        ...u,
        editorHref: u.documentId ? `/admin/information/editor/${u.documentId}` : null,
      })),
    };
  },

  async listRevisions(id: string, page = 1, limit = 15) {
    await ensureReusableTablesReady();
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(50, Math.max(1, limit));
    const item = await prisma.puckReusableItem.findUnique({
      where: { id },
      select: { id: true, publishedRevisionId: true, scheduledRevisionId: true },
    });
    if (!item) throw AppError.notFound("Reusable item not found.");

    const [revisions, total] = await Promise.all([
      prisma.puckReusableRevision.findMany({
        where: { itemId: id },
        orderBy: { revisionNumber: "desc" },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
        select: {
          id: true,
          revisionNumber: true,
          action: true,
          title: true,
          summary: true,
          statusSnapshot: true,
          createdAt: true,
          createdBy: { select: { id: true, name: true, email: true } },
        },
      }),
      prisma.puckReusableRevision.count({ where: { itemId: id } }),
    ]);

    return {
      revisions: revisions.map((r) => ({
        ...r,
        isPublished: r.id === item.publishedRevisionId,
        isScheduled: r.id === item.scheduledRevisionId,
      })),
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    };
  },

  async compareRevisions(id: string, fromId: string, toId: string) {
    const rows = await prisma.puckReusableRevision.findMany({
      where: { itemId: id, id: { in: [fromId, toId] } },
    });
    const fromRev = rows.find((r) => r.id === fromId);
    const toRev = rows.find((r) => r.id === toId);
    if (!fromRev || !toRev) throw AppError.notFound("One or both revisions were not found.");
    return {
      from: { id: fromRev.id, revisionNumber: fromRev.revisionNumber },
      to: { id: toRev.id, revisionNumber: toRev.revisionNumber },
      diff: compareRevisionSnapshots(
        { data: ensureEnvelope(fromRev.data, fromRev.title || "") },
        { data: ensureEnvelope(toRev.data, toRev.title || "") },
      ),
    };
  },

  async restoreRevisionToDraft(actor: AuthUser, id: string, revisionId: string) {
    const current = await prisma.puckReusableItem.findUnique({ where: { id } });
    if (!current) throw AppError.notFound("Reusable item not found.");
    const rev = await prisma.puckReusableRevision.findFirst({
      where: { id: revisionId, itemId: id },
    });
    if (!rev) throw AppError.notFound("Revision not found.");

    const data = ensureEnvelope(rev.data, rev.title || current.title);
    return prisma.$transaction(async (tx) => {
      const nextRevNum = current.latestRevisionNumber + 1;
      await tx.puckReusableRevision.create({
        data: {
          itemId: id,
          revisionNumber: nextRevNum,
          schemaVersion: COMPONENT_SCHEMA_VERSION,
          action: "RESTORE",
          title: current.title,
          summary: `Restored revision #${rev.revisionNumber} to working draft`,
          data: toJson(data),
          translationsSnapshot: rev.translationsSnapshot ?? Prisma.JsonNull,
          statusSnapshot: "DRAFT",
          previousRevisionId: current.publishedRevisionId,
          createdById: actor.id,
        },
      });
      return tx.puckReusableItem.update({
        where: { id },
        data: {
          workingData: toJson(data),
          translations: rev.translationsSnapshot ?? (current.translations ?? Prisma.JsonNull),
          latestRevisionNumber: nextRevNum,
          hasUnpublishedChanges: true,
          version: { increment: 1 },
          updatedById: actor.id,
        },
      });
    });
  },

  /**
   * Transactionally replaces all PuckReusableUsage rows for a document+scope
   * and updates cached usageCount on every affected global section (ZERO N+1!).
   */
  async syncPageGlobalUsage(
    tx: Prisma.TransactionClient,
    params: {
      documentId: string;
      data: PageBuilderData;
      scope: "DRAFT" | "PUBLISHED";
      pageTitle?: string | null;
      pageStatus?: string | null;
    },
  ) {
    const nextIds = Array.from(extractGlobalSectionIds(params.data.content));
    const txClient = tx as unknown as { puckReusableUsage?: unknown; puckReusableItem?: unknown };
    if (!txClient.puckReusableUsage || !txClient.puckReusableItem) {
      if (nextIds.length === 0) return;
      throw AppError.serviceUnavailable(
        "Prisma client is stale (PuckReusableItem is missing). Restart your Next.js dev server.",
      );
    }
    const previous = await tx.puckReusableUsage.findMany({
      where: { documentId: params.documentId, usageScope: params.scope, refType: "GLOBAL_REF" },
      select: { reusableId: true },
    });
    const affectedIds = new Set<string>([...previous.map((p) => p.reusableId), ...nextIds]);

    await tx.puckReusableUsage.deleteMany({
      where: { documentId: params.documentId, usageScope: params.scope, refType: "GLOBAL_REF" },
    });

    if (nextIds.length > 0) {
      const valid = await tx.puckReusableItem.findMany({
        where: { id: { in: nextIds }, kind: "GLOBAL_SECTION" },
        select: { id: true },
      });
      const validIds = valid.map((v) => v.id);
      if (validIds.length > 0) {
        await tx.puckReusableUsage.createMany({
          data: validIds.map((reusableId) => ({
            reusableId,
            refType: "GLOBAL_REF",
            usageScope: params.scope,
            documentId: params.documentId,
            pageTitle: params.pageTitle ?? null,
            pageStatus: params.pageStatus ?? null,
          })),
        });
      }
    }

    if (affectedIds.size > 0) {
      const counts = await tx.puckReusableUsage.groupBy({
        by: ["reusableId"],
        where: { reusableId: { in: Array.from(affectedIds) } },
        _count: { id: true },
      });
      const byId = new Map(counts.map((c) => [c.reusableId, c._count.id]));
      for (const reusableId of affectedIds) {
        await tx.puckReusableItem.updateMany({
          where: { id: reusableId },
          data: { usageCount: byId.get(reusableId) ?? 0 },
        });
      }
    }
  },

  /**
   * Creates an independent page draft from a reusable PAGE_TEMPLATE.
   * Strips template slugs, canonical URLs, published status & revision history.
   */
  async instantiateTemplateToDraft(
    actor: AuthUser,
    templateId: string,
    input: { title?: string; slug?: string } = {},
  ) {
    const tpl = await prisma.puckReusableItem.findUnique({ where: { id: templateId } });
    if (!tpl || tpl.kind !== "PAGE_TEMPLATE") {
      throw AppError.notFound("Page template not found.");
    }
    const sourceData = ensureEnvelope(tpl.publishedData ?? tpl.workingData, tpl.title);
    const title = input.title?.trim() || `${tpl.title} Draft`;
    const newData: PageBuilderData = {
      root: { props: stripPageSpecificRootProps(sourceData.root.props, title) },
      content: cloneNodesWithNewIds(sourceData.content, "page"),
    };
    const slug = input.slug?.trim()
      ? toReusableSlug(input.slug)
      : `puck-draft-${randomUUID().slice(0, 12)}`;

    const created = await prisma.$transaction(async (tx) => {
      const doc = await tx.informationDocument.create({
        data: {
          slug,
          kind: "LANDING",
          audience: "PUBLIC",
          status: "DRAFT",
          approvalStatus: "PENDING",
          publishedAt: null,
          translations: {
            create: {
              locale: "en",
              title,
              excerpt: tpl.description || "",
            },
          },
        },
      });
      const layout = await tx.informationPageLayout.create({
        data: {
          documentId: doc.id,
          schemaVersion: COMPONENT_SCHEMA_VERSION,
          templateId: tpl.slug,
          workingData: toJson(newData),
          version: 1,
          latestRevisionNumber: 1,
          hasUnpublishedChanges: true,
          createdById: actor.id,
          updatedById: actor.id,
        },
      });
      await tx.informationPageRevision.create({
        data: {
          layoutId: layout.id,
          revisionNumber: 1,
          schemaVersion: COMPONENT_SCHEMA_VERSION,
          templateId: tpl.slug,
          action: "INIT",
          title,
          summary: `Created from template "${tpl.title}"`,
          data: toJson(newData),
          statusSnapshot: "DRAFT",
          createdById: actor.id,
        },
      });
      await tx.puckReusableUsage.create({
        data: {
          reusableId: tpl.id,
          refType: "TEMPLATE_SOURCE",
          usageScope: "DRAFT",
          documentId: doc.id,
          pageTitle: title,
          pageStatus: "DRAFT",
        },
      });
      await tx.puckReusableItem.update({
        where: { id: tpl.id },
        data: { usageCount: { increment: 1 } },
      });
      await this.syncPageGlobalUsage(tx, {
        documentId: doc.id,
        data: newData,
        scope: "DRAFT",
        pageTitle: title,
        pageStatus: "DRAFT",
      });
      return { documentId: doc.id, layoutId: layout.id, slug: doc.slug, title, data: newData };
    });

    await auditService.record({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "PUCK_CREATE_FROM_TEMPLATE",
      resourceType: "InformationDocument",
      resourceId: created.documentId,
      description: `Created draft "${title}" from template "${tpl.title}"`,
      metadata: { templateId: tpl.id, templateSlug: tpl.slug, title },
    });

    return created;
  },

  /**
   * Batched resolution of GlobalSection references in a single database query.
   * Draft global edits NEVER leak to public callers!
   */
  async batchResolveGlobalSections(
    ids: string[],
    opts: { mode: "public" | "admin_preview"; locale?: string },
  ): Promise<Record<string, ResolvedGlobalSection>> {
    const unique = Array.from(new Set(ids.filter(Boolean)));
    if (unique.length === 0) return {};
    await ensureReusableTablesReady();

    const rows = await prisma.puckReusableItem.findMany({
      where: { id: { in: unique }, kind: "GLOBAL_SECTION" },
      select: {
        id: true,
        slug: true,
        title: true,
        status: true,
        version: true,
        publishedRevisionId: true,
        hasUnpublishedChanges: true,
        workingData: true,
        publishedData: true,
        translations: true,
      },
    });

    const out: Record<string, ResolvedGlobalSection> = {};
    for (const row of rows) {
      if (opts.mode === "public") {
        // Strictly ignore unpublished / archived / draft-only sections on public pages
        if (row.status !== "PUBLISHED" || !row.publishedData) continue;
        const env = ensureEnvelope(row.publishedData, row.title);
        out[row.id] = {
          id: row.id,
          slug: row.slug,
          title: row.title,
          status: row.status,
          version: row.version,
          publishedRevisionId: row.publishedRevisionId,
          hasUnpublishedChanges: false,
          isDraftPreview: false,
          nodes: applyLocaleOverrides(env.content, row.translations, opts.locale || "en"),
        };
      } else {
        const useWorking = Boolean(row.workingData);
        const raw = useWorking ? row.workingData : row.publishedData;
        if (!raw) continue;
        const env = ensureEnvelope(raw, row.title);
        out[row.id] = {
          id: row.id,
          slug: row.slug,
          title: row.title,
          status: row.status,
          version: row.version,
          publishedRevisionId: row.publishedRevisionId,
          hasUnpublishedChanges: row.hasUnpublishedChanges,
          isDraftPreview: row.hasUnpublishedChanges || row.status !== "PUBLISHED",
          nodes: applyLocaleOverrides(env.content, row.translations, opts.locale || "en"),
        };
      }
    }
    return out;
  },

  /**
   * Detaches a single GlobalSection node from a page's working draft, converting it
   * into an independent local clone without modifying the shared global section.
   */
  async detachGlobalSectionInPage(
    actor: AuthUser,
    documentId: string,
    nodeId: string,
    globalSectionId: string,
    expectedVersion?: number,
  ) {
    const layout = await prisma.informationPageLayout.findUnique({
      where: { documentId },
      include: { document: { select: { status: true, translations: { where: { locale: "en" }, select: { title: true } } } } },
    });
    if (!layout) throw AppError.notFound("Page layout not found.");
    if (expectedVersion !== undefined && layout.version !== expectedVersion) {
      throw AppError.conflict("Stale page version. Reload before detaching.");
    }
    const section = await prisma.puckReusableItem.findFirst({
      where: { id: globalSectionId, kind: "GLOBAL_SECTION" },
    });
    if (!section) throw AppError.notFound("Global section not found.");

    const replacementSource = ensureEnvelope(section.publishedData ?? section.workingData, section.title);
    const pageData = ensureEnvelope(layout.workingData, layout.document.translations[0]?.title || "Page");
    const { nodes: nextContent, replaced } = replaceGlobalNodeWithClone(
      pageData.content,
      nodeId,
      replacementSource.content,
    );
    if (!replaced) {
      throw AppError.notFound("GlobalSection node not found on this page.");
    }
    const nextData: PageBuilderData = { ...pageData, content: nextContent };

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.informationPageLayout.update({
        where: { documentId },
        data: {
          workingData: toJson(nextData),
          version: { increment: 1 },
          hasUnpublishedChanges: true,
          updatedById: actor.id,
        },
      });
      await this.syncPageGlobalUsage(tx, {
        documentId,
        data: nextData,
        scope: "DRAFT",
        pageTitle: pageData.root.props?.title || layout.document.translations[0]?.title || null,
        pageStatus: layout.document.status,
      });
      return saved;
    });

    await auditService.record({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "PUCK_DETACH_GLOBAL_SECTION",
      resourceType: "InformationPageLayout",
      resourceId: documentId,
      description: `Detached global section "${section.title}" on page ${documentId}`,
      metadata: { globalSectionId, nodeId },
    });

    return { documentId, version: updated.version, data: nextData };
  },
};
