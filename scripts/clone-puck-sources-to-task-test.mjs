import { Client } from "pg";

const remoteUrl = process.env.DATABASE_URL;
const testUrl = process.env.TEST_DATABASE_URL;
if (!remoteUrl || !testUrl) throw new Error("DATABASE_URL and TEST_DATABASE_URL are required.");
const target = new URL(testUrl);
if (!["localhost", "127.0.0.1", "::1"].includes(target.hostname) || target.port !== "5439" || target.pathname !== "/homyz_puck_task11") {
  throw new Error("Refusing to write: TEST_DATABASE_URL must be loopback:5439/homyz_puck_task11.");
}
if (remoteUrl === testUrl) throw new Error("Source and test database URLs must differ.");

const INFO_TABLES = [
  "InformationCategory",
  "InformationCategoryTranslation",
  "InformationDocument",
  "InformationDocumentTranslation",
  "InformationSection",
  "InformationSectionTranslation",
  "InformationDocumentCategory",
  "InformationDocumentRelation",
  "InformationFaq",
  "InformationFaqTranslation",
  "InformationAttachment",
  "PageSettings",
  "InformationPageLayout",
  "InformationPageRevision",
];
const CMS_TABLES = ["CmsMediaAsset", "CmsContent", "CmsContentVersion", "CmsPublication", "CmsMediaReference"];
const actorId = "puck-task1-1-test-admin";

async function columns(client, table) {
  const result = await client.query(
    "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position",
    [table],
  );
  return result.rows;
}

function localizeActors(table, row) {
  if (table === "InformationPageLayout") {
    for (const field of ["createdById", "updatedById", "lastPublishedById"]) if (field in row) row[field] = row[field] ? actorId : null;
  }
  if (table === "InformationPageRevision" && "createdById" in row) row.createdById = actorId;
  if (table === "PageSettings") {
    if ("createdById" in row) row.createdById = actorId;
    if ("updatedById" in row) row.updatedById = actorId;
  }
  if (table === "CmsMediaAsset" && "uploadedById" in row) row.uploadedById = null;
  if (table === "CmsMediaAsset" && "uploaderId" in row) row.uploaderId = null;
  if (table === "CmsContent" && "createdById" in row) row.createdById = null;
  if (table === "CmsContent" && "updatedById" in row) row.updatedById = null;
  if (table === "CmsContentVersion" && "createdById" in row) row.createdById = null;
  if (table === "CmsPublication" && "publishedById" in row) row.publishedById = null;
  return row;
}

async function copyTable(source, destination, table) {
  const localColumns = await columns(destination, table);
  const remoteColumns = await columns(source, table);
  const remoteColumnNames = new Set(remoteColumns.map((column) => column.column_name));
  const usableColumns = localColumns.filter((column) => remoteColumnNames.has(column.column_name));
  if (usableColumns.length === 0) throw new Error(`No common columns found for ${table}.`);
  const names = usableColumns.map((column) => column.column_name);
  const quoted = names.map((name) => `"${name}"`).join(", ");
  const rows = (await source.query(`SELECT ${quoted} FROM "${table}"`)).rows;
  let inserted = 0;
  const deferredSelfReferences = [];
  for (const sourceRow of rows) {
    const row = localizeActors(table, { ...sourceRow });
    for (const field of table === "InformationCategory" ? ["parentId"] : table === "InformationDocument" ? ["previousPublishedVersionId"] : []) {
      if (row[field]) deferredSelfReferences.push({ id: row.id, field, value: row[field] });
      if (field in row) row[field] = null;
    }
    const values = names.map((name, index) => {
      const value = row[name];
      const dataType = usableColumns[index].data_type;
      return value !== null && value !== undefined && (dataType === "json" || dataType === "jsonb") ? JSON.stringify(value) : value;
    });
    const placeholders = names.map((_, index) => `$${index + 1}`).join(", ");
    const result = await destination.query(
      `INSERT INTO "${table}" (${quoted}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`,
      values,
    );
    inserted += result.rowCount ?? 0;
  }
  for (const patch of deferredSelfReferences) {
    await destination.query(
      `UPDATE "${table}" SET "${patch.field}"=$1 WHERE "id"=$2 AND EXISTS (SELECT 1 FROM "${table}" WHERE "id"=$1)`,
      [patch.value, patch.id],
    );
  }
  return { sourceRows: rows.length, inserted, copiedColumns: names.length };
}

async function main() {
  const source = new Client({ connectionString: remoteUrl });
  const destination = new Client({ connectionString: testUrl });
  await source.connect();
  await destination.connect();
  try {
    await source.query("SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY");
    await destination.query(
      `INSERT INTO "User" ("id", "email", "role", "status", "createdAt", "updatedAt")
       VALUES ($1, 'puck-task1-1-test-admin@example.test', 'ADMIN', 'ACTIVE', NOW(), NOW())
       ON CONFLICT ("id") DO NOTHING`,
      [actorId],
    );
    const stats = {};
    for (const table of [...INFO_TABLES.slice(0, 2), ...CMS_TABLES.slice(0, 1), ...INFO_TABLES.slice(2, 12), ...CMS_TABLES.slice(1), ...INFO_TABLES.slice(12)]) {
      stats[table] = await copyTable(source, destination, table);
    }
    console.log(JSON.stringify({ status: "PASS", sourceReadOnly: true, destination: "local homyz_puck_task11", actorId, stats }, null, 2));
  } finally {
    await source.end();
    await destination.end();
  }
}

main().catch((error) => {
  console.error("Isolated source clone failed:", error);
  process.exitCode = 1;
});
