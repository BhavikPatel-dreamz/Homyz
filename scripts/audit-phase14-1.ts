import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { prisma } from "../lib/db/prisma";

type Countable = Record<string, unknown>;

function countBy(rows: Countable[], key: string) {
  return rows.reduce<Record<string, number>>((result, row) => {
    const value = String(row[key]);
    result[value] = (result[value] ?? 0) + 1;
    return result;
  }, {});
}

async function main() {
  const documents = await prisma.informationDocument.findMany({
    select: {
      slug: true,
      kind: true,
      audience: true,
      status: true,
      approvalStatus: true,
      sourceDocumentNumber: true,
      sourceChecksum: true,
      featured: true,
      translations: { select: { locale: true, title: true } },
      sections: { select: { translations: { select: { locale: true, content: true } } } },
      categories: { select: { category: { select: { slug: true } } } },
      outgoingRelations: { select: { targetDocumentId: true } },
      faqs: { select: { status: true } },
    },
    orderBy: { slug: "asc" },
  });
  const [navigationRows, categoryRows, faqRows] = await Promise.all([
    prisma.informationNavigationItem.findMany({ select: { placement: true, status: true, href: true, categoryId: true, documentId: true, translations: { select: { locale: true } } } }),
    prisma.informationCategory.findMany({ select: { translations: { select: { locale: true } } } }),
    prisma.informationFaq.findMany({ select: { translations: { select: { locale: true } } } }),
  ]);
  const [categories, sections, faqs, navigation, sources] = await Promise.all([
    prisma.informationCategory.count(),
    prisma.informationSection.count(),
    prisma.informationFaq.count(),
    prisma.informationNavigationItem.count(),
    prisma.informationDocument.count({ where: { sourceDocumentNumber: { not: null } } }),
  ]);
  const manifestPath = resolve("scripts/fixtures/information/client-documents.manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as { documents: Array<{ path: string; documentNumber?: string }> };
  const sourceRows = documents.filter((document) => document.sourceDocumentNumber);
  const sourceByNumber = new Map(sourceRows.map((document) => [document.sourceDocumentNumber, document]));
  let checksumMatches = 0;
  const checksumMismatches: string[] = [];
  for (const item of manifest.documents) {
    const source = await readFile(resolve(dirname(manifestPath), item.path));
    const checksum = createHash("sha256").update(source).digest("hex");
    if (item.documentNumber && sourceByNumber.get(item.documentNumber)?.sourceChecksum === checksum) checksumMatches += 1;
    else checksumMismatches.push(item.documentNumber ?? item.path);
  }

  const quality = documents.map((document) => {
    const english = document.translations.find((translation) => translation.locale === "en");
    const emptySections = document.sections.filter((section) => {
      const translation = section.translations.find((item) => item.locale === "en");
      return !translation?.content || (Array.isArray(translation.content) && translation.content.length === 0);
    }).length;
    return {
      slug: document.slug,
      kind: document.kind,
      audience: document.audience,
      status: document.status,
      approvalStatus: document.approvalStatus,
      sourceDocumentNumber: document.sourceDocumentNumber,
      featured: document.featured,
      hasEnglishTitle: Boolean(english?.title),
      sections: document.sections.length,
      emptySections,
      categories: document.categories.length,
      related: document.outgoingRelations.length,
      faqs: document.faqs.length,
    };
  });
  const localeCount = (items: Array<{ locale: string }>) => countBy(items, "locale");
  const navigationByPlacement = countBy(navigationRows as unknown as Countable[], "placement");
  const navigationByStatus = countBy(navigationRows as unknown as Countable[], "status");
  const translationCoverage = {
    documents: localeCount(documents.flatMap((document) => document.translations)),
    sections: localeCount(documents.flatMap((document) => document.sections.flatMap((section) => section.translations))),
    categories: localeCount(categoryRows.flatMap((category) => category.translations)),
    faqs: localeCount(faqRows.flatMap((faq) => faq.translations)),
    navigation: localeCount(navigationRows.flatMap((row) => row.translations)),
  };

  console.log(JSON.stringify({
    totals: { documents: documents.length, sources, categories, sections, faqs, navigation },
    provenance: { manifestDocuments: manifest.documents.length, checksumMatches, checksumMismatches },
    byKind: countBy(quality, "kind"),
    byAudience: countBy(quality, "audience"),
    byStatus: countBy(quality, "status"),
    byApprovalStatus: countBy(quality, "approvalStatus"),
    navigation: { byPlacement: navigationByPlacement, byStatus: navigationByStatus },
    translationCoverage,
    quality: {
      articles: quality.filter((row) => row.kind === "ARTICLE").length,
      articlesWithoutSections: quality.filter((row) => row.kind === "ARTICLE" && row.sections === 0).length,
      articlesWithEmptySections: quality.filter((row) => row.kind === "ARTICLE" && row.emptySections > 0).length,
      articlesWithoutCategories: quality.filter((row) => row.kind === "ARTICLE" && row.categories === 0).length,
      articlesWithoutEnglishTitle: quality.filter((row) => row.kind === "ARTICLE" && !row.hasEnglishTitle).length,
      articlesWithoutRelated: quality.filter((row) => row.kind === "ARTICLE" && row.related === 0).length,
    },
    operationalDrafts: quality.filter((row) => !row.sourceDocumentNumber && row.kind === "ARTICLE"),
    unsupportedSourceNumbers: ["27", "44", "45", "58", "60", "69"],
  }, null, 2));
}

main().finally(() => prisma.$disconnect());
