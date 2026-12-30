/**
 * Guarded, idempotent updater for the existing Homyz Rewards page
 * (`guest-loyalty-and-rewards-program`, source document #37).
 *
 * Default mode is --dry-run (strictly read-only Postgres transaction).
 * Write mode (--commit) requires HOMYZ_REWARDS_TARGET_URL === DATABASE_URL
 * and rejects non-local hosts unless --allow-authorized-target is explicitly passed.
 *
 * Usage:
 *   npx tsx --env-file=.env scripts/update-homyz-rewards-page.ts --dry-run
 *   HOMYZ_REWARDS_TARGET_URL=postgresql://... npx tsx scripts/update-homyz-rewards-page.ts --commit
 */
import { Pool } from "pg";
import { Prisma, PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { isValidPageBuilderData } from "../components/page-builder/adapters/local-draft-adapter";
import { COMPONENT_SCHEMA_VERSION } from "../components/page-builder/types/schema";
import {
  buildHomyzRewardsPuckData,
  HOMYZ_REWARDS_INTRO,
  HOMYZ_REWARDS_SLUG,
  HOMYZ_REWARDS_TITLE,
} from "../lib/page-builder/homyz-rewards";

async function main() {
  const args = process.argv.slice(2);
  const commit = args.includes("--commit");
  const allowRemote = args.includes("--allow-authorized-target");
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required.");

  if (commit) {
    const targetUrl = process.env.HOMYZ_REWARDS_TARGET_URL;
    if (!targetUrl || targetUrl !== connectionString) {
      throw new Error("Refusing write: set HOMYZ_REWARDS_TARGET_URL to match DATABASE_URL.");
    }
    const parsed = new URL(connectionString);
    const isLocal = ["127.0.0.1", "localhost", "::1"].includes(parsed.hostname);
    if (!isLocal && !allowRemote) {
      throw new Error("Refusing write to non-local host without explicit --allow-authorized-target.");
    }
  }

  const data = buildHomyzRewardsPuckData();
  if (!isValidPageBuilderData(data)) {
    throw new Error("Generated Homyz Rewards Puck data failed validation.");
  }

  const pool = new Pool({ connectionString, max: 2 });
  if (!commit) await pool.query("SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY");
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  try {
    const doc = await prisma.informationDocument.findUnique({
      where: { slug: HOMYZ_REWARDS_SLUG },
      include: {
        translations: { where: { locale: "en" } },
        pageLayout: true,
        outgoingRelations: { include: { targetDocument: { select: { id: true, slug: true } } } },
      },
    });
    if (!doc) throw new Error(`Document "${HOMYZ_REWARDS_SLUG}" not found.`);

    const referralRelations = doc.outgoingRelations.filter(
      (r) => r.targetDocument.slug === "host-and-guest-referral-program" || r.targetDocument.slug === "stayelite" || r.targetDocument.slug === "referrals",
    );

    const summary = {
      mode: commit ? "commit" : "dry_run",
      documentId: doc.id,
      slug: doc.slug,
      previousExcerpt: doc.translations[0]?.excerpt ?? null,
      newExcerpt: HOMYZ_REWARDS_INTRO,
      hadPuckLayout: Boolean(doc.pageLayout),
      legacyRelationsToRemove: referralRelations.map((r) => r.targetDocument.slug),
      puckBlocks: data.content.length,
    };

    if (commit) {
      const admin = await prisma.user.findFirstOrThrow({
        where: { role: "ADMIN", status: "ACTIVE" },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });

      await prisma.$transaction(async (tx) => {
        await tx.informationDocumentTranslation.updateMany({
          where: { documentId: doc.id, locale: "en" },
          data: { title: HOMYZ_REWARDS_TITLE, excerpt: HOMYZ_REWARDS_INTRO },
        });

        for (const rel of referralRelations) {
          await tx.informationDocumentRelation.delete({
            where: {
              sourceDocumentId_targetDocumentId_kind: {
                sourceDocumentId: doc.id,
                targetDocumentId: rel.targetDocumentId,
                kind: rel.kind,
              },
            },
          });
        }

        const layout = doc.pageLayout
          ? await tx.informationPageLayout.update({
              where: { id: doc.pageLayout.id },
              data: {
                templateId: "homyz-rewards",
                schemaVersion: COMPONENT_SCHEMA_VERSION,
                workingData: data as unknown as Prisma.InputJsonValue,
                version: { increment: 1 },
                latestRevisionNumber: { increment: 1 },
                hasUnpublishedChanges: false,
                lastPublishedAt: new Date(),
                lastPublishedById: admin.id,
                updatedById: admin.id,
              },
            })
          : await tx.informationPageLayout.create({
              data: {
                documentId: doc.id,
                templateId: "homyz-rewards",
                schemaVersion: COMPONENT_SCHEMA_VERSION,
                workingData: data as unknown as Prisma.InputJsonValue,
                version: 1,
                latestRevisionNumber: 1,
                hasUnpublishedChanges: false,
                lastPublishedAt: new Date(),
                lastPublishedById: admin.id,
                updatedById: admin.id,
              },
            });

        const rev = await tx.informationPageRevision.create({
          data: {
            layoutId: layout.id,
            revisionNumber: layout.latestRevisionNumber,
            title: HOMYZ_REWARDS_TITLE,
            summary: "Updated Programs & Promotions page to Homyz Rewards only.",
            data: data as unknown as Prisma.InputJsonValue,
            createdById: admin.id,
          },
        });

        await tx.informationPageLayout.update({
          where: { id: layout.id },
          data: { publishedRevisionId: rev.id },
        });
      });
    }

    console.log(JSON.stringify(summary, null, 2));
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Homyz Rewards update failed:", err);
  process.exit(1);
});

