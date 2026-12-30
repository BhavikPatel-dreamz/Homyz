import type { PageBuilderData } from "../types/data";
import { initialPageBuilderData, pageBuilderConfig } from "./page-builder-config";
import { ALL_ACTIVE_COMPONENT_IDS, COMPONENT_CATEGORY_MAP } from "./page-builder-registry";

export const SAMPLE_TEMPLATE_IDS = [
  "blank",
  "sample",
  "showcase",
  "help-center",
  "hosting-resources",
  "about",
  "policy",
  "contact-support",
] as const;

export type SampleTemplateId = (typeof SAMPLE_TEMPLATE_IDS)[number];

export const SAMPLE_TEMPLATE_LABELS: Array<{
  id: SampleTemplateId;
  label: string;
  description: string;
}> = [
  { id: "blank", label: "Blank page", description: "Start from an empty canvas." },
  { id: "showcase", label: "All 70 components showcase", description: "Every registered block rendered on one unpublished test draft." },
  { id: "help-center", label: "Help Center landing", description: "Search hero, topic grid, popular articles, and support options." },
  { id: "hosting-resources", label: "Hosting Resources landing", description: "Resource hero, topic tiles, featured guide, articles, FAQ, and CTA." },
  { id: "about", label: "About Homyz", description: "Hero, stats, benefits, how it works, testimonials, and ecosystem logos." },
  { id: "policy", label: "Policy detail page", description: "Breadcrumb, effective dates, TOC, policy content, notice, and related policies." },
  { id: "contact-support", label: "Contact Support", description: "Support header, safety notice, channels, preview form, and contact CTA." },
];

const HERO_IMG = "/images/information/host-landing-hero.png";
const IMG_1 = "/images/listing/listing-img-01.png";
const IMG_2 = "/images/listing/listing-img-02.png";
const IMG_3 = "/images/listing/listing-img-03.png";

function makeShowcaseData(): PageBuilderData {
  const seen = new Set<string>();
  const content: PageBuilderData["content"] = [];
  let seq = 0;

  for (const componentId of ALL_ACTIVE_COMPONENT_IDS) {
    const category = COMPONENT_CATEGORY_MAP[componentId] ?? "Blocks";
    if (!seen.has(category)) {
      seen.add(category);
      content.push({
        type: "Divider",
        props: {
          id: `showcase-cat-div-${++seq}`,
          style: "subtle",
          margin: "md",
          maxWidth: "full",
        },
      });
    }
    const def = pageBuilderConfig.components[componentId as keyof typeof pageBuilderConfig.components];
    if (!def) continue;
    const defaults = structuredClone((def.defaultProps ?? {}) as Record<string, unknown>);
    const slug = componentId.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    content.push({
      type: componentId as keyof typeof pageBuilderConfig.components,
      props: {
        ...defaults,
        id: `showcase-${slug}-${++seq}`,
      },
    } as PageBuilderData["content"][number]);
  }

  return {
    root: {
      props: {
        title: "Homyz Component Showcase (All 70 Blocks)",
        description: "Isolated unpublished test draft rendering every registered Puck Phase 1.3 component.",
        background: "white",
        showPageIntro: true,
        contentWidth: "wide",
        pageSpacing: "md",
      },
    },
    content,
  };
}

