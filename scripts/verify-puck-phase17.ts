import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import type { AuthUser } from "../lib/auth/types";

const dbUrl = process.env.DATABASE_URL || "";
if (!dbUrl.includes("127.0.0.1:5439/homyz_puck_phase12")) {
  throw new Error("Refusing to run outside isolated local homyz_puck_phase12 DB.");
}

async function main() {
  const { informationPageLayoutService } = await import("../services/information-page-layout.service");
  const { informationPageLifecycleService } = await import("../services/information-page-lifecycle.service");
  const { resolvePublishedPuckPage } = await import("../services/information-puck-public.service");
  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });

  const createdDocIds: string[] = [];

  try {
    const admin = await prisma.user.findFirstOrThrow({ where: { email: "phase12-browser@example.test", role: "ADMIN" } });
    const actor: AuthUser = { id: admin.id, email: admin.email, name: "Phase 1.7 Admin", role: "ADMIN", status: "ACTIVE", permissions: ["*"] };
    const editorOnlyActor: AuthUser = { id: admin.id, email: admin.email, name: "Editor Only", role: "ADMIN", status: "ACTIVE", permissions: ["cms.view", "cms.edit"] };

    const timings: Record<string, number> = {};

    // 1. Create new page draft with checkpoint
    let t = performance.now();
    const draft = await informationPageLayoutService.create(actor.id, {
      title: "Phase 1.7 Lifecycle Page",
      templateId: "blank",
      checkpoint: true,
      data: {
        root: { props: { title: "Phase 1.7 Lifecycle Page", description: "Lifecycle test", background: "white" } },
        content: [{ type: "Heading", props: { id: "lc-h1", text: "Version One Heading", level: "h1", align: "left", color: "#111827" } }],
      },
    });
    createdDocIds.push(draft.documentId);
    timings.createMs = Math.round(performance.now() - t);

    // Add AR translation (must NOT be overwritten by EN publish!)
    await prisma.informationDocumentTranslation.create({
      data: { documentId: draft.documentId, locale: "ar", title: "صفحة دورة الحياة" },
    });

    // 2. Permission check & Policy mandatory approval check
    const permVal = await informationPageLifecycleService.validateForPublish(draft.documentId, { actor: editorOnlyActor });
    assert.equal(permVal.canPublish, false);
    assert.ok(permVal.blockingErrors.some((e) => e.code === "PERMISSION_DENIED"));

    // Empty SEO emits non-blocking warning
    const pubVal = await informationPageLifecycleService.validateForPublish(draft.documentId, { actor });
    assert.equal(pubVal.canPublish, true);
    assert.ok(pubVal.warnings.some((w) => w.code === "SEO_TITLE_FALLBACK"));

    // 3. Policy mandatory approval blocking
    await prisma.informationDocument.update({ where: { id: draft.documentId }, data: { kind: "POLICY", approvalStatus: "PENDING" } });
    const policyBlocked = await informationPageLifecycleService.validateForPublish(draft.documentId, { actor });
    assert.equal(policyBlocked.canPublish, false);
    assert.ok(policyBlocked.blockingErrors.some((e) => e.code === "POLICY_APPROVAL_REQUIRED"));
    await informationPageLifecycleService.submitForReview(actor, draft.documentId);
    await informationPageLifecycleService.approve(actor, draft.documentId);
    await prisma.informationDocument.update({ where: { id: draft.documentId }, data: { kind: "LANDING" } });

    // Reserved slug check
    await prisma.pageSettings.upsert({
      where: { documentId: draft.documentId },
      create: {
        document: { connect: { id: draft.documentId } },
        slug: "admin",
        defaultLocale: "en",
        availableLocales: ["en", "ar"],
        createdBy: { connect: { id: actor.id } },
        updatedBy: { connect: { id: actor.id } },
      },
      update: { slug: "admin" },
    });
    const slugBlocked = await informationPageLifecycleService.validateForPublish(draft.documentId, { actor });
    assert.ok(slugBlocked.blockingErrors.some((e) => e.code === "RESERVED_SLUG"));
    await prisma.pageSettings.update({
      where: { documentId: draft.documentId },
      data: { slug: `p17-test-${Date.now()}` },
    });

    // 4. Atomic Publish #1
    t = performance.now();
    const pub1 = await informationPageLifecycleService.publish(actor, draft.documentId, { version: draft.version, summary: "Initial v1 publish" });
    timings.publishMs = Math.round(performance.now() - t);
    assert.equal(pub1.revisionNumber, 2);

    // Public resolution returns v1 heading
    const live1 = await resolvePublishedPuckPage(draft.documentId, "en");
    assert.ok(live1);
    assert.equal((live1.data.content[0].props as { text: string }).text, "Version One Heading");

    // Verify AR translation was preserved untouched
    const arTrans = await prisma.informationDocumentTranslation.findUnique({ where: { documentId_locale: { documentId: draft.documentId, locale: "ar" } } });
    assert.equal(arTrans?.title, "صفحة دورة الحياة");

    // 5. Edit working draft on published page -> live page MUST stay on v1!
    const v2Data = structuredClone(draft.data);
    (v2Data.content[0].props as { text: string }).text = "Version Two Working Draft";
    v2Data.content.push({ type: "Paragraph", props: { id: "lc-p2", text: "Added in v2" } });
    const savedV2 = await informationPageLayoutService.save(actor.id, draft.documentId, { version: pub1.version, data: v2Data, checkpoint: true });

    const stillLive1 = await resolvePublishedPuckPage(draft.documentId, "en");
    assert.equal((stillLive1?.data.content[0].props as { text: string }).text, "Version One Heading", "Draft edit must NOT leak into live page");
    const summaryMid = await informationPageLifecycleService.getLifecycleSummary(draft.documentId);
    assert.equal(summaryMid.hasUnpublishedChanges, true);

    // 6. Stale-version concurrency rejection
    await assert.rejects(
      () => informationPageLifecycleService.publish(actor, draft.documentId, { version: pub1.version }),
      /changed in another session/i,
    );

    // 7. Publish v2
    const pub2 = await informationPageLifecycleService.publish(actor, draft.documentId, { version: savedV2.version, summary: "Publish v2" });
    const live2 = await resolvePublishedPuckPage(draft.documentId, "en");
    assert.equal((live2?.data.content[0].props as { text: string }).text, "Version Two Working Draft");

    // 8. Paginated revision list & structured comparison (pub1 -> pub2)
    t = performance.now();
    const revPage = await informationPageLifecycleService.listRevisionsPaginated(draft.documentId, 1, 20);
    timings.revisionsListMs = Math.round(performance.now() - t);
    assert.ok(revPage.total >= 4);
    assert.ok(revPage.items.some((r) => r.isCurrentPublished));

    t = performance.now();
    const comparison = await informationPageLifecycleService.compareRevisions(draft.documentId, pub1.revisionId, pub2.revisionId);
    timings.compareMs = Math.round(performance.now() - t);
    assert.equal(comparison.diff.addedComponents.length, 1);
    assert.equal(comparison.diff.addedComponents[0].id, "lc-p2");
    assert.equal(comparison.diff.modifiedComponents.length, 1);
    assert.equal(comparison.diff.modifiedComponents[0].id, "lc-h1");

    // 9. Safe rollback (restore rev pub1 to draft -> live stays v2, then immediate rollback publish -> live becomes v1, newer revisions kept!)
    const restoredDraft = await informationPageLayoutService.restore(actor.id, draft.documentId, pub1.revisionId, pub2.version);
    const liveStillV2 = await resolvePublishedPuckPage(draft.documentId, "en");
    assert.equal((liveStillV2?.data.content[0].props as { text: string }).text, "Version Two Working Draft");

    const rollbackPub = await informationPageLifecycleService.publish(actor, draft.documentId, {
      pinnedRevisionId: pub1.revisionId,
      version: restoredDraft.version,
      isRollback: true,
      summary: "Rollback to v1",
    });
    const liveRolledBack = await resolvePublishedPuckPage(draft.documentId, "en");
    assert.equal((liveRolledBack?.data.content[0].props as { text: string }).text, "Version One Heading");
    assert.ok((await prisma.informationPageRevision.count({ where: { layout: { documentId: draft.documentId } } })) > revPage.total);

    // 10. Schedule + cancel + execute due scheduled publish (idempotent & pinned!)
    const futureIso = new Date(Date.now() + 3600_000).toISOString();
    const sched1 = await informationPageLifecycleService.schedulePublish(actor, draft.documentId, {
      scheduledPublishAt: futureIso,
      version: rollbackPub.version,
      summary: "Scheduled test",
    });
    assert.equal(sched1.scheduledStatus, "PENDING");
    await informationPageLifecycleService.cancelSchedule(actor, draft.documentId);
    assert.equal((await informationPageLifecycleService.getLifecycleSummary(draft.documentId)).scheduledStatus, "CANCELLED");

    // Schedule v2 snapshot, then edit workingDraft -> cron MUST publish pinned v2 snapshot, NOT dirty draft!
    const draftForSched = await informationPageLayoutService.save(actor.id, draft.documentId, {
      version: sched1.version + 1,
      data: v2Data,
      checkpoint: false,
    });
    const sched2 = await informationPageLifecycleService.schedulePublish(actor, draft.documentId, {
      scheduledPublishAt: new Date(Date.now() + 60_000).toISOString(),
      version: draftForSched.version,
      summary: "Scheduled pinned v2",
    });
    // Mutate workingData AFTER scheduling!
    const dirtyAfterSched = structuredClone(v2Data);
    (dirtyAfterSched.content[0].props as { text: string }).text = "Post-schedule Dirty Edit";
    await informationPageLayoutService.save(actor.id, draft.documentId, {
      version: sched2.version,
      data: dirtyAfterSched,
      checkpoint: false,
    });
    // Simulate clock passing due date
    await prisma.informationPageLayout.update({
      where: { documentId: draft.documentId },
      data: { scheduledPublishAt: new Date(Date.now() - 5_000) },
    });
    const exec1 = await informationPageLifecycleService.executeDueScheduledPublications("test-worker-1");
    assert.equal(exec1.succeeded, 1);
    const liveAfterSched = await resolvePublishedPuckPage(draft.documentId, "en");
    assert.equal((liveAfterSched?.data.content[0].props as { text: string }).text, "Version Two Working Draft", "Scheduler MUST publish pinned snapshot, not post-schedule edits");
    // Run again -> MUST be idempotent (0 processed)
    const exec2 = await informationPageLifecycleService.executeDueScheduledPublications("test-worker-2");
    assert.equal(exec2.totalProcessed, 0);

    // 11. Unpublish & Archive
    await informationPageLifecycleService.unpublish(actor, draft.documentId);
    assert.equal(await resolvePublishedPuckPage(draft.documentId, "en"), null);
    await informationPageLifecycleService.archive(actor, draft.documentId);
    assert.equal((await informationPageLifecycleService.getLifecycleSummary(draft.documentId)).effectiveState, "ARCHIVED");

    // 12. Source document delete protection
    await prisma.informationDocument.update({ where: { id: draft.documentId }, data: { sourceDocumentNumber: "999" } });
    await assert.rejects(
      () => informationPageLifecycleService.deleteLayout(actor, draft.documentId),
      /protected/i,
    );
    await prisma.informationDocument.update({ where: { id: draft.documentId }, data: { sourceDocumentNumber: null } });

    console.log(JSON.stringify({
      status: "PASS (ALL 12 LIFECYCLE SCENARIOS VERIFIED)",
      timings,
      existingPublicFixture: Boolean(await resolvePublishedPuckPage("cmxyhb8u5000jcnasrh890mt1", "en")),
    }, null, 2));
  } finally {
    for (const id of createdDocIds) {
      await prisma.informationPageRevision.deleteMany({ where: { layout: { documentId: id } } }).catch(() => {});
      await prisma.informationPageLayout.deleteMany({ where: { documentId: id } }).catch(() => {});
      await prisma.pageSettings.deleteMany({ where: { documentId: id } }).catch(() => {});
      await prisma.informationDocumentTranslation.deleteMany({ where: { documentId: id } }).catch(() => {});
      await prisma.informationDocument.deleteMany({ where: { id } }).catch(() => {});
    }
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
