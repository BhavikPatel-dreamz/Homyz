import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { prisma } from "@/lib/db/prisma";
import { informationPageLayoutService } from "@/services/information-page-layout.service";
import { resolvePuckCmsSources, selectPuckCms } from "@/services/information-puck-data.service";
import { pageBuilderConfig } from "@/components/page-builder/config/page-builder-config";
import type { PageBuilderData } from "@/components/page-builder/types/data";
import type { CmsEntity, CmsSource } from "@/components/page-builder/types/cms-source";

const url = new URL(process.env.DATABASE_URL ?? "");
if (!(["localhost", "127.0.0.1", "::1"].includes(url.hostname) && url.port === "5439" && url.pathname === "/homyz_puck_phase12")) {
  throw new Error("Phase 1.5 fixtures may write only to local homyz_puck_phase12 on port 5439.");
}

const publishedAt = new Date("2026-12-01T00:00:00Z");
const articleSlugs = ["phase15-booking-guide", "phase15-hosting-guide", "phase15-fees-guide"];
const policySlugs = ["phase15-test-policy", "phase15-related-policy"];
const categorySlugs = ["phase15-help", "phase15-help-child", "phase15-hosting", "phase15-empty"];
const source = (entity: CmsEntity, mode: CmsSource["mode"], patch: Partial<CmsSource> = {}): CmsSource => ({ version: 1, entity, mode, limit: 6, ...patch });

