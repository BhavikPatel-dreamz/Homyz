import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../lib/db/prisma";
import { puckReusableService } from "../services/puck-reusable.service";
import { informationPageLifecycleService } from "../services/information-page-lifecycle.service";
import { informationPageLayoutService } from "../services/information-page-layout.service";
import { resolvePublishedPuckPage } from "../services/information-puck-public.service";
import { cloneNodesWithNewIds, extractGlobalSectionIds } from "../lib/page-builder/reusable-utils";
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

  const t0 = Date.now();
  const createdDocIds: string[] = [];
  const createdReusableIds: string[] = [];

  try {
    // 1. Starter assets verified
    const starters = await prisma.puckReusableItem.groupBy({
      by: ["kind"],
      where: { isStarter: true },
      _count: { id: true },
    });
    const counts = Object.fromEntries(starters.map((s) => [s.kind, s._count.id]));
    assert.equal(counts.PAGE_TEMPLATE, 10, "Expected 10 starter page templates");
    assert.equal(counts.SAVED_SECTION, 12, "Expected 12 starter saved sections");
    assert.equal(counts.GLOBAL_SECTION, 3, "Expected 3 starter global sections");

    // 2. Template creation → instantiate independent draft → edit draft → verify template untouched
    const tpl = await puckReusableService.create(actor, {
      kind: "PAGE_TEMPLATE",
      title: `Phase 1.8 Test Template ${randomUUID().slice(0, 6)}`,
      category: "test",
      data: {
        root: { props: { title: "Template Source Title", description: "Desc", background: "white", slug: "should-strip" } },
        content: [{ type: "Heading", props: { id: "tpl-h1", text: "Original Template Heading", level: "h1", align: "left", color: "#182b24" } }],
      },
      publishImmediately: true,
    });
    createdReusableIds.push(tpl.id);

    const dupTpl = await puckReusableService.duplicate(actor, tpl.id);
    createdReusableIds.push(dupTpl.id);
    assert.notEqual(dupTpl.id, tpl.id);

    const fromTpl = await puckReusableService.instantiateTemplateToDraft(actor, tpl.id, { title: "Independent Draft From Tpl" });
    createdDocIds.push(fromTpl.documentId);
    assert.equal((fromTpl.data.root.props as Record<string, unknown>).slug, undefined, "Slug must be stripped from template");
    assert.notEqual(fromTpl.data.content[0].props.id, "tpl-h1", "Component IDs must be freshly generated");

    // Modify draft & verify template untouched
    const editedFromTpl: PageBuilderData = {
      ...fromTpl.data,
      content: [{ type: "Heading", props: { id: fromTpl.data.content[0].props.id, text: "Edited Draft Heading", level: "h1", align: "left", color: "#182b24" } }],
    };
    await informationPageLayoutService.save(actor.id, fromTpl.documentId, { version: 1, data: editedFromTpl, checkpoint: true });
    const tplReloaded = await puckReusableService.getById(tpl.id);
    assert.equal(((tplReloaded.workingData as PageBuilderData).content[0].props as Record<string, unknown>).text, "Original Template Heading");

    // 3. Saved section independent copy check
    const savedSec = await puckReusableService.create(actor, {
      kind: "SAVED_SECTION",
      title: `Saved Section Test ${randomUUID().slice(0, 6)}`,
      category: "test",
      data: {
        root: { props: { title: "Saved Section", description: "", background: "white" } },
        content: [{ type: "Heading", props: { id: "saved-orig-1", text: "Reusable Copy Heading", level: "h2", align: "left", color: "#182b24" } }],
      },
    });
    createdReusableIds.push(savedSec.id);
    const clonedCopy = cloneNodesWithNewIds((savedSec.workingData as PageBuilderData).content, "ins");
    assert.notEqual(clonedCopy[0].props.id, "saved-orig-1");

    // 4. Circular / nested GlobalSection rejection
    await assert.rejects(
      () => puckReusableService.create(actor, {
        kind: "GLOBAL_SECTION",
        title: "Invalid Nested Global",
        data: {
          root: { props: { title: "Bad", description: "", background: "white" } },
          content: [{ type: "GlobalSection", props: { id: "bad-nested", globalSectionId: "fake-id", label: "Loop" } }],
        },
      }),
      /circular reference/i,
    );

    // 5. MANDATORY GLOBAL SECTION SCENARIO: 1 global section → 3 live pages → draft isolation → live sync → detach 1 → sync remaining 2
    const globalSec = await puckReusableService.create(actor, {
      kind: "GLOBAL_SECTION",
      title: `Global Contact Support E2E ${randomUUID().slice(0, 6)}`,
      category: "support",
      data: {
        root: { props: { title: "Global Contact Support", description: "", background: "white" } },
        content: [{
          type: "ContactSupport",
          props: {
            id: "glob-e2e-cs-1",
            heading: "Support v1 — Initial Published",
            description: "Original live text across all 3 pages.",
            primaryLabel: "Contact Support",
            primaryHref: "/contact-support",
            secondaryLabel: "Help Center",
            secondaryHref: "/help",
            hoursNote: "24/7",
          },
        }],
      },
      translations: {
        ar: { fields: { "glob-e2e-cs-1": { heading: "الدعم الإصدار 1" } } },
      },
      publishImmediately: true,
    });
    createdReusableIds.push(globalSec.id);

    const makePage = async (idx: number) => {
      const nodeId = `gs-node-${idx}-${randomUUID().slice(0, 6)}`;
      const pageData: PageBuilderData = {
        root: { props: { title: `Phase 1.8 Global Test Page ${idx}`, description: "E2E fixture", background: "white" } },
        content: [{ type: "GlobalSection", props: { id: nodeId, globalSectionId: globalSec.id, label: globalSec.title, showSyncBadge: true } }],
      };
      const created = await informationPageLayoutService.create(actor.id, {
        title: `Phase 1.8 Global Test Page ${idx}`,
        templateId: "blank",
        data: pageData,
        checkpoint: true,
      });
      createdDocIds.push(created.documentId);
      await informationPageLifecycleService.publish(actor, created.documentId, { summary: "Publish with global v1" });
      return { documentId: created.documentId, nodeId };
    };

    const p1 = await makePage(1);
    const p2 = await makePage(2);
    const p3 = await makePage(3);

    // Check public resolution returns v1 + Arabic translation works!
    const pub1v1 = await resolvePublishedPuckPage(p1.documentId, "en");
    assert.equal((pub1v1?.globalSections[globalSec.id]?.nodes[0]?.props as Record<string, unknown> | undefined)?.heading, "Support v1 — Initial Published");
    const pub1Ar = await resolvePublishedPuckPage(p1.documentId, "ar");
    assert.equal((pub1Ar?.globalSections[globalSec.id]?.nodes[0]?.props as Record<string, unknown> | undefined)?.heading, "الدعم الإصدار 1");

    // Verify usage counts: 3 unique pages (3 DRAFT + 3 PUBLISHED = 6 records)
    const usageBefore = await puckReusableService.getUsage(globalSec.id);
    assert.equal(usageBefore.summary.uniquePages, 3);
    assert.equal(usageBefore.summary.publishedCount, 3);
    assert.equal(usageBefore.summary.draftCount, 3);

    // Verify deletion protection while referenced!
    await assert.rejects(() => puckReusableService.deleteItem(actor, globalSec.id), /Cannot delete global section/i);

    // Edit global section WITHOUT publishing → draft isolation check!
    const v2Draft: PageBuilderData = {
      root: { props: { title: globalSec.title, description: "", background: "white" } },
      content: [{
        type: "ContactSupport",
        props: {
          id: "glob-e2e-cs-1",
          heading: "Support v2 — Updated Live",
          description: "Synchronized update across referencing pages.",
          primaryLabel: "Contact Support",
          primaryHref: "/contact-support",
          secondaryLabel: "Help Center",
          secondaryHref: "/help",
          hoursNote: "24/7 Priority",
        },
      }],
    };
    const draftUpdated = await puckReusableService.update(actor, globalSec.id, {
      expectedVersion: globalSec.version,
      data: v2Draft,
      createRevision: true,
      summary: "Draft v2 (unpublished)",
    });

    // Public pages MUST STILL show v1!
    for (const p of [p1, p2, p3]) {
      const pub = await resolvePublishedPuckPage(p.documentId, "en");
      assert.equal((pub?.globalSections[globalSec.id]?.nodes[0]?.props as Record<string, unknown> | undefined)?.heading, "Support v1 — Initial Published", "Draft global edit leaked to public!");
    }
    // Admin preview MUST show draft v2!
    const previewMap = await puckReusableService.batchResolveGlobalSections([globalSec.id], { mode: "admin_preview", locale: "en" });
    assert.equal(previewMap[globalSec.id].isDraftPreview, true);
    assert.equal((previewMap[globalSec.id].nodes[0].props as Record<string, unknown>).heading, "Support v2 — Updated Live");

    // Publish global v2 → ALL 3 public pages receive v2!
    const pubGlobalV2 = await puckReusableService.publish(actor, globalSec.id, { expectedVersion: draftUpdated.version, summary: "Publish v2" });
    assert.ok(pubGlobalV2.affectedPagesCount >= 3);
    for (const p of [p1, p2, p3]) {
      const pub = await resolvePublishedPuckPage(p.documentId, "en");
      assert.equal((pub?.globalSections[globalSec.id]?.nodes[0]?.props as Record<string, unknown> | undefined)?.heading, "Support v2 — Updated Live");
    }

    // Detach global section from Page #3 and publish Page #3
    const detached = await puckReusableService.detachGlobalSectionInPage(actor, p3.documentId, p3.nodeId, globalSec.id);
    assert.equal(extractGlobalSectionIds(detached.data.content).size, 0, "Detached page should have 0 global refs");
    await informationPageLifecycleService.publish(actor, p3.documentId, { summary: "Publish detached local copy" });

    const usageAfterDetach = await puckReusableService.getUsage(globalSec.id);
    assert.equal(usageAfterDetach.summary.uniquePages, 2, "Only 2 pages should remain linked after detaching page 3");

    // Publish global v3 → ONLY p1 and p2 receive v3; p3 stays on detached v2 copy!
    const v3Draft: PageBuilderData = {
      root: { props: { title: globalSec.title, description: "", background: "white" } },
      content: [{
        type: "ContactSupport",
        props: {
          id: "glob-e2e-cs-1",
          heading: "Support v3 — Final Sync",
          description: "Only p1 and p2 should receive this.",
          primaryLabel: "Contact Support",
          primaryHref: "/contact-support",
          secondaryLabel: "Help Center",
          secondaryHref: "/help",
          hoursNote: "24/7 Final",
        },
      }],
    };
    const draftV3 = await puckReusableService.update(actor, globalSec.id, { expectedVersion: pubGlobalV2.version, data: v3Draft, createRevision: true });
    await puckReusableService.publish(actor, globalSec.id, { expectedVersion: draftV3.version, summary: "Publish v3" });

    const p1v3 = await resolvePublishedPuckPage(p1.documentId, "en");
    const p2v3 = await resolvePublishedPuckPage(p2.documentId, "en");
    const p3v3 = await resolvePublishedPuckPage(p3.documentId, "en");
    assert.equal((p1v3?.globalSections[globalSec.id]?.nodes[0]?.props as Record<string, unknown> | undefined)?.heading, "Support v3 — Final Sync");
    assert.equal((p2v3?.globalSections[globalSec.id]?.nodes[0]?.props as Record<string, unknown> | undefined)?.heading, "Support v3 — Final Sync");
    assert.equal(p3v3?.data.content[0].type, "ContactSupport", "Page 3 must render detached local ContactSupport");
    assert.equal((p3v3?.data.content[0].props as Record<string, unknown> | undefined)?.heading, "Support v2 — Updated Live", "Detached page 3 must NOT receive v3!");

    // Revision history + compare + restore to draft (keeps live v3 untouched!)
    const revs = await puckReusableService.listRevisions(globalSec.id, 1, 20);
    assert.ok(revs.total >= 4);
    const oldest = revs.revisions[revs.revisions.length - 1];
    const newest = revs.revisions[0];
    const diff = await puckReusableService.compareRevisions(globalSec.id, oldest.id, newest.id);
    assert.ok(diff.diff.summary.modifiedCount >= 1);
    await puckReusableService.restoreRevisionToDraft(actor, globalSec.id, oldest.id);
    const afterRestore = await resolvePublishedPuckPage(p1.documentId, "en");
    assert.equal((afterRestore?.globalSections[globalSec.id]?.nodes[0]?.props as Record<string, unknown> | undefined)?.heading, "Support v3 — Final Sync", "Restore to draft must NOT touch live published version!");

    console.log(JSON.stringify({
      result: "PASS",
      durationMs: Date.now() - t0,
      starters: counts,
      templateIndependence: true,
      savedSectionIndependence: true,
      circularRefBlocked: true,
      draftIsolation: true,
      arabicTranslationResolved: true,
      deletionProtectedWhileReferenced: true,
      globalSync3Pages: true,
      detachAndSyncRemaining2: true,
      revisionCompareAndSafeRestore: true,
      revisionsRecorded: revs.total,
    }, null, 2));
  } finally {
    // Cleanup ONLY temporary test records created by this verification script
    for (const docId of createdDocIds) {
      await prisma.puckReusableUsage.deleteMany({ where: { documentId: docId } });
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

