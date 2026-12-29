import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import type { Prisma } from "../generated/prisma/client";
import type { PuckReusableKind, PuckReusableStatus } from "../generated/prisma/enums";

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl || !dbUrl.includes("homyz_puck_phase12")) {
  throw new Error("Refusing to seed outside isolated homyz_puck_phase12 database.");
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: dbUrl }) });

const HERO_IMG = "/images/information/host-landing-hero.png";
const IMG_1 = "/images/listing/listing-img-01.png";

type StarterSpec = {
  kind: PuckReusableKind;
  slug: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  thumbnailUrl?: string;
  status: PuckReusableStatus;
  data: {
    root: { props: { title: string; description: string; background: "white" | "mist"; showPageIntro?: boolean; contentWidth?: string } };
    content: Array<{ type: string; props: Record<string, unknown> }>;
  };
  translations?: Record<string, unknown>;
};

const STARTERS: StarterSpec[] = [
  // ── 10 Starter Page Templates ─────────────────────────────────────────
  {
    kind: "PAGE_TEMPLATE",
    slug: "starter-tpl-blank",
    title: "Blank Page",
    description: "Clean empty Homyz canvas ready for custom layout composition.",
    category: "general",
    tags: ["blank", "starter"],
    status: "PUBLISHED",
    data: { root: { props: { title: "Blank Page", description: "", background: "white", showPageIntro: false } }, content: [] },
  },
  {
    kind: "PAGE_TEMPLATE",
    slug: "starter-tpl-about",
    title: "Company / About Page",
    description: "Hero, key metrics, benefits, how it works, testimonials, and ecosystem logos.",
    category: "company",
    tags: ["about", "company", "marketing"],
    thumbnailUrl: HERO_IMG,
    status: "PUBLISHED",
    data: {
      root: { props: { title: "About Homyz", description: "Trusted hospitality marketplace built for guests and hosts.", background: "white", showPageIntro: false } },
      content: [
        { type: "Page Header", props: { id: "tpl-about-hdr", eyebrow: "About Homyz", title: "Built for confident stays and hosting", description: "Connecting verified guests and quality hosts across modern hospitality experiences." } },
        { type: "Stats", props: { id: "tpl-about-stats", heading: "Platform highlights", items: [{ value: "24/7", label: "Support team" }, { value: "100%", label: "Verified listings" }, { value: "EN & AR", label: "Bilingual experience" }] } },
        { type: "Benefits", props: { id: "tpl-about-ben", heading: "Why hosts and guests choose Homyz", items: [{ title: "Transparent pricing", description: "Clear breakdown before confirming any reservation." }, { title: "Protected payouts", description: "Reliable settlement tracking and clear statements." }, { title: "Responsive care", description: "Dedicated support channels when plans change." }] } },
        { type: "CTA", props: { id: "tpl-about-cta", heading: "Ready to explore Homyz?", description: "Browse stays or start hosting today.", primaryLabel: "Browse Help Center", primaryHref: "/help", secondaryLabel: "Hosting Resources", secondaryHref: "/hosting-resources" } },
      ],
    },
  },
  {
    kind: "PAGE_TEMPLATE",
    slug: "starter-tpl-help-center",
    title: "Help Center Landing",
    description: "Search hero, topic grid, popular articles, and support options.",
    category: "help-center",
    tags: ["help", "support", "landing"],
    status: "PUBLISHED",
    data: {
      root: { props: { title: "Help Center", description: "Answers for reservations, payments, and account support.", background: "white", showPageIntro: false } },
      content: [
        { type: "HelpSearch", props: { id: "tpl-hc-search", heading: "Hi, how can we help?", subtitle: "Search troubleshooting guides, reservation help, and policies.", placeholder: "Search help topics…", buttonLabel: "Search", audience: "PUBLIC", suggestions: [{ label: "Cancellations", query: "cancellation" }, { label: "Payments", query: "payment" }] } },
        { type: "HelpTopicGrid", props: { id: "tpl-hc-topics", heading: "Explore help topics", audience: "ALL", columns: 3, useLiveCategories: true } },
        { type: "PopularArticles", props: { id: "tpl-hc-pop", heading: "Popular articles", audience: "ALL", limit: 6 } },
        { type: "SupportOptions", props: { id: "tpl-hc-sup", heading: "Need more help?" } },
      ],
    },
  },
  {
    kind: "PAGE_TEMPLATE",
    slug: "starter-tpl-hosting-resources",
    title: "Hosting Resources Landing",
    description: "Resource hero, topic tiles, featured guide, articles, FAQ, and host CTA.",
    category: "hosting-resources",
    tags: ["hosting", "guides", "landing"],
    thumbnailUrl: HERO_IMG,
    status: "PUBLISHED",
    data: {
      root: { props: { title: "Hosting Resources", description: "Educational guides, pricing tips, and best practices.", background: "white", showPageIntro: false } },
      content: [
        { type: "ResourceHero", props: { id: "tpl-hr-hero", eyebrow: "Hosting Resources", title: "Resources for every stage of hosting", description: "Practical guides, listing improvements, and pricing tips.", imageUrl: HERO_IMG, imageAlt: "Homyz hosting", primaryLabel: "Open Host Dashboard", primaryHref: "/host/dashboard", searchPlaceholder: "Search guides…" } },
        { type: "ResourceTopics", props: { id: "tpl-hr-topics", heading: "Explore by topic", columns: 3, useLiveCategories: true, fallbackTopics: [] } },
        { type: "ResourceArticles", props: { id: "tpl-hr-arts", heading: "Recommended guides", limit: 6 } },
        { type: "FAQ", props: { id: "tpl-hr-faq", heading: "Frequently asked questions", items: [{ question: "How do I improve listing visibility?", answer: "Keep calendar availability accurate, add high-resolution photos, and respond promptly to guests." }] } },
      ],
    },
  },
  {
    kind: "PAGE_TEMPLATE",
    slug: "starter-tpl-category",
    title: "Category Landing",
    description: "Header, breadcrumb, article listing, and related topics.",
    category: "help-center",
    tags: ["category", "directory"],
    status: "PUBLISHED",
    data: {
      root: { props: { title: "Category Landing", description: "Organized articles within one information category.", background: "white", showPageIntro: false } },
      content: [
        { type: "Breadcrumb", props: { id: "tpl-cat-bc", items: [{ label: "Home", href: "/" }, { label: "Help Center", href: "/help" }, { label: "Category", href: "#" }] } },
        { type: "Page Header", props: { id: "tpl-cat-hdr", eyebrow: "Topic", title: "Category title", description: "Browse all guides and answers in this topic." } },
        { type: "Articles", props: { id: "tpl-cat-list", heading: "Articles in this topic", limit: 9 } },
        { type: "Categories", props: { id: "tpl-cat-more", heading: "Other topics", columns: 3 } },
      ],
    },
  },
  {
    kind: "PAGE_TEMPLATE",
    slug: "starter-tpl-article",
    title: "Help Article",
    description: "Standard educational or troubleshooting article with related reading and support CTA.",
    category: "help-center",
    tags: ["article", "guide"],
    status: "PUBLISHED",
    data: {
      root: { props: { title: "Help Article", description: "Step-by-step guidance for guests and hosts.", background: "white", showPageIntro: false } },
      content: [
        { type: "Breadcrumb", props: { id: "tpl-art-bc", items: [{ label: "Help Center", href: "/help" }, { label: "Article", href: "#" }] } },
        { type: "Heading", props: { id: "tpl-art-h", text: "Article headline", level: "h1" } },
        { type: "Rich Text", props: { id: "tpl-art-rt", content: "<p>Write clear, concise steps explaining how guests or hosts complete this task.</p>" } },
        { type: "RelatedArticles", props: { id: "tpl-art-rel", heading: "Related articles", limit: 3 } },
        { type: "ContactSupport", props: { id: "tpl-art-sup", heading: "Still need help?", description: "Our team is happy to assist you.", primaryLabel: "Contact support", primaryHref: "/contact-support", secondaryLabel: "Help Center", secondaryHref: "/help", hoursNote: "24/7 online assistance" } },
      ],
    },
  },
  {
    kind: "PAGE_TEMPLATE",
    slug: "starter-tpl-policy",
    title: "Policy / Legal Document",
    description: "Draft-only legal/policy scaffold with TOC, effective date, and notice slots (never auto-published).",
    category: "policies",
    tags: ["policy", "legal"],
    status: "DRAFT",
    data: {
      root: { props: { title: "Policy Document (Draft Template)", description: "Requires legal review and approval before publishing.", background: "white", showPageIntro: false } },
      content: [
        { type: "Breadcrumb", props: { id: "tpl-pol-bc", items: [{ label: "Policies", href: "/policies" }, { label: "Policy draft", href: "#" }] } },
        { type: "EffectiveDate", props: { id: "tpl-pol-date", effectiveDate: "Pending legal approval", lastUpdated: "Draft" } },
        { type: "PolicyNotice", props: { id: "tpl-pol-notice", title: "Draft placeholder", message: "Replace with approved legal text prior to publication." } },
        { type: "TableOfContents", props: { id: "tpl-pol-toc", heading: "Contents", items: [{ label: "1. Overview", href: "#overview" }, { label: "2. Scope", href: "#scope" }] } },
        { type: "PolicyContent", props: { id: "tpl-pol-body", heading: "Policy text", contentSlot: [] } },
        { type: "RelatedPolicies", props: { id: "tpl-pol-rel", heading: "Related policies", items: [] } },
      ],
    },
  },
  {
    kind: "PAGE_TEMPLATE",
    slug: "starter-tpl-support",
    title: "Support Landing",
    description: "Support options, contact pathways, and FAQ accordion.",
    category: "support",
    tags: ["support", "contact"],
    status: "PUBLISHED",
    data: {
      root: { props: { title: "Support Landing", description: "Connect with Homyz Support.", background: "white", showPageIntro: false } },
      content: [
        { type: "Page Header", props: { id: "tpl-sup-hdr", eyebrow: "Support", title: "How can our team assist you?", description: "Choose the fastest option for your booking, payout, or safety question." } },
        { type: "SupportOptions", props: { id: "tpl-sup-opts", heading: "Support channels" } },
        { type: "ContactSupport", props: { id: "tpl-sup-cta", heading: "Reach Homyz Support", description: "Get direct assistance with an active booking or account issue.", primaryLabel: "Open Support", primaryHref: "/contact-support", secondaryLabel: "Browse FAQs", secondaryHref: "/help", hoursNote: "Available 24/7" } },
        { type: "FAQ", props: { id: "tpl-sup-faq", heading: "Quick answers", items: [{ question: "How fast does support reply?", answer: "Urgent stay issues are prioritized immediately." }] } },
      ],
    },
  },
  {
    kind: "PAGE_TEMPLATE",
    slug: "starter-tpl-faq",
    title: "FAQ Page",
    description: "Focused frequently asked questions layout with search and support CTA.",
    category: "help-center",
    tags: ["faq", "questions"],
    status: "PUBLISHED",
    data: {
      root: { props: { title: "Frequently Asked Questions", description: "Quick answers to common guest and host questions.", background: "white", showPageIntro: false } },
      content: [
        { type: "Page Header", props: { id: "tpl-faq-hdr", eyebrow: "FAQs", title: "Frequently asked questions", description: "Straightforward answers to the most common Homyz topics." } },
        { type: "FAQ", props: { id: "tpl-faq-list", heading: "Popular questions", items: [{ question: "How do bookings work?", answer: "Select dates, review the price summary, and confirm your stay." }, { question: "How do hosts receive payouts?", answer: "Payouts follow the host payout schedule after check-in." }] } },
        { type: "CTA", props: { id: "tpl-faq-cta", heading: "Didn't find your answer?", description: "Explore full Help Center articles or message Support.", primaryLabel: "Visit Help Center", primaryHref: "/help", secondaryLabel: "Contact Support", secondaryHref: "/contact-support" } },
      ],
    },
  },
  {
    kind: "PAGE_TEMPLATE",
    slug: "starter-tpl-marketing",
    title: "Program / Marketing Landing",
    description: "Hero, feature grid, image-with-text showcase, stats, and conversion CTA.",
    category: "marketing",
    tags: ["marketing", "program", "landing"],
    thumbnailUrl: IMG_1,
    status: "PUBLISHED",
    data: {
      root: { props: { title: "Program Landing", description: "Showcase a Homyz program or seasonal initiative.", background: "white", showPageIntro: false } },
      content: [
        { type: "Hero", props: { id: "tpl-mkt-hero", title: "Grow with Homyz", subtitle: "Flexible programs designed to reward great hospitality.", primaryLabel: "Get started", primaryHref: "/hosting-resources", content: [] } },
        { type: "FeatureCards", props: { id: "tpl-mkt-feat", heading: "Program benefits", columns: 3, items: [{ title: "Higher visibility", description: "Stand out in guest discovery." }, { title: "Dedicated insights", description: "Track conversion and stay quality." }, { title: "Priority support", description: "Fast answers when you need them." }] } },
        { type: "ImageWithText", props: { id: "tpl-mkt-iwt", heading: "Designed around hosts", description: "Simple controls without extra complexity.", imageUrl: IMG_1, imageAlt: "Featured Homyz stay", imagePosition: "end" } },
        { type: "CTA", props: { id: "tpl-mkt-cta", heading: "Ready to join?", description: "Review eligibility details and begin today.", primaryLabel: "Learn more", primaryHref: "/hosting-resources", secondaryLabel: "Contact Support", secondaryHref: "/contact-support" } },
      ],
    },
  },

  // ── 12 Starter Saved Sections (independent copy semantics) ────────────
  {
    kind: "SAVED_SECTION",
    slug: "starter-sec-page-hero",
    title: "Standard Page Hero",
    description: "Balanced eyebrow, heading, description, and action row.",
    category: "hero",
    tags: ["hero", "header"],
    status: "PUBLISHED",
    data: { root: { props: { title: "Standard Page Hero", description: "", background: "white" } }, content: [{ type: "Page Header", props: { id: "sec-std-hero", eyebrow: "Homyz", title: "Clear, helpful page headline", description: "Short supporting sentence summarizing this page." } }] },
  },
  {
    kind: "SAVED_SECTION",
    slug: "starter-sec-search-hero",
    title: "Search Hero",
    description: "Centered discovery header with search input and quick chips.",
    category: "hero",
    tags: ["search", "help"],
    status: "PUBLISHED",
    data: { root: { props: { title: "Search Hero", description: "", background: "white" } }, content: [{ type: "Search Hero", props: { id: "sec-search-hero", heading: "Search guides & answers", subtitle: "Find reservations, payouts, and hosting guidance.", placeholder: "Search Homyz…", buttonLabel: "Search" } }] },
  },
  {
    kind: "SAVED_SECTION",
    slug: "starter-sec-category-cards",
    title: "Category Cards",
    description: "Three-column live category discovery grid.",
    category: "cms",
    tags: ["categories", "grid"],
    status: "PUBLISHED",
    data: { root: { props: { title: "Category Cards", description: "", background: "white" } }, content: [{ type: "Categories", props: { id: "sec-cats", heading: "Browse by category", columns: 3 } }] },
  },
  {
    kind: "SAVED_SECTION",
    slug: "starter-sec-featured-articles",
    title: "Featured Article Cards",
    description: "Dynamic featured CMS articles strip.",
    category: "cms",
    tags: ["articles", "featured"],
    status: "PUBLISHED",
    data: { root: { props: { title: "Featured Article Cards", description: "", background: "white" } }, content: [{ type: "FeaturedArticles", props: { id: "sec-feat-arts", heading: "Featured articles", limit: 3 } }] },
  },
  {
    kind: "SAVED_SECTION",
    slug: "starter-sec-faq",
    title: "FAQ Accordion",
    description: "Accessible expandable Q&A section.",
    category: "interactive",
    tags: ["faq", "accordion"],
    status: "PUBLISHED",
    data: { root: { props: { title: "FAQ Accordion", description: "", background: "white" } }, content: [{ type: "FAQ", props: { id: "sec-faq", heading: "Frequently asked questions", items: [{ question: "How do I update my reservation?", answer: "Open your Trips dashboard and select Change reservation." }, { question: "Where can I view payouts?", answer: "Hosts can view completed and upcoming payouts under Earnings." }] } }] },
  },
  {
    kind: "SAVED_SECTION",
    slug: "starter-sec-contact-cta",
    title: "Contact Support CTA",
    description: "Independent copy of the Contact Support call-to-action block.",
    category: "cta",
    tags: ["support", "cta"],
    status: "PUBLISHED",
    data: { root: { props: { title: "Contact Support CTA", description: "", background: "white" } }, content: [{ type: "ContactSupport", props: { id: "sec-sup-cta", heading: "Need help right now?", description: "Reach our support team anytime.", primaryLabel: "Contact support", primaryHref: "/contact-support", secondaryLabel: "Help Center", secondaryHref: "/help", hoursNote: "24/7 online support" } }] },
  },
  {
    kind: "SAVED_SECTION",
    slug: "starter-sec-hosting-cta",
    title: "Hosting CTA",
    description: "Conversion banner inviting readers to Homyz Hosting Resources.",
    category: "cta",
    tags: ["hosting", "cta"],
    status: "PUBLISHED",
    data: { root: { props: { title: "Hosting CTA", description: "", background: "white" } }, content: [{ type: "CTA", props: { id: "sec-host-cta", heading: "Ready to welcome guests?", description: "Explore guides to launch and grow your listing.", primaryLabel: "Hosting Resources", primaryHref: "/hosting-resources", secondaryLabel: "Host dashboard", secondaryHref: "/host/dashboard" } }] },
  },
  {
    kind: "SAVED_SECTION",
    slug: "starter-sec-safety-banner",
    title: "Safety Information Banner",
    description: "Draft placeholder banner for safety notices (review before publishing).",
    category: "support",
    tags: ["safety", "banner"],
    status: "DRAFT",
    data: { root: { props: { title: "Safety Information Banner", description: "", background: "white" } }, content: [{ type: "SafetyNotice", props: { id: "sec-safety", title: "Safety reminder (Draft)", message: "Replace with approved Homyz safety guidance prior to publishing." } }] },
  },
  {
    kind: "SAVED_SECTION",
    slug: "starter-sec-rich-text",
    title: "Rich Text Content",
    description: "Formatted editorial body block.",
    category: "content",
    tags: ["text", "editorial"],
    status: "PUBLISHED",
    data: { root: { props: { title: "Rich Text Content", description: "", background: "white" } }, content: [{ type: "Rich Text", props: { id: "sec-rt", content: "<h2>Section heading</h2><p>Add clean, readable guidance using semantic headings and concise paragraphs.</p>" } }] },
  },
  {
    kind: "SAVED_SECTION",
    slug: "starter-sec-related-articles",
    title: "Related Articles",
    description: "Dynamic related reading cards linked to CMS records.",
    category: "cms",
    tags: ["articles", "related"],
    status: "PUBLISHED",
    data: { root: { props: { title: "Related Articles", description: "", background: "white" } }, content: [{ type: "RelatedArticles", props: { id: "sec-rel-arts", heading: "Related articles", limit: 3 } }] },
  },
  {
    kind: "SAVED_SECTION",
    slug: "starter-sec-image-text",
    title: "Image and Text Section",
    description: "Split media + copy showcase with responsive stacking.",
    category: "content",
    tags: ["image", "split"],
    thumbnailUrl: IMG_1,
    status: "PUBLISHED",
    data: { root: { props: { title: "Image and Text Section", description: "", background: "white" } }, content: [{ type: "ImageWithText", props: { id: "sec-iwt", heading: "Showcase your message", description: "Pair clear photography with scannable guidance.", imageUrl: IMG_1, imageAlt: "Homyz interior", imagePosition: "end" } }] },
  },
  {
    kind: "SAVED_SECTION",
    slug: "starter-sec-feature-grid",
    title: "Feature Grid",
    description: "Three-column highlights grid.",
    category: "content",
    tags: ["features", "grid"],
    status: "PUBLISHED",
    data: { root: { props: { title: "Feature Grid", description: "", background: "white" } }, content: [{ type: "FeatureCards", props: { id: "sec-feat-grid", heading: "Key highlights", columns: 3, items: [{ title: "Fast setup", description: "Configure pages in minutes." }, { title: "Responsive layout", description: "Works cleanly across devices." }, { title: "Bilingual ready", description: "Supports English and Arabic RTL." }] } }] },
  },

  // ── Starter Global Sections (centrally synchronized) ──────────────────
  {
    kind: "GLOBAL_SECTION",
    slug: "global-contact-support-cta",
    title: "Global Contact Support CTA",
    description: "Centrally managed support banner synchronized across all referencing pages.",
    category: "support",
    tags: ["global", "support", "cta"],
    status: "PUBLISHED",
    data: {
      root: { props: { title: "Global Contact Support CTA", description: "", background: "white" } },
      content: [
        {
          type: "ContactSupport",
          props: {
            id: "glob-sup-cta-1",
            heading: "Need help with your booking or listing?",
            description: "Our Homyz Support team is available around the clock.",
            primaryLabel: "Contact Support",
            primaryHref: "/contact-support",
            secondaryLabel: "Help Center",
            secondaryHref: "/help",
            hoursNote: "Available 24/7 · EN & AR",
          },
        },
      ],
    },
    translations: {
      ar: {
        fields: {
          "glob-sup-cta-1": {
            heading: "هل تحتاج إلى مساعدة في حجزك أو إعلانك؟",
            description: "فريق دعم هوميز متاح على مدار الساعة لمساعدتك.",
            primaryLabel: "تواصل مع الدعم",
            secondaryLabel: "مركز المساعدة",
            hoursNote: "متاح على مدار الساعة · الإنجليزية والعربية",
          },
        },
      },
    },
  },
  {
    kind: "GLOBAL_SECTION",
    slug: "global-hosting-resources-cta",
    title: "Global Hosting Resources CTA",
    description: "Shared hosting guidance banner pointing hosts to the canonical resource center.",
    category: "hosting-resources",
    tags: ["global", "hosting"],
    status: "PUBLISHED",
    data: {
      root: { props: { title: "Global Hosting Resources CTA", description: "", background: "white" } },
      content: [
        {
          type: "CTA",
          props: {
            id: "glob-host-cta-1",
            heading: "Grow your hosting confidence",
            description: "Explore Homyz guides on pricing, calendars, and guest hospitality.",
            primaryLabel: "Explore Hosting Resources",
            primaryHref: "/hosting-resources",
            secondaryLabel: "Host Dashboard",
            secondaryHref: "/host/dashboard",
          },
        },
      ],
    },
    translations: {
      ar: {
        fields: {
          "glob-host-cta-1": {
            heading: "طوّر ثقتك في الاستضافة",
            description: "استكشف أدلة هوميز حول التسعير والتقويم وتجربة الضيوف.",
            primaryLabel: "استكشف موارد الاستضافة",
            secondaryLabel: "لوحة تحكم المضيف",
          },
        },
      },
    },
  },
  {
    kind: "GLOBAL_SECTION",
    slug: "global-safety-banner",
    title: "Global Safety Banner (Draft)",
    description: "Draft placeholder — review and approve legal/safety wording before publishing.",
    category: "support",
    tags: ["global", "safety", "draft"],
    status: "DRAFT",
    data: {
      root: { props: { title: "Global Safety Banner (Draft)", description: "", background: "white" } },
      content: [
        {
          type: "SafetyNotice",
          props: {
            id: "glob-safety-1",
            title: "Safety information (Draft — unpublished)",
            message: "Replace with approved safety messaging before publishing.",
          },
        },
      ],
    },
  },
];

