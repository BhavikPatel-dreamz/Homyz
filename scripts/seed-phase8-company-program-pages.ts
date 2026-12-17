import "dotenv/config";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { prisma } from "../lib/db/prisma";
import { InformationDocumentKind, InformationPublicationStatus, InformationApprovalStatus, InformationSectionKind, InformationRelationKind } from "../generated/prisma/enums";
import type { Prisma } from "../generated/prisma/client";

// Run only with an explicitly supplied local or staging URL. Existing records
// are left untouched so a later run cannot overwrite administrator edits.
if (!process.env.PHASE8_CONTENT_DATABASE_URL || process.env.DATABASE_URL !== process.env.PHASE8_CONTENT_DATABASE_URL) {
  throw new Error("Set PHASE8_CONTENT_DATABASE_URL to the same explicitly selected DATABASE_URL before seeding.");
}

type Segment = { key: string; heading: string; text: string; href?: string; linkLabel?: string; image?: string; kind?: InformationSectionKind };
type Page = { slug: string; title: string; excerpt: string; hero: string; intro: string; image: string; audience: "PUBLIC" | "GUEST"; sourceNumbers: string[]; sections: Segment[]; faqs: Array<[string, string]> };

const mediaFiles = [
  "images/information/host-landing-hero.png",
  "images/auth-traveler-water.jpg",
  "images/home/property.png",
  "images/home/hero.png",
];

