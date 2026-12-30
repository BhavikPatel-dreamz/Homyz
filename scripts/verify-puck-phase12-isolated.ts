import assert from "node:assert/strict";
import { prisma } from "@/lib/db/prisma";
import { informationPageLayoutService } from "@/services/information-page-layout.service";
import type { PageBuilderData } from "@/components/page-builder/types/data";

const databaseUrl = new URL(process.env.DATABASE_URL ?? "");
if (!["localhost", "127.0.0.1", "::1"].includes(databaseUrl.hostname) || databaseUrl.pathname !== "/homyz_puck_phase12") {
  throw new Error("This verification script only writes to the isolated local homyz_puck_phase12 database");
}

const data: PageBuilderData = {
  root: { props: { title: "Isolated Puck page", description: "", background: "white" } },
  content: [{ type: "Heading", props: { id: "heading-one", text: "First", level: "h2", align: "left", color: "#182b24" } }],
};

async function main() {
  const actor = await prisma.user.create({ data: { role: "ADMIN", status: "ACTIVE", email: `phase12-${Date.now()}@example.test` } });
  const created = await informationPageLayoutService.create(actor.id, { title: "Isolated Puck page", templateId: "blank", data });
  assert.equal(created.version, 1);
  assert.equal((await informationPageLayoutService.get(created.documentId)).data.content.length, 1);

  const duplicateIds = structuredClone(data);
  duplicateIds.content.push(structuredClone(duplicateIds.content[0]));
  await assert.rejects(informationPageLayoutService.create(actor.id, { title: "Isolated Puck page", templateId: "blank", data: duplicateIds }));
  const unsafeLink = structuredClone(data);
  unsafeLink.content.push({ type: "Button", props: { id: "unsafe-button", label: "Unsafe", href: "javascript:alert(1)", variant: "primary" } });
  await assert.rejects(informationPageLayoutService.create(actor.id, { title: "Isolated Puck page", templateId: "blank", data: unsafeLink }), /Unsafe href/);

  const changed: PageBuilderData = structuredClone(data);
  changed.content = [];
  const autosaved = await informationPageLayoutService.save(actor.id, created.documentId, { version: created.version, data: changed, checkpoint: false });
  assert.equal(autosaved.version, 2);
  assert.equal((await informationPageLayoutService.get(created.documentId)).data.content.length, 0);
  assert.equal((await informationPageLayoutService.revisions(created.documentId)).length, 0);

  const checkpoint = await informationPageLayoutService.save(actor.id, created.documentId, { version: autosaved.version, data, checkpoint: true });
  assert.equal(checkpoint.latestRevisionNumber, 1);
  await assert.rejects(
    informationPageLayoutService.save(actor.id, created.documentId, { version: autosaved.version, data: changed, checkpoint: false }),
    /changed in another session/,
  );

  const revisions = await informationPageLayoutService.revisions(created.documentId);
  assert.equal(revisions.length, 1);
  assert.equal(revisions[0].revisionNumber, 1);
  const restored = await informationPageLayoutService.restore(actor.id, created.documentId, revisions[0].id, checkpoint.version);
  assert.equal(restored.latestRevisionNumber, 2);
  assert.equal(restored.data.content.length, 1);
  const renamed = structuredClone(data);
  renamed.root.props!.title = "Renamed isolated page";
  await informationPageLayoutService.save(actor.id, created.documentId, { version: restored.version, data: renamed, checkpoint: false });
  const translation = await prisma.informationDocumentTranslation.findUniqueOrThrow({
    where: { documentId_locale: { documentId: created.documentId, locale: "en" } },
  });
  assert.equal(translation.title, "Renamed isolated page");
  const duplicate = await informationPageLayoutService.duplicate(actor.id, created.documentId);
  assert.notEqual(duplicate.documentId, created.documentId);
  assert.equal(duplicate.data.content.length, 1);
  assert.equal(duplicate.data.root.props?.title, "Renamed isolated page copy");
  assert.equal((await informationPageLayoutService.revisions(duplicate.documentId)).length, 0);
  const duplicateDocument = await prisma.informationDocument.findUniqueOrThrow({ where: { id: duplicate.documentId } });
  assert.equal(duplicateDocument.status, "DRAFT");
  const document = await prisma.informationDocument.findUniqueOrThrow({ where: { id: created.documentId } });
  assert.equal(document.status, "DRAFT");
  assert.equal(document.publishedAt, null);
  console.log("Isolated Puck database workflow passed: create, autosave, deletion, checkpoint, conflict, restore, duplicate, no publication");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