const helpCenterTemplate: PageBuilderData = {
  root: {
    props: {
      title: "Help Center (Test Draft)",
      description: "Unpublished Puck visual draft demonstrating the Homyz Help Center layout.",
      background: "white",
      showPageIntro: false,
      contentWidth: "wide",
      pageSpacing: "sm",
    },
  },
  content: [
    {
      type: "HelpSearch",
      props: {
        id: "hc-search-1",
        heading: "Hi, how can we help?",
        subtitle: "Search troubleshooting guides, reservation help, account support, and policies.",
        placeholder: "Search help topics, bookings, or policies…",
        buttonLabel: "Search",
        audience: "PUBLIC",
        suggestions: [
          { label: "Cancel a booking", query: "cancellation" },
          { label: "Payments & fees", query: "payment" },
          { label: "Account security", query: "account" },
          { label: "Hosting basics", query: "listing" },
        ],
      },
    },
    {
      type: "HelpTopicGrid",
      props: {
        id: "hc-topics-1",
        heading: "Explore help topics",
        audience: "ALL",
        columns: 3,
        useLiveCategories: true,
        fallbackTopics: [
          { icon: "calendar", title: "Reservations & Changes", description: "Manage booking requests, updates, and cancellations.", href: "/cancellation-policy" },
          { icon: "lock", title: "Account & Security", description: "Verification, sign-in help, and account protection.", href: "/safety" },
          { icon: "book", title: "Payments & Fees", description: "Checkout charges, receipts, and refund guidance.", href: "/payments-and-fees" },
          { icon: "home", title: "Hosting & Listings", description: "Setting up listings, rules, and guest readiness.", href: "/hosting-resources" },
          { icon: "shield", title: "Trust & Safety", description: "Safety standards and community expectations.", href: "/safety" },
          { icon: "file", title: "Policies & Terms", description: "Review platform terms and community policies.", href: "/policies" },
        ],
      },
    },
    {
      type: "PopularArticles",
      props: {
        id: "hc-popular-1",
        heading: "Popular articles",
        audience: "ALL",
        limit: 6,
        useLiveArticles: true,
        fallbackArticles: [
          { title: "Find and manage a reservation", description: "Check booking status and available actions.", href: "/help" },
          { title: "Message a host safely", description: "Keep all stay questions inside Homyz messages.", href: "/help" },
          { title: "Cancellation options", description: "Review cancellation terms before modifying a stay.", href: "/cancellation-policy" },
        ],
      },
    },
    {
      type: "SupportOptions",
      props: {
        id: "hc-options-1",
        heading: "Need more assistance?",
        description: "Choose the right path for account-specific help.",
        options: [
          { icon: "message", title: "Guest Support", description: "Open or track a support request for your trip.", ctaLabel: "Open Guest Support", ctaHref: "/profile/tab/support" },
          { icon: "home", title: "Host Support", description: "Get help with listings, bookings, or payouts.", ctaLabel: "Open Host Support", ctaHref: "/host/support" },
          { icon: "shield", title: "Neighborhood Support", description: "Share a concern about a nearby Homyz stay.", ctaLabel: "Learn more", ctaHref: "/neighborhood-support" },
        ],
      },
    },
    {
      type: "ContactSupport",
      props: {
        id: "hc-cta-1",
        heading: "Still looking for an answer?",
        description: "Sign in to open a case tied to your reservation or account.",
        primaryLabel: "Contact Support",
        primaryHref: "/contact-support",
        secondaryLabel: "Hosting Resources",
        secondaryHref: "/hosting-resources",
        hoursNote: "Include your booking reference to help us review your request faster.",
      },
    },
  ],
};

const hostingResourcesTemplate: PageBuilderData = {
  root: {
    props: {
      title: "Hosting Resources (Test Draft)",
      description: "Unpublished Puck visual draft demonstrating the Homyz Hosting Resources experience.",
      background: "white",
      showPageIntro: false,
      contentWidth: "wide",
      pageSpacing: "sm",
    },
  },
  content: [
    {
      type: "ResourceHero",
      props: {
        id: "hr-hero-1",
        eyebrow: "Hosting Resources",
        title: "Resources for every stage of hosting",
        description: "Practical guides, listing improvements, pricing tips, and best practices aligned with Homyz host tools.",
        imageUrl: HERO_IMG,
        imageAlt: "Host preparing a welcoming home",
        primaryLabel: "Open Host Dashboard",
        primaryHref: "/host/dashboard",
        searchPlaceholder: "Search guides…",
      },
    },
    {
      type: "ResourceTopics",
      props: {
        id: "hr-topics-1",
        heading: "Explore by topic",
        columns: 3,
        useLiveCategories: true,
        fallbackTopics: [
          { title: "Getting Started", description: "Set up your host profile and prepare your first listing.", href: "/hosting-resources", imageUrl: IMG_1 },
          { title: "Calendar & Pricing", description: "Manage availability, rates, and booking preferences.", href: "/hosting-resources", imageUrl: IMG_2 },
          { title: "Guest Experience", description: "Deliver smooth arrivals and memorable stays.", href: "/hosting-resources", imageUrl: IMG_3 },
          { title: "Quality & Standards", description: "Keep listing details and cleanliness standards high.", href: "/hosting-resources", imageUrl: IMG_1 },
          { title: "Reservations", description: "Review pending requests and stay workflows.", href: "/hosting-resources", imageUrl: IMG_2 },
          { title: "Responsible Hosting", description: "Understand local obligations and safety guidance.", href: "/hosting-resources", imageUrl: IMG_3 },
        ],
      },
    },
    {
      type: "FeaturedGuide",
      props: {
        id: "hr-featured-1",
        eyebrow: "Featured guide",
        title: "Create your first Homyz listing",
        description: "Prepare accurate property details, photos, amenities, house rules, and readiness checks before submitting for review.",
        imageUrl: IMG_2,
        imageAlt: "Bright Homyz living space",
        readTime: "6 min read",
        ctaLabel: "Read featured guide",
        ctaHref: "/hosting-resources",
        reference: null,
      },
    },
    {
      type: "ResourceArticles",
      props: {
        id: "hr-articles-1",
        heading: "Recommended hosting guides",
        description: "Actionable guidance connected to your existing Homyz workspace.",
        categorySlug: "",
        limit: 3,
        useLiveArticles: true,
        fallbackArticles: [
          { title: "Manage your calendar and listing prices", description: "Keep availability and base/weekend rates accurate.", href: "/hosting-resources", imageUrl: IMG_1 },
          { title: "Prepare your home for guests", description: "Update arrival instructions and amenities clearly.", href: "/hosting-resources", imageUrl: IMG_2 },
          { title: "Use your Homyz host workspace", description: "Navigate listings, reservations, messages, and insights.", href: "/hosting-resources", imageUrl: IMG_3 },
        ],
      },
    },
    {
      type: "FAQ",
      props: {
        id: "hr-faq-1",
        title: "Frequently asked questions",
        items: [
          { question: "Where do I update my listing details?", answer: "Open Listings inside your authenticated host workspace to edit details, photos, amenities, and rules." },
          { question: "Are Help Center and Hosting Resources different?", answer: "Yes. Help Center focuses on troubleshooting, support, and policies; Hosting Resources focuses on guides and hosting best practices." },
        ],
        settings: { startOpen: true, compact: false },
      },
    },
    {
      type: "CTA",
      props: {
        id: "hr-cta-1",
        eyebrow: "Host Support",
        heading: "Need help with a specific listing?",
        description: "Open Host Support for account- or reservation-specific assistance.",
        primaryLabel: "Open Host Support",
        primaryHref: "/host/support",
        secondaryLabel: "Browse Help Center",
        secondaryHref: "/help",
        variant: "sage",
        align: "center",
        radius: "xl",
      },
    },
  ],
};

