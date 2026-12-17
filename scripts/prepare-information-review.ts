/**
 * Prepares an imported Information System database for internal review.
 *
 * This command is deliberately explicit and never publishes content. It can
 * be run after the DOCX importer against development/staging to create the
 * navigation, review landing pages, relationships and verified Homyz guides.
 *
 * Usage: tsx scripts/prepare-information-review.ts --commit
 */
import { InformationAudience, InformationDocumentKind, InformationPublicationStatus } from "../generated/prisma/enums";
import { prisma } from "../lib/db/prisma";
import { parseInformationBlocks, type InformationBlock } from "../lib/information/content";

if (!process.argv.includes("--commit")) {
  throw new Error("Refusing to write. Re-run with --commit after selecting a development or staging DATABASE_URL.");
}

const draft = InformationPublicationStatus.DRAFT;
const categoryDefinitions = [
  ["legal-and-governance", "Legal, privacy and governance", "Review the platform terms, privacy, data and reporting materials.", "PUBLIC", 10],
  ["guest-bookings-and-trips", "Guest help", "Find help with planning, reservations, changes and your stay.", "GUEST", 20],
  ["guest-account-and-programs", "Guest account and programs", "Account access, saved listings and optional programs under review.", "GUEST", 30],
  ["host-listings-and-standards", "Host help", "Guidance for setting up, maintaining and operating a Homyz listing.", "HOST", 40],
  ["host-reservations-and-earnings", "Host reservations and earnings", "Calendar, reservations, payouts and host operations guidance.", "HOST", 50],
  ["host-programs-and-partners", "Host programs and partners", "Partner and program material that requires product review.", "HOST", 60],
  ["trust-safety-and-community", "Trust, safety and community", "Safety, messaging, reviews and community standards.", "PUBLIC", 70],
  ["platform-services-and-support", "Platform services and support", "Technical help and support-request guidance.", "PUBLIC", 80],
] as const;

const childDefinitions = [
  ["legal-privacy", "Legal, privacy and data", "legal-and-governance", "PUBLIC", 10],
  ["guest-planning-and-booking", "Planning and booking", "guest-bookings-and-trips", "GUEST", 10],
  ["guest-reservation-changes", "Reservation changes and cancellations", "guest-bookings-and-trips", "GUEST", 20],
  ["guest-during-your-stay", "During your stay", "guest-bookings-and-trips", "GUEST", 30],
  ["guest-account-security", "Account and security", "guest-account-and-programs", "GUEST", 10],
  ["host-getting-started", "Getting started", "host-listings-and-standards", "HOST", 10],
  ["host-listing-operations", "Creating a great listing", "host-listings-and-standards", "HOST", 20],
  ["host-calendar-and-reservations", "Pricing and availability", "host-reservations-and-earnings", "HOST", 10],
  ["host-reservation-management", "Reservations and booking management", "host-reservations-and-earnings", "HOST", 15],
  ["host-guest-experience", "Guest experience", "host-listings-and-standards", "HOST", 25],
  ["host-earnings-and-taxes", "Earnings and reporting", "host-reservations-and-earnings", "HOST", 20],
  ["host-quality-and-superhost", "Hosting quality and Superhost", "host-listings-and-standards", "HOST", 30],
  ["host-business-management", "Managing your hosting business", "host-programs-and-partners", "HOST", 10],
  ["host-responsible-hosting", "Responsible hosting", "host-listings-and-standards", "HOST", 40],
  ["trust-and-safety", "Trust and safety", "trust-safety-and-community", "PUBLIC", 10],
  ["technical-help-and-support", "Technical help and support", "platform-services-and-support", "PUBLIC", 10],
] as const;

const hostTopicDescriptions: Record<string, string> = {
  "host-getting-started": "Start a host application, verify your information and prepare an eligible home listing.",
  "host-listing-operations": "Keep property details, photography, amenities and guest-facing listing information accurate.",
  "host-calendar-and-reservations": "Manage available dates, booking preferences, price inputs and calendar accuracy.",
  "host-reservation-management": "Understand the existing booking, reservation and arrival-management workflows.",
  "host-guest-experience": "Prepare the home, arrival details and guest expectations for each stay.",
  "host-earnings-and-taxes": "Review the host workspace records and source materials for earnings and reporting topics.",
  "host-quality-and-superhost": "Use source-backed standards, reviews and inspection guidance to maintain listing quality.",
  "host-business-management": "Manage eligible listings, co-host access and account tools without creating a marketplace claim.",
  "host-responsible-hosting": "Review the applicable standards, local responsibility and safety source materials before operating a listing.",
};

const childForDocument: Record<string, string> = {
  "01": "legal-privacy", "02": "legal-privacy", "03": "legal-privacy", "19": "legal-privacy", "31": "legal-privacy", "35": "legal-privacy", "54": "legal-privacy", "64": "legal-privacy", "65": "legal-privacy",
  "05": "guest-reservation-changes", "06": "guest-reservation-changes", "08": "guest-reservation-changes", "18": "guest-reservation-changes", "20": "guest-reservation-changes", "42": "guest-reservation-changes",
  "14": "guest-planning-and-booking", "46": "guest-planning-and-booking", "47": "guest-planning-and-booking", "48": "guest-planning-and-booking", "55": "guest-planning-and-booking", "62": "guest-planning-and-booking", "71": "guest-planning-and-booking",
  "17": "guest-during-your-stay", "26": "guest-during-your-stay", "30": "guest-during-your-stay", "41": "guest-during-your-stay", "56": "guest-during-your-stay", "57": "guest-during-your-stay", "63": "guest-during-your-stay", "68": "guest-during-your-stay", "72": "guest-during-your-stay", "74": "guest-during-your-stay",
  "21": "guest-account-security", "25": "guest-account-security", "37": "guest-account-security", "38": "guest-account-security", "53": "guest-account-security", "59": "technical-help-and-support", "60": "technical-help-and-support",
  "09": "host-listing-operations", "10": "host-getting-started", "15": "host-getting-started", "16": "host-listing-operations", "23": "host-getting-started", "28": "host-getting-started", "32": "host-listing-operations", "36": "host-listing-operations", "45": "host-listing-operations", "49": "host-getting-started", "50": "host-calendar-and-reservations", "51": "host-listing-operations", "61": "host-getting-started", "67": "host-getting-started", "70": "host-listing-operations",
  "07": "host-earnings-and-taxes", "13": "guest-reservation-changes", "24": "host-earnings-and-taxes", "33": "host-earnings-and-taxes", "39": "host-earnings-and-taxes", "40": "guest-reservation-changes", "43": "host-earnings-and-taxes", "69": "technical-help-and-support", "73": "host-earnings-and-taxes",
  "04": "trust-and-safety", "11": "trust-and-safety", "12": "trust-and-safety", "22": "trust-and-safety", "27": "trust-and-safety", "34": "trust-and-safety", "44": "technical-help-and-support", "52": "trust-and-safety", "58": "technical-help-and-support",
};

