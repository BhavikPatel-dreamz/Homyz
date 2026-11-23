import { nanoid } from "nanoid";
import { prisma } from "@/lib/db/prisma";
import type { AuthUser } from "@/lib/auth/types";
import {
  type HomepageSectionsConfiguration,
  parseHomepageSectionsConfiguration,
  validateHomepageSectionsConfiguration,
} from "@/lib/cms/section-registry";
import { invalidateHomepagePropertySectionsCache } from "@/lib/cms/cache";
import type { JsonValue } from "@prisma/client/runtime/client";

export const HOMEPAGE_PROPERTY_SECTIONS_KEY = "homepage-property-sections";

type HomepageRecord = {
  id: string;
  title: string;
  draftRevisionId: string | null;
  publishedRevisionId: string | null;
  publishedAt: Date | null;
  updatedAt: Date;
  CmsHomepageRevision: Array<{
    id: string;
    revisionNumber: number;
    configuration: unknown;
    createdAt: Date;
  }>;
};

function parseConfiguration(value: unknown): HomepageSectionsConfiguration {
  return parseHomepageSectionsConfiguration(value);
}

function summarize(homepage: HomepageRecord | null) {
  if (!homepage) {
    return {
      exists: false,
      status: "UNCONFIGURED" as const,
      draftConfiguration: { sections: [] },
      publishedConfiguration: null,
      draftRevisionNumber: null,
      publishedRevisionNumber: null,
      publishedAt: null,
    };
  }

  const draft = homepage.CmsHomepageRevision.find((revision) => revision.id === homepage.draftRevisionId) || null;
  const published = homepage.CmsHomepageRevision.find((revision) => revision.id === homepage.publishedRevisionId) || null;
  return {
    exists: true,
    status: published ? "PUBLISHED" as const : "DRAFT" as const,
    draftConfiguration: parseConfiguration(draft?.configuration || published?.configuration || { sections: [] }),
    publishedConfiguration: published ? parseConfiguration(published.configuration) : null,
    draftRevisionNumber: draft?.revisionNumber ?? null,
    publishedRevisionNumber: published?.revisionNumber ?? null,
    publishedAt: homepage.publishedAt,
  };
}

async function findHomepage() {
  return prisma.cmsHomepage.findUnique({
    where: { key: HOMEPAGE_PROPERTY_SECTIONS_KEY },
    include: {
      CmsHomepageRevision: {
        orderBy: { revisionNumber: "desc" },
      },
    },
  }) as Promise<HomepageRecord | null>;
}

async function createRevision(params: {
  actor: AuthUser;
  configuration: HomepageSectionsConfiguration;
  changeSummary?: string;
  publish: boolean;
  expectedRevisionNumber?: number;
}) {
  const homepage = await findHomepage();
  const currentRevisionNumber = homepage?.CmsHomepageRevision[0]?.revisionNumber ?? 0;
  if (
    typeof params.expectedRevisionNumber === "number" &&
    params.expectedRevisionNumber !== currentRevisionNumber
  ) {
    throw new Error("This homepage configuration has changed. Refresh and try again.");
  }

  const now = new Date();
  const homepageId = homepage?.id || `cms_home_${nanoid(18)}`;
  const revisionId = `cms_home_rev_${nanoid(18)}`;
  const revisionNumber = currentRevisionNumber + 1;

  await prisma.$transaction(async (tx) => {
    if (!homepage) {
      await tx.cmsHomepage.create({
        data: {
          id: homepageId,
          key: HOMEPAGE_PROPERTY_SECTIONS_KEY,
          title: "Homepage property sections",
          createdById: params.actor.id,
          updatedById: params.actor.id,
          updatedAt: now,
        },
      });
    }

    await tx.cmsHomepageRevision.create({
      data: {
        id: revisionId,
        homepageId,
        revisionNumber,
        configuration: params.configuration as unknown as import("@prisma/client/runtime/client").InputJsonValue,
        changeSummary: params.changeSummary || (params.publish ? "Published homepage section changes" : "Saved homepage section draft"),
        createdById: params.actor.id,
      },
    });

    await tx.cmsHomepage.update({
      where: { id: homepageId },
      data: {
        draftRevisionId: revisionId,
        updatedById: params.actor.id,
        updatedAt: now,
        ...(params.publish
          ? {
              publishedRevisionId: revisionId,
              publishedById: params.actor.id,
              publishedAt: now,
            }
          : {}),
      },
    });
  });

  if (params.publish) await invalidateHomepagePropertySectionsCache();
  return summarize(await findHomepage());
}

class HomepageSectionsService {
  async getAdminState() {
    return summarize(await findHomepage());
  }

  async getPublishedConfiguration(): Promise<HomepageSectionsConfiguration | null> {
    const homepage = await findHomepage();
    const published = homepage?.CmsHomepageRevision.find((revision) => revision.id === homepage.publishedRevisionId);
    return published ? parseConfiguration(published.configuration) : null;
  }

  async saveDraft(
    actor: AuthUser,
    configurationInput: unknown,
    options: { changeSummary?: string; expectedRevisionNumber?: number } = {},
  ) {
    return createRevision({
      actor,
      configuration: validateHomepageSectionsConfiguration(configurationInput),
      changeSummary: options.changeSummary,
      expectedRevisionNumber: options.expectedRevisionNumber,
      publish: false,
    });
  }

  async publish(
    actor: AuthUser,
    configurationInput: unknown,
    options: { changeSummary?: string; expectedRevisionNumber?: number } = {},
  ) {
    return createRevision({
      actor,
      configuration: validateHomepageSectionsConfiguration(configurationInput),
      changeSummary: options.changeSummary,
      expectedRevisionNumber: options.expectedRevisionNumber,
      publish: true,
    });
  }

  async unpublish(actor: AuthUser) {
    const homepage = await findHomepage();
    if (!homepage?.publishedRevisionId) throw new Error("Homepage property sections are not published.");
    await prisma.cmsHomepage.update({
      where: { id: homepage.id },
      data: {
        publishedRevisionId: null,
        publishedAt: null,
        publishedById: null,
        updatedById: actor.id,
        updatedAt: new Date(),
      },
    });
    await invalidateHomepagePropertySectionsCache();
    return summarize(await findHomepage());
  }
}

export const homepageSectionsService = new HomepageSectionsService();
