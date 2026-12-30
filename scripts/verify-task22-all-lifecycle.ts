import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { prisma } from "../lib/db/prisma";
import { informationPageLayoutService } from "../services/information-page-layout.service";
import { informationPageLifecycleService } from "../services/information-page-lifecycle.service";
import { resolvePublishedPuckPage } from "../services/information-puck-public.service";
import { informationDocumentHref } from "../services/information-public.service";
import type { AuthUser } from "../lib/auth/types";
import type { PageBuilderData } from "../components/page-builder/types/data";
const target = new URL(process.env.DATABASE_URL ?? "");
assert.ok(target.hostname === "127.0.0.1" && target.port === "5439" && target.pathname === "/homyz_puck_task11", "Disposable local test DB only");
async function main() {
  const admin = await prisma.user.findUniqueOrThrow({ where: { id: "puck-task1-1-test-admin" } });
  const actor: AuthUser = { id: admin.id, role: "ADMIN", email: admin.email, status: "ACTIVE", adminRoleSlug: "super_admin", permissions: ["*"] };
  const docs = await prisma.informationDocument.findMany({ include: { translations: true, categories: { include: { category: true } }, pageSettings: true, pageLayout: { select: { publishedRevisionId: true } } }, orderBy: { slug: "asc" } });
  const results = [];
  for (const doc of docs) {
    try {
      const route = informationDocumentHref(doc);
      assert.ok(route, `Missing public route mapping for ${doc.slug}`);
      const original = await informationPageLayoutService.get(doc.id);
      const beforeTranslations = structuredClone(doc.translations);
      const beforeSettings = structuredClone(doc.pageSettings);
      const previous = doc.pageLayout?.publishedRevisionId;
      const previousPage = previous ? await resolvePublishedPuckPage(doc.id, "en") : null;
      const data = structuredClone(original.data) as PageBuilderData;
      data.root.props = { ...data.root.props!, description: `${data.root.props?.description ?? ""} task22-local-${doc.id}` };
      await informationPageLayoutService.save(actor.id, doc.id, { version: original.version, data, checkpoint: true });
      const reopened = await informationPageLayoutService.get(doc.id);
      assert.deepEqual(reopened.data, data);
      const revisions = await informationPageLayoutService.revisions(doc.id);
      const preview = await informationPageLifecycleService.getRevisionPreview(doc.id, revisions[0].id);
      assert.deepEqual(preview.data, data);
      if (doc.status === "PUBLISHED" && doc.approvalStatus === "APPROVED") {
        await informationPageLifecycleService.publish(actor, doc.id, { version: reopened.version, summary: "Task 2.2 isolated lifecycle validation" });
        const publicPage = await resolvePublishedPuckPage(doc.id, "en");
        assert.ok(publicPage);
        assert.deepEqual(publicPage.data, data);
        if (previous && previousPage) assert.deepEqual((await informationPageLifecycleService.getRevisionPreview(doc.id, previous)).data, previousPage.data);
      } else {
        assert.equal((await prisma.informationPageLayout.findUniqueOrThrow({ where: { documentId: doc.id } })).publishedRevisionId, previous);
      }
      const after = await prisma.informationDocument.findUniqueOrThrow({ where: { id: doc.id }, include: { translations: true, pageSettings: true } });
      assert.deepEqual(after.translations.sort((a, b) => a.locale.localeCompare(b.locale)), beforeTranslations.sort((a, b) => a.locale.localeCompare(b.locale)));
      assert.deepEqual(after.pageSettings, beforeSettings);
      results.push({ slug: doc.slug, route, status: doc.status, result: "PASS" });
    } catch (error) { results.push({ slug: doc.slug, route: null, status: doc.status, result: error instanceof Error ? error.message : String(error) }); }
  }
  const failures = results.filter(r => r.result !== "PASS");
  const summary = { status: failures.length ? "FAIL" : "PASS", inspected: results.length, passed: results.length - failures.length, published: results.filter(r => r.result === "PASS" && r.status === "PUBLISHED").length, draftPreserved: results.filter(r => r.result === "PASS" && r.status !== "PUBLISHED").length, failures, results };
  await writeFile("artifacts/task22-all-lifecycle.json", JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ ...summary, results: undefined }, null, 2));
  assert.equal(failures.length, 0);
}
main().finally(() => prisma.$disconnect());
