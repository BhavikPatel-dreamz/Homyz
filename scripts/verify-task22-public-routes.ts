import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { prisma } from "../lib/db/prisma";
import { informationDocumentHref } from "../services/information-public.service";
const target = new URL(process.env.DATABASE_URL ?? "");
assert.ok(target.hostname === "127.0.0.1" && target.port === "5439" && target.pathname === "/homyz_puck_task11", "Disposable local test DB only");
const base = "http://127.0.0.1:3001";
async function main() {
  const docs = await prisma.informationDocument.findMany({ include: { categories: { include: { category: true } }, pageLayout: { select: { publishedRevisionId: true } } }, orderBy: { slug: "asc" } });
  const isPublished = (doc: typeof docs[number]) => doc.status === "PUBLISHED" && doc.approvalStatus === "APPROVED" && !!doc.publishedAt && doc.publishedAt <= new Date();
  const publishedPaths = new Set(docs.filter(isPublished).map(informationDocumentHref).filter((path): path is string => Boolean(path)));
  const results: Array<{ slug: string; path: string; status: number; puck: boolean; expectedPublic: boolean; routeHasPublishedOwner: boolean; canonical: string | null }> = [];
  for (const doc of docs) {
    const path = informationDocumentHref(doc);
    assert.ok(path);
    const expectedPublic = isPublished(doc);
    const routeHasPublishedOwner = publishedPaths.has(path);
    const response = await fetch(base + path, { redirect: "follow", headers: { Accept: "text/html" } });
    const html = await response.text();
    const puck = html.includes("homyz-puck-public-root");
    const canonical = html.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/)?.[1] ?? null;
    results.push({ slug: doc.slug, path, status: response.status, puck, expectedPublic, routeHasPublishedOwner, canonical });
  }
  const failures = results.filter(result => result.routeHasPublishedOwner ? result.status !== 200 || !result.puck : result.puck);
  const summary = { status: failures.length ? "FAIL" : "PASS", inspected: results.length, publicExpected: results.filter(r => r.expectedPublic).length, nonpublicExpected: results.filter(r => !r.expectedPublic).length, failures, results };
  await mkdir("artifacts/task22", { recursive: true });
  await writeFile("artifacts/task22/all-public-routes.json", JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ ...summary, results: undefined }, null, 2));
  assert.equal(failures.length, 0);
}
main().finally(() => prisma.$disconnect());
