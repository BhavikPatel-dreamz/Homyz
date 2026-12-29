import assert from "node:assert/strict";
import test from "node:test";
import { isValidPageBuilderData } from "@/components/page-builder/adapters/local-draft-adapter";
import { isUnsafeRichText } from "@/components/page-builder/types/style-tokens";
import { convertInformationDocumentToPuck, escapeHtml, type LegacyDocumentInput } from "./information-migration";
import { stripDuplicateLeadingHeading, type InformationBlock } from "@/lib/information/content";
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

  const policyTwoCol = res.data.content.find((n) => n.type === "TwoColumn");
  assert.ok(policyTwoCol);
  const policyLeft = (policyTwoCol.props as { left: Array<{ type: string; props: Record<string, unknown> }> }).left;
  const polNode = policyLeft.find((n) => n.type === "PolicyContent");
  assert.ok(polNode, "POLICY migration must include PolicyContent wrapper");
  assert.equal(polNode.props.policyTitle, "", "PolicyContent must not duplicate Page Header title");
  assert.equal(polNode.props.summary, "", "PolicyContent must not duplicate Page Header subtitle");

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

  // Cancellation and Refunds / editorial landing parity check!
  const editorialRes = convertInformationDocumentToPuck(baseDoc({
    id: "ed_1",
    kind: "LANDING",
    slug: "cancellation-and-refunds",
    audience: "PUBLIC",
    metadata: { actions: [{ label: "Contact support", href: "/contact-support" }, { label: "Read policies", href: "/policies" }] },
    related: [{
      targetSlug: "guest-refund-guide",
      targetKind: "ARTICLE",
      targetAudience: "GUEST",
      targetTitle: "Guest refund guide",
      targetExcerpt: "How refunds work.",
      targetCategorySlug: "cancellations",
    }],
  }));
  assert.equal(isValidPageBuilderData(editorialRes.data), true);
  const hdr = editorialRes.data.content.find((n) => n.type === "Page Header");
  assert.ok(hdr, "Editorial landing must have Page Header");
  const hdrProps = hdr.props as Record<string, unknown>;
  assert.equal(hdrProps.variant, "editorial");
  assert.equal(hdrProps.subtitle, "Summary of cancellation terms.", "Page Header must use 'subtitle', NOT 'description'");
  assert.equal(hdrProps.description, undefined);
  assert.equal((hdrProps.actions as Array<{ label: string }>).length, 2);
  assert.equal((hdrProps.breadcrumbs as Array<{ label: string }>).length, 2);

  const twoCol = editorialRes.data.content.find((n) => n.type === "TwoColumn");
  assert.ok(twoCol, "Editorial landing with headings must have TwoColumn sticky TOC");
  const tcProps = twoCol.props as Record<string, unknown>;
  assert.equal(tcProps.ratio, "editorial");
  const left = tcProps.left as Array<{ type: string; props: Record<string, unknown> }>;
  const right = tcProps.right as Array<{ type: string; props: Record<string, unknown> }>;
  assert.ok(left.some((n) => n.type === "Section"), "Sections must be wrapped as styled cards");
  assert.ok(left.some((n) => n.type === "FAQ"), "FAQs must be preserved inside main column");
  const rel = left.find((n) => n.type === "RelatedArticles");
  assert.ok(rel, "Related guidance must be preserved on LANDING pages");
  const refs = rel.props.selectedRefs as Array<{ item: { href: string } }>;
  assert.equal(refs[0].item.href, "/help/cancellations/guest-refund-guide");
  assert.ok(right.some((n) => n.type === "TableOfContents"), "Sticky TOC must live in right column");
  assert.equal(editorialRes.data.root.props?.fontFamily, "poppins");
});