// A source document keeps its primary Help Center category above. The resource
// center can also show the same canonical record in focused host topics; no
// source text or document record is cloned.
const additionalHostCategories: Record<string, string[]> = {
  "09": ["host-quality-and-superhost", "host-responsible-hosting"],
  "10": ["host-responsible-hosting"],
  "11": ["host-quality-and-superhost"],
  "15": ["host-getting-started"],
  "16": ["host-business-management"],
  "17": ["host-guest-experience"],
  "21": ["host-getting-started"],
  "23": ["host-listing-operations", "host-quality-and-superhost"],
  "24": ["host-earnings-and-taxes"],
  "26": ["host-guest-experience", "host-responsible-hosting"],
  "30": ["host-guest-experience", "host-reservation-management"],
  "36": ["host-quality-and-superhost"],
  "39": ["host-earnings-and-taxes"],
  "43": ["host-earnings-and-taxes"],
  "46": ["host-reservation-management"],
  "47": ["host-getting-started", "host-listing-operations"],
  "49": ["host-calendar-and-reservations"],
  "50": ["host-calendar-and-reservations", "host-reservation-management"],
  "51": ["host-guest-experience", "host-quality-and-superhost"],
  "56": ["host-guest-experience"],
  "57": ["host-guest-experience"],
  "63": ["host-guest-experience"],
  "68": ["host-responsible-hosting"],
  "70": ["host-quality-and-superhost", "host-guest-experience"],
  "74": ["host-responsible-hosting"],
};

const unsupportedDocumentNumbers = new Set(["27", "44", "45", "58", "60", "69"]);
const reviewRequiredDocumentNumbers = new Set(["07", "08", "13", "18", "24", "29", "33", "36", "37", "38", "39", "40", "43", "55", "61", "71", "73"]);

const block = (text: string): InformationBlock => ({ type: "paragraph", content: [{ text }] });
const linkedBlock = (text: string, href: string): InformationBlock => ({ type: "paragraph", content: [{ text, href }] });

const reviewLandings = [
  {
    slug: "help",
    audience: InformationAudience.PUBLIC,
    title: "Homyz Help Center",
    excerpt: "Review draft guidance based on imported source documents and verified Homyz functionality.",
    heroTitle: "How can we help?",
    heroDescription: "Search reviewed Homyz guidance for guests and hosts.",
    sections: [block("These materials are visible only in the internal review preview until a content owner approves publication."), linkedBlock("Need account-specific help? Open a support request from your Homyz profile.", "/profile/tab/support")],
  },
  {
    slug: "hosting-resources",
    audience: InformationAudience.HOST,
    title: "Homyz Resource Center",
    excerpt: "Practical, source-backed guidance for preparing and managing a Homyz home listing.",
    heroTitle: "Resources for every stage of hosting",
    heroDescription: "Explore the verified tools, source documents and practical guides available for Homyz hosts.",
    sections: [block("This internal review page is built from database content and remains unpublished."), linkedBlock("For an account-specific question, open a support request from your Homyz profile.", "/host/support")],
    related: [
      "hosting-standards-and-ground-rules", "responsible-hosting-and-licensing", "reviews-policy", "host-faq", "cohost-and-property-manager-policy", "pets-and-service-animals-policy", "identity-verification-and-risk-screening", "listing-photography-and-content-standards", "cleaning-fees-extra-services-and-local-taxes", "accessibility-and-accessible-stays-policy", "checkin-smart-locks-and-access-codes-policy", "superhost-program-and-assessment-rules", "host-damage-protection-and-liability-terms", "host-tax-reporting-and-earnings-summary-guide", "instant-book-and-booking-request-guidelines", "property-types-and-space-privacy-guide", "listing-setup-pricing-and-calendar-guide", "calendar-accuracy-and-double-booking-prevention", "cleanliness-and-turnover-sanitization-standards", "family-child-and-infant-safety-guidelines", "shared-amenities-pools-and-facilities-policy", "hotels-and-serviced-apartments-guidelines", "staff-and-domestic-workers-policy", "permitted-gatherings-and-special-event-rules", "property-inspection-checklist-template", "parking-vehicle-safety-and-ev-charging-rules", "create-your-first-listing", "manage-calendar-and-pricing", "prepare-for-guests", "use-your-host-workspace", "work-with-cohosts"],
    faqs: [
      ["How do I begin a host application?", "Use Get started to sign in or create an account, then continue in the existing Homyz host application workspace."],
      ["Where can I update my listing details?", "Eligible hosts can use the existing Listings area to manage property details, photos, amenities, pricing, availability and booking preferences."],
      ["Can this page confirm earnings or payout timing?", "No. The Resource Center does not make a live-payment or settlement promise. Use the authenticated Host workspace for account-specific records."],
      ["How do I get help with a listing or reservation?", "Use the authenticated Host Support area for account-specific questions and requests."],
    ],
    metadata: { hostingResourceCenter: {
      navLabel: "Resource Center",
      searchLabel: "Search hosting resources",
      searchPlaceholder: "Search articles, policies and practical guides",
      searchButtonLabel: "Search",
      topicsLabel: "Explore hosting topics",
      allTopicsLabel: "View topic",
      articleActionLabel: "Read article",
      featuredLabel: "Featured guide",
      relatedLabel: "Related resources",
      faqLabel: "Frequently asked questions",
      noResultsLabel: "No resources matched this search.",
      readTimeLabel: "min read",
      updatedLabel: "Updated",
      breadcrumbHomeLabel: "Resource Center",
      heroImage: { src: "/images/information/host-landing-hero.png", alt: "A host preparing a welcoming room in a sunlit home", attribution: "Original Homyz editorial image generated for internal review." },
      featured: { slug: "create-your-first-listing", image: { src: "/images/listing/listing-img-02.png", alt: "A bright Homyz home interior" } },
      topics: [
        { slug: "host-getting-started", image: { src: "/images/listing/listing-img-01.png", alt: "A prepared home entry" } },
        { slug: "host-listing-operations", image: { src: "/images/listing/listing-img-02.png", alt: "A welcoming home interior" } },
        { slug: "host-calendar-and-reservations", image: { src: "/images/listing/listing-img-03.png", alt: "A comfortable Homyz room" } },
        { slug: "host-reservation-management", image: { src: "/images/listing/listing-img-01.png", alt: "A home prepared for a stay" } },
        { slug: "host-guest-experience", image: { src: "/images/listing/listing-img-02.png", alt: "A welcoming guest space" } },
        { slug: "host-earnings-and-taxes", image: { src: "/images/listing/listing-img-03.png", alt: "A furnished home workspace" } },
        { slug: "host-quality-and-superhost", image: { src: "/images/listing/listing-img-01.png", alt: "A neat home interior" } },
        { slug: "host-business-management", image: { src: "/images/listing/listing-img-02.png", alt: "A home ready for management" } },
        { slug: "host-responsible-hosting", image: { src: "/images/listing/listing-img-03.png", alt: "A calm home exterior" } },
      ],
      sections: [
        { id: "getting-started", heading: "Start with confidence", description: "Use the existing host application and listing workflow, then review the source-backed guidance that applies to your home.", articleSlugs: ["create-your-first-listing", "host-faq", "property-types-and-space-privacy-guide"] },
        { id: "popular-guides", heading: "Popular hosting guides", description: "Practical resources linked to the host tools already available in Homyz.", articleSlugs: ["manage-calendar-and-pricing", "prepare-for-guests", "use-your-host-workspace"] },
        { id: "property-management", heading: "Manage your property", description: "Keep listing details, photography, amenities and co-host responsibilities accurate.", articleSlugs: ["listing-photography-and-content-standards", "cohost-and-property-manager-policy", "work-with-cohosts"] },
        { id: "pricing-availability", heading: "Pricing and availability", description: "Use the listing and calendar controls available in Homyz; pricing recommendations and settlement claims are deliberately excluded.", articleSlugs: ["listing-setup-pricing-and-calendar-guide", "calendar-accuracy-and-double-booking-prevention", "instant-book-and-booking-request-guidelines"] },
        { id: "guest-experience", heading: "Create a thoughtful guest experience", description: "Prepare accurate arrival details, a clean space and clear expectations before every stay.", articleSlugs: ["prepare-for-guests", "cleanliness-and-turnover-sanitization-standards", "checkin-smart-locks-and-access-codes-policy"] },
        { id: "quality-safety", heading: "Quality, standards and responsible hosting", description: "Review the original standards, local-responsibility and safety material before publishing or operating a listing.", articleSlugs: ["hosting-standards-and-ground-rules", "responsible-hosting-and-licensing", "property-inspection-checklist-template"] },
      ],
      articleImages: [
        { slug: "create-your-first-listing", src: "/images/listing/listing-img-02.png", alt: "A bright Homyz home interior" },
        { slug: "manage-calendar-and-pricing", src: "/images/listing/listing-img-03.png", alt: "A furnished Homyz room" },
        { slug: "prepare-for-guests", src: "/images/listing/listing-img-01.png", alt: "A home ready for guests" },
        { slug: "use-your-host-workspace", src: "/images/listing/listing-img-02.png", alt: "A comfortable home workspace" },
        { slug: "work-with-cohosts", src: "/images/listing/listing-img-03.png", alt: "A prepared guest room" },
        { slug: "listing-photography-and-content-standards", src: "/images/listing/listing-img-01.png", alt: "A photographed home interior" },
        { slug: "listing-setup-pricing-and-calendar-guide", src: "/images/listing/listing-img-02.png", alt: "A welcoming Homyz listing" },
        { slug: "cleanliness-and-turnover-sanitization-standards", src: "/images/listing/listing-img-03.png", alt: "A tidy guest space" },
      ],
      supportCta: { heading: "Need help with your own listing?", description: "Use the authenticated Host Support area for questions that need account or reservation context.", action: { label: "Open Host Support", href: "/host/support", style: "primary" } },
    } },
  },
] as const;

