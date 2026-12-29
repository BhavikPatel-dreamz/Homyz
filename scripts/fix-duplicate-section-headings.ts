/**
 * Idempotent remediation script for duplicate leading heading blocks inside
 * `InformationSectionTranslation.content` (caused by legacy
 * `scripts/structure-imported-information.ts` keeping `blocks: [block]`).
 *
 * Default mode is --dry-run (strictly read-only Postgres transaction).
 * Write mode (--commit) refuses to touch any database unless
 * `INFORMATION_FIX_TARGET_URL === DATABASE_URL` AND rejects remote hosts
 * unless `--allow-authorized-target` is explicitly passed.
 *
 * Usage:
 *   npx tsx --env-file=.env scripts/fix-duplicate-section-headings.ts --dry-run
 *   INFORMATION_FIX_TARGET_URL=postgresql://... npx tsx scripts/fix-duplicate-section-headings.ts --commit
 */
import { writeFileSync } from "node:fs";
import { Prisma, PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import {
  inlinePlainText,
  normalizeInformationHeading,
  stripDuplicateLeadingHeading,
  type InformationBlock,
} from "../lib/information/content";

async function main() {
  const args = process.argv.slice(2);
  const commit = args.includes("--commit");
  const allowRemote = args.includes("--allow-authorized-target");
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required.");

  if (commit) {
    const targetUrl = process.env.INFORMATION_FIX_TARGET_URL;
    if (!targetUrl || targetUrl !== connectionString) {
      throw new Error("Refusing write: set INFORMATION_FIX_TARGET_URL to match DATABASE_URL.");
    }
    const parsed = new URL(connectionString);
    const isLocal = ["127.0.0.1", "localhost", "::1"].includes(parsed.hostname);
    if (!isLocal && !allowRemote) {
      throw new Error("Refusing write to non-local host without explicit --allow-authorized-target.");
    }
  }

  const pool = new Pool({ connectionString, max: 2 });
  if (!commit) {
    await pool.query("SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY");
  }
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  try {
    const rows = await prisma.informationSectionTranslation.findMany({
      include: {
        section: {
          include: {
            document: {
              select: { id: true, slug: true, kind: true, status: true, sourceDocumentNumber: true },
            },
          },
        },
      },
      orderBy: [{ section: { document: { slug: "asc" } } }, { section: { displayOrder: "asc" } }, { locale: "asc" }],
    });

    const changes: Array<{
      translationId: string;
      documentId: string;
      slug: string;
      kind: string;
      sourceDocumentNumber: string | null;
      sectionKey: string;
      locale: string;
      heading: string;
      removedHeadingBlocks: string[];
      beforeBlockCount: number;
      afterBlockCount: number;
    }> = [];

    for (const row of rows) {
      if (!row.heading) continue;
      const blocks = Array.isArray(row.content) ? (row.content as InformationBlock[]) : [];
      const cleaned = stripDuplicateLeadingHeading(row.heading, blocks);
      if (cleaned.length === blocks.length) continue;

      const removed = blocks.slice(0, blocks.length - cleaned.length).map((b) =>
        b.type === "heading" ? inlinePlainText(b.content) : b.type,
      );

      changes.push({
        translationId: row.id,
        documentId: row.section.document.id,
        slug: row.section.document.slug,
        kind: row.section.document.kind,
        sourceDocumentNumber: row.section.document.sourceDocumentNumber,
        sectionKey: row.section.key,
        locale: row.locale,
        heading: row.heading,
        removedHeadingBlocks: removed,
        beforeBlockCount: blocks.length,
        afterBlockCount: cleaned.length,
      });

      if (commit) {
        // Double-check every removed block is strictly a duplicate heading
        for (const block of blocks.slice(0, blocks.length - cleaned.length)) {
          if (
            block.type !== "heading" ||
            normalizeInformationHeading(inlinePlainText(block.content)) !== normalizeInformationHeading(row.heading)
          ) {
            throw new Error(`Safety abort on ${row.id}: non-duplicate block encountered.`);
          }
        }
        await prisma.informationSectionTranslation.update({
          where: { id: row.id },
          data: { content: cleaned as unknown as Prisma.InputJsonValue },
        });
      }
    }

    const touchedDocs = new Set(changes.map((c) => c.documentId));
    const report = {
      generatedAt: new Date().toISOString(),
      mode: commit ? "commit" : "dry_run",
      scannedSectionTranslations: rows.length,
      affectedDocuments: touchedDocs.size,
      affectedSections: changes.length,
      changes,
    };

    const outPath = commit
      ? "artifacts/duplicate-headings-remediation-commit.json"
      : "artifacts/duplicate-headings-remediation-dry-run.json";
    writeFileSync(outPath, JSON.stringify(report, null, 2));
    console.log(JSON.stringify({
      mode: report.mode,
      scannedSectionTranslations: report.scannedSectionTranslations,
      affectedDocuments: report.affectedDocuments,
      affectedSections: report.affectedSections,
      logPath: outPath,
    }, null, 2));
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Duplicate-heading remediation failed:", err);
  process.exit(1);
});

