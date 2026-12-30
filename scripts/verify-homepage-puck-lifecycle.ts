import assert from "node:assert/strict";
import { prisma } from "../lib/db/prisma";
import type { AuthUser } from "../lib/auth/types";
import { informationPageLayoutService } from "../services/information-page-layout.service";
import { informationPageLifecycleService } from "../services/information-page-lifecycle.service";
import { resolvePublishedPuckPage } from "../services/information-puck-public.service";
import { HOMEPAGE_PUCK_DOCUMENT_ID } from "../lib/page-builder/homepage-puck";

const target = new URL(process.env.DATABASE_URL ?? "");
assert.ok(target.hostname === "127.0.0.1" && target.port === "5441" && target.pathname === "/homyz_homepage_puck_test", "Disposable homepage Puck DB only");

async function main() {
  const actorRow = await prisma.user.create({ data: { id: "homepage-puck-test-admin", email: "homepage-puck-test-admin@example.test", role: "ADMIN", status: "ACTIVE" } });
  const actor: AuthUser = { id: actorRow.id, email: actorRow.email, role: "ADMIN", status: "ACTIVE", adminRoleSlug: "super_admin", permissions: ["*", "cms.publish"] };

  assert.equal(await prisma.informationDocument.count({ where: { slug: "home" } }), 0);
  assert.equal(await resolvePublishedPuckPage(HOMEPAGE_PUCK_DOCUMENT_ID, "en"), null, "Existing renderer fallback remains active before Puck publish.");
  const initial = await informationPageLayoutService.get(HOMEPAGE_PUCK_DOCUMENT_ID);
  assert.equal(initial.version, 0);
  assert.equal(initial.data.content.filter((node) => node.type === "HomepageSection").length, 4);
  const saved = await informationPageLayoutService.save(actor.id, HOMEPAGE_PUCK_DOCUMENT_ID, { version: 0, data: initial.data, checkpoint: true });
  assert.equal(await prisma.informationDocument.count({ where: { slug: "home" } }), 1, "First save creates one canonical home document.");
  assert.deepEqual((await informationPageLayoutService.get(HOMEPAGE_PUCK_DOCUMENT_ID)).data, initial.data, "Saved draft reopens intact.");
  const firstRevision = (await informationPageLayoutService.revisions(HOMEPAGE_PUCK_DOCUMENT_ID))[0];
  assert.deepEqual((await informationPageLifecycleService.getRevisionPreview(HOMEPAGE_PUCK_DOCUMENT_ID, firstRevision.id)).data, initial.data);

  await informationPageLifecycleService.publish(actor, HOMEPAGE_PUCK_DOCUMENT_ID, { version: saved.version, summary: "Homepage lifecycle test publish" });
  const firstPublic = await resolvePublishedPuckPage(HOMEPAGE_PUCK_DOCUMENT_ID, "en");
  assert.ok(firstPublic, "Published home revision resolves through the shared published revision service.");
  assert.deepEqual(firstPublic.data, initial.data);

  const reopened = await informationPageLayoutService.get(HOMEPAGE_PUCK_DOCUMENT_ID);
  const edited = structuredClone(reopened.data);
  const listings = edited.content.find((node) => node.type === "HomepageSection" && node.props.section === "LISTINGS");
  assert.ok(listings);
  (listings.props as unknown as { heading: string }).heading = "Test heading preserved";
  const secondSave = await informationPageLayoutService.save(actor.id, HOMEPAGE_PUCK_DOCUMENT_ID, { version: reopened.version, data: edited, checkpoint: true });
  assert.deepEqual((await informationPageLayoutService.get(HOMEPAGE_PUCK_DOCUMENT_ID)).data, edited);
  await informationPageLifecycleService.publish(actor, HOMEPAGE_PUCK_DOCUMENT_ID, { version: secondSave.version, summary: "Homepage lifecycle test second publish" });
  assert.equal((await resolvePublishedPuckPage(HOMEPAGE_PUCK_DOCUMENT_ID, "en"))?.data.content[0].props.heading, "Test heading preserved");

  const rolledBack = await informationPageLifecycleService.publish(actor, HOMEPAGE_PUCK_DOCUMENT_ID, { pinnedRevisionId: firstRevision.id, isRollback: true, summary: "Homepage lifecycle test rollback" });
  assert.ok(rolledBack);
  assert.deepEqual((await resolvePublishedPuckPage(HOMEPAGE_PUCK_DOCUMENT_ID, "en"))?.data, initial.data, "Previous published homepage is recoverable by rollback.");
  assert.equal(await prisma.informationDocument.count({ where: { slug: "home" } }), 1, "Repeated save/publish did not create duplicate home identities.");
  assert.equal(await prisma.informationPageLayout.count({ where: { documentId: HOMEPAGE_PUCK_DOCUMENT_ID } }), 1);
  console.log(JSON.stringify({ status: "PASS", steps: ["open virtual home", "save", "reopen", "draft preview snapshot", "publish", "public revision resolution", "save and republish edit", "rollback to previous published revision"], canonicalHomeRecords: 1, homeLayouts: 1 }, null, 2));
}

main().finally(() => prisma.$disconnect());
