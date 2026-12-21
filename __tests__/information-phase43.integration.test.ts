import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { prisma } from "../lib/db/prisma";
import { informationAdminService } from "../services/information-admin.service";
import type { AuthUser } from "../lib/auth/types";

const target = process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null;
const enabled = process.env.INFORMATION_DB_TESTS === "true" && target?.hostname === "pgdb.dddemo.net" && target.pathname === "/homyz";
const prefix = `phase43-${Date.now().toString(36)}`;
const actor = { id: null as unknown as string, email: "phase43-test@example.test", role: "ADMIN", status: "ACTIVE", permissions: ["*"] } satisfies AuthUser;
const created = { categories: [] as string[], documents: [] as string[], faqs: [] as string[] };

describe("Phase 4.3 category and FAQ management", { skip: !enabled }, () => {
  it("guards hierarchy, assigns draft articles, filters FAQs, and reorders within a category", async () => {
    const parent = await informationAdminService.createCategory(actor, { slug: `${prefix}-parent`, audience: "GUEST", displayOrder: 10, featured: false, icon: null, parentId: null, translation: { locale: "en", title: "Phase 4.3 parent", description: "Test" } });
    created.categories.push(parent.id);
    const child = await informationAdminService.createCategory(actor, { slug: `${prefix}-child`, audience: "GUEST", displayOrder: 0, featured: false, icon: null, parentId: parent.id, translation: { locale: "en", title: "Phase 4.3 child", description: "Test" } });
    created.categories.push(child.id);
    await informationAdminService.updateCategory(actor, child.id, { slug: child.slug, parentId: parent.id, audience: "GUEST", displayOrder: 0, featured: false, icon: null, translation: { locale: "ar", title: "تصنيف تجريبي", description: "وصف تجريبي", metaTitle: "عنوان البحث", metaDescription: "وصف البحث" } });
    const localized = await prisma.informationCategoryTranslation.findUniqueOrThrow({ where: { categoryId_locale: { categoryId: child.id, locale: "ar" } } });
    assert.equal((localized.metadata as { seoTitle?: string })?.seoTitle, "عنوان البحث");
    await assert.rejects(() => informationAdminService.updateCategory(actor, parent.id, { slug: parent.slug, parentId: child.id, audience: "GUEST", displayOrder: 10, featured: false, icon: null, translation: { locale: "en", title: "Phase 4.3 parent", description: "Test" } }), /descendants/i);
    await assert.rejects(() => informationAdminService.createCategory(actor, { slug: child.slug, audience: "GUEST", displayOrder: 0, featured: false, icon: null, parentId: null, translation: { locale: "en", title: "Duplicate", description: "" } }), /already exists/i);

    const document = await informationAdminService.createDocument(actor, { slug: `${prefix}-article`, kind: "ARTICLE", audience: "GUEST", displayOrder: 0, featured: false, heroMediaAssetId: null, translation: { locale: "en", title: "Phase 4.3 article", excerpt: "Test" }, sections: [], categoryIds: [parent.id], relatedDocumentIds: [] });
    created.documents.push(document.id);
    await informationAdminService.changeCategoryAssignment(actor, parent.id, document.id, "move", child.id);
    const assigned = await informationAdminService.listCategoryAssignments(child.id);
    assert.deepEqual(assigned.articles.map((item) => item.id), [document.id]);
    assert.deepEqual((await informationAdminService.listCategoryAssignments(parent.id)).articles, []);
    const secondDocument = await informationAdminService.createDocument(actor, { slug: `${prefix}-article-two`, kind: "ARTICLE", audience: "GUEST", displayOrder: 1, featured: false, heroMediaAssetId: null, translation: { locale: "en", title: "Phase 4.3 article two", excerpt: "Test" }, sections: [], categoryIds: [child.id], relatedDocumentIds: [] });
    created.documents.push(secondDocument.id);
    await informationAdminService.reorderCategoryAssignments(actor, child.id, [secondDocument.id, document.id]);
    assert.deepEqual((await informationAdminService.listCategoryAssignments(child.id)).articles.map((item) => item.id), [secondDocument.id, document.id]);

    const first = await informationAdminService.createFaq(actor, { categoryId: child.id, documentId: null, audience: "GUEST", displayOrder: 0, translation: { locale: "en", question: `${prefix} question one?`, answer: [{ type: "paragraph", content: [{ text: "First answer" }] }] } });
    const second = await informationAdminService.createFaq(actor, { categoryId: child.id, documentId: null, audience: "GUEST", displayOrder: 1, translation: { locale: "en", question: `${prefix} question two?`, answer: [{ type: "paragraph", content: [{ text: "Second answer" }] }] } });
    created.faqs.push(first.id, second.id);
    const attached = await informationAdminService.attachFaqToDraft(actor, document.id, first.id);
    created.faqs.push(attached.id);
    assert.equal((await prisma.informationFaq.findUniqueOrThrow({ where: { id: attached.id } })).documentId, document.id);
    await informationAdminService.removeFaqFromDraft(actor, document.id, attached.id);
    assert.equal(await prisma.informationFaq.findUnique({ where: { id: attached.id } }), null);
    const page = await informationAdminService.listFaqs("en", { page: 1, limit: 25, query: prefix, categoryId: child.id });
    assert.equal(page.total, 2);
    await informationAdminService.reorder(actor, "faq", [second.id, first.id]);
    const ordered = await prisma.informationFaq.findMany({ where: { id: { in: created.faqs } }, orderBy: { displayOrder: "asc" } });
    assert.deepEqual(ordered.map((item) => item.id), [second.id, first.id]);
  });
});

after(async () => {
  if (enabled) {
    await prisma.informationFaq.deleteMany({ where: { id: { in: created.faqs } } });
    await prisma.informationDocument.deleteMany({ where: { id: { in: created.documents } } });
    await prisma.informationCategory.deleteMany({ where: { id: { in: created.categories } } });
  }
  await prisma.$disconnect();
});