// These are internal-review support hubs, not policy replacements.  Their
// wording is intentionally limited to verified application entry points; the
// linked source documents remain the authoritative policy material.
const supportLandings = [
  {
    slug: "cancellation-and-refunds",
    title: "Cancellation & refunds",
    excerpt: "Review cancellation, reservation-change and refund materials before publication.",
    heroTitle: "Cancellation and refund help",
    heroDescription: "Find the policy materials connected to reservation changes, cancellations and support requests.",
    sections: [
      { heading: "Start with your reservation", content: [block("Reservation-specific options are available from your Homyz booking. Review the applicable cancellation terms before taking an action.")] },
      { heading: "When plans change", content: [block("The linked materials cover guest cancellations, reservation modifications, rebooking and exceptional circumstances. They remain in internal review until content and product owners approve them.")] },
    ],
    related: ["guest-cancellation-policies", "extenuating-circumstances-policy", "rebooking-and-refund-policy", "reservation-modifications-credits-and-promotions", "individual-emergencies-and-flexible-exceptions", "get-help-with-a-reservation"],
    faqs: [
      ["Where can I manage a reservation?", "Open your Homyz bookings to review the actions available for a specific reservation."],
      ["Where can I get help with a reservation issue?", "Use the Support area in your Homyz profile to create and follow a request."],
    ],
    metadata: { supportPage: { layout: "cancellation", eyebrow: "Reservation support", articlesLabel: "Cancellation and refund materials", faqLabel: "Cancellation support questions", actions: [{ label: "Manage reservations", href: "/bookings", style: "primary" }, { label: "Contact Support", href: "/profile/tab/support", style: "secondary" }] } },
  },
  {
    slug: "payments-and-fees",
    title: "Payments & fees",
    excerpt: "Review payment, price, fee and billing materials before publication.",
    heroTitle: "Payments and fees information",
    heroDescription: "Explore the payment and billing documents that are awaiting product and legal review.",
    sections: [
      { heading: "Current product boundary", content: [block("Homyz records booking payment state under its configured payment policy. This review page does not make a public promise about live payment capture, settlement, deposits, refunds or payouts.")] },
      { heading: "Review the source materials", content: [block("The linked documents include payment terms, fees, currency, deposit and billing-dispute material. Items that depend on unverified payment capabilities remain draft-only.")] },
    ],
    related: ["payments-terms-of-service", "cleaning-fees-extra-services-and-local-taxes", "currency-conversion-and-exchange-rate-policy", "security-deposits-and-preauthorization-policy", "billing-disputes-and-invoice-corrections-policy", "service-outage-and-payment-gateway-fallback-policy"],
    faqs: [
      ["Can this page confirm a payment or payout?", "No. Account-specific billing questions should be sent through the authenticated Support area."],
      ["Why are some payment materials not public?", "Payment, protection and program claims require product and legal approval before publication."],
    ],
    metadata: { supportPage: { layout: "payments", eyebrow: "Billing information", articlesLabel: "Payment and billing materials", faqLabel: "Payment support questions", actions: [{ label: "Contact Support", href: "/profile/tab/support", style: "primary" }] } },
  },
  {
    slug: "trust-and-safety",
    title: "Trust & safety",
    excerpt: "Review the imported safety, security and community materials before publication.",
    heroTitle: "Trust and safety on Homyz",
    heroDescription: "Explore draft safety, identity, community and security guidance for guests and hosts.",
    sections: [
      { heading: "Safety information", content: [block("The linked source materials address safety standards, identity and account protection, community conduct, accessibility and security reporting. They remain internal until approved.")] },
      { heading: "Report an account-specific concern", content: [block("For a reservation, account or safety concern, use the authenticated Support area so the request can be handled with the relevant account context.")] },
    ],
    related: ["homyz-nondiscrimination-policy", "trust-and-safety-guidelines", "identity-verification-and-risk-screening", "account-integrity-fraud-and-abuse-policy", "anti-trafficking-and-community-safety-report", "phishing-account-takeover-and-security-alerts", "family-child-and-infant-safety-guidelines", "vulnerability-disclosure-and-security-reporting", "permitted-gatherings-and-special-event-rules", "cultural-prayer-and-modesty-etiquette-guide", "parking-vehicle-safety-and-ev-charging-rules"],
    faqs: [
      ["How do I report a concern about a reservation or account?", "Open a request in the Support area of your Homyz profile."],
      ["Where can I find security reporting guidance?", "Open the responsible security reporting material listed on this page for its source-backed instructions."],
    ],
    metadata: { supportPage: { layout: "safety", eyebrow: "Community support", articlesLabel: "Safety and community materials", faqLabel: "Safety support questions", actions: [{ label: "Contact Support", href: "/profile/tab/support", style: "primary" }] } },
  },
  {
    slug: "contact-support",
    title: "Contact Support",
    excerpt: "Choose a role and topic to find relevant Homyz support materials or open an authenticated request.",
    heroTitle: "Find the right support path",
    heroDescription: "Browse source-backed guidance first, then use your Homyz profile for account-specific assistance.",
    sections: [{ heading: "Get help in context", content: [block("Public visitors can browse support information. Creating or following an account-specific request happens through the existing authenticated Support area.")] }],
    related: ["get-help-with-a-reservation", "guest-cancellation-policies", "payments-terms-of-service", "trust-and-safety-guidelines", "resolution-center-and-damage-protection", "technical-troubleshooting-and-platform-status-guide", "complaint-handling-and-escalation-policy", "listing-deactivation-appeals-and-account-suspension", "phishing-account-takeover-and-security-alerts", "service-outage-and-payment-gateway-fallback-policy"],
    faqs: [
      ["Can I browse support information without signing in?", "Yes. Public support information can be browsed when it has been approved and published."],
      ["When do I need to sign in?", "Sign in to create or follow a request about your account, reservation or listing."],
    ],
    metadata: { supportPage: { layout: "contact", eyebrow: "Support", articlesLabel: "Suggested help materials", faqLabel: "Contact Support questions", audiences: [
      { id: "guest", label: "Guest", description: "Choose a topic related to a reservation, account or stay.", supportAction: { label: "Open Guest Support", href: "/profile/tab/support", style: "primary" }, topics: [
        { label: "Reservation help", description: "Cancellations, changes and reservation issues.", articleSlugs: ["get-help-with-a-reservation", "guest-cancellation-policies", "complaint-handling-and-escalation-policy"] },
        { label: "Payments and billing", description: "Payment, fee and billing questions under review.", articleSlugs: ["payments-terms-of-service"] },
        { label: "Account and security", description: "Account-protection and suspicious activity guidance.", articleSlugs: ["phishing-account-takeover-and-security-alerts"] },
        { label: "Safety concern", description: "Safety and community guidance.", articleSlugs: ["trust-and-safety-guidelines", "complaint-handling-and-escalation-policy"] },
      ] },
      { id: "host", label: "Host", description: "Choose a topic related to a listing, reservation or account.", supportAction: { label: "Open Host Support", href: "/host/support", style: "primary" }, topics: [
        { label: "Listing help", description: "Listing and account-status guidance.", articleSlugs: ["listing-deactivation-appeals-and-account-suspension"] },
        { label: "Reservation help", description: "Reservation, cancellation and dispute guidance.", articleSlugs: ["guest-cancellation-policies", "complaint-handling-and-escalation-policy"] },
        { label: "Payments and billing", description: "Payment and billing material awaiting review.", articleSlugs: ["payments-terms-of-service"] },
        { label: "Technical support", description: "Troubleshooting and platform-status guidance.", articleSlugs: ["technical-troubleshooting-and-platform-status-guide", "phishing-account-takeover-and-security-alerts"] },
      ] },
    ] } },
  },
] as const;