const pages: Page[] = [
  {
    slug: "about", title: "About Homyz", excerpt: "A place to find stays and share homes, shaped by thoughtful hospitality.", hero: "A more personal way to stay", intro: "Homyz brings guests and hosts together around places that feel considered, welcoming and easy to explore.", image: mediaFiles[0], audience: "PUBLIC", sourceNumbers: ["64"],
    sections: [
      { key: "story", heading: "Our story", text: "Homyz is a hospitality platform built around a simple idea: guests should be able to discover a place that suits their trip, and hosts should have the tools to share their space with confidence.", image: mediaFiles[1] },
      { key: "mission", heading: "Our mission", text: "Make discovering and hosting a stay clearer, more human and more connected to the people behind each place." },
      { key: "vision", heading: "Our vision", text: "A travel experience where useful digital tools and attentive hosting work together." },
      { key: "value-trust", heading: "Trust through clarity", text: "Property details, house rules, booking options and support paths should be understandable before a guest commits." },
      { key: "value-local", heading: "A sense of place", text: "Hosts bring their own knowledge and character to each listing. Guests can explore homes across available locations and choose what fits their plans." },
      { key: "value-choice", heading: "Room to choose", text: "Search and filters help travelers compare places, while hosts manage the details and availability of their listings." },
      { key: "guest", heading: "For guests", text: "Explore listings, compare amenities, save favorites, choose dates and manage reservations from your account.", image: mediaFiles[2] },
      { key: "host", heading: "For hosts", text: "Create a listing, add photos and details, set availability, and manage requests and reservations from the host workspace.", image: mediaFiles[0] },
      { key: "community", heading: "People make the stay", text: "Guest and host profiles, messaging and reviews give both sides ways to learn about each other and stay in touch." },
      { key: "safety", heading: "Support when it matters", text: "Account, reservation and listing support is available through the existing Help Center and signed-in support workspace.", href: "/contact-support", linkLabel: "Contact support" },
      { key: "cta-explore", heading: "Find your next stay", text: "Browse available homes and see the details that matter to you.", href: "/listings", linkLabel: "Explore stays", kind: InformationSectionKind.CTA },
      { key: "cta-host", heading: "Share your space", text: "Learn how the existing hosting application works.", href: "/hosting", linkLabel: "Become a host", kind: InformationSectionKind.CTA },
    ],
    faqs: [["What can I find on Homyz?", "Available property listings with photos, amenities, house rules, booking options and dates."], ["How do I contact the team?", "Use the Contact Support page to reach the existing support flow."]],
  },
  {
    slug: "how-it-works", title: "How Homyz Works", excerpt: "A clear path from discovering a stay to hosting one.", hero: "Your stay, step by step", intro: "Follow the guest journey or explore the tools available to hosts. Each step links to an existing Homyz flow.", image: mediaFiles[1], audience: "PUBLIC", sourceNumbers: ["14", "15", "46", "47", "48", "49"],
    sections: [
      { key: "guest-summary", heading: "For guests", text: "From finding a place to sharing a review." },
      { key: "guest-01", heading: "Create your account", text: "Register or sign in to manage bookings, favorites and messages.", href: "/login", linkLabel: "Sign in" },
      { key: "guest-02", heading: "Search and refine", text: "Explore available places by destination, dates and guests. Apply the filters that matter for your trip.", href: "/listings", linkLabel: "Explore listings" },
      { key: "guest-03", heading: "Compare the details", text: "Open a listing to review its photos, location, amenities, house rules and booking option." },
      { key: "guest-04", heading: "Keep a shortlist", text: "Save places to your wishlist so you can revisit them later.", href: "/wishlists", linkLabel: "Open wishlists" },
      { key: "guest-05", heading: "Choose dates and guests", text: "The property page checks the dates and guest count before moving to checkout." },
      { key: "guest-06", heading: "Book or request", text: "A listing can offer Instant Book or Request to Book. The checkout screen shows the applicable option before submission." },
      { key: "guest-07", heading: "Review checkout", text: "Review the reservation and the payment steps available for that booking. Confirmation depends on the listing's booking mode and payment state." },
      { key: "guest-08", heading: "Manage your trip", text: "Track your reservation in your account and use the available trip controls for changes or cancellation.", href: "/profile/tab/trips", linkLabel: "Open trips" },
      { key: "guest-09", heading: "Stay in touch", text: "Use Homyz messages to communicate with your host about the reservation.", href: "/messages", linkLabel: "Open messages" },
      { key: "guest-10", heading: "Arrive and depart", text: "Follow the check-in information provided for your confirmed stay, then check out according to the listing details." },
      { key: "guest-11", heading: "Share a review", text: "When your stay is eligible, submit a review through the existing review flow." },
      { key: "host-summary", heading: "For hosts", text: "From sharing a space to managing each stay." },
      { key: "host-01", heading: "Apply to host", text: "Sign in and complete the host application and verification steps presented to you.", href: "/host/onboarding", linkLabel: "Start hosting" },
      { key: "host-02", heading: "Create a listing", text: "Add the property type, address and key details through the host listing flow.", href: "/host/listings/new", linkLabel: "Create a listing" },
      { key: "host-03", heading: "Show the space", text: "Upload photos and explain the rooms, amenities, access and house rules." },
      { key: "host-04", heading: "Set price and availability", text: "Choose pricing, calendar availability and the supported booking settings for your listing.", href: "/host/calendar", linkLabel: "Open calendar" },
      { key: "host-05", heading: "Submit and publish", text: "Complete the listing workflow. Publication follows the platform's review and availability rules." },
      { key: "host-06", heading: "Manage reservations", text: "Use your host workspace to respond to requests and follow confirmed stays." },
      { key: "host-07", heading: "Communicate with guests", text: "Use Homyz messages for questions and trip coordination.", href: "/messages", linkLabel: "Open messages" },
      { key: "host-08", heading: "Review your activity", text: "The host workspace includes reservation, performance and earnings views for the data available to your account.", href: "/host/earnings", linkLabel: "Open earnings" },
      { key: "cta-explore", heading: "Ready to explore?", text: "Find a place for your next trip.", href: "/listings", linkLabel: "Explore stays", kind: InformationSectionKind.CTA },
    ],
    faqs: [["Can every listing be booked instantly?", "No. The listing and checkout show whether Instant Book or Request to Book applies."], ["Where can a host manage a listing?", "The host workspace provides listing and calendar management after the required account steps."]],
  },
  {
    slug: "stayelite", title: "StayElite", excerpt: "Explore the membership experience and your activity in one place.", hero: "Your journeys, in view", intro: "StayElite brings membership progress and travel activity together. Program terms and individual benefits remain subject to approval.", image: mediaFiles[3], audience: "GUEST", sourceNumbers: ["37"],
    sections: [
      { key: "intro", heading: "A place for your progress", text: "The StayElite account experience records eligible activity and shows the membership state available to your account." },
      { key: "tiers", heading: "Membership tiers", text: "Tier names and qualification rules are read from the active StayElite configuration. Individual benefits appear only when their operational settings are active." },
      { key: "wallet", heading: "Your activity", text: "Review loyalty activity in your signed-in account. Reward use and checkout benefits depend on approved program settings.", href: "/loyalty/activity", linkLabel: "View activity" },
      { key: "stamps", heading: "Travel stamps and achievements", text: "Your account may show travel stamps and achievement activity where those features are available. Eligibility is determined by the existing program rules." },
      { key: "terms", heading: "Program terms under review", text: "The imported Guest Loyalty and Rewards Program document is preserved as the source reference. Its proposed tiers, points and redemption terms differ from the current StayElite configuration and are not a public offer." },
      { key: "cta-activity", heading: "See your StayElite activity", text: "Sign in to view the activity associated with your account.", href: "/loyalty/activity", linkLabel: "Open activity", kind: InformationSectionKind.CTA },
    ],
    faqs: [["Where can I see my activity?", "Sign in and open StayElite Activity to see records associated with your account."], ["Are all proposed benefits available?", "No. Benefits depend on current configuration and approved program terms; this page remains in review."]],
  },
  {
    slug: "referrals", title: "Invite & Earn", excerpt: "Share Homyz with friends and follow your invitations.", hero: "Good places are worth sharing", intro: "Guests and hosts have separate invitation paths. Your signed-in dashboard shows the link and any eligible referral activity.", image: mediaFiles[2], audience: "PUBLIC", sourceNumbers: ["38"],
    sections: [
      { key: "guest-intro", heading: "Invite a guest", text: "A signed-in guest can copy or share a personal invitation link and track the status of their referrals.", href: "/profile/tab/invite", linkLabel: "Open guest invitations" },
      { key: "guest-step-1", heading: "Share your link", text: "Open Invite & Earn in your profile to copy the link or share it through the available controls." },
      { key: "guest-step-2", heading: "A friend joins", text: "The invitation link can connect a new account to your referral when the existing eligibility checks are met." },
      { key: "guest-step-3", heading: "Follow the result", text: "Your referral dashboard shows invitations and any credit status. Guest rewards are available only when an enabled program configuration and qualifying stay apply." },
      { key: "host-intro", heading: "Invite a host", text: "Eligible hosts have a separate host invitation link and dashboard.", href: "/host/refer", linkLabel: "Open host referrals" },
      { key: "host-step-1", heading: "Send the host link", text: "Use the copy and share controls in the host referral workspace." },
      { key: "host-step-2", heading: "A new host starts", text: "The invitation is attributed during the existing host onboarding flow when the referral link is valid." },
      { key: "host-step-3", heading: "Track eligibility", text: "The host dashboard shows referral and reward states. A payout is not promised unless an approved host program is enabled and all conditions are met." },
      { key: "terms", heading: "Terms under review", text: "The original Host and Guest Referral Program document is retained as a source. Its proposed cash and credit amounts do not match the current operational configuration and are not offered by this page." },
      { key: "cta-guest", heading: "Your guest invitation", text: "Open your profile to copy a personal link and review referral history.", href: "/profile/tab/invite", linkLabel: "Guest referrals", kind: InformationSectionKind.CTA },
      { key: "cta-host", heading: "Your host invitation", text: "Hosts can use their dedicated referral workspace.", href: "/host/refer", linkLabel: "Host referrals", kind: InformationSectionKind.CTA },
    ],
    faqs: [["Where is my invitation link?", "Guests find it under Invite & Earn in their profile; hosts use the host referral workspace."], ["Is a reward guaranteed when someone joins?", "No. Rewards depend on a configured program, eligibility and the qualifying activity shown by the relevant dashboard."]],
  },
];

