import { isSafeInformationHref } from "../lib/information/content";
import { informationCategoryHref, informationDocumentHref } from "../services/information-public.service";
import { prisma } from "../lib/db/prisma";

type Finding = { kind: string; source: string; href?: string; reason: string };
const findings: Finding[] = [];
const add = (kind: string, source: string, reason: string, href?: string) => findings.push({ kind, source, href, reason });

async function main() {
const [documents, categories, navigation, relations] = await Promise.all([
  prisma.informationDocument.findMany({ include: { categories: { include: { category: true } }, translations: true, sections: { include: { translations: true } }, faqs: { include: { translations: true } }, attachments: true } }),
  prisma.informationCategory.findMany({ include: { translations: true } }),
  prisma.informationNavigationItem.findMany({ include: { category: true, document: true, translations: true } }),
  prisma.informationDocumentRelation.findMany({ include: { sourceDocument: true, targetDocument: true } }),
]);
const documentBySlug = new Map(documents.map((document) => [document.slug, document]));
const categoryBySlug = new Map(categories.map((category) => [category.slug, category]));
const inspectHref = (kind: string, source: string, href: string | null | undefined) => {
  if (!href) return;
  if (href.includes("[") || href.includes("]")) add(kind, source, "unresolved dynamic route", href);
  else if (!isSafeInformationHref(href)) add(kind, source, "unsafe or unsupported href", href);
};

for (const category of categories) inspectHref("category", category.slug, informationCategoryHref(category));
for (const document of documents) {
  inspectHref("document", document.slug, informationDocumentHref({ ...document, categories: document.categories.map((entry) => ({ category: { slug: entry.category.slug } })) }));
  for (const section of document.sections) for (const translation of section.translations) {
    const content = Array.isArray(translation.content) ? translation.content : [];
    const serialized = JSON.stringify(content);
    for (const href of serialized.match(/"href":"([^"]+)"/g) ?? []) inspectHref("section", `${document.slug}/${section.key}`, href.slice(8, -1));
  }
  for (const attachment of document.attachments) inspectHref("attachment", document.slug, attachment.storagePath);
  const metadata = document.metadata && typeof document.metadata === "object" && !Array.isArray(document.metadata) ? document.metadata as { phase14_2?: { route?: unknown } } : null;
  if (metadata?.phase14_2?.route && typeof metadata.phase14_2.route === "string" && !metadata.phase14_2.route.includes("[")) inspectHref("application-cta", document.slug, metadata.phase14_2.route);
}
for (const item of navigation) {
  inspectHref("navigation", item.id, item.href);
  if (item.documentId && !documentBySlug.get(item.document?.slug ?? "")) add("navigation", item.id, "target document relation is missing");
  if (item.categoryId && !categoryBySlug.get(item.category?.slug ?? "")) add("navigation", item.id, "target category relation is missing");
}
for (const relation of relations) {
  if (!relation.sourceDocument || !relation.targetDocument) add("relation", `${relation.sourceDocumentId}:${relation.targetDocumentId}:${relation.kind}`, "source or target document is missing");
}
const routeInventory = {
  public: ["/help", "/help/search", "/help/[category]", "/help/[category]/[article]", "/hosting-resources", "/hosting-resources/search", "/hosting-resources/[category]", "/hosting-resources/[category]/[article]", "/policies", "/policies/[slug]", "/cancellation-policy", "/payments-and-fees", "/safety", "/contact-support", "/hosting", "/about", "/how-it-works", "/stayelite", "/referrals"],
  protectedPreview: ["/admin/information-preview/help", "/admin/information-preview/help/search", "/admin/information-preview/help/[category]", "/admin/information-preview/help/[category]/[article]", "/admin/information-preview/hosting-resources", "/admin/information-preview/hosting-resources/search", "/admin/information-preview/hosting-resources/[category]", "/admin/information-preview/hosting-resources/[category]/[article]", "/admin/information-preview/policies", "/admin/information-preview/policies/[slug]", "/admin/information-preview/navigation", "/admin/cms/footer", "/admin/information"],
};
console.log(JSON.stringify({ counts: { documents: documents.length, sources: documents.filter((document) => Boolean(document.sourceDocumentNumber)).length, categories: categories.length, navigation: navigation.length, relations: relations.length }, routeInventory, findings: { total: findings.length, byKind: findings.reduce<Record<string, number>>((acc, item) => { acc[item.kind] = (acc[item.kind] ?? 0) + 1; return acc; }, {}) }, details: findings }, null, 2));
await prisma.$disconnect();
}

main().catch(async (error) => { console.error(error); await prisma.$disconnect(); process.exitCode = 1; });