// This is an internal-review marketing landing, not a replacement for the
// authenticated /become-a-host entry point. Every claim maps to an existing
// host workflow or to one of the related imported source documents.
const hostLandings = [
  {
    slug: "become-a-host",
    title: "Host on Homyz",
    excerpt: "Review the verified path for creating and managing a Homyz home listing.",
    heroTitle: "Open your place to the right guests",
    heroDescription: "Create a Homyz host application, prepare a home listing, and manage it from the tools already available to hosts.",
    sections: [
      { heading: "Review scope", content: [block("This draft landing links only to the existing host application, listing, support and information workflows. It does not make a promise about earnings, live payouts, protection programs or approval timing.")] },
      { heading: "Existing host journey", content: [block("The current product provides a host application workspace, listing setup steps, photos, amenities, pricing, availability, booking settings and publication review controls.")] },
    ],
    related: ["hosting-standards-and-ground-rules", "responsible-hosting-and-licensing", "host-faq", "cohost-and-property-manager-policy", "listing-photography-and-content-standards", "superhost-program-and-assessment-rules", "host-tax-reporting-and-earnings-summary-guide", "property-types-and-space-privacy-guide", "listing-setup-pricing-and-calendar-guide", "calendar-accuracy-and-double-booking-prevention", "cleanliness-and-turnover-sanitization-standards", "property-inspection-checklist-template", "trust-and-safety-guidelines"],
    faqs: [
      ["How do I start hosting on Homyz?", "Select Get started to sign in or create an account, then continue in the existing host application workspace."],
      ["What kinds of places can I list?", "The current listing flow supports the active property categories and place types presented during onboarding. Choose the category and place type that accurately describe your accommodation."],
      ["What information is needed for a host application?", "The application collects account details, location and property details, and requires a government ID and proof of address before submission for review."],
      ["Can I set prices and availability?", "The current listing workflow includes base and weekend pricing, discounts, booking settings and blocked-date controls. Configure them for each listing before requesting publication."],
      ["Can I manage more than one listing or work with a co-host?", "The host tools include listing management and co-host controls. Refer to the linked source materials for the draft policy guidance that applies."],
      ["How can I get host support?", "Use the existing authenticated Host Support area for account-specific help."],
    ],
    metadata: { hostLanding: {
      eyebrow: "Hosting on Homyz",
      navLabel: "Homyz",
      image: { src: "/images/information/host-landing-hero.png", alt: "A host preparing a welcoming room in a sunlit home", attribution: "Original Homyz editorial image generated for this internal review." },
      heroActions: [{ label: "Get started", href: "/become-a-host", style: "primary" }, { label: "Explore hosting resources", href: "/hosting-resources", style: "secondary" }],
      benefits: { heading: "Host with tools you can use", description: "Homyz already provides the core workflow for preparing and operating a home listing. This page describes those verified product capabilities only.", items: [
        { eyebrow: "Create", title: "Build your listing", description: "Add property details, photos, amenities, descriptions and booking preferences in the current host workflow." },
        { eyebrow: "Control", title: "Set your availability", description: "Use listing and calendar controls to manage booking settings, dates and pricing inputs for a home." },
        { eyebrow: "Manage", title: "Stay connected", description: "Use the existing host areas for reservations, guest messages, reviews and account-specific support." },
      ] },
      process: { heading: "How hosting works", description: "The steps below reflect the existing Homyz application and listing setup flows. Review and publication remain subject to the applicable workflow.", steps: [
        { number: "01", title: "Sign in", description: "Create or access your Homyz account." },
        { number: "02", title: "Apply", description: "Complete your host profile, property details and required documents." },
        { number: "03", title: "Create", description: "Prepare your listing with place details, images, amenities and descriptions." },
        { number: "04", title: "Configure", description: "Set booking preferences, pricing and availability before publication review." },
        { number: "05", title: "Review", description: "Respond to any requested application or listing changes in the existing workflow." },
        { number: "06", title: "Manage", description: "Use the host workspace to operate eligible listings and reservations." },
      ] },
      propertyTypes: { heading: "What can you host?", description: "The listing form presents active categories for homes, flats, secondary units, unique spaces, bed and breakfasts and boutique hotels. Select only an accurate accommodation type; experiences and services are not part of this flow.", items: [
        { eyebrow: "Residential", title: "Flats and homes", description: "The current flow includes apartment-style and home-style accommodation categories with their applicable place types." },
        { eyebrow: "Additional space", title: "Secondary units", description: "Choose an eligible guest house, suite or secondary dwelling only when it accurately represents the place guests will use." },
        { eyebrow: "Hospitality", title: "Unique and professional stays", description: "The active form also presents supported unique-space, bed-and-breakfast and boutique-hotel categories." },
      ] },
      requirements: { heading: "Prepare to host responsibly", description: "The review process collects the information needed to assess a host application and listing. The linked imported standards remain the source of any policy requirements.", items: [
        { eyebrow: "Identity", title: "Account and verification details", description: "The host application requires complete contact details and checks for a government ID and proof of address before submission." },
        { eyebrow: "Property", title: "Accurate property information", description: "Provide the property type, location and listing details that accurately describe the accommodation." },
        { eyebrow: "Standards", title: "Safety and listing quality", description: "Use the listing workflow to provide photos, amenities, safety disclosures and other required listing details." },
        { eyebrow: "Local obligations", title: "Licensing and laws", description: "Review the applicable responsible-hosting and licensing source material before publication; this page does not interpret local legal obligations." },
      ] },
      pricing: { heading: "Pricing and listing performance", description: "Pricing and availability are configured per listing. Homyz does not use this page to estimate earnings or promise live payouts.", items: [
        { title: "Nightly and weekend pricing", description: "Set the base and weekend price fields available in the listing workflow." },
        { title: "Availability and booking settings", description: "Manage booking preferences, date controls and listing availability from the existing host tools." },
        { title: "Host insights", description: "Use the available host dashboard and listing-management views to review operational information." },
      ] },
      tools: { heading: "Run your listing from one workspace", description: "These links describe actual Homyz host areas. They require the appropriate account state and permissions.", items: [
        { eyebrow: "Workspace", title: "Host dashboard", description: "Review your current host workspace and operational views.", href: "/host/dashboard", actionLabel: "Open dashboard" },
        { eyebrow: "Listings", title: "Listing management", description: "Create or edit eligible home listings through the established listing flow.", href: "/host/listings", actionLabel: "Manage listings" },
        { eyebrow: "Support", title: "Host support", description: "Open the authenticated support area for account-specific hosting help.", href: "/host/support", actionLabel: "Open Host Support" },
      ] },
      safety: { heading: "Set clear standards for every stay", description: "Use accurate listing information, complete applicable verification and follow the reviewable trust, safety and responsible-hosting materials. Homyz does not make an insurance or protection-program claim on this page.", action: { label: "Review Trust & Safety", href: "/safety", style: "secondary" } },
      resources: { heading: "Continue with source-backed guidance", description: "The resources below reuse existing Help Center and support routes. They do not duplicate the imported documents.", relatedLabel: "Related imported materials", relatedEmptyLabel: "Related materials appear here after their publication approval.", cards: [
        { eyebrow: "Resources", title: "Hosting resources", description: "Browse reviewable hosting materials organized by topic.", href: "/hosting-resources", actionLabel: "Explore resources" },
        { eyebrow: "Help", title: "Host Help Center", description: "Find source-backed articles and draft policies for hosts.", href: "/help/host-listings-and-standards", actionLabel: "Open Host Help" },
        { eyebrow: "Support", title: "Contact Support", description: "Use the existing authenticated support path for questions about an account or listing.", href: "/host/support", actionLabel: "Open Host Support" },
      ] },
      faqLabel: "Questions about hosting",
      finalCta: { heading: "Ready to prepare your place?", description: "Start in the existing Homyz host application. You can return to an in-progress application and respond to review requests there.", action: { label: "Get started", href: "/become-a-host", style: "primary" } },
      readMoreLabel: "Learn more",
    } },
  },
] as const;

