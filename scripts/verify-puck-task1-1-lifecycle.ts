import assert from "node:assert/strict";
import { prisma } from "../lib/db/prisma";
import type { AuthUser } from "../lib/auth/types";
import type { PageBuilderData } from "../components/page-builder/types/data";
import { informationPageLayoutService } from "../services/information-page-layout.service";
import { informationPageLifecycleService } from "../services/information-page-lifecycle.service";
import { resolvePublishedPuckPage } from "../services/information-puck-public.service";

const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
if (!( ["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname) && databaseUrl.port === "5439" && databaseUrl.pathname === "/homyz_puck_task11")) {
  throw new Error("Refusing writes outside local homyz_puck_task11.");
}

async function main() {
  const actorRow = await prisma.user.findUniqueOrThrow({ where: { email: "puck-task1-1-test-admin@example.test" }, select: { id: true, email: true } });
  const actor: AuthUser = { id: actorRow.id, email: actorRow.email, role: "ADMIN", status: "ACTIVE", adminRoleSlug: "super_admin", permissions: ["*"] };
  const testSlugs = ["help", "hosting-resources", "homyz-privacy-policy", "about", "stayelite", "privacy", "vfvfv"];
  const documents = await prisma.informationDocument.findMany({ where: { slug: { in: testSlugs } }, select: { id: true, slug: true, status: true, publishedAt: true } });
  assert.equal(documents.length, testSlugs.length, "All six representative categories and the CMS-only fixture exist in the local clone.");
  const bySlug = new Map(documents.map((document) => [document.slug, document]));
  const preserved = await prisma.informationDocument.findUniqueOrThrow({ where: { slug: "newsroom" }, select: { id: true, slug: true, status: true, publishedAt: true } });
  const preservedLayout = await prisma.informationPageLayout.findUniqueOrThrow({ where: { documentId: preserved.id }, select: { id: true, version: true, workingData: true, publishedRevisionId: true } });

  const lifecycleResults: Array<{ slug: string; result: string }> = [];
  for (const slug of testSlugs) {
    const document = bySlug.get(slug)!;
    try {
      const beforeLayout = await prisma.informationPageLayout.findUniqueOrThrow({
        where: { documentId: document.id },
        select: { publishedRevisionId: true },
      });
      const beforeLocalizedContent = await prisma.informationDocument.findUniqueOrThrow({
        where: { id: document.id },
        select: { translations: true, pageSettings: true },
      });
      const previouslyPublished = await resolvePublishedPuckPage(document.id, "en");
      const opened = await informationPageLayoutService.get(document.id);
      const nextData = structuredClone(opened.data) as PageBuilderData;
      const currentRootProps = nextData.root.props;
      nextData.root.props = {
        ...currentRootProps,
        title: `Task 1.1 ${slug} lifecycle test`,
        description: currentRootProps?.description ?? "",
        background: currentRootProps?.background ?? "white",
      };

      const saved = await informationPageLayoutService.save(actor.id, document.id, { version: opened.version, data: nextData, checkpoint: true });
      const refreshed = await informationPageLayoutService.get(document.id);
      assert.deepEqual(refreshed.data, nextData, `${slug}: reopening the editor restores the complete saved draft.`);
      assert.equal(refreshed.version, saved.version);

      const revisions = await informationPageLayoutService.revisions(document.id);
      const preview = await informationPageLifecycleService.getRevisionPreview(document.id, revisions[0].id);
      assert.deepEqual(preview.data, nextData, `${slug}: preview resolves the saved checkpoint.`);

      await informationPageLifecycleService.publish(actor, document.id, { version: refreshed.version, summary: `Task 1.1 isolated lifecycle test: ${slug}` });
      const publicPage = await resolvePublishedPuckPage(document.id, "en");
      assert.ok(publicPage, `${slug}: published revision resolves through the public page service.`);
      assert.deepEqual(publicPage.data, nextData);
      assert.equal(publicPage.data.root.props?.title, `Task 1.1 ${slug} lifecycle test`);
      if (beforeLayout.publishedRevisionId && previouslyPublished) {
        const priorRevision = await informationPageLifecycleService.getRevisionPreview(document.id, beforeLayout.publishedRevisionId);
        assert.deepEqual(priorRevision.data, previouslyPublished.data, `${slug}: prior public revision remains recoverable after publishing.`);
      }
      const afterLocalizedContent = await prisma.informationDocument.findUniqueOrThrow({
        where: { id: document.id },
        select: { translations: true, pageSettings: true },
      });
      assert.deepEqual(afterLocalizedContent, beforeLocalizedContent, `${slug}: localized document text and SEO settings remain intact.`);
      lifecycleResults.push({ slug, result: "full lifecycle passed" });
    } catch (error) {
      lifecycleResults.push({ slug, result: `blocked: ${error instanceof Error ? error.message : String(error)}` });
    }
  }

  const preservedAfter = await prisma.informationDocument.findUniqueOrThrow({ where: { id: preserved.id }, select: { id: true, slug: true, status: true, publishedAt: true } });
  const preservedLayoutAfter = await prisma.informationPageLayout.findUniqueOrThrow({ where: { documentId: preserved.id }, select: { id: true, version: true, workingData: true, publishedRevisionId: true } });
  assert.deepEqual(preservedAfter, preserved, "Publishing the isolated fixtures does not change another published public document.");
  assert.deepEqual(preservedLayoutAfter, preservedLayout, "Publishing the isolated fixtures leaves another migrated Puck page unchanged.");
  assert.equal(await prisma.informationPageLayout.count(), 145, "No duplicate layouts were created during the lifecycle.");
  assert.equal(lifecycleResults.filter((result) => result.result === "full lifecycle passed").length, testSlugs.length, "Every representative page family must pass publish and public resolution.");

  console.log(JSON.stringify({
    status: "PASS",
    slugs: lifecycleResults,
    steps: ["open", "save-draft", "refresh-and-reopen", "preview-saved-checkpoint", "publish", "resolve-public-revision"],
    contentRoundTrip: "exact JSON equality",
    preservedPublishedPage: preserved.slug,
    layoutCount: 145,
  }, null, 2));
}

main().finally(() => prisma.$disconnect());
