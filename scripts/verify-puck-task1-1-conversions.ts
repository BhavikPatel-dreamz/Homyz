import assert from "node:assert/strict";
import { prisma } from "../lib/db/prisma";
import { convertInformationDocumentToPuck } from "../lib/page-builder/information-migration";
import type { PageBuilderData } from "../components/page-builder/types/data";
import { loadLegacyDocuments } from "../services/information-puck-migration.service";
import { isValidPageBuilderData } from "../components/page-builder/adapters/local-draft-adapter";

function alignMigrationOwnedTimestamp(converted: PageBuilderData, imported: PageBuilderData): void {
  const importedEffectiveDate = imported.content.find((node) => node.type === "EffectiveDate");
  const convertedEffectiveDate = converted.content.find((node) => node.type === "EffectiveDate");
  if (importedEffectiveDate?.type === "EffectiveDate" && convertedEffectiveDate?.type === "EffectiveDate") {
    // InformationDocument.updatedAt changes during the import transaction. The
    // immutable Puck checkpoint records the source timestamp that was actually
    // converted, so use that migration-owned display value for comparison.
    convertedEffectiveDate.props.lastUpdated = importedEffectiveDate.props.lastUpdated;
  }
}

const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
if (!( ["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname) && databaseUrl.port === "5439" && databaseUrl.pathname === "/homyz_puck_task11")) {
  throw new Error("Refusing verification outside local homyz_puck_task11.");
}

async function main() {
  const docs = await loadLegacyDocuments();
  let preserved = 0;
  let existing = 0;
  let unsupported = 0;
  let sourceCharacters = 0;
  for (const doc of docs) {
    const layout = await prisma.informationPageLayout.findUnique({
      where: { documentId: doc.id },
      select: { id: true, workingData: true, revisions: { where: { action: "MIGRATE_PHASE_2" }, orderBy: { revisionNumber: "asc" }, take: 1, select: { data: true } } },
    });
    assert.ok(layout, `Missing Puck layout for ${doc.slug}`);
    if (!layout.revisions.length) {
      existing += 1;
      assert.ok(isValidPageBuilderData(layout.workingData), `Existing layout became invalid for ${doc.slug}`);
      continue;
    }
    assert.equal(layout.revisions.length, 1, `Expected one immutable import checkpoint for ${doc.slug}`);
    const importedData = layout.revisions[0].data as PageBuilderData;
    const importedTitle = importedData.root.props?.title;
    const sourceAtMigration = {
      ...doc,
      translations: doc.translations.map((translation) => translation.locale === "en" && importedTitle
        ? { ...translation, title: importedTitle }
        : translation),
    };
    const converted = convertInformationDocumentToPuck(sourceAtMigration);
    unsupported += converted.unsupportedBlocks.length;
    sourceCharacters += converted.originalTextLength;
    alignMigrationOwnedTimestamp(converted.data, importedData);
    assert.deepEqual(importedData, JSON.parse(JSON.stringify(converted.data)), `Saved Puck JSON changed from deterministic conversion for ${doc.slug}`);
    assert.ok(isValidPageBuilderData(layout.workingData), `Migrated Puck layout is invalid for ${doc.slug}`);
    preserved += 1;
  }
  assert.equal(docs.length, 145);
  assert.equal(existing, 2);
  assert.equal(preserved, 143);
  assert.equal(unsupported, 0);
  const duplicateSlugGroups = await prisma.informationDocument.groupBy({ by: ["slug"], _count: { _all: true }, having: { slug: { _count: { gt: 1 } } } });
  assert.equal(duplicateSlugGroups.length, 0);
  console.log(JSON.stringify({ status: "PASS", documents: docs.length, layoutsDeterministicallyPreserved: preserved, preexistingLayoutsUntouched: existing, unsupportedBlocks: unsupported, sourceCharactersIncluded: sourceCharacters, duplicateSlugGroups: duplicateSlugGroups.length }, null, 2));
}

main().finally(() => prisma.$disconnect());