const verifiedGuides = [
  {
    slug: "save-and-manage-listings",
    title: "Save and manage listings",
    excerpt: "Save listings to revisit them from your account.",
    audience: InformationAudience.GUEST,
    category: "guest-account-security",
    sections: [
      { heading: "Save a listing", content: [block("Select the heart icon on an available listing to save it for later.")] },
      { heading: "Find saved listings", content: [linkedBlock("Open Saved listings in your profile to review the homes you saved.", "/profile/tab/saved")] },
    ],
    paths: ["/wishlists", "/profile/tab/saved", "components/wishlist/WishlistProvider.tsx"],
  },
  {
    slug: "get-help-with-a-reservation",
    title: "Get help with a reservation",
    excerpt: "Create and follow a support request from your Homyz profile.",
    audience: InformationAudience.PUBLIC,
    category: "technical-help-and-support",
    sections: [
      { heading: "Contact support", content: [linkedBlock("Open the Support area in your profile to create a request, follow updates and communicate about it.", "/profile/tab/support")] },
    ],
    paths: ["/profile/tab/support", "components/profile/support-resolution-center.tsx", "app/api/v1/support/cases/route.ts"],
  },
  {
    slug: "create-your-first-listing",
    title: "Create your first Homyz listing",
    excerpt: "Follow the existing listing workflow to describe your home accurately before submitting it for review.",
    audience: InformationAudience.HOST,
    category: "host-getting-started",
    sections: [
      { heading: "Start in the host workspace", content: [linkedBlock("Open the existing listing flow to add an eligible home listing.", "/host/listings/new?type=HOME")] },
      { heading: "Add accurate details", content: [block("The listing workflow collects property information, location, photos, amenities, descriptions, prices, availability, booking settings, safety information and applicable registration details.")] },
      { heading: "Submit when the listing is ready", content: [block("A listing is reviewed before it can be published. If the review requests changes, update the listing in the existing host tools and submit it again.")] },
      { heading: "Use the original standards", content: [block("Review the draft Hosting Standards and Ground Rules in the related resources for the source-backed material that applies to listings.")] },
    ],
    related: ["hosting-standards-and-ground-rules", "responsible-hosting-and-licensing", "listing-photography-and-content-standards", "property-types-and-space-privacy-guide"],
    paths: ["/host/listings/new?type=HOME", "app/(protected)/host/listings/new/page.tsx", "services/listing.service.ts"],
  },
  {
    slug: "manage-calendar-and-pricing",
    title: "Manage your calendar and listing prices",
    excerpt: "Use the existing host calendar and listing controls to manage available dates, booking preferences and price inputs.",
    audience: InformationAudience.HOST,
    category: "host-calendar-and-reservations",
    sections: [
      { heading: "Open your calendar", content: [linkedBlock("Use the host calendar to review and manage availability for listings you can access.", "/host/calendar")] },
      { heading: "Keep availability accurate", content: [block("Use the available date controls and booking settings to keep the listing calendar current. Accurate availability helps prevent conflicts and double bookings.")] },
      { heading: "Update listing price inputs", content: [block("The existing listing workflow includes base and weekend price fields and supported discount and booking preference controls. This guide does not estimate earnings or promise pricing recommendations.")] },
      { heading: "Check the source-backed calendar guidance", content: [block("Review the draft Calendar Accuracy and Double Booking Prevention material in the related resources for the canonical policy reference.")] },
    ],
    related: ["listing-setup-pricing-and-calendar-guide", "calendar-accuracy-and-double-booking-prevention", "instant-book-and-booking-request-guidelines"],
    paths: ["/host/calendar", "app/(protected)/host/calendar/page.tsx", "services/listing.service.ts"],
  },
  {
    slug: "prepare-for-guests",
    title: "Prepare your home for guests",
    excerpt: "Use the listing editor to give guests clear arrival information and keep the home details accurate.",
    audience: InformationAudience.HOST,
    category: "host-guest-experience",
    sections: [
      { heading: "Review the guest-facing details", content: [block("Use the existing listing editor to keep property information, amenities, house rules, arrival details and photos accurate for guests.")] },
      { heading: "Plan each turnover", content: [block("Review the space before arrival and use the available listing information to ensure the home, amenities and guest instructions remain current.")] },
      { heading: "Set clear expectations", content: [block("Describe the home accurately, including relevant accessibility, shared-space and arrival information. Do not promise services or features that are not available at the property.")] },
      { heading: "Use the canonical standards", content: [block("Review the draft Cleanliness and Turnover Sanitization Standards in the related resources for the full source material.")] },
    ],
    related: ["cleanliness-and-turnover-sanitization-standards", "checkin-smart-locks-and-access-codes-policy", "accessibility-and-accessible-stays-policy"],
    paths: ["/host/listings", "app/(protected)/host/listings/[id]/components/HouseRulesAndArrivalViews.tsx", "app/(protected)/host/listings/[id]/components/PhotoTourManager.tsx"],
  },
  {
    slug: "use-your-host-workspace",
    title: "Use your Homyz host workspace",
    excerpt: "Find the existing host areas for listings, calendar, reservations, support, insights and account settings.",
    audience: InformationAudience.HOST,
    category: "host-business-management",
    sections: [
      { heading: "Start from the host dashboard", content: [linkedBlock("Open the host dashboard to access the host workspace available to your account.", "/host/dashboard")] },
      { heading: "Use the right area for the task", content: [block("The host workspace includes dedicated areas for listings, calendar, bookings, messages, support, insights, earnings records, reviews, co-hosts and account settings. Availability depends on your account state and permissions.")] },
      { heading: "Keep account-specific work in the workspace", content: [block("The Resource Center provides general guidance. Use the authenticated host areas for account, reservation and listing records instead of relying on public information pages.")] },
    ],
    related: ["host-faq", "host-tax-reporting-and-earnings-summary-guide"],
    paths: ["/host/dashboard", "app/(protected)/host/dashboard/page.tsx", "app/(protected)/host/layout.tsx"],
  },
  {
    slug: "work-with-cohosts",
    title: "Work with co-hosts on an eligible listing",
    excerpt: "Use the existing co-host area and listing permissions for eligible properties; this is not a co-host marketplace.",
    audience: InformationAudience.HOST,
    category: "host-business-management",
    sections: [
      { heading: "Open the co-host area", content: [linkedBlock("Use the existing co-host workspace to manage co-host access for eligible listings.", "/host/co-host")] },
      { heading: "Use listing permissions carefully", content: [block("Listing access is limited to the owner and accepted co-hosts with the capability required for the action. The available controls are for managing existing listing relationships, not for finding or hiring a co-host.")] },
      { heading: "Review the canonical policy", content: [block("Read the draft Co-Host and Property Manager Policy in the related resources for the source-backed policy material.")] },
    ],
    related: ["cohost-and-property-manager-policy"],
    paths: ["/host/co-host", "app/(protected)/host/co-host/page.tsx", "lib/permissions/listing-cohost.ts"],
  },
] as const;

