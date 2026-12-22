import assert from "node:assert/strict";
import { prisma } from "@/lib/db/prisma";
import { getSampleTemplateData } from "@/components/page-builder/config/sample-templates";
import { ALL_ACTIVE_COMPONENT_IDS } from "@/components/page-builder/config/page-builder-registry";
import type { PageBuilderData } from "@/components/page-builder/types/data";
import { informationPageLayoutService } from "@/services/information-page-layout.service";

const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
if (!["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname) || databaseUrl.pathname !== "/homyz_puck_phase12") {
  throw new Error("Refusing write: this script only runs against the isolated local homyz_puck_phase12 database.");
}

async function main() {
  const actor = await prisma.user.findFirst({
    where: { role: "ADMIN", status: "ACTIVE", email: "phase12-browser@example.test" },
    select: { id: true, email: true },
  }) ?? await prisma.user.findFirstOrThrow({
    where: { role: "ADMIN", status: "ACTIVE" },
    select: { id: true, email: true },
  });

  // 1. Negative security & validation checks
  const baseData: PageBuilderData = {
    root: { props: { title: "Validation check", description: "", background: "white" } },
    content: [{ type: "Heading", props: { id: "val-h1", text: "Hello", level: "h2", align: "left", color: "#182b24" } }],
  };

  const unknownType = {
    root: baseData.root,
    content: [{ type: "NonExistentBlock", props: { id: "bad-1" } }],
  };
  await assert.rejects(
    informationPageLayoutService.create(actor.id, { title: "Validation check", templateId: "blank", data: unknownType }),
  );

  const dupIds = structuredClone(baseData);
  dupIds.content.push(structuredClone(dupIds.content[0]));
  await assert.rejects(
    informationPageLayoutService.create(actor.id, { title: "Validation check", templateId: "blank", data: dupIds }),
  );

  const badVideo = {
    root: baseData.root,
    content: [{
      type: "Video",
      props: { id: "bad-vid", title: "Bad", url: "javascript:alert(1)", posterUrl: "", caption: "", aspectRatio: "16/9" },
    }],
  };
  await assert.rejects(
    informationPageLayoutService.create(actor.id, { title: "Validation check", templateId: "blank", data: badVideo }),
    /Video URL/,
  );

  const badRichText = {
    root: baseData.root,
    content: [{
      type: "Rich Text",
      props: { id: "bad-rt", content: "<script>alert(1)</script>" },
    }],
  };
  await assert.rejects(
    informationPageLayoutService.create(actor.id, { title: "Validation check", templateId: "blank", data: badRichText }),
    /Unsafe rich text/,
  );

  // 2. Create all 6 isolated unpublished sample page drafts
  const sampleIds = ["showcase", "help-center", "hosting-resources", "about", "policy", "contact-support"] as const;
  const createdDrafts: Array<{ templateId: string; documentId: string; title: string; blocks: number; version: number; revision: number }> = [];

  for (const templateId of sampleIds) {
    const { data } = getSampleTemplateData(templateId);
    const title = data.root.props!.title;

    // Delete any prior draft created specifically by this Phase 1.3 title so re-runs stay tidy.
    const existing = await prisma.informationPageLayout.findFirst({
      where: {
        templateId,
        document: { slug: { startsWith: "puck-draft-" }, status: "DRAFT" },
      },
      include: { document: { select: { id: true, status: true, publishedAt: true } } },
      orderBy: { updatedAt: "desc" },
    });

    if (existing) {
      assert.equal(existing.document.status, "DRAFT");
      assert.equal(existing.document.publishedAt, null);
      createdDrafts.push({
        templateId,
        documentId: existing.documentId,
        title,
        blocks: data.content.length,
        version: existing.version,
        revision: existing.latestRevisionNumber,
      });
      continue;
    }

    const created = await informationPageLayoutService.create(actor.id, {
      title,
      templateId,
      data,
      checkpoint: true,
    });
    assert.equal(created.version, 1);
    assert.equal(created.latestRevisionNumber, 1);
    assert.equal(created.status, "DRAFT");

    if (templateId === "showcase") {
      const types = new Set(created.data.content.map((node) => node.type));
      for (const expectedId of ALL_ACTIVE_COMPONENT_IDS) {
        assert.ok(types.has(expectedId as never), `Saved showcase draft missing ${expectedId}`);
      }
    }

    createdDrafts.push({
      templateId,
      documentId: created.documentId,
      title: created.title,
      blocks: created.data.content.length,
      version: created.version,
      revision: created.latestRevisionNumber,
    });
  }

  // 3. Test atomic list, save, conflict, duplicate, restore on a scratch draft
  const scratch = await informationPageLayoutService.create(actor.id, {
    title: "Phase 1.3 workflow check",
    templateId: "blank",
    data: { ...baseData, root: { props: { title: "Phase 1.3 workflow check", description: "", background: "white" } } },
    checkpoint: true,
  });
  assert.equal(scratch.latestRevisionNumber, 1);
  const edited = structuredClone(scratch.data);
  edited.root.props!.title = "Phase 1.3 workflow edited";
  const saved = await informationPageLayoutService.save(actor.id, scratch.documentId, {
    version: scratch.version,
    data: edited,
    checkpoint: false,
  });
  assert.equal(saved.version, 2);
  await assert.rejects(
    informationPageLayoutService.save(actor.id, scratch.documentId, {
      version: scratch.version,
      data: edited,
      checkpoint: false,
    }),
    /changed in another session/,
  );

  const revisions = await informationPageLayoutService.revisions(scratch.documentId);
  assert.equal(revisions.length, 1);
  const restored = await informationPageLayoutService.restore(actor.id, scratch.documentId, revisions[0].id, saved.version);
  assert.equal(restored.latestRevisionNumber, 2);
  assert.equal(restored.title, "Phase 1.3 workflow check");

  const dup = await informationPageLayoutService.duplicate(actor.id, scratch.documentId);
  assert.notEqual(dup.documentId, scratch.documentId);
  assert.equal(dup.status, "DRAFT");

  // Clean up scratch records
  await prisma.informationPageRevision.deleteMany({ where: { layout: { documentId: { in: [scratch.documentId, dup.documentId] } } } });
  await prisma.informationPageLayout.deleteMany({ where: { documentId: { in: [scratch.documentId, dup.documentId] } } });
  await prisma.informationDocument.deleteMany({ where: { id: { in: [scratch.documentId, dup.documentId] } } });

  const listed = await informationPageLayoutService.list({ limit: 50 });
  assert.ok(listed.length >= 6);

  console.log(JSON.stringify({ actorEmail: actor.email, totalListed: listed.length, createdDrafts }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

