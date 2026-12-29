import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { prisma } from "../lib/db/prisma";
import { Prisma } from "../generated/prisma/client";
import { informationCardPath } from "../lib/information/paths";
const url = new URL(process.env.DATABASE_URL ?? "");
assert.ok(url.hostname === "127.0.0.1" && url.port === "5439" && url.pathname === "/homyz_puck_task11", "Isolated local database required");
async function main() {
  const fixtures = JSON.parse(await (await import("node:fs/promises")).readFile("artifacts/task21/browser-results.json", "utf8"));
  const documents = await prisma.informationDocument.findMany({ where: { slug: { in: fixtures.results.map((r: { slug: string }) => r.slug) } }, include: { pageLayout: true, categories: { include: { category: true } } } });
  const host = documents.find(d => d.slug === "hosting-resources")!;
  const results = [];
  try {
    for (const document of documents) await prisma.informationPageLayout.update({ where: { documentId: document.id }, data: { publishedRevisionId: null } });
    await prisma.informationDocument.update({ where: { id: host.id }, data: { metadata: Prisma.DbNull } });
    for (const document of documents) {
      const path = informationCardPath({ ...document, categorySlug: document.categories[0]?.category.slug });
      const response = await fetch(`http://127.0.0.1:3001${path}`);
      assert.equal(response.status, 200, path);
      const html = await response.text(); assert.ok(!html.includes('class="homyz-puck-public-root"'), `${path}: expected source fallback`);
      assert.match(html, /<h1/);
      if (document.kind === "ARTICLE") {
        const root = document.audience === "HOST" ? "/hosting-resources" : "/help";
        const legacy = await fetch(`http://127.0.0.1:3001${root}/${document.slug}`, { redirect: "manual" });
        if (legacy.status === 308) assert.equal(legacy.headers.get("location"), path);
        else {
          assert.equal(legacy.status, 200);
          const redirectHtml = await legacy.text();
          assert.ok(redirectHtml.includes('http-equiv="refresh"') && redirectHtml.includes(`url=${path}`), "Streaming redirects must emit a canonical meta redirect");
        }
      }
      results.push({ path, fallback: "PASS" });
      if (document.categories[0]) {
        const base = document.audience === "HOST" ? "/hosting-resources" : "/help";
        assert.equal((await fetch(`http://127.0.0.1:3001${base}/${document.categories[0].category.slug}`)).status, 200);
      }
    }
    for (const query of ["", "zzz-task21-no-result-zzz"]) {
      const response = await fetch(`http://127.0.0.1:3001/hosting-resources/search?q=${query}`); assert.equal(response.status, 200);
      assert.match(await response.text(), /Search hosting resources/);
    }
  } finally {
    await prisma.informationDocument.update({ where: { id: host.id }, data: { metadata: host.metadata === null ? Prisma.DbNull : host.metadata as Prisma.InputJsonValue } });
    for (const document of documents) await prisma.informationPageLayout.update({ where: { documentId: document.id }, data: { publishedRevisionId: document.pageLayout!.publishedRevisionId } });
  }
  await writeFile("artifacts/task21/fallback-results.json", JSON.stringify({ status: "PASS", results, metadataAbsent: "hosting landing/category/search/article supported; publish pointers and metadata restored" }, null, 2));
  console.log(JSON.stringify(results, null, 2));
}
main().finally(() => prisma.$disconnect());