async function createFaqsFromImportedDocument(documentSlug: string, categorySlug: string) {
  const [document, category] = await Promise.all([
    prisma.informationDocument.findUniqueOrThrow({
      where: { slug: documentSlug },
      include: { sections: { orderBy: { displayOrder: "asc" }, include: { translations: { where: { locale: "en" } } } } },
    }),
    prisma.informationCategory.findUniqueOrThrow({ where: { slug: categorySlug }, select: { id: true } }),
  ]);
  const blocks = document.sections.flatMap((section) => parseInformationBlocks(section.translations[0]?.content));
  const questionAnswers = blocks.flatMap((item) => {
    if (item.type !== "paragraph") return [];
    const text = item.content.map((part) => part.text).join("").trim();
    const marker = text.indexOf("?");
    if (marker < 2 || marker === text.length - 1) return [];
    return [{ question: text.slice(0, marker + 1), answer: text.slice(marker + 1).trim() }];
  });
  for (const [displayOrder, item] of questionAnswers.entries()) {
    const exists = await prisma.informationFaq.findFirst({
      where: { documentId: document.id, translations: { some: { locale: "en", question: item.question } } },
      select: { id: true },
    });
    if (!exists) {
      await prisma.informationFaq.create({
        data: {
          documentId: document.id,
          categoryId: category.id,
          audience: document.audience,
          status: draft,
          displayOrder,
          translations: { create: { locale: "en", question: item.question, answer: [block(item.answer)] } },
        },
      });
    }
  }
  return questionAnswers.length;
}

