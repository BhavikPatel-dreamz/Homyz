import assert from "node:assert/strict";
import { prisma } from "../lib/db/prisma";
import type { AuthUser } from "../lib/auth/types";
import { SAMPLE_TEMPLATE_IDS, getSampleTemplateData } from "../components/page-builder/config/sample-templates";
import { informationPageLayoutService } from "../services/information-page-layout.service";
import { puckReusableService } from "../services/puck-reusable.service";

const dbUrl = process.env.DATABASE_URL ?? "";
const target = new URL(dbUrl);
assert.ok(
  ["localhost", "127.0.0.1", "::1"].includes(target.hostname)
    && target.port === "5440"
    && target.pathname === "/homyz_task_final",
  "Refusing to write outside disposable homyz_task_final on loopback:5440.",
);

async function main() {
  const actorId = "task-final-puck-admin";
  const actor = await prisma.user.upsert({
    where: { id: actorId },
    create: { id: actorId, email: "task-final-puck-admin@example.test", role: "ADMIN", status: "ACTIVE" },
    update: { role: "ADMIN", status: "ACTIVE" },
  });
  const authActor: AuthUser = {
    id: actor.id,
    email: actor.email,
    role: "ADMIN",
    status: "ACTIVE",
    permissions: ["*"],
  };
  const documentIds: string[] = [];
  const reusableIds: string[] = [];
  const results: Array<{ template: string; status: string }> = [];

  try {
    for (const templateId of SAMPLE_TEMPLATE_IDS) {
      const template = getSampleTemplateData(templateId);
      const title = `Task final ${templateId} ${Date.now()}`;
      template.data.root.props = {
        ...template.data.root.props,
        title,
        description: template.data.root.props?.description ?? "",
        background: template.data.root.props?.background ?? "white",
      };
      const created = await informationPageLayoutService.create(actor.id, {
        title,
        templateId,
        data: template.data,
        checkpoint: true,
      });
      documentIds.push(created.documentId);

      const [document, layout, reopened] = await Promise.all([
        prisma.informationDocument.findUniqueOrThrow({ where: { id: created.documentId } }),
        prisma.informationPageLayout.findUniqueOrThrow({ where: { documentId: created.documentId }, include: { revisions: true } }),
        informationPageLayoutService.get(created.documentId),
      ]);
      assert.equal(document.status, "DRAFT", `${templateId}: new page must remain unpublished`);
      assert.ok(document.slug.startsWith("puck-draft-"), `${templateId}: generated a stable slug`);
      assert.equal(layout.version, 1);
      assert.equal(layout.latestRevisionNumber, 1);
      assert.equal(layout.revisions.length, 1, `${templateId}: checkpoint is initialized transactionally`);
      assert.deepEqual(reopened.data, template.data, `${templateId}: content is immediately available in Puck`);
      assert.notEqual("isVirtualSource" in reopened && reopened.isVirtualSource, true);

      const edited = structuredClone(template.data);
      edited.root.props = {
        ...edited.root.props,
        title,
        description: `Persisted ${templateId}`,
        background: edited.root.props?.background ?? "white",
      };
      await informationPageLayoutService.save(actor.id, created.documentId, {
        version: reopened.version,
        data: edited,
        checkpoint: true,
      });
      const afterSave = await informationPageLayoutService.get(created.documentId);
      assert.equal(afterSave.data.root.props?.description, `Persisted ${templateId}`);
      results.push({ template: templateId, status: "create/layout/edit/save/reopen PASS" });
    }

    const first = await informationPageLayoutService.get(documentIds[0]);
    const duplicate = await informationPageLayoutService.duplicate(actor.id, documentIds[0]);
    documentIds.push(duplicate.documentId);
    const duplicateLayout = await prisma.informationPageLayout.findUniqueOrThrow({
      where: { documentId: duplicate.documentId },
      include: { revisions: true },
    });
    const duplicatePage = await informationPageLayoutService.get(duplicate.documentId);
    assert.notEqual(duplicate.documentId, documentIds[0]);
    assert.notEqual(duplicate.slug, first.slug);
    assert.equal(duplicatePage.data.content.length, first.data.content.length);
    assert.ok(duplicateLayout.revisions.length >= 1);
    results.push({ template: "Puck page duplicate", status: "independent layout and revision PASS" });

    const templateData = getSampleTemplateData("help-center").data;
    const reusable = await puckReusableService.create(authActor, {
      kind: "PAGE_TEMPLATE",
      title: `Task final reusable ${Date.now()}`,
      data: templateData,
      publishImmediately: true,
    });
    reusableIds.push(reusable.id);
    const instance = await puckReusableService.instantiateTemplateToDraft(authActor, reusable.id, {
      title: `Task final instantiated ${Date.now()}`,
    });
    documentIds.push(instance.documentId);
    const instanceLayout = await prisma.informationPageLayout.findUniqueOrThrow({
      where: { documentId: instance.documentId },
      include: { revisions: true },
    });
    const instanceReopened = await informationPageLayoutService.get(instance.documentId);
    assert.equal(instanceLayout.version, 1);
    assert.equal(instanceLayout.latestRevisionNumber, 1);
    assert.equal(instanceLayout.revisions.length, 1);
    assert.equal(instanceReopened.data.root.props?.title, instance.title);
    assert.equal((await prisma.informationDocument.findUniqueOrThrow({ where: { id: instance.documentId } })).status, "DRAFT");
    results.push({ template: "Reusable PAGE_TEMPLATE", status: "instantiate/layout/revision/reopen PASS" });

    console.log(JSON.stringify({ status: "PASS", templatesChecked: SAMPLE_TEMPLATE_IDS.length, results }, null, 2));
  } finally {
    if (documentIds.length) {
      const layouts = await prisma.informationPageLayout.findMany({
        where: { documentId: { in: documentIds } },
        select: { id: true },
      });
      const layoutIds = layouts.map((layout) => layout.id);
      if (layoutIds.length) {
        await prisma.informationPageRevision.deleteMany({ where: { layoutId: { in: layoutIds } } });
      }
      await prisma.puckReusableUsage.deleteMany({ where: { documentId: { in: documentIds } } });
      await prisma.informationPageLayout.deleteMany({ where: { documentId: { in: documentIds } } });
      await prisma.informationDocument.deleteMany({ where: { id: { in: documentIds } } });
    }
    if (reusableIds.length) {
      await prisma.puckReusableUsage.deleteMany({ where: { reusableId: { in: reusableIds } } });
      await prisma.puckReusableItem.deleteMany({ where: { id: { in: reusableIds } } });
    }
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