const aboutTemplate: PageBuilderData = {
  root: {
    props: {
      title: "About Homyz (Test Draft)",
      description: "Unpublished Puck visual draft demonstrating the About Homyz page.",
      background: "white",
      showPageIntro: false,
      contentWidth: "wide",
      pageSpacing: "sm",
    },
  },
  content: [
    {
      type: "Hero",
      props: {
        id: "about-hero-1",
        eyebrow: "About Homyz",
        title: "Thoughtful stays, built on clarity and trust",
        description: "Homyz connects guests with welcoming homes and gives hosts calm, practical tools to manage every stay.",
        variant: "forest",
        showBadge: true,
        badgeText: "Draft visual preview",
        imageUrl: HERO_IMG,
        imageAlt: "Welcoming home interior",
        radius: "xl",
        shadow: "md",
        content: [
          { type: "Button", props: { id: "about-btn-1", label: "How Homyz Works", href: "/how-it-works", variant: "accent" } },
          { type: "Button", props: { id: "about-btn-2", label: "Explore Homes", href: "/listings", variant: "secondary" } },
        ],
      },
    },
    {
      type: "Stats",
      props: {
        id: "about-stats-1",
        heading: "Platform foundations",
        subtitle: "Replace sample metrics with approved company figures prior to publication.",
        columns: 4,
        variant: "cards",
        items: [
          { value: "74", label: "Source documents", detail: "Preserved with SHA-256 verification" },
          { value: "6", label: "Languages", detail: "English, Arabic RTL, and more" },
          { value: "1", label: "Unified workspace", detail: "For hosts, guests, and admins" },
          { value: "Draft", label: "Review-gated", detail: "Approval required before publishing" },
        ],
      },
    },
    {
      type: "Benefits",
      props: {
        id: "about-benefits-1",
        heading: "Built for both sides of hospitality",
        description: "Simple tools and transparent guidelines keep expectations clear.",
        columns: 3,
        items: [
          { icon: "home", eyebrow: "Guests", title: "Accurate listings", description: "Clear photos, amenities, and house rules before you book." },
          { icon: "calendar", eyebrow: "Hosts", title: "Organized operations", description: "Calendar, messaging, and reporting tools in one dashboard." },
          { icon: "shield", eyebrow: "Community", title: "Safety & standards", description: "Policies and support workflows accessible when needed." },
        ],
      },
    },
    {
      type: "HowItWorks",
      props: {
        id: "about-hiw-1",
        heading: "How Homyz works",
        description: "From discovering a place to checking out smoothly.",
        layout: "horizontal",
        steps: [
          { number: "01", title: "Search & compare", description: "Filter homes by location, dates, guests, and amenities." },
          { number: "02", title: "Book clearly", description: "Review the full quote, rules, and cancellation terms upfront." },
          { number: "03", title: "Stay connected", description: "Coordinate arrival and questions directly in Homyz messages." },
        ],
      },
    },
    {
      type: "Testimonials",
      props: {
        id: "about-test-1",
        heading: "Community stories",
        subtitle: "Sample layout — replace with verified quotes before publication.",
        columns: 3,
        items: [
          { quote: "Managing check-in instructions and calendar dates in one place saved hours.", author: "Sample Host", role: "Host", location: "Riyadh", rating: 5 },
          { quote: "The booking breakdown and arrival notes were clear from the start.", author: "Sample Guest", role: "Guest", location: "Jeddah", rating: 5 },
          { quote: "Hosting Resources made it easy to improve our listing photos and rules.", author: "Sample Co-host", role: "Co-host", location: "Dubai", rating: 5 },
        ],
      },
    },
    {
      type: "LogoGrid",
      props: {
        id: "about-logos-1",
        heading: "Across the Homyz ecosystem",
        columns: 4,
        grayscale: true,
        items: [{ name: "Homyz Stays" }, { name: "Homyz Hosts" }, { name: "StayElite" }, { name: "Homyz Support" }],
      },
    },
    {
      type: "CTA",
      props: {
        id: "about-cta-1",
        eyebrow: "Get started",
        heading: "Ready to explore or host on Homyz?",
        description: "Browse available homes or review our hosting resources to prepare your first listing.",
        primaryLabel: "Become a Host",
        primaryHref: "/become-a-host",
        secondaryLabel: "Contact Us",
        secondaryHref: "/contact-support",
        variant: "sage",
        align: "center",
        radius: "xl",
      },
    },
  ],
};