async function upsertCategory(slug: string, title: string, description: string, audience: InformationAudience, displayOrder: number, parentId?: string) {
  const category = await prisma.informationCategory.upsert({
    where: { slug },
    update: { audience, status: draft, displayOrder, parentId, metadata: { source: "information-review-preparation" } },
    create: { slug, audience, status: draft, displayOrder, parentId, metadata: { source: "information-review-preparation" } },
  });
  await prisma.informationCategoryTranslation.upsert({
    where: { categoryId_locale: { categoryId: category.id, locale: "en" } },
    update: { title, description },
    create: { categoryId: category.id, locale: "en", title, description },
  });
  return category;
}

async function upsertLanding(landing: typeof reviewLandings[number] | typeof supportLandings[number] | typeof hostLandings[number]) {
  const metadata = "metadata" in landing ? landing.metadata : { source: "information-review-preparation", publicPublication: "NOT_APPROVED" };
  const related = "related" in landing ? [...landing.related] : [];
  const faqs = "faqs" in landing ? landing.faqs : [];
  const landingSections = landing.sections.map((section) => {
    if ("heading" in section && "content" in section) return { heading: section.heading, content: section.content };
    return { content: [section] };
  });
  const document = await prisma.informationDocument.upsert({
    where: { slug: landing.slug },
    update: {
      status: draft,
      publishedAt: null,
      approvalStatus: "PENDING",
      metadata: { source: "information-review-preparation", publicPublication: "NOT_APPROVED", ...metadata },
    },
    create: { kind: InformationDocumentKind.LANDING, slug: landing.slug, audience: "PUBLIC", status: draft, approvalStatus: "PENDING", metadata: { source: "information-review-preparation", publicPublication: "NOT_APPROVED", ...metadata }, translations: { create: { locale: "en", title: landing.title, excerpt: landing.excerpt, heroTitle: landing.heroTitle, heroDescription: landing.heroDescription } } },
  });
  await prisma.informationDocumentTranslation.upsert({
    where: { documentId_locale: { documentId: document.id, locale: "en" } },
    update: { title: landing.title, excerpt: landing.excerpt, heroTitle: landing.heroTitle, heroDescription: landing.heroDescription },
    create: { documentId: document.id, locale: "en", title: landing.title, excerpt: landing.excerpt, heroTitle: landing.heroTitle, heroDescription: landing.heroDescription },
  });
  await prisma.informationSection.deleteMany({ where: { documentId: document.id } });
  await prisma.informationSection.createMany({ data: landingSections.map((_, displayOrder) => ({ documentId: document.id, key: `review-${displayOrder + 1}`, displayOrder })) });
  const sections = await prisma.informationSection.findMany({ where: { documentId: document.id }, orderBy: { displayOrder: "asc" }, select: { id: true, displayOrder: true } });
  await prisma.informationSectionTranslation.createMany({ data: sections.map((section) => ({ sectionId: section.id, locale: "en", heading: landingSections[section.displayOrder].heading, content: landingSections[section.displayOrder].content })) });
  await prisma.informationFaq.deleteMany({ where: { documentId: document.id } });
  if (faqs.length) await prisma.informationFaq.createMany({ data: faqs.map((_, displayOrder) => ({ documentId: document.id, audience: "PUBLIC", status: draft, displayOrder })) });
  if (faqs.length) {
    const createdFaqs = await prisma.informationFaq.findMany({ where: { documentId: document.id }, orderBy: { displayOrder: "asc" }, select: { id: true, displayOrder: true } });
    await prisma.informationFaqTranslation.createMany({ data: createdFaqs.map((faq) => ({ faqId: faq.id, locale: "en", question: faqs[faq.displayOrder][0], answer: [block(faqs[faq.displayOrder][1])] })) });
  }
  const linked = related.length ? await prisma.informationDocument.findMany({ where: { slug: { in: related } }, select: { id: true, slug: true } }) : [];
  if (linked.length !== related.length) throw new Error(`Support landing ${landing.slug} has a missing linked document.`);
  await prisma.informationDocumentRelation.deleteMany({ where: { sourceDocumentId: document.id } });
  if (linked.length) await prisma.informationDocumentRelation.createMany({ data: related.map((slug, displayOrder) => ({ sourceDocumentId: document.id, targetDocumentId: linked.find((item) => item.slug === slug)!.id, kind: "RELATED", displayOrder })) });
}

