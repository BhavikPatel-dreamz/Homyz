import assert from "node:assert/strict";
import test from "node:test";
import { isValidPageBuilderData } from "@/components/page-builder/adapters/local-draft-adapter";
import { isUnsafeRichText } from "@/components/page-builder/types/style-tokens";
import { convertInformationDocumentToPuck, escapeHtml, type LegacyDocumentInput } from "./information-migration";
import { mapCmsStaticPayloadToInformationBlocks } from "@/services/cms-static-page-puck-migration.service";

function baseDoc(overrides: Partial<LegacyDocumentInput> = {}): LegacyDocumentInput {
  return {
    id: "doc_1234567890",
    slug: "test-policy",
    kind: "POLICY",
    audience: "PUBLIC",
    status: "PUBLISHED",
    approvalStatus: "APPROVED",
    sourceDocumentNumber: "12",
    documentNumber: "POL-12",
    documentVersion: "1.0",
    effectiveAt: new Date("2026-01-01T00:00:00Z"),
    jurisdiction: "Saudi Arabia",
    updatedAt: new Date("2026-06-01T00:00:00Z"),
    publishedAt: new Date("2026-01-02T00:00:00Z"),
    translations: [
      {
        locale: "en",
        title: "Cancellation Policy",
        excerpt: "Summary of cancellation terms.",
        heroTitle: null,
        heroDescription: null,
        metaTitle: "Cancellation Policy | Homyz",
        metaDescription: "Official cancellation rules.",
      },
    ],
    sections: [
      {
        id: "sec-1",
        kind: "RICH_TEXT",
        sortOrder: 0,
        translations: [
          {
            locale: "en",
            heading: "1. Refund Eligibility",
            content: [
              { type: "paragraph", content: [{ text: "Guests may cancel within 48 hours. See " }, { text: "Help", href: "/help" }] },
              { type: "heading", level: 3, content: [{ text: "1.1 Partial Refunds" }] },
              {
                type: "list",
                ordered: true,
                items: [
                  { content: [{ text: "Item one" }] },
                  {
                    content: [{ text: "Item two" }],
                    children: [{ type: "paragraph", content: [{ text: "Nested detail" }] }],
                  },
                ],
              },
              {
                type: "table",
                headers: ["Window", "Refund"],
                rows: [["48+ hours", "100%"], ["< 48 hours", "50%"]],
              },
            ],
          },
        ],
      },
    ],
    faqs: [
      {
        id: "faq-1",
        sortOrder: 0,
        translations: [
          {
            locale: "en",
            question: "When are refunds issued?",
            answer: [{ type: "paragraph", content: [{ text: "Within 5–7 business days." }] }],
          },
        ],
      },
    ],
    related: [
      {
        targetSlug: "refund-terms",
        targetKind: "POLICY",
        targetAudience: "PUBLIC",
        targetTitle: "Refund Terms",
        targetExcerpt: "Related refund policy.",
      },
    ],
    primaryCategorySlug: "policies",
    ...overrides,
  };
}

test("escapeHtml prevents XSS injection in migrated text", () => {
  assert.equal(escapeHtml('<script>alert("x")</script>'), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
});

test("POLICY migration produces valid Puck schema preserving headings, lists, tables, TOC, FAQs, and source provenance", () => {
  const res = convertInformationDocumentToPuck(baseDoc());
  assert.equal(res.templateId, "policy");
  assert.equal(res.unsupportedBlocks.length, 0);
  assert.equal(res.tocCount, 1);
  assert.equal(res.tableCount, 1);
  assert.equal(res.faqCount, 1);
  assert.equal(isValidPageBuilderData(res.data), true);

  const json = JSON.stringify(res.data);
  assert.ok(json.includes("Cancellation Policy"));
  assert.ok(json.includes("1. Refund Eligibility"));
  assert.ok(json.includes("<table>"));
  assert.ok(json.includes("100%"));
  assert.ok(json.includes("Nested detail"));
  assert.ok(json.includes("When are refunds issued?"));
  assert.ok(json.includes("Saudi Arabia"));
  assert.equal(isUnsafeRichText(json), false);
});

test("representative privacy policy wording with ordinary Data: text remains publishable and intact", () => {
  const doc = baseDoc({
    slug: "homyz-privacy-policy",
    translations: [{ locale: "en", title: "Privacy Policy", excerpt: null, heroTitle: null, heroDescription: null, metaTitle: null, metaDescription: null }],
    sections: [{
      id: "privacy-data-use",
      kind: "RICH_TEXT",
      sortOrder: 0,
      translations: [{
        locale: "en",
        heading: "Transaction & Communication Data",
        content: [
          { type: "paragraph", content: [{ text: "Transaction & Communication Data: Booking dates, property addresses, payment method tokens, billing records, and in-app messages support bookings." }] },
          { type: "heading", level: 3, content: [{ text: "Your choices" }, { text: " and rights", href: "/help" }] },
          { type: "list", ordered: true, items: [{ content: [{ text: "Review your records" }] }, { content: [{ text: "Contact support", href: "/contact-support" }] }] },
        ],
      }],
    }],
    faqs: [],
    related: [],
  });

  const converted = convertInformationDocumentToPuck(doc);
  const richText: string[] = [];
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) { value.forEach(visit); return; }
    if (!value || typeof value !== "object") return;
    const record = value as Record<string, unknown>;
    if (record.type === "Rich Text" && record.props && typeof record.props === "object") {
      const content = (record.props as Record<string, unknown>).content;
      if (typeof content === "string") richText.push(content);
    }
    Object.values(record).forEach(visit);
  };
  visit(converted.data.content);
  assert.ok(richText.length > 0);
  const html = richText.join("\n");
  assert.match(html, /Transaction &amp; Communication Data:/);
  assert.match(html, /<h3[^>]*>Your choices<a href="\/help"> and rights<\/a><\/h3>/);
  assert.match(html, /<ol><li>Review your records<\/li><li><a href="\/contact-support">Contact support<\/a><\/li><\/ol>/);
  assert.equal(isUnsafeRichText(html), false);
});