const policyTemplate: PageBuilderData = {
  root: {
    props: {
      title: "Policy Detail Page (Test Draft)",
      description: "Unpublished Puck visual draft demonstrating a structured policy page layout.",
      background: "white",
      showPageIntro: false,
      contentWidth: "wide",
      pageSpacing: "sm",
    },
  },
  content: [
    {
      type: "Breadcrumb",
      props: {
        id: "pol-bc-1",
        items: [
          { label: "Policies", href: "/policies" },
          { label: "Community Policies", href: "/policies" },
          { label: "Sample Policy Layout", href: "#" },
        ],
        separator: "/",
        align: "start",
      },
    },
    {
      type: "Page Header",
      props: {
        id: "pol-header-1",
        eyebrow: "Policy Center · Test Layout",
        title: "Sample Homyz Policy",
        subtitle: "Demonstrates clean legal typography, effective dates, sticky navigation, and related policy references.",
        align: "start",
        showDivider: true,
        padding: "md",
      },
    },
    {
      type: "EffectiveDate",
      props: {
        id: "pol-meta-1",
        effectiveDate: "December 2026",
        lastUpdated: "December 22, 2026",
        version: "Draft Preview v1.0",
        jurisdiction: "Platform-wide",
        sourceNumber: "Isolated sample",
      },
    },
    {
      type: "PolicyNotice",
      props: {
        id: "pol-notice-1",
        label: "Not an active policy change",
        message: "This draft layout is isolated in Puck Phase 1.3 testing. All 74 authoritative source documents remain unchanged.",
        tone: "legal",
      },
    },
    {
      type: "TwoColumn",
      props: {
        id: "pol-cols-1",
        ratio: "66-33",
        gap: 28,
        stackOnMobile: true,
        verticalAlign: "start",
        left: [
          {
            type: "PolicyContent",
            props: {
              id: "pol-content-1",
              policyTitle: "Overview",
              summary: "Authoritative policy text remains owned by the normalized Information CMS.",
              sections: [
                { id: "scope", heading: "1. Scope", body: "This sample clause shows readable line lengths, anchor headings, and balanced spacing for desktop, tablet, mobile, and RTL layouts." },
                { id: "expectations", heading: "2. Expectations", body: "Guests and hosts must follow accurate listing information, house rules, safety guidance, and applicable local laws." },
                { id: "updates", heading: "3. Updates & review", body: "Policy revisions require formal review and approval before replacing published versions." },
              ],
              contentSlot: [],
            },
          },
        ],
        right: [
          {
            type: "TableOfContents",
            props: {
              id: "pol-toc-1",
              heading: "On this page",
              sticky: true,
              items: [
                { label: "1. Scope", anchorId: "scope" },
                { label: "2. Expectations", anchorId: "expectations" },
                { label: "3. Updates & review", anchorId: "updates" },
              ],
            },
          },
        ],
      },
    },
    {
      type: "RelatedPolicies",
      props: {
        id: "pol-related-1",
        heading: "Related policies",
        policies: [
          { title: "Cancellation Options", description: "Understand how reservation changes and refunds are evaluated.", href: "/cancellation-policy" },
          { title: "Safety & Security", description: "Standards for safer stays, messaging, and account protection.", href: "/safety" },
        ],
      },
    },
  ],
};

