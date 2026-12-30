import { createHash } from "node:crypto";
import { Client } from "pg";

const sourceUrl = process.env.DATABASE_URL;
const testUrl = process.env.TEST_DATABASE_URL;
if (!sourceUrl || !testUrl) throw new Error("DATABASE_URL and TEST_DATABASE_URL are required.");
const testTarget = new URL(testUrl);
if (!["localhost", "127.0.0.1", "::1"].includes(testTarget.hostname) || testTarget.port !== "5439" || testTarget.pathname !== "/homyz_puck_task11") {
  throw new Error("Refusing to inspect a non-test destination.");
}

function hash(value) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

async function tableColumns(client, table) {
  return (await client.query("SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name=$1", [table])).rows.map((row) => row.column_name);
}

async function main() {
  const source = new Client({ connectionString: sourceUrl });
  const test = new Client({ connectionString: testUrl });
  await source.connect();
  await test.connect();
  try {
    await source.query("SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY");
    const sourceColumns = new Set(await tableColumns(source, "InformationPageLayout"));
    const testColumns = new Set(await tableColumns(test, "InformationPageLayout"));
    const comparedColumns = ["documentId", "templateId", "workingData", "version", "latestRevisionNumber", "publishedRevisionId", "hasUnpublishedChanges", "lastPublishedAt", "unpublishedAt", "scheduledPublishAt", "scheduledStatus"].filter((column) => sourceColumns.has(column) && testColumns.has(column));
    const columnSql = comparedColumns.map((column) => `"${column}"`).join(", ");
    const sourceLayouts = (await source.query(`SELECT ${columnSql} FROM "InformationPageLayout" ORDER BY "documentId"`)).rows;
    const testLayouts = await test.query(`SELECT ${columnSql} FROM "InformationPageLayout" ORDER BY "documentId"`);
    if (sourceLayouts.length !== 2) throw new Error(`Expected 2 source layouts, found ${sourceLayouts.length}.`);
    const testByDocument = new Map(testLayouts.rows.map((row) => [row.documentId, row]));
    const layoutResults = sourceLayouts.map((sourceRow) => {
      const testRow = testByDocument.get(sourceRow.documentId);
      if (!testRow) throw new Error(`Missing cloned Puck layout ${sourceRow.documentId}.`);
      if (hash(sourceRow) !== hash(testRow)) throw new Error(`Existing layout data changed for ${sourceRow.documentId}.`);
      return { documentId: sourceRow.documentId, contentSha256: hash(sourceRow), unchanged: true };
    });

    const sourceRevisionColumns = new Set(await tableColumns(source, "InformationPageRevision"));
    const testRevisionColumns = new Set(await tableColumns(test, "InformationPageRevision"));
    const layoutIds = sourceLayouts.map((row) => row.documentId);
    const revisionFields = ["revisionNumber", "schemaVersion", "templateId", "data", "action", "title", "summary", "settingsSnapshot", "translationsSnapshot", "statusSnapshot", "previousRevisionId", "createdAt"].filter((column) => sourceRevisionColumns.has(column) && testRevisionColumns.has(column));
    const revisionSql = revisionFields.map((column) => `r."${column}"`).join(", ");
    const revisionQuery = `SELECT l."documentId", ${revisionSql} FROM "InformationPageRevision" r JOIN "InformationPageLayout" l ON l."id" = r."layoutId" WHERE l."documentId" = ANY($1) ORDER BY l."documentId", r."revisionNumber"`;
    const sourceRevisions = (await source.query(revisionQuery, [layoutIds])).rows;
    const testRevisions = (await test.query(revisionQuery, [layoutIds])).rows;
    if (sourceRevisions.length !== testRevisions.length || hash(sourceRevisions) !== hash(testRevisions)) throw new Error("Existing Puck revision snapshots changed during test migration.");
    console.log(JSON.stringify({ status: "PASS", sourceReadOnly: true, layouts: layoutResults, revisionCount: sourceRevisions.length, revisionsSha256: hash(sourceRevisions) }, null, 2));
  } finally {
    await source.end();
    await test.end();
  }
}

main().catch((error) => {
  console.error("Existing Puck layout verification failed:", error);
  process.exitCode = 1;
});