async function main() {
  const actor = await prisma.user.findFirstOrThrow({ where: { email: "phase12-browser@example.test", role: "ADMIN" }, select: { id: true } });
  const categoryIds: Record<string, string> = {};
  for (const [index, slug] of categorySlugs.entries()) {
    const parentId = slug === "phase15-help-child" ? categoryIds["phase15-help"] : null;
    const category = await prisma.informationCategory.upsert({ where: { slug }, create: { slug, parentId, audience: slug === "phase15-hosting" ? "HOST" : "GUEST", status: "PUBLISHED", publishedAt, displayOrder: index }, update: { parentId, status: "PUBLISHED", publishedAt, displayOrder: index } });
    categoryIds[slug] = category.id;
    await prisma.informationCategoryTranslation.upsert({ where: { categoryId_locale: { categoryId: category.id, locale: "en" } }, create: { categoryId: category.id, locale: "en", title: slug.replace("phase15-", "").replaceAll("-", " "), description: `Phase 1.5 isolated ${slug} category` }, update: {} });
  }
  await prisma.informationCategoryTranslation.upsert({ where: { categoryId_locale: { categoryId: categoryIds["phase15-help"], locale: "ar" } }, create: { categoryId: categoryIds["phase15-help"], locale: "ar", title: "مساعدة الاختبار", metadata: { translationStatus: "APPROVED" } }, update: { metadata: { translationStatus: "APPROVED" } } });

  const documentIds: Record<string, string> = {};
  for (const [index, slug] of [...articleSlugs, "phase15-draft-article", ...policySlugs].entries()) {
    const policy = policySlugs.includes(slug);
    const draft = slug === "phase15-draft-article";
    const document = await prisma.informationDocument.upsert({ where: { slug }, create: { slug, kind: policy ? "POLICY" : "ARTICLE", audience: slug === "phase15-hosting-guide" ? "HOST" : "GUEST", status: draft ? "DRAFT" : "PUBLISHED", approvalStatus: draft ? "PENDING" : "APPROVED", publishedAt: draft ? null : publishedAt, effectiveAt: policy ? new Date("2026-11-15T00:00:00Z") : null, featured: slug === "phase15-hosting-guide", displayOrder: index }, update: { status: draft ? "DRAFT" : "PUBLISHED", approvalStatus: draft ? "PENDING" : "APPROVED", publishedAt: draft ? null : publishedAt } });
    documentIds[slug] = document.id;
    const title = slug.replace("phase15-", "").replaceAll("-", " ");
    await prisma.informationDocumentTranslation.upsert({ where: { documentId_locale: { documentId: document.id, locale: "en" } }, create: { documentId: document.id, locale: "en", title, excerpt: `Isolated source summary for ${title}` }, update: {} });
    if (slug === articleSlugs[0]) await prisma.informationDocumentTranslation.upsert({ where: { documentId_locale: { documentId: document.id, locale: "ar" } }, create: { documentId: document.id, locale: "ar", title: "دليل الحجز", metadata: { translationStatus: "APPROVED" } }, update: { metadata: { translationStatus: "APPROVED" } } });
    if (slug === articleSlugs[1]) await prisma.informationDocumentTranslation.upsert({ where: { documentId_locale: { documentId: document.id, locale: "ar" } }, create: { documentId: document.id, locale: "ar", title: "مسودة غير منشورة", metadata: { translationStatus: "DRAFT" } }, update: { metadata: { translationStatus: "DRAFT" } } });
    const categoryId = categoryIds[policy ? "phase15-help" : slug === "phase15-hosting-guide" ? "phase15-hosting" : "phase15-help-child"];
    await prisma.informationDocumentCategory.upsert({ where: { documentId_categoryId: { documentId: document.id, categoryId } }, create: { documentId: document.id, categoryId }, update: {} });
    if (policy) {
      const section = await prisma.informationSection.upsert({ where: { documentId_key: { documentId: document.id, key: "phase15-authoritative-section" } }, create: { documentId: document.id, key: "phase15-authoritative-section", kind: "RICH_TEXT" }, update: {} });
      await prisma.informationSectionTranslation.upsert({ where: { sectionId_locale: { sectionId: section.id, locale: "en" } }, create: { sectionId: section.id, locale: "en", heading: "Test policy wording", content: [{ type: "paragraph", content: [{ text: "This isolated policy wording is authoritative for this test record." }] }, { type: "heading", level: 3, id: "phase15-terms", content: [{ text: "Terms" }] }, { type: "paragraph", content: [{ text: "Exact test terms remain in InformationSectionTranslation." }] }] }, update: {} });
    }
  }
  await prisma.informationDocumentRelation.upsert({ where: { sourceDocumentId_targetDocumentId_kind: { sourceDocumentId: documentIds[articleSlugs[0]], targetDocumentId: documentIds[articleSlugs[2]], kind: "RELATED" } }, create: { sourceDocumentId: documentIds[articleSlugs[0]], targetDocumentId: documentIds[articleSlugs[2]], kind: "RELATED" }, update: {} });
  await prisma.informationDocumentRelation.upsert({ where: { sourceDocumentId_targetDocumentId_kind: { sourceDocumentId: documentIds[policySlugs[0]], targetDocumentId: documentIds[policySlugs[1]], kind: "RELATED" } }, create: { sourceDocumentId: documentIds[policySlugs[0]], targetDocumentId: documentIds[policySlugs[1]], kind: "RELATED" }, update: {} });
  for (let index = 0; index < 2; index++) {
    const id = `phase15-faq-${index + 1}`;
    await prisma.informationFaq.upsert({ where: { id }, create: { id, categoryId: categoryIds["phase15-help-child"], documentId: documentIds[articleSlugs[0]], status: "PUBLISHED", publishedAt, displayOrder: index }, update: { status: "PUBLISHED", publishedAt } });
    await prisma.informationFaqTranslation.upsert({ where: { faqId_locale: { faqId: id, locale: "en" } }, create: { faqId: id, locale: "en", question: `Phase 1.5 question ${index + 1}?`, answer: [{ type: "paragraph", content: [{ text: `Authoritative test answer ${index + 1}.` }] }] }, update: {} });
  }
  for (let index = 0; index < 2; index++) {
    const id = `phase15-navigation-${index + 1}`;
    await prisma.informationNavigationItem.upsert({ where: { id }, create: { id, placement: index ? "HOSTING_RESOURCES" : "HELP_CENTER", documentId: documentIds[articleSlugs[index]], status: "PUBLISHED", publishedAt, displayOrder: index }, update: { status: "PUBLISHED", publishedAt } });
    await prisma.informationNavigationItemTranslation.upsert({ where: { navigationItemId_locale: { navigationItemId: id, locale: "en" } }, create: { navigationItemId: id, locale: "en", label: `Phase 1.5 navigation ${index + 1}` }, update: {} });
  }

  const mapping: Record<string, CmsSource> = {
    Articles: source("article", "category", { categoryId: categoryIds["phase15-help-child"], order: "newest" }),
    FeaturedArticles: source("article", "featured"), RelatedArticles: source("article", "manual", { ids: [documentIds[articleSlugs[0]], documentIds[articleSlugs[2]]] }),
    PopularArticles: source("article", "manual", { ids: [documentIds[articleSlugs[0]], documentIds[articleSlugs[2]]] }), ResourceArticles: source("article", "category", { categoryId: categoryIds["phase15-hosting"] }),
    ArticleCard: source("article", "manual", { ids: [documentIds[articleSlugs[0]]], limit: 1 }), FeaturedGuide: source("article", "manual", { ids: [documentIds[articleSlugs[1]]], limit: 1 }),
    Categories: source("category", "children", { categoryId: categoryIds["phase15-help"] }), CategoryCard: source("category", "manual", { ids: [categoryIds["phase15-help-child"]], limit: 1 }),
    HelpTopicGrid: source("category", "children", { categoryId: categoryIds["phase15-help"] }), ResourceTopics: source("category", "manual", { ids: [categoryIds["phase15-hosting"]] }),
    FAQ: source("faq", "manual", { ids: ["phase15-faq-2", "phase15-faq-1"] }), Accordion: source("faq", "category", { categoryId: categoryIds["phase15-help-child"] }),
    PolicyContent: source("policy", "manual", { ids: [documentIds[policySlugs[0]]], limit: 1 }), TableOfContents: source("policy", "manual", { ids: [documentIds[policySlugs[0]]], limit: 1 }), EffectiveDate: source("policy", "manual", { ids: [documentIds[policySlugs[0]]], limit: 1 }), RelatedPolicies: source("policy", "related", { documentId: documentIds[policySlugs[0]] }),
    Header: source("navigation", "navigation", { placement: "HELP_CENTER" }), Footer: source("navigation", "navigation", { placement: "HOSTING_RESOURCES" }), Breadcrumb: source("navigation", "manual", { ids: ["phase15-navigation-1"] }), "Navigation Menu": source("navigation", "navigation", { placement: "HELP_CENTER" }),
  };
  const draftIds: Record<string, string> = {};
  const attachSources = (value: unknown): void => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) { value.forEach(attachSources); return; }
    const node = value as Record<string, unknown>;
    if (typeof node.type === "string" && node.props && typeof node.props === "object" && !Array.isArray(node.props)) {
      const props = node.props as Record<string, unknown>;
      if (mapping[node.type]) props.cmsSource = mapping[node.type];
      Object.values(props).forEach(attachSources);
      return;
    }
    Object.values(node).forEach(attachSources);
  };
  for (const templateId of ["showcase", "help-center", "hosting-resources", "about", "policy", "contact-support"]) {
    const layout = await prisma.informationPageLayout.findFirst({ where: { templateId, document: { slug: { startsWith: "puck-draft-" }, status: "DRAFT" } }, orderBy: { updatedAt: "desc" } });
    assert.ok(layout, `Missing ${templateId} isolated sample draft`);
    const data = structuredClone(layout.workingData) as PageBuilderData;
    attachSources(data.content);
    if (templateId === "about" || templateId === "contact-support") {
      const type = templateId === "about" ? "Articles" : "FAQ";
      if (!data.content.some((node) => node.props.id === `phase15-${type.toLowerCase()}`)) {
        data.content.push({ type, props: { ...(pageBuilderConfig.components[type].defaultProps as Record<string, unknown>), id: `phase15-${type.toLowerCase()}`, cmsSource: mapping[type] } } as PageBuilderData["content"][number]);
      }
    }
    const before = JSON.stringify(layout.workingData);
    if (JSON.stringify(data) !== before) await informationPageLayoutService.save(actor.id, layout.documentId, { version: layout.version, data, checkpoint: true });
    draftIds[templateId] = layout.documentId;
  }

  const selected = await selectPuckCms({ entity: "article", q: "phase15", limit: 2 });
  assert.ok(selected.total >= 4);
  assert.equal(selected.items.length, 2);
  const sources = [mapping.Articles, mapping.FAQ, mapping.Categories, mapping.PolicyContent, mapping.RelatedPolicies, mapping.Header];
  const start = performance.now();
  const admin = await resolvePuckCmsSources(sources, { mode: "admin", currentDocumentId: documentIds[policySlugs[0]] });
  const adminMs = performance.now() - start;
  assert.ok(admin[0].items.some((item) => item.id === documentIds[articleSlugs[0]]));
  assert.deepEqual(admin[1].items.map((item) => item.id), ["phase15-faq-2", "phase15-faq-1"]);
  assert.equal(admin[2].items[0]?.parentId, categoryIds["phase15-help"]);
  assert.equal(admin[3].items[0]?.sections?.[0]?.heading, "Test policy wording");
  assert.equal(admin[4].items[0]?.id, documentIds[policySlugs[1]]);
  assert.equal(admin[5].items[0]?.href?.includes(articleSlugs[0]), true);
  const draftSource = source("article", "manual", { ids: [documentIds["phase15-draft-article"]] });
  const draftAdmin = await resolvePuckCmsSources([draftSource], { mode: "admin" });
  const draftPublic = await resolvePuckCmsSources([draftSource], { mode: "public" });
  assert.equal(draftAdmin[0].items[0]?.status, "DRAFT");
  assert.equal(draftPublic[0].items.length, 0);
  const arPublic = await resolvePuckCmsSources([source("article", "manual", { ids: [documentIds[articleSlugs[1]]] })], { mode: "public", locale: "ar" });
  assert.equal(arPublic[0].items[0]?.locale, "en");
  const publicTitle = "Phase 1.5.1 Public Fixture";
  let publicFixture = await prisma.informationPageLayout.findFirst({ where: { document: { translations: { some: { locale: "en", title: publicTitle } } } }, select: { id: true, documentId: true, publishedRevisionId: true } });
  if (!publicFixture) {
    const data: PageBuilderData = {
      root: { props: { title: publicTitle, description: "Isolated published test page", background: "white" } },
      content: [
        { type: "Articles", props: { ...(pageBuilderConfig.components.Articles.defaultProps as Record<string, unknown>), id: "phase151-public-articles", cmsSource: source("article", "manual", { ids: [documentIds[articleSlugs[0]], documentIds["phase15-draft-article"]] }) } } as PageBuilderData["content"][number],
        { type: "FAQ", props: { ...(pageBuilderConfig.components.FAQ.defaultProps as Record<string, unknown>), id: "phase151-public-faq", cmsSource: source("faq", "manual", { ids: ["phase15-faq-1"] }) } } as PageBuilderData["content"][number],
      ],
    };
    const created = await informationPageLayoutService.create(actor.id, { title: publicTitle, templateId: "blank", data, checkpoint: true });
    publicFixture = await prisma.informationPageLayout.findUniqueOrThrow({ where: { documentId: created.documentId }, select: { id: true, documentId: true, publishedRevisionId: true } });
  }
  const publishedRevision = await prisma.informationPageRevision.findFirstOrThrow({ where: { layoutId: publicFixture.id }, orderBy: { revisionNumber: "asc" }, select: { id: true } });
  await prisma.informationPageLayout.update({ where: { id: publicFixture.id }, data: { publishedRevisionId: publishedRevision.id } });
  await prisma.informationDocument.update({ where: { id: publicFixture.documentId }, data: { status: "PUBLISHED", approvalStatus: "APPROVED", publishedAt } });
  const { resolvePublishedPuckPage } = await import("@/services/information-puck-public.service");
  const publicPage = await resolvePublishedPuckPage(publicFixture.documentId);
  assert.ok(publicPage);
  const publicArticles = Object.values(publicPage.resolution.sources).find((items) =>
    items.some((item) => typeof item === "object" && item !== null && "entity" in item && (item as { entity?: string }).entity === "article"),
  );
  assert.equal(publicArticles?.length, 1);
  console.log(JSON.stringify({ result: "PASS", draftIds, publicFixtureDocumentId: publicFixture.documentId, fixture: { articleIds: articleSlugs.map((slug) => documentIds[slug]), categoryIds, faqIds: ["phase15-faq-1", "phase15-faq-2"], policyIds: policySlugs.map((slug) => documentIds[slug]) }, adminResolutionMs: +adminMs.toFixed(1), adminPayloadBytes: Buffer.byteLength(JSON.stringify(admin)), selectorTotal: selected.total }, null, 2));
}

main().finally(() => prisma.$disconnect());