const paragraph = (text: string, href?: string, linkLabel?: string) => [
  { type: "paragraph", content: [{ text }] },
  ...(href && linkLabel ? [{ type: "paragraph", content: [{ text: linkLabel, href }] }] : []),
];

async function main() {
  const before = await prisma.informationDocument.count();
  const sourceRows = await prisma.informationDocument.findMany({ where: { sourceDocumentNumber: { in: [...new Set(pages.flatMap((page) => page.sourceNumbers))] } }, select: { id: true, sourceDocumentNumber: true, sourceChecksum: true } });
  const sourceByNumber = new Map(sourceRows.map((row) => [row.sourceDocumentNumber, row]));
  for (const page of pages) for (const number of page.sourceNumbers) {
    if (!sourceByNumber.get(number)?.sourceChecksum) throw new Error(`Authoritative source ${number} is missing or lacks provenance; import it separately before this seed.`);
  }
  const mediaByPath = new Map<string, string>();
  for (const path of mediaFiles) {
    const file = await stat(join(process.cwd(), "public", path));
    const asset = await prisma.cmsMediaAsset.findUnique({ where: { key: `phase8/${path}` } }) ?? await prisma.cmsMediaAsset.create({ data: { key: `phase8/${path}`, url: `/${path}`, originalFilename: path.split("/").pop()!, mimeType: path.endsWith(".jpg") ? "image/jpeg" : "image/png", size: file.size, title: "Homyz application photography", altText: "Homyz travel and hosting imagery", metadata: { source: "Existing Homyz application asset" } } });
    mediaByPath.set(path, asset.id);
  }
  const created: string[] = [];
  const skipped: string[] = [];
  for (const page of pages) {
    if (await prisma.informationDocument.findUnique({ where: { slug: page.slug }, select: { id: true } })) { skipped.push(page.slug); continue; }
    await prisma.informationDocument.create({ data: {
      kind: InformationDocumentKind.LANDING, slug: page.slug, audience: page.audience, status: InformationPublicationStatus.DRAFT, approvalStatus: InformationApprovalStatus.PENDING, heroMediaAssetId: mediaByPath.get(page.image), metadata: { phase8Template: page.slug, createdBy: "seed-phase8-company-program-pages", reviewNote: "Editorial draft; source policies are not publication approved." },
      translations: { create: { locale: "en", title: page.title, excerpt: page.excerpt, heroTitle: page.hero, heroDescription: page.intro, metaTitle: `${page.title} | Homyz`, metaDescription: page.excerpt } },
      sections: { create: page.sections.map((section, displayOrder) => ({ key: section.key, kind: section.kind ?? InformationSectionKind.RICH_TEXT, displayOrder, imageMediaAssetId: section.image ? mediaByPath.get(section.image) : null, translations: { create: { locale: "en", heading: section.heading, content: paragraph(section.text, section.href, section.linkLabel) as Prisma.InputJsonValue } } })) },
      faqs: { create: page.faqs.map(([question, answer], displayOrder) => ({ status: InformationPublicationStatus.DRAFT, audience: page.audience, displayOrder, translations: { create: { locale: "en", question, answer: paragraph(answer) as Prisma.InputJsonValue } } })) },
      outgoingRelations: { create: page.sourceNumbers.map((number, displayOrder) => ({ targetDocumentId: sourceByNumber.get(number)!.id, kind: InformationRelationKind.RELATED, displayOrder })) },
    } });
    created.push(page.slug);
  }
  const after = await prisma.informationDocument.count();
  console.log(JSON.stringify({ before, after, created, skipped, sourcesPreserved: sourceRows.length }));
}

main().finally(() => prisma.$disconnect());