test("migration converter selects an existing locale without changing English source content", () => {
  const doc = baseDoc({
    translations: [
      { locale: "en", title: "English title", excerpt: "English copy", heroTitle: null, heroDescription: null, metaTitle: "English SEO", metaDescription: null },
      { locale: "ar", title: "عنوان عربي", excerpt: "نص عربي", heroTitle: null, heroDescription: null, metaTitle: "عنوان البحث", metaDescription: null },
    ],
    sections: [{
      id: "localized", kind: "RICH_TEXT", sortOrder: 0,
      translations: [
        { locale: "en", heading: "English heading", content: [{ type: "paragraph", content: [{ text: "English paragraph" }] }] },
        { locale: "ar", heading: "عنوان", content: [{ type: "paragraph", content: [{ text: "فقرة عربية" }] }] },
      ],
    }],
  });
  const english = convertInformationDocumentToPuck(doc, "en");
  const arabic = convertInformationDocumentToPuck(doc, "ar");
  assert.equal(english.data.root.props?.title, "English title");
  assert.equal(arabic.data.root.props?.title, "عنوان عربي");
  assert.ok(JSON.stringify(arabic.data).includes("فقرة عربية"));
  assert.ok(!JSON.stringify(arabic.data).includes("English paragraph"));
});

test("legacy CMS static-page adapter preserves complete section text, lists, accordions, and media references", () => {
  const blocks = mapCmsStaticPayloadToInformationBlocks({ sections: [
    { id: "intro", title: "Introduction", body: "First paragraph.\n\nSecond paragraph." },
    { title: "Features", layout: "STANDARD", items: [{ label: "Booking", text: "Manage dates" }, { label: "Payments", text: "Track payouts" }] },
    { title: "Questions", layout: "ACCORDION", items: [{ label: "Who can use this?", text: "Guests and hosts." }] },
    { title: "Image", imageUrl: "https://media.homyz.co/legacy/guide.jpg", imageAlt: "Guide" },
  ] });

  assert.deepEqual(blocks.map((block) => block.type), [
    "heading", "paragraph", "paragraph", "heading", "list", "heading", "accordion", "heading", "image",
  ]);
  assert.equal(blocks[1].type === "paragraph" ? blocks[1].content[0].text : "", "First paragraph.");
  assert.equal(blocks[2].type === "paragraph" ? blocks[2].content[0].text : "", "Second paragraph.");
  assert.equal(blocks[4].type === "list" ? blocks[4].items.length : 0, 2);
  assert.equal(blocks[6].type === "accordion" ? blocks[6].items[0].label : "", "Who can use this?");
  assert.equal(blocks[8].type === "image" ? blocks[8].url : "", "https://media.homyz.co/legacy/guide.jpg");
});

test("ARTICLE and LANDING migrations produce valid Puck schemas with dynamic components", () => {
  const articleRes = convertInformationDocumentToPuck(baseDoc({ id: "art_1", kind: "ARTICLE", slug: "booking-tips", audience: "GUEST", primaryCategorySlug: "bookings" }));
  assert.equal(articleRes.templateId, "article");
  assert.equal(isValidPageBuilderData(articleRes.data), true);
  assert.equal(articleRes.data.content[0].type, "Breadcrumb");
  assert.equal(articleRes.data.content[1].type, "Heading");

  const hostLandingRes = convertInformationDocumentToPuck(baseDoc({ id: "land_1", kind: "LANDING", slug: "hosting-resources", audience: "HOST" }));
  assert.equal(hostLandingRes.templateId, "hosting-resources");
  assert.equal(isValidPageBuilderData(hostLandingRes.data), true);
  assert.ok(hostLandingRes.data.content.some((n) => n.type === "ResourceHero"));
  assert.ok(hostLandingRes.data.content.some((n) => n.type === "ResourceTopics"));
});

test("unsafe script tags in legacy content are escaped rather than injected as raw HTML", () => {
  const evil = baseDoc({
    id: "evil_1",
    sections: [
      {
        id: "s-evil",
        kind: "RICH_TEXT",
        sortOrder: 0,
        translations: [
          {
            locale: "en",
            heading: "Safe heading",
            content: [{ type: "paragraph", content: [{ text: '<script>alert(1)</script>', href: "javascript:alert(1)" }] }],
          },
        ],
      },
    ],
  });
  const res = convertInformationDocumentToPuck(evil);
  const serialized = JSON.stringify(res.data);
  assert.ok(!serialized.includes("<script>"));
  assert.ok(!serialized.includes("javascript:"));
});