async function main() {
  const admin = await prisma.user.findFirstOrThrow({
    where: { role: "ADMIN", status: "ACTIVE" },
    orderBy: { createdAt: "asc" },
    select: { id: true, email: true },
  });

  let created = 0;
  let skipped = 0;

  for (const spec of STARTERS) {
    const existing = await prisma.puckReusableItem.findUnique({ where: { slug: spec.slug }, select: { id: true } });
    if (existing) {
      skipped += 1;
      continue;
    }

    const isPublished = spec.status === "PUBLISHED";
    const jsonData = JSON.parse(JSON.stringify(spec.data)) as Prisma.InputJsonValue;
    const jsonTrans = spec.translations ? (JSON.parse(JSON.stringify(spec.translations)) as Prisma.InputJsonValue) : undefined;

    await prisma.$transaction(async (tx) => {
      const item = await tx.puckReusableItem.create({
        data: {
          kind: spec.kind,
          slug: spec.slug,
          title: spec.title,
          description: spec.description,
          category: spec.category,
          tags: spec.tags,
          thumbnailUrl: spec.thumbnailUrl ?? null,
          status: spec.status,
          isStarter: true,
          workingData: jsonData,
          publishedData: isPublished ? jsonData : undefined,
          translations: jsonTrans,
          version: 1,
          latestRevisionNumber: 1,
          hasUnpublishedChanges: !isPublished,
          lastPublishedAt: isPublished ? new Date() : null,
          lastPublishedById: isPublished ? admin.id : null,
          createdById: admin.id,
          updatedById: admin.id,
        },
      });
      const rev = await tx.puckReusableRevision.create({
        data: {
          itemId: item.id,
          revisionNumber: 1,
          schemaVersion: 2,
          action: isPublished ? "PUBLISH" : "INIT",
          title: spec.title,
          summary: isPublished ? "Seeded starter asset (published)" : "Seeded starter asset (draft)",
          data: jsonData,
          translationsSnapshot: jsonTrans,
          statusSnapshot: spec.status,
          createdById: admin.id,
        },
      });
      if (isPublished) {
        await tx.puckReusableItem.update({
          where: { id: item.id },
          data: { publishedRevisionId: rev.id },
        });
      }
    });
    created += 1;
  }

  console.log(JSON.stringify({ totalSpecs: STARTERS.length, created, skipped, adminEmail: admin.email }));
  await prisma.$disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