async function upsertVerifiedGuide(guide: typeof verifiedGuides[number]) {
  const category = await prisma.informationCategory.findUniqueOrThrow({ where: { slug: guide.category }, select: { id: true } });
  const document = await prisma.informationDocument.upsert({
    where: { slug: guide.slug },
    update: {
      status: draft,
      publishedAt: null,
      approvalStatus: "PENDING",
      metadata: { source: "verified-application-code", verifiedPaths: guide.paths, publicPublication: "NOT_APPROVED" },
    },
    create: {
      kind: InformationDocumentKind.ARTICLE,
      slug: guide.slug,
      audience: guide.audience,
      status: draft,
      approvalStatus: "PENDING",
      metadata: { source: "verified-application-code", verifiedPaths: guide.paths, publicPublication: "NOT_APPROVED" },
    },
  });
  await prisma.informationDocumentTranslation.upsert({
    where: { documentId_locale: { documentId: document.id, locale: "en" } },
    update: { title: guide.title, excerpt: guide.excerpt },
    create: { documentId: document.id, locale: "en", title: guide.title, excerpt: guide.excerpt },
  });
  await prisma.informationSection.deleteMany({ where: { documentId: document.id } });
  await prisma.informationSection.createMany({ data: guide.sections.map((section, displayOrder) => ({ documentId: document.id, key: `guide-${displayOrder + 1}`, displayOrder })) });
  const sections = await prisma.informationSection.findMany({ where: { documentId: document.id }, orderBy: { displayOrder: "asc" }, select: { id: true, displayOrder: true } });
  await prisma.informationSectionTranslation.createMany({ data: sections.map((section) => ({ sectionId: section.id, locale: "en", heading: guide.sections[section.displayOrder].heading, content: guide.sections[section.displayOrder].content })) });
  await prisma.informationDocumentCategory.deleteMany({ where: { documentId: document.id } });
  await prisma.informationDocumentCategory.create({ data: { documentId: document.id, categoryId: category.id, displayOrder: 0 } });
  const related = "related" in guide ? [...guide.related] : [];
  const linked = related.length ? await prisma.informationDocument.findMany({ where: { slug: { in: related } }, select: { id: true, slug: true } }) : [];
  if (linked.length !== related.length) throw new Error(`Guide ${guide.slug} has a missing canonical resource.`);
  await prisma.informationDocumentRelation.deleteMany({ where: { sourceDocumentId: document.id } });
  if (linked.length) await prisma.informationDocumentRelation.createMany({ data: related.map((slug, displayOrder) => ({ sourceDocumentId: document.id, targetDocumentId: linked.find((item) => item.slug === slug)!.id, kind: "RELATED", displayOrder })) });
}

async function main() {
  const sourceCount = await prisma.informationDocument.count({ where: { sourceDocumentNumber: { not: null } } });
  if (sourceCount !== 74) throw new Error(`Expected exactly 74 imported source documents; found ${sourceCount}. Import the authoritative manifest before preparing review content.`);

  for (const [slug, title, description, audience, order] of categoryDefinitions) await upsertCategory(slug, title, description, audience as InformationAudience, order);
  for (const [slug, title, parentSlug, audience, order] of childDefinitions) {
    const parent = await prisma.informationCategory.findUniqueOrThrow({ where: { slug: parentSlug }, select: { id: true } });
    await upsertCategory(slug, title, hostTopicDescriptions[slug] ?? `Draft review topic for ${title.toLowerCase()}.`, audience as InformationAudience, order, parent.id);
  }

  const categorySlugs = [...new Set([...Object.values(childForDocument), ...Object.values(additionalHostCategories).flat()])];
  const children = await prisma.informationCategory.findMany({ where: { slug: { in: categorySlugs } }, select: { id: true, slug: true } });
  const childIds = new Map(children.map((category) => [category.slug, category.id]));
  const sources = await prisma.informationDocument.findMany({ where: { sourceDocumentNumber: { not: null } }, select: { id: true, sourceDocumentNumber: true } });
  for (const source of sources) {
    const number = source.sourceDocumentNumber!;
    const sourceCategories = [...new Set([childForDocument[number] ?? "legal-privacy", ...(additionalHostCategories[number] ?? [])])];
    const categoryIds = sourceCategories.map((slug) => childIds.get(slug));
    if (categoryIds.some((id) => !id)) throw new Error(`Missing review category for document ${number}.`);
    await prisma.informationDocument.update({
      where: { id: source.id },
      data: {
        status: draft,
        publishedAt: null,
        approvalStatus: "PENDING",
        metadata: { source: "client-document", applicability: unsupportedDocumentNumbers.has(number) ? "UNSUPPORTED" : reviewRequiredDocumentNumbers.has(number) ? "REVIEW_REQUIRED" : "APPLICABLE", publicPublication: "NOT_APPROVED" },
        categories: { deleteMany: {}, create: categoryIds.map((categoryId, index) => ({ categoryId: categoryId!, displayOrder: Number(number) * 10 + index })) },
      },
    });
  }

  // Keep related-content navigation deterministic and source-backed: adjacent
  // imported records within the same review topic are related, never cloned.
  const sourcesByTopic = new Map<string, Array<{ id: string; number: string }>>();
  for (const source of sources) {
    const number = source.sourceDocumentNumber!;
    const topic = childForDocument[number] ?? "legal-privacy";
    const items = sourcesByTopic.get(topic) ?? [];
    items.push({ id: source.id, number });
    sourcesByTopic.set(topic, items);
  }
  for (const items of sourcesByTopic.values()) {
    const ordered = items.sort((left, right) => Number(left.number) - Number(right.number));
    for (let index = 0; index < ordered.length - 1; index += 1) {
      await prisma.informationDocumentRelation.upsert({
        where: { sourceDocumentId_targetDocumentId_kind: { sourceDocumentId: ordered[index].id, targetDocumentId: ordered[index + 1].id, kind: "RELATED" } },
        update: { displayOrder: 0 },
        create: { sourceDocumentId: ordered[index].id, targetDocumentId: ordered[index + 1].id, kind: "RELATED", displayOrder: 0 },
      });
    }
  }

  for (const guide of verifiedGuides) await upsertVerifiedGuide(guide);
  for (const landing of reviewLandings) await upsertLanding(landing);
  for (const landing of supportLandings) await upsertLanding(landing);
  for (const landing of hostLandings) await upsertLanding(landing);

  const faqCount = (await Promise.all([
    createFaqsFromImportedDocument("guest-faq", "guest-planning-and-booking"),
    createFaqsFromImportedDocument("host-faq", "host-getting-started"),
  ])).reduce((sum, count) => sum + count, 0);

  console.log(JSON.stringify({ sourceDocuments: sourceCount, publicationStatus: "all draft", unsupported: [...unsupportedDocumentNumbers], reviewRequired: [...reviewRequiredDocumentNumbers], addedReviewLandings: reviewLandings.length, addedSupportLandings: supportLandings.length, addedHostLandings: hostLandings.length, addedVerifiedGuides: verifiedGuides.length, hostingResourceTopics: childDefinitions.filter(([slug]) => slug.startsWith("host-")).length, importedFaqs: faqCount }, null, 2));
}

main().finally(() => prisma.$disconnect());
