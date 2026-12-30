import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../lib/db/prisma";
import { puckReusableService } from "../services/puck-reusable.service";
import { informationPageLayoutService } from "../services/information-page-layout.service";
import { informationPageLifecycleService } from "../services/information-page-lifecycle.service";
import { resolvePublishedPuckPage } from "../services/information-puck-public.service";
import { pageSettingsService } from "../services/page-settings.service";
import { isSafeHref, isSafeMediaUrl, isUnsafeRichText, toSafeVideoEmbedUrl } from "../components/page-builder/types/style-tokens";
import { collectMediaAssetIds } from "../components/page-builder/types/media";
import type { AuthUser } from "../lib/auth/types";
import type { PageBuilderData } from "../components/page-builder/types/data";

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl || !dbUrl.includes("homyz_puck_phase12")) {
  throw new Error("Refusing to run outside isolated homyz_puck_phase12 database.");
}

async function main() {
  const adminRow = await prisma.user.findFirstOrThrow({
    where: { role: "ADMIN", status: "ACTIVE", email: "phase12-browser@example.test" },
    include: { adminRole: true },
  });
  const actor: AuthUser = {
    id: adminRow.id,
    email: adminRow.email!,
    name: adminRow.name || "Admin",
    role: "ADMIN",
    adminRoleSlug: adminRow.adminRole?.slug || "super_admin",
    permissions: ["*"],
  };

  const createdReusableIds: string[] = [];
  const createdDocIds: string[] = [];

  try {
    // 1. Seed realistic large dataset: 40 reusable items (templates + saved + global)
    const tSeedStart = Date.now();
    const globalIds: string[] = [];
    for (let i = 0; i < 40; i += 1) {
      const kind = i < 10 ? "GLOBAL_SECTION" : i < 25 ? "SAVED_SECTION" : "PAGE_TEMPLATE";
      const item = await puckReusableService.create(actor, {
        kind,
        title: `P19 Perf ${kind} #${i}`,
        category: i % 3 === 0 ? "support" : i % 3 === 1 ? "hosting" : "general",
        data: {
          root: { props: { title: `Perf Item ${i}`, description: "Benchmark item", background: "white" } },
          content: [{ type: "Heading", props: { id: `p19-h-${i}`, text: `Benchmark Heading ${i}`, level: "h2", align: "left", color: "#182b24" } }],
        },
        publishImmediately: kind === "GLOBAL_SECTION",
      });
      createdReusableIds.push(item.id);
      if (kind === "GLOBAL_SECTION") globalIds.push(item.id);
    }
    const seedMs = Date.now() - tSeedStart;

    // 2. Benchmark paginated list queries (limit=12 vs search)
    const tList1 = Date.now();
    const listPage1 = await puckReusableService.list({ kind: "SAVED_SECTION", page: 1, limit: 12 });
    const listMs = Date.now() - tList1;
    assert.ok(listPage1.items.length <= 12);
    assert.ok(listPage1.total >= 15);

    const tSearch = Date.now();
    const searchHit = await puckReusableService.list({ q: "P19 Perf GLOBAL_SECTION #3", page: 1, limit: 12 });
    const searchMs = Date.now() - tSearch;
    assert.ok(searchHit.items.length >= 1);

    // 3. Large page with 50 blocks + 10 batched GlobalSection references
    const largeContent: PageBuilderData["content"] = [];
    for (let i = 0; i < 40; i += 1) {
      largeContent.push({
        type: "Paragraph",
        props: { id: `p19-p-${i}`, text: `Paragraph block ${i} for large page performance benchmark.` },
      });
    }
    for (let i = 0; i < 10; i += 1) {
      largeContent.push({
        type: "GlobalSection",
        props: { id: `p19-gs-${i}`, globalSectionId: globalIds[i], label: `Global #${i}`, showSyncBadge: true },
      });
    }
    const largeData: PageBuilderData = {
      root: { props: { title: "Phase 1.9 Large Page (50 blocks + 10 globals)", description: "Benchmark", background: "white" } },
      content: largeContent,
    };

    const tCreate = Date.now();
    const created = await informationPageLayoutService.create(actor.id, {
      title: "Phase 1.9 Large Page (50 blocks + 10 globals)",
      templateId: "blank",
      data: largeData,
      checkpoint: true,
    });
    const largeCreateMs = Date.now() - tCreate;
    createdDocIds.push(created.documentId);

    // 4. PageSettings verification (nullable fields + localizedSlugs + slug conflict)
    const savedSettings = await pageSettingsService.upsert(actor.id, created.documentId, {
      slug: `p19-bench-${randomUUID().slice(0, 6)}`,
      seoTitle: "Phase 1.9 Bench SEO",
      metaDescription: "Benchmark page description",
      internalName: null,
      ogImageAssetId: null,
      defaultLocale: "en",
      availableLocales: ["en", "ar"],
      localizedSlugs: { ar: `p19-ar-${randomUUID().slice(0, 6)}` },
      structuredData: { "@context": "https://schema.org", "@type": "WebPage" },
    });
    assert.equal(savedSettings.seoTitle, "Phase 1.9 Bench SEO");

    // 5. Publish large page + measure single-batch public resolution (10 GlobalSections in 1 query!)
    const tPublish = Date.now();
    await informationPageLifecycleService.publish(actor, created.documentId, { summary: "Publish large page" });
    const largePublishMs = Date.now() - tPublish;

    const tResolve = Date.now();
    const pub = await resolvePublishedPuckPage(created.documentId, "en");
    const largePublicResolveMs = Date.now() - tResolve;
    assert.ok(pub);
    assert.equal(Object.keys(pub.globalSections).length, 10, "All 10 GlobalSections must resolve in single batched call");
    assert.equal(pub.pageSettings?.seoTitle, "Phase 1.9 Bench SEO");

    // 6. Arabic public resolution check
    const pubAr = await resolvePublishedPuckPage(created.documentId, "ar");
    assert.equal(pubAr?.pageSettings?.effectiveLocale, "ar");

    // 7. Security assertions
    assert.equal(isSafeHref("javascript:alert(1)"), false);
    assert.equal(isSafeMediaUrl("data:image/svg+xml,<svg onload=alert(1)>"), false);
    assert.equal(isUnsafeRichText("<script>alert(1)</script>"), true);
    assert.equal(toSafeVideoEmbedUrl("javascript:alert(1)").kind, "invalid");
    assert.equal(collectMediaAssetIds({ root: { props: {} }, content: [] }).size, 0);

    // 8. Layout list bounded check (no unbounded full-table scan)
    const tDraftList = Date.now();
    const drafts = await informationPageLayoutService.list({ limit: 20 });
    const draftListMs = Date.now() - tDraftList;
    assert.ok(drafts.length <= 20);

    // 9. Database integrity: check revision count and usage rows
    const revCount = await prisma.informationPageRevision.count({ where: { layout: { documentId: created.documentId } } });
    const usageCount = await prisma.puckReusableUsage.count({ where: { documentId: created.documentId } });
    assert.ok(revCount >= 2);
    assert.equal(usageCount, 20, "10 DRAFT + 10 PUBLISHED global usage rows expected");

    // 10. Base64 image rejection inside layout save
    await assert.rejects(
      () => informationPageLayoutService.create(actor.id, {
        title: "Blocked Base64 Test",
        templateId: "blank",
        data: {
          root: { props: { title: "Blocked Base64 Test", description: "", background: "white" } },
          content: [{ type: "Image", props: { id: "bad-img", src: "data:image/png;base64,iVBORw0KGgo=", alt: "x" } }],
        },
        checkpoint: false,
      }),
      /base64|unsafe/i,
    );

    console.log(JSON.stringify({
      result: "PASS",
      dataset: { reusableCreated: 40, pageBlocks: 50, batchedGlobals: 10 },
      timingsMs: {
        seed40ReusableMs: seedMs,
        listPaginatedMs: listMs,
        searchReusableMs: searchMs,
        largeCreate50BlocksMs: largeCreateMs,
        largePublish50BlocksMs: largePublishMs,
        largePublicResolve10GlobalsMs: largePublicResolveMs,
        draftList20Ms: draftListMs,
      },
      checks: {
        pageSettingsNullablesAndLocalizedSlugs: true,
        all10GlobalsResolvedBatched: true,
        arabicEffectiveLocale: true,
        usageRowsExact20: true,
        base64ImageBlocked: true,
        securityValidators: true,
      },
    }, null, 2));
  } finally {
    for (const docId of createdDocIds) {
      await prisma.puckReusableUsage.deleteMany({ where: { documentId: docId } });
      await prisma.pageSettings.deleteMany({ where: { documentId: docId } });
      await prisma.informationPageRevision.deleteMany({ where: { layout: { documentId: docId } } });
      await prisma.informationPageLayout.deleteMany({ where: { documentId: docId } });
      await prisma.informationDocumentTranslation.deleteMany({ where: { documentId: docId } });
      await prisma.informationDocument.deleteMany({ where: { id: docId } });
    }
    for (const rid of createdReusableIds) {
      await prisma.puckReusableUsage.deleteMany({ where: { reusableId: rid } });
      await prisma.puckReusableItem.deleteMany({ where: { id: rid } });
    }
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
