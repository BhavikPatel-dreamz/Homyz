import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { prisma } from "../lib/db/prisma";
import {
  InformationApprovalStatus,
  InformationAudience,
  InformationDocumentKind,
  InformationPublicationStatus,
} from "../generated/prisma/enums";
import { informationPublicService, informationReviewService } from "../services/information-public.service";

const enabled = process.env.INFORMATION_DB_TESTS === "true";
const prefix = "phase21-fixture-";
const publishedAt = new Date(Date.now() - 1_000);
const fixtureHelpSlug = `${prefix}help`;
const fixtureHostingResourcesSlug = `${prefix}hosting-resources`;
const fixtureDocumentSlugs = [fixtureHelpSlug, fixtureHostingResourcesSlug, `${prefix}related`, `${prefix}article`, `${prefix}host-article`, `${prefix}draft`, `${prefix}policy`];

async function seed() {
  // A failed run must not leave fixed test records behind, and tests must never
  // occupy real landing slugs such as "help" or "hosting-resources".
  await prisma.informationDocument.deleteMany({ where: { slug: { in: fixtureDocumentSlugs } } });
  await prisma.informationCategory.deleteMany({ where: { slug: { startsWith: prefix } } });
  const guest = await prisma.informationCategory.create({
    data: {
      slug: `${prefix}guest`, audience: InformationAudience.GUEST, status: InformationPublicationStatus.PUBLISHED, publishedAt,
      translations: { create: { locale: "en", title: "Guest fixture topic", description: "Isolated verification category." } },
    },
  });
  const host = await prisma.informationCategory.create({
    data: {
      slug: `${prefix}host`, audience: InformationAudience.HOST, status: InformationPublicationStatus.PUBLISHED, publishedAt,
      translations: { create: { locale: "en", title: "Host fixture topic" } },
    },
  });
  await prisma.informationDocument.create({
    data: {
      kind: InformationDocumentKind.LANDING, slug: fixtureHelpSlug, status: InformationPublicationStatus.PUBLISHED, approvalStatus: InformationApprovalStatus.APPROVED, publishedAt,
      translations: { create: { locale: "en", title: "Fixture Help", heroTitle: "How can we help?", heroDescription: "Isolated test landing." } },
    },
  });
  await prisma.informationDocument.create({
    data: {
      kind: InformationDocumentKind.LANDING, slug: fixtureHostingResourcesSlug, audience: InformationAudience.HOST, status: InformationPublicationStatus.PUBLISHED, approvalStatus: InformationApprovalStatus.APPROVED, publishedAt,
      translations: { create: { locale: "en", title: "Fixture Hosting Resources" } },
    },
  });
  const related = await prisma.informationDocument.create({
    data: {
      kind: InformationDocumentKind.ARTICLE, slug: `${prefix}related`, audience: InformationAudience.GUEST, status: InformationPublicationStatus.PUBLISHED, approvalStatus: InformationApprovalStatus.APPROVED, publishedAt,
      translations: { create: { locale: "en", title: "Related fixture article", excerpt: "Related result." } },
      categories: { create: { categoryId: guest.id } },
    },
  });
  await prisma.informationDocument.create({
    data: {
      kind: InformationDocumentKind.ARTICLE, slug: `${prefix}article`, audience: InformationAudience.GUEST, status: InformationPublicationStatus.PUBLISHED, approvalStatus: InformationApprovalStatus.APPROVED, publishedAt,
      translations: { create: { locale: "en", title: "Reservation fixture article", excerpt: "Searchable published content." } },
      categories: { create: { categoryId: guest.id } },
      sections: { create: { key: "body", kind: "RICH_TEXT", translations: { create: { locale: "en", content: [
        { type: "heading", level: 2, id: "details", content: [{ text: "Details" }] },
        { type: "paragraph", content: [{ text: "Published fixture body." }] },
      ] } } } },
      faqs: { create: { status: InformationPublicationStatus.PUBLISHED, publishedAt, translations: { create: { locale: "en", question: "Fixture question?", answer: [{ type: "paragraph", content: [{ text: "Fixture answer." }] }] } } } },
      outgoingRelations: { create: { targetDocumentId: related.id } },
    },
  });
  await prisma.informationDocument.create({
    data: {
      kind: InformationDocumentKind.ARTICLE, slug: `${prefix}draft`, audience: InformationAudience.GUEST, status: InformationPublicationStatus.DRAFT,
      translations: { create: { locale: "en", title: "Unpublished fixture article" } }, categories: { create: { categoryId: guest.id } },
    },
  });
  await prisma.informationDocument.create({
    data: {
      kind: InformationDocumentKind.ARTICLE, slug: `${prefix}host-article`, audience: InformationAudience.HOST, status: InformationPublicationStatus.PUBLISHED, approvalStatus: InformationApprovalStatus.APPROVED, publishedAt,
      translations: { create: { locale: "en", title: "Host fixture article" } }, categories: { create: { categoryId: host.id } },
    },
  });
  await prisma.informationDocument.create({
    data: {
      kind: InformationDocumentKind.POLICY, slug: `${prefix}policy`, status: InformationPublicationStatus.PUBLISHED, approvalStatus: InformationApprovalStatus.APPROVED, publishedAt,
      // Deliberately metadata-only: this is not legal or policy copy.
      translations: { create: { locale: "en", title: "Non-legal fixture policy record" } },
    },
  });
  return { guest, host };
}

describe("information foundation isolated database lifecycle", { skip: !enabled }, () => {
  it("writes drafts and published records, then exposes only published content", async () => {
    const { guest, host } = await seed();
    assert.equal(guest.status, InformationPublicationStatus.PUBLISHED);
    assert.equal(host.audience, InformationAudience.HOST);

    const article = await informationPublicService.getPublishedDocument(`${prefix}article`);
    assert.ok(article);
    assert.equal(article.title, "Reservation fixture article");
    assert.equal(article.faqs.length, 1);
    assert.equal(article.related[0]?.slug, `${prefix}related`);
    assert.equal(article.related[0]?.categorySlug, `${prefix}guest`);
    assert.equal(article.sections[0]?.content[0]?.type, "heading");

    const category = await informationPublicService.getPublishedCategory(`${prefix}guest`);
    assert.ok(category);
    assert.deepEqual(category.articles.map((item) => item.slug).sort(), [`${prefix}article`, `${prefix}related`].sort());

    const hidden = await informationPublicService.getPublishedDocument(`${prefix}draft`);
    assert.equal(hidden, null);
    const results = await informationPublicService.searchPublished("Reservation");
    assert.ok(results.some((item) => item.slug === `${prefix}article`));
    assert.equal(results.find((item) => item.slug === `${prefix}article`)?.categorySlug, `${prefix}guest`);
    assert.ok(!results.some((item) => item.slug === `${prefix}draft`));
    const bodyResults = await informationPublicService.searchPublished("fixture body");
    assert.ok(bodyResults.some((item) => item.slug === `${prefix}article`));
    const reviewBodyResults = await informationReviewService.search("fixture body");
    assert.ok(reviewBodyResults.some((item) => item.slug === `${prefix}article`));
    const policies = await informationPublicService.listPublishedPolicies();
    assert.ok(policies.some((item) => item.slug === `${prefix}policy`));
  });
});

after(async () => {
  if (enabled && process.env.INFORMATION_FIXTURE_KEEP !== "true") {
    await prisma.informationDocument.deleteMany({ where: { slug: { in: fixtureDocumentSlugs } } });
    await prisma.informationCategory.deleteMany({ where: { slug: { startsWith: prefix } } });
  }
  await prisma.$disconnect();
});