const contactSupportTemplate: PageBuilderData = {
  root: {
    props: {
      title: "Contact Support (Test Draft)",
      description: "Unpublished Puck visual draft demonstrating the Contact Support page layout.",
      background: "white",
      showPageIntro: false,
      contentWidth: "wide",
      pageSpacing: "sm",
    },
  },
  content: [
    {
      type: "Page Header",
      props: {
        id: "cs-header-1",
        eyebrow: "Support",
        title: "Find the right support path",
        subtitle: "Start with self-service guidance, or reach the appropriate Homyz support flow for your account or reservation.",
        align: "start",
        showDivider: true,
        padding: "md",
      },
    },
    {
      type: "SafetyNotice",
      props: {
        id: "cs-safety-1",
        heading: "Immediate emergency",
        emergencyMessage: "If anyone is in immediate danger, contact local emergency services first. Homyz Support is not an emergency service.",
        description: "For non-emergency platform concerns, preserve relevant Homyz booking or message evidence and open a support case.",
        actionLabel: "View Safety & Security",
        actionHref: "/safety",
      },
    },
    {
      type: "ContactUs",
      props: {
        id: "cs-channels-1",
        heading: "Support channels",
        description: "Choose the workflow that matches your question.",
        channels: [
          { icon: "help", title: "Help Center", detail: "Browse guides for reservations, accounts, and payments.", href: "/help", actionLabel: "Open Help Center" },
          { icon: "message", title: "Guest Support Cases", detail: "Sign in to open or follow a request linked to your booking.", href: "/profile/tab/support", actionLabel: "Open Guest Support" },
          { icon: "home", title: "Host Support", detail: "Get assistance with listings, calendar, or host operations.", href: "/host/support", actionLabel: "Open Host Support" },
        ],
      },
    },
    {
      type: "ContactForm",
      props: {
        id: "cs-form-1",
        heading: "Inquiry form layout preview",
        description: "Demonstrates accessible labels and spacing without simulating live form submissions.",
        submitLabel: "Send message",
        showSubject: true,
        topics: [{ label: "Reservation help" }, { label: "Hosting question" }, { label: "Account & security" }],
        noticeText: "Preview-only form layout: live submissions are disabled in Puck drafts. Use authenticated Homyz Support to submit a request.",
      },
    },
    {
      type: "InformationBox",
      props: {
        id: "cs-info-1",
        icon: "info",
        title: "Keep communication on Homyz",
        body: "Keeping booking discussions inside Homyz messages ensures your support team has full context if an issue arises.",
        tone: "sage",
      },
    },
    {
      type: "ContactSupport",
      props: {
        id: "cs-cta-1",
        heading: "Need to track an existing request?",
        description: "Open your authenticated profile support view to review updates and reply.",
        primaryLabel: "Open Support Requests",
        primaryHref: "/profile/tab/support",
        secondaryLabel: "Search Help Center",
        secondaryHref: "/help/search",
        hoursNote: "Do not open duplicate cases for the same reservation issue.",
      },
    },
  ],
};

export function getSampleTemplateData(templateId: string | undefined): {
  templateId: SampleTemplateId;
  data: PageBuilderData;
} {
  switch (templateId) {
    case "sample":
      return { templateId: "sample", data: structuredClone(initialPageBuilderData) };
    case "showcase":
      return { templateId: "showcase", data: makeShowcaseData() };
    case "help-center":
      return { templateId: "help-center", data: structuredClone(helpCenterTemplate) };
    case "hosting-resources":
      return { templateId: "hosting-resources", data: structuredClone(hostingResourcesTemplate) };
    case "about":
      return { templateId: "about", data: structuredClone(aboutTemplate) };
    case "policy":
      return { templateId: "policy", data: structuredClone(policyTemplate) };
    case "contact-support":
      return { templateId: "contact-support", data: structuredClone(contactSupportTemplate) };
    case "blank":
    default:
      return {
        templateId: "blank",
        data: {
          root: {
            props: {
              title: "Untitled page",
              description: "",
              background: "white",
              showPageIntro: true,
            },
          },
          content: [],
        },
      };
  }
}