test("help, host landing, company/program, and article migrations preserve preview template parity", () => {
  const helpRes = convertInformationDocumentToPuck(baseDoc({
    id: "help_1",
    kind: "LANDING",
    slug: "help",
    audience: "PUBLIC",
  }));
  assert.equal(isValidPageBuilderData(helpRes.data), true);
  assert.ok(helpRes.data.content.some((n) => n.type === "HelpSearch"));
  assert.ok(helpRes.data.content.some((n) => n.type === "HelpTopicGrid"));
  assert.ok(helpRes.data.content.some((n) => n.type === "PopularArticles"));
  assert.ok(helpRes.data.content.some((n) => n.type === "CTA"));

  const hostRes = convertInformationDocumentToPuck(baseDoc({
    id: "host_1",
    kind: "LANDING",
    slug: "become-a-host",
    audience: "HOST",
    metadata: {
      hostLanding: {
        eyebrow: "Host on Homyz",
        image: { src: "/images/information/host-landing-hero.png", alt: "Host hero" },
        heroActions: [{ label: "Start listing", href: "/host/start" }],
        benefits: { heading: "Why host", description: "Earn more.", items: [{ title: "Flexible schedule", description: "Host when it suits you." }] },
        process: { heading: "How it works", description: "Three steps.", steps: [{ number: "01", title: "List", description: "Create listing." }] },
        propertyTypes: { heading: "Types", description: "Homes and villas.", items: [{ title: "Apartments", description: "City stays." }] },
        pricing: { heading: "Pricing", description: "Stay in control.", items: [{ title: "Nightly rates", description: "Set your price." }, { title: "Payouts", description: "Fast transfers." }] },
        safety: { heading: "Safety first", description: "Verified guests.", action: { label: "Learn more", href: "/safety" } },
        finalCta: { heading: "Ready to host?", description: "Publish today.", action: { label: "Get started", href: "/host/start" } },
      },
    },
  }));
  assert.equal(isValidPageBuilderData(hostRes.data), true);
  assert.ok(hostRes.data.content.some((n) => n.type === "Hero"));
  assert.ok(hostRes.data.content.some((n) => n.type === "FeatureCards"));
  assert.ok(hostRes.data.content.some((n) => n.type === "HowItWorks"));
  assert.ok(hostRes.data.content.some((n) => n.type === "CardGrid"));
  assert.ok(hostRes.data.content.some((n) => n.type === "CTA"));

  const aboutRes = convertInformationDocumentToPuck(baseDoc({ id: "about_1", kind: "LANDING", slug: "about", audience: "PUBLIC" }));
  assert.equal(isValidPageBuilderData(aboutRes.data), true);
  assert.equal((aboutRes.data.content[0].props as Record<string, unknown>).backgroundColor, "#f2ede5");

  const stayEliteRes = convertInformationDocumentToPuck(baseDoc({ id: "se_1", kind: "LANDING", slug: "stayelite", audience: "PUBLIC" }));
  assert.equal(isValidPageBuilderData(stayEliteRes.data), true);
  assert.equal(stayEliteRes.data.content[0].type, "Hero");
  assert.equal((stayEliteRes.data.content[0].props as Record<string, unknown>).backgroundColor, "#171b18");

  const referralsRes = convertInformationDocumentToPuck(baseDoc({ id: "ref_1", kind: "LANDING", slug: "referrals", audience: "PUBLIC" }));
  assert.equal(isValidPageBuilderData(referralsRes.data), true);
  assert.equal((referralsRes.data.content[0].props as Record<string, unknown>).backgroundColor, "#e5eee8");

  const articleWithToc = convertInformationDocumentToPuck(baseDoc({ id: "art_2", kind: "ARTICLE", slug: "check-in-guide", audience: "GUEST", primaryCategorySlug: "stays" }));
  assert.equal(isValidPageBuilderData(articleWithToc.data), true);
  assert.equal(articleWithToc.data.content[0].type, "Breadcrumb");
  assert.equal(articleWithToc.data.content[1].type, "Heading");
  assert.equal(articleWithToc.data.content[2].type, "Paragraph");
  assert.equal(articleWithToc.data.content[3].type, "TwoColumn");
  assert.equal(articleWithToc.data.root.props?.fontFamily, "poppins");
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

test("duplicate leading section heading blocks (legacy structure-imported-information bug) are deduplicated once everywhere", () => {
  const doc = baseDoc({
    id: "ts_71",
    slug: "timeshare-and-shared-ownership-stays-policy",
    kind: "POLICY",
    sections: [
      {
        id: "sec-1",
        kind: "RICH_TEXT",
        sortOrder: 0,
        translations: [
          {
            locale: "en",
            heading: "1. Eligibility & Co-Owner Authorization",
            content: [
              { type: "heading", level: 2, id: "1-eligibility-co-owner", content: [{ text: "1. Eligibility & Co-Owner Authorization" }] },
              { type: "paragraph", content: [{ text: "All co-owners must provide written consent." }] },
              { type: "heading", level: 3, id: "1-1-verification", content: [{ text: "1.1 Verification Documents" }] },
              { type: "paragraph", content: [{ text: "Upload title deed and notarized authorization." }] },
            ],
          },
        ],
      },
      {
        id: "sec-2",
        kind: "RICH_TEXT",
        sortOrder: 1,
        translations: [
          {
            locale: "en",
            heading: "2. Licensing & Resort Check-In Disclosures",
            content: [
              { type: "heading", level: 2, id: "2-licensing-resort", content: [{ text: "2. Licensing & Resort Check-In Disclosures" }] },
              { type: "paragraph", content: [{ text: "Hosts must disclose resort check-in rules." }] },
            ],
          },
        ],
      },
    ],
    faqs: [],
    related: [],
  });

  const res = convertInformationDocumentToPuck(doc);
  const htmlChunks: string[] = [];
  const collectHtml = (val: unknown): void => {
    if (Array.isArray(val)) { val.forEach(collectHtml); return; }
    if (!val || typeof val !== "object") return;
    const rec = val as Record<string, unknown>;
    if (rec.type === "Rich Text" && rec.props && typeof rec.props === "object") {
      const html = (rec.props as Record<string, unknown>).content;
      if (typeof html === "string") htmlChunks.push(html);
    }
    Object.values(rec).forEach(collectHtml);
  };
  collectHtml(res.data.content);
  const combinedHtml = htmlChunks.join("\n");

  const count = (needle: string) => combinedHtml.split(needle).length - 1;
  assert.equal(count("1. Eligibility &amp; Co-Owner Authorization"), 1, "Section 1 heading must appear exactly once");
  assert.equal(count("2. Licensing &amp; Resort Check-In Disclosures"), 1, "Section 2 heading must appear exactly once");
  assert.equal(count("1.1 Verification Documents"), 1, "Distinct subheading must be preserved");
  assert.ok(combinedHtml.includes("All co-owners must provide written consent."));
  assert.ok(combinedHtml.includes("Hosts must disclose resort check-in rules."));
  assert.ok(combinedHtml.includes('id="1-eligibility-co-owner"'), "Original heading anchor ID must be preserved");
  assert.equal(res.tocCount, 2, "TOC must not duplicate section headings");

  // Idempotency check on shared helper
  const blocks: InformationBlock[] = [
    { type: "heading", level: 2, content: [{ text: "1. Eligibility & Co-Owner Authorization" }] },
    { type: "paragraph", content: [{ text: "Body." }] },
  ];
  const once = stripDuplicateLeadingHeading("1. Eligibility & Co-Owner Authorization", blocks);
  const twice = stripDuplicateLeadingHeading("1. Eligibility & Co-Owner Authorization", once);
  assert.deepEqual(once, [{ type: "paragraph", content: [{ text: "Body." }] }]);
  assert.deepEqual(twice, once);
});
