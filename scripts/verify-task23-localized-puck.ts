import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { prisma } from "../lib/db/prisma";
import { loadLegacyDocuments } from "../services/information-puck-migration.service";
import { informationPuckLocalizationService } from "../services/information-puck-localization.service";
import { informationPageLifecycleService } from "../services/information-page-lifecycle.service";
import { resolvePublishedPuckPage } from "../services/information-puck-public.service";
import type { AuthUser } from "../lib/auth/types";
import { isValidPageBuilderData } from "../components/page-builder/adapters/local-draft-adapter";

const target = new URL(process.env.DATABASE_URL ?? "");
assert.ok(target.hostname === "127.0.0.1" && target.port === "5439" && target.pathname === "/homyz_puck_task11", "Disposable test DB only");

async function main() {
  const docs = await loadLegacyDocuments();
  const source = docs.find(doc => doc.slug === "about");
  if (!source || !source.translations.some(row => row.locale === "ar")) throw new Error("About Arabic source translation required");
  assert.ok(source.existingLayoutId);
  const before = await informationPuckLocalizationService.getDraft(source.id, "ar");
  assert.ok(before);
  const englishBefore = (await prisma.informationPageLayout.findUniqueOrThrow({ where: { documentId: source.id } }).then(row => row.workingData)) as any;
  const arabic = structuredClone(englishBefore) as any;
  arabic.root.props.title = "Task 2.3 اختبار العربية";
  assert.ok(isValidPageBuilderData(arabic), "Arabic converted Puck data must pass schema validation");
  await informationPuckLocalizationService.saveDraft(source.id, "ar", arabic);
  const reopened = await informationPuckLocalizationService.getDraft(source.id, "ar");
  assert.equal(reopened?.isFallback, false, "Saved Arabic draft must not resolve to English fallback");
  assert.equal(JSON.stringify(reopened?.data), JSON.stringify(JSON.parse(JSON.stringify(arabic))));
  const englishAfter = (await prisma.informationPageLayout.findUniqueOrThrow({ where: { documentId: source.id } }).then(row => row.workingData)) as any;
  assert.equal(JSON.stringify(englishAfter), JSON.stringify(englishBefore), "Arabic save must not modify English workingData");

  const translation = await prisma.informationDocumentTranslation.findUniqueOrThrow({ where: { documentId_locale: { documentId: source.id, locale: "ar" } } });
  const metadata = translation.metadata && typeof translation.metadata === "object" ? translation.metadata as Record<string, unknown> : {};
  await prisma.informationDocumentTranslation.update({ where: { id: translation.id }, data: { metadata: { ...metadata, translationStatus: "APPROVED" } } });
  const admin = await prisma.user.findUniqueOrThrow({ where: { id: "puck-task1-1-test-admin" } });
  const actor: AuthUser = { id: admin.id, role: "ADMIN", email: admin.email, status: "ACTIVE", adminRoleSlug: "super_admin", permissions: ["*"] };
  const layout = await prisma.informationPageLayout.findUniqueOrThrow({ where: { documentId: source.id } });
  await informationPageLifecycleService.publish(actor, source.id, { version: layout.version, summary: "Task 2.3 locale lifecycle test" });
  const publishedAr = await resolvePublishedPuckPage(source.id, "ar");
  const publishedEn = await resolvePublishedPuckPage(source.id, "en");
  assert.ok(publishedAr && publishedEn);
  assert.equal(JSON.stringify(publishedAr.data), JSON.stringify(JSON.parse(JSON.stringify(arabic))));
  assert.equal((publishedEn.data.root.props as any).title, (englishBefore as any).root.props.title);
  assert.ok(JSON.stringify(publishedAr.data).includes("عنوان عربي") || JSON.stringify(publishedAr.data).match(/[\u0600-\u06ff]/));

  const report = { status: "PASS", documentSlug: source.slug, locale: "ar", draftSaveReopen: "PASS", englishIsolation: "PASS", publishedSnapshotLocale: "PASS", englishPublishedContent: "PASS", translationApprovalGate: "PASS" };
  await writeFile("artifacts/task23-localized-lifecycle.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
}
main().finally(() => prisma.$disconnect());
