import { Client } from "pg";

const remoteUrl = process.env.DATABASE_URL;
const localUrl = "postgresql://postgres:phase12_local_only@127.0.0.1:5439/homyz_puck_phase12";
if (!remoteUrl) throw new Error("DATABASE_URL required (read-only source).");
if (remoteUrl.includes("homyz_puck_phase12")) throw new Error("Remote and local URLs must differ.");

const TABLES = [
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
];

async function main() {
  const src = new Client({ connectionString: remoteUrl });
  const dst = new Client({ connectionString: localUrl });
  await src.connect();
  await dst.connect();

  try {
    // Strictly read-only session on remote!
    await src.query("SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY");
    const stats = {};

    for (const table of TABLES) {
      const colsRes = await dst.query(
        `SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`,
        [table],
      );
      const colMeta = colsRes.rows;
      const colNames = colMeta.map((c) => c.column_name);
      const quotedCols = colNames.map((n) => `"${n}"`).join(", ");

      const srcRows = (await src.query(`SELECT ${quotedCols} FROM "${table}"`)).rows;
      let inserted = 0;
      const deferredSelfFks = [];

      for (const row of srcRows) {
        if (table === "InformationCategory" && row.parentId) {
          deferredSelfFks.push({ id: row.id, col: "parentId", val: row.parentId });
        }
        if (table === "InformationDocument" && row.previousPublishedVersionId) {
          deferredSelfFks.push({ id: row.id, col: "previousPublishedVersionId", val: row.previousPublishedVersionId });
        }
        const vals = colNames.map((col, idx) => {
          if (table === "InformationCategory" && col === "parentId") return null;
          if (table === "InformationDocument" && (col === "previousPublishedVersionId" || col === "heroMediaAssetId")) return null;
          if (table === "InformationSection" && col === "imageMediaAssetId") return null;
          const v = row[col];
          if (v !== null && v !== undefined && (colMeta[idx].data_type === "json" || colMeta[idx].data_type === "jsonb")) {
            return JSON.stringify(v);
          }
          return v;
        });
        const placeholders = colNames.map((_, idx) => `$${idx + 1}`).join(", ");
        const res = await dst.query(
          `INSERT INTO "${table}" (${quotedCols}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`,
          vals,
        );
        inserted += res.rowCount ?? 0;
      }
      for (const patch of deferredSelfFks) {
        await dst.query(`UPDATE "${table}" SET "${patch.col}" = $1 WHERE id = $2 AND EXISTS (SELECT 1 FROM "${table}" WHERE id = $1)`, [patch.val, patch.id]);
      }
      stats[table] = { sourceRows: srcRows.length, inserted };
    }

    console.log(JSON.stringify({ status: "PASS", stats }, null, 2));
  } finally {
    await src.end();
    await dst.end();
  }
}

main().catch((err) => {
  console.error("Clone failed:", err);
  process.exit(1);
});
