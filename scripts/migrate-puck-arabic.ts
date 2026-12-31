import "dotenv/config";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { prisma } from "@/lib/db/prisma";
import { informationPuckLocalizationService } from "@/services/information-puck-localization.service";

async function main() {
const apply = process.argv.includes("--apply");
const actorId = process.argv.find((part) => part.startsWith("--actor="))?.slice(8);
if (apply && !actorId) throw new Error("--apply requires --actor=<admin user id>");

const documents = await prisma.informationDocument.findMany({
  orderBy: { slug: "asc" },
  select: { id: true, slug: true, kind: true, pageLayout: { select: { id: true } }, translations: { where: { locale: "ar" }, select: { puckDraft: true, puckPublished: true } } },
});
const knownSlugs = new Set(documents.map((document) => document.slug));
const legacy = await prisma.cmsContent.findMany({
  where: { type: "STATIC_PAGE", slug: { not: null } },
  orderBy: { slug: "asc" }, select: { id: true, slug: true, locale: true },
});
const candidates = [
  ...documents.map((document) => ({ id: document.id, slug: document.slug, source: document.pageLayout ? "Puck" : "Information", translated: Boolean(document.translations[0]?.puckDraft || document.translations[0]?.puckPublished) })),
  ...(!knownSlugs.has("home") ? [{ id: "homepage", slug: "home", source: "Virtual homepage", translated: false }] : []),
  ...legacy.filter((row) => row.locale === "en" && row.slug && !knownSlugs.has(row.slug)).map((row) => ({ id: row.id, slug: row.slug!, source: "Legacy CMS", translated: false })),
];
const report: { generatedAt: string; mode: string; migrated: string[]; alreadyTranslated: string[]; missing: string[]; failed: Array<{ slug: string; reason: string }> } = {
  generatedAt: new Date().toISOString(), mode: apply ? "apply" : "dry-run", migrated: [], alreadyTranslated: [], missing: [], failed: [],
};

for (const candidate of candidates) {
  if (candidate.translated) { report.alreadyTranslated.push(candidate.slug); continue; }
  if (!apply) { report.missing.push(candidate.slug); continue; }
  try {
    await informationPuckLocalizationService.generateArabic(candidate.id, actorId!);
    report.migrated.push(candidate.slug);
  } catch (error) {
    report.failed.push({ slug: candidate.slug, reason: error instanceof Error ? error.message : String(error) });
  }
}

const output = resolve(process.cwd(), "artifacts/puck-arabic-migration-report.json");
await writeFile(output, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify({ output, total: candidates.length, migrated: report.migrated.length, alreadyTranslated: report.alreadyTranslated.length, missing: report.missing.length, failed: report.failed.length }));
await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
