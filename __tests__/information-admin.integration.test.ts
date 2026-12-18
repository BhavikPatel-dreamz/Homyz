import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import {
  InformationApprovalStatus,
  InformationNavigationPlacement,
  InformationPublicationStatus,
} from "../generated/prisma/enums";
import { prisma } from "../lib/db/prisma";
import type { AuthUser } from "../lib/auth/types";
import { cmsFooterService } from "../services/cms-footer.service";
import { informationAdminService } from "../services/information-admin.service";
import { informationPublicService, informationReviewService } from "../services/information-public.service";

const enabled = process.env.INFORMATION_DB_TESTS === "true";
const prefix = "phase7-admin-fixture";
const actor = {
  id: null as unknown as string,
  email: "phase7-isolated@example.test",
  role: "ADMIN",
  status: "ACTIVE",
  permissions: ["*"],
} satisfies AuthUser;

describe("information administration lifecycle", { skip: !enabled }, () => {
  it("keeps drafts private until a reviewed, approved, confirmed publication and supports Arabic RTL, navigation, reordering, and archiving", async () => {
    const categoryA = await informationAdminService.createCategory(actor, {
      slug: `${prefix}-category`,
      audience: "GUEST",
      displayOrder: 100,
      featured: false,
      icon: null,
      parentId: null,
      translation: { locale: "en", title: "Phase 7 category", description: "Temporary test category" },
    });
    const categoryB = await informationAdminService.createCategory(actor, {
      slug: `${prefix}-category-two`,
      audience: "GUEST",
      displayOrder: 101,
      featured: false,
      icon: null,
      parentId: null,
      translation: { locale: "en", title: "Phase 7 category two", description: "Temporary second category" },
    });

    await informationAdminService.reorder(actor, "category", [categoryB.id, categoryA.id]);
    const reorderedB = await prisma.informationCategory.findUniqueOrThrow({ where: { id: categoryB.id } });
    const reorderedA = await prisma.informationCategory.findUniqueOrThrow({ where: { id: categoryA.id } });
    assert.ok(reorderedB.displayOrder < reorderedA.displayOrder);

    await informationAdminService.transition(actor, "category", categoryA.id, "submit_review");
    await informationAdminService.transition(actor, "category", categoryA.id, "publish", true);

    const document = await informationAdminService.createDocument(actor, {
      slug: `${prefix}-article`,
      kind: "ARTICLE",
      audience: "GUEST",
      displayOrder: 0,
      featured: false,
      heroMediaAssetId: null,
      translation: { locale: "en", title: "Phase 7 draft article", excerpt: "Temporary lifecycle fixture" },
      sections: [
        {
          key: "content",
          kind: "RICH_TEXT",
          displayOrder: 0,
          imageMediaAssetId: null,
          heading: "Fixture heading",
          content: [{ type: "paragraph", content: [{ text: "The phase seven workflow keeps drafts private." }] }],
        },
      ],
      categoryIds: [categoryA.id],
      relatedDocumentIds: [],
    });

    // Draft is never visible publicly, even if listed in review preview
    assert.equal(await informationPublicService.getPublishedDocument(`${prefix}-article`), null);
    const previewDraft = await informationReviewService.getDocument(`${prefix}-article`, "en");
    assert.equal(previewDraft?.title, "Phase 7 draft article");

    // Add Arabic translation and verify preview in Arabic
    await informationAdminService.updateDocument(actor, document.id, {
      slug: `${prefix}-article`,
      kind: "ARTICLE",
      audience: "GUEST",
      displayOrder: 3,
      featured: true,
      heroMediaAssetId: null,
      translation: { locale: "ar", title: "مقال تجريبي للمرحلة السابعة", excerpt: "ملخص تجريبي" },
      sections: [
        {
          key: "content",
          kind: "RICH_TEXT",
          displayOrder: 0,
          imageMediaAssetId: null,
          heading: "عنوان تجريبي",
          content: [{ type: "paragraph", content: [{ text: "محتوى المسودة المحمي باللغة العربية." }] }],
        },
      ],
      categoryIds: [categoryA.id],
      relatedDocumentIds: [],
    });

    const previewArabic = await informationReviewService.getDocument(`${prefix}-article`, "ar");
    assert.equal(previewArabic?.title, "مقال تجريبي للمرحلة السابعة");

    // Update English text & duplicate
    await informationAdminService.updateDocument(actor, document.id, {
      slug: `${prefix}-article`,
      kind: "ARTICLE",
      audience: "GUEST",
      displayOrder: 3,
      featured: true,
      heroMediaAssetId: null,
      translation: { locale: "en", title: "Phase 7 reviewed article", excerpt: "Updated in the administration test" },
      sections: [
        {
          key: "content",
          kind: "RICH_TEXT",
          displayOrder: 0,
          imageMediaAssetId: null,
          heading: "Fixture heading",
          content: [{ type: "paragraph", content: [{ text: "The updated content is ready for review." }] }],
        },
      ],
      categoryIds: [categoryA.id],
      relatedDocumentIds: [],
    });

    const duplicate = await informationAdminService.duplicateDocument(actor, document.id);
    assert.equal(duplicate.slug, `${prefix}-article-copy`);
    assert.equal(duplicate.status, InformationPublicationStatus.DRAFT);
    assert.equal(duplicate.approvalStatus, InformationApprovalStatus.PENDING);

    await informationAdminService.transition(actor, "document", document.id, "submit_review");
    await informationAdminService.transition(actor, "document", document.id, "approve");
    await informationAdminService.transition(actor, "document", document.id, "publish", true);

    const publishedEn = await informationPublicService.getPublishedDocument(`${prefix}-article`, "en");
    assert.equal(publishedEn?.title, "Phase 7 reviewed article");
    const untranslatedAr = await informationPublicService.getPublishedDocument(`${prefix}-article`, "ar");
    assert.equal(untranslatedAr?.title, "Phase 7 reviewed article");
    assert.equal((await informationPublicService.searchPublished("مقال تجريبي للمرحلة السابعة", "ar")).length, 0);

    await informationAdminService.transitionTranslation(actor, "document", document.id, "ar", "request_changes");
    await informationAdminService.transitionTranslation(actor, "document", document.id, "ar", "submit_review");
    await informationAdminService.transitionTranslation(actor, "document", document.id, "ar", "approve");
    const publishedAr = await informationPublicService.getPublishedDocument(`${prefix}-article`, "ar");
    assert.equal(publishedAr?.title, "مقال تجريبي للمرحلة السابعة");
    assert.ok((await informationPublicService.searchPublished("مقال تجريبي للمرحلة السابعة", "ar")).some((item) => item.slug === `${prefix}-article`));

    // Footer link targets include approved & published document, exclude draft duplicate
    const footerTargets = await cmsFooterService.getLinkTargets();
    assert.ok(footerTargets.cmsPages.some((p) => p.slug === `${prefix}-article` && p.source === "information"));
    assert.ok(!footerTargets.cmsPages.some((p) => p.slug === `${prefix}-article-copy`));

    // Verify FAQ creation and reordering
    const faq = await informationAdminService.createFaq(actor, {
      categoryId: categoryA.id,
      documentId: document.id,
      audience: "GUEST",
      displayOrder: 0,
      translation: {
        locale: "en",
        question: "Phase 7 temporary FAQ?",
        answer: [{ type: "paragraph", content: [{ text: "Visible only after review and publish." }] }],
      },
    });
    await informationAdminService.transition(actor, "faq", faq.id, "submit_review");
    await informationAdminService.transition(actor, "faq", faq.id, "publish", true);

    // Navigation assignment across GUEST_NAVIGATION
    const nav = await informationAdminService.createNavigation(actor, {
      placement: InformationNavigationPlacement.GUEST_NAVIGATION,
      categoryId: null,
      documentId: document.id,
      href: null,
      audience: "GUEST",
      displayOrder: 0,
      translation: { locale: "en", label: "Temporary reviewed article" },
    });
    assert.deepEqual(
      await informationPublicService.listPublishedNavigation(InformationNavigationPlacement.GUEST_NAVIGATION, "en", "GUEST"),
      []
    );
    await informationAdminService.transition(actor, "navigation", nav.id, "submit_review");
    await informationAdminService.transition(actor, "navigation", nav.id, "publish", true);
    const navigation = await informationPublicService.listPublishedNavigation(
      InformationNavigationPlacement.GUEST_NAVIGATION,
      "en",
      "GUEST"
    );
    assert.deepEqual(
      navigation.map((item) => item.href),
      [`/help/${prefix}-category/${prefix}-article`]
    );

    // Unpublish/archive removes public & footer visibility immediately
    await informationAdminService.transition(actor, "document", document.id, "archive", true);
    assert.equal(await informationPublicService.getPublishedDocument(`${prefix}-article`), null);
    assert.deepEqual(
      await informationPublicService.listPublishedNavigation(InformationNavigationPlacement.GUEST_NAVIGATION, "en", "GUEST"),
      []
    );
    const afterArchiveTargets = await cmsFooterService.getLinkTargets();
    assert.ok(!afterArchiveTargets.cmsPages.some((p) => p.slug === `${prefix}-article`));
  });

  it("blocks public exposure of PUBLISHED documents lacking APPROVED approvalStatus and blocks unsupported source approval", async () => {
    const unapproved = await informationAdminService.createDocument(actor, {
      slug: `${prefix}-unapproved-guard`,
      kind: "POLICY",
      audience: "PUBLIC",
      displayOrder: 0,
      featured: false,
      heroMediaAssetId: null,
      translation: { locale: "en", title: "Phase 7 unapproved guard", excerpt: "Should remain hidden" },
      sections: [
        {
          key: "policy",
          kind: "RICH_TEXT",
          displayOrder: 0,
          imageMediaAssetId: null,
          heading: "Guard",
          content: [{ type: "paragraph", content: [{ text: "Unapproved unique phase7 token guardbody." }] }],
        },
      ],
      categoryIds: [],
      relatedDocumentIds: [],
    });

    // Simulate malformed state where status is PUBLISHED while approvalStatus remains PENDING
    await prisma.informationDocument.update({
      where: { id: unapproved.id },
      data: { status: InformationPublicationStatus.PUBLISHED, publishedAt: new Date() },
    });
    assert.equal(await informationPublicService.getPublishedDocument(`${prefix}-unapproved-guard`), null);
    const searchHits = await informationPublicService.searchPublished("guardbody");
    assert.equal(searchHits.length, 0);
    const targets = await cmsFooterService.getLinkTargets();
    assert.ok(!targets.cmsPages.some((p) => p.slug === `${prefix}-unapproved-guard`));

    // Verify unsupported source document cannot be approved
    const unsupportedDoc = await prisma.informationDocument.create({
      data: {
        slug: `${prefix}-unsupported-27`,
        kind: "ARTICLE",
        audience: "GUEST",
        status: InformationPublicationStatus.IN_REVIEW,
        approvalStatus: InformationApprovalStatus.PENDING,
        sourceDocumentNumber: "27",
        translations: {
          create: { locale: "en", title: "Phase 7 unsupported experiences test" },
        },
      },
    });

    await assert.rejects(
      () => informationAdminService.transition(actor, "document", unsupportedDoc.id, "approve"),
      /unsupported/i
    );

    const audit = await informationAdminService.reviewAudit();
    assert.ok(Array.isArray(audit.unsupportedSources));
    assert.equal("missingArabic" in audit, false);
    assert.ok(Array.isArray(audit.incompleteContent));
    assert.ok(Array.isArray(audit.brokenLinks));
    assert.ok(Array.isArray(audit.provenanceIssues));
  });
});

after(async () => {
  if (enabled) {
    await prisma.informationNavigationItem.deleteMany({
      where: { translations: { some: { label: "Temporary reviewed article" } } },
    });
    await prisma.informationFaq.deleteMany({
      where: { translations: { some: { question: "Phase 7 temporary FAQ?" } } },
    });
    await prisma.informationDocument.deleteMany({
      where: {
        slug: {
          in: [
            `${prefix}-article`,
            `${prefix}-article-copy`,
            `${prefix}-unapproved-guard`,
            `${prefix}-unsupported-27`,
          ],
        },
      },
    });
    await prisma.informationCategory.deleteMany({
      where: { slug: { in: [`${prefix}-category`, `${prefix}-category-two`] } },
    });
  }
  await prisma.$disconnect();
});
