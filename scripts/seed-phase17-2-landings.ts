/** Idempotent editorial landing seed. Set INFORMATION_STAGING_DATABASE_URL to the exact authorized database URL and pass --commit. */
import "dotenv/config";
import { prisma } from "../lib/db/prisma";
import { InformationApprovalStatus, InformationDocumentKind, InformationPublicationStatus } from "../generated/prisma/enums";
import type { InformationBlock } from "../lib/information/content";

type Page = {
  slug: string; title: string; subtitle: string; actions: { label: string; href: string }[];
  sections: [string, string][]; faqs: [string, string][]; related: string[];
};
const pages: Page[] = [
  { slug: "hosting", title: "Homyz for Hosts", subtitle: "Manage your home listing, reservations and guest experience in the Homyz host workspace.", actions: [{ label: "Become a Host", href: "/become-a-host" }, { label: "Existing host sign in", href: "/login" }, { label: "Open host dashboard", href: "/host/dashboard" }, { label: "Explore hosting resources", href: "/hosting-resources" }], sections: [
    ["Your host workspace", "The host dashboard brings together the tools available to your account. Access to listings, calendar, messages, bookings, support and earnings depends on your role and account state."],
    ["Listings and standards", "Create or update a home listing with accurate property details, photos, amenities, house rules and safety information. Submit changes through the existing listing review flow. Read the hosting standards before publishing."],
    ["Calendar and pricing", "Use the calendar to manage available dates and supported price inputs for your listings. Keep availability current to reduce conflicts. Review the booking settings shown for each property."],
    ["Reservations and guest communication", "Review requests and confirmed stays from your host workspace. Use Homyz messages for guest communication and provide clear arrival instructions."],
    ["Earnings and support", "Your host workspace displays the earnings records available to your account. For an account-specific payment or reservation question, open Host Support. Browse Hosting Resources for general guidance."],
  ], faqs: [["Where do I manage my listings?", "Sign in and open the host dashboard, then choose Listings."], ["Can I view earnings here?", "Earnings information is available in the authenticated host workspace when your account has access."], ["Where can I get hosting guidance?", "Browse Hosting Resources or contact Host Support for account-specific issues."]], related: ["hosting-standards-and-ground-rules", "listing-setup-pricing-and-calendar-guide", "host-faq"] },
  { slug: "host-experiences", title: "Host an Experience", subtitle: "Explore what local experiences could look like on Homyz. Experience listings and bookings are not currently available.", actions: [{ label: "Contact support", href: "/contact-support" }], sections: [
    ["Local activities and culture", "Potential experiences could include guided neighborhood walks, cultural activities, local tours, workshops or classes. These are examples for planning only; Homyz does not currently accept experience listings or bookings."],
    ["Prepare a safe activity", "Consider the location, group size, accessibility, weather, equipment and clear guest instructions. Describe any physical requirements accurately and plan how participants can raise concerns."],
    ["Licenses and permissions", "Activity providers are responsible for checking applicable local permissions, professional qualifications and safety requirements before offering an activity. Homyz has not opened an experience onboarding flow."],
    ["Current availability", "The current Homyz host application is for accommodation. Do not use the home listing workflow to advertise a tour or class. Check this page for future product updates."],
  ], faqs: [["Can I publish a tour today?", "No. Experience listing and booking are not currently available on Homyz."], ["Can I use the home hosting application?", "The existing application supports accommodation listings, not experience listings."]], related: ["experiences-and-local-tours-policy", "trust-and-safety-guidelines"] },
  { slug: "host-services", title: "Provide a Service", subtitle: "Learn about possible professional services. A Homyz service marketplace is not currently available.", actions: [{ label: "Contact support", href: "/contact-support" }], sections: [
    ["What services could involve", "Cleaning, property preparation, photography and local assistance are examples of services relevant to hosting. These examples do not represent bookable Homyz service categories today."],
    ["Professional responsibilities", "Any provider should describe their work accurately, communicate scope and timing clearly, protect customer information and follow applicable professional, licensing and insurance requirements."],
    ["Safety and quality", "Plan access to a property carefully, agree on the work directly with the owner and use appropriate equipment. Do not request account passwords or move reservation communication away from supported Homyz channels."],
    ["Participation status", "Homyz has no public service provider onboarding or service checkout flow at present. The accommodation host application is not a service provider application."],
  ], faqs: [["Can customers book my service on Homyz?", "No. Service listing and booking are not currently supported."], ["Where can I ask about an existing account?", "Use Contact Support for an account-specific question."]], related: ["responsible-hosting-and-licensing", "messaging-and-offplatform-contact-policy"] },
  { slug: "find-a-co-host", title: "Find a Co-host", subtitle: "Understand co-host responsibilities and the tools available to existing listing teams.", actions: [{ label: "Read co-host policy", href: "/policies/cohost-and-property-manager-policy" }, { label: "Host support", href: "/contact-support" }], sections: [
    ["What co-hosting means", "A co-host can assist a listing owner with selected hosting tasks. Homyz provides tools for managing eligible existing co-host relationships; it does not currently provide a public co-host discovery marketplace."],
    ["Possible responsibilities", "Owners and co-hosts may agree on listing preparation, calendar upkeep, reservation assistance, guest messages and property maintenance coordination. Define the scope and permissions before access is granted."],
    ["Owner and co-host duties", "The listing owner remains responsible for accurate listing information and applicable hosting obligations. A co-host should use only the access granted to them and follow the relevant listing and communication rules."],
    ["Working together on Homyz", "Eligible hosts can manage existing co-host access in the authenticated host workspace. No public profiles, ratings, fees or search results are offered on this page."],
  ], faqs: [["Can I search for a co-host here?", "No. Homyz does not currently offer public co-host discovery."], ["How do I manage an existing co-host?", "Sign in to the host workspace and open the co-host area for an eligible listing."]], related: ["cohost-and-property-manager-policy", "work-with-cohosts"] },
  { slug: "neighborhood-support", title: "Neighborhood Support", subtitle: "Find the appropriate path for concerns connected to a nearby Homyz stay.", actions: [{ label: "Contact support", href: "/contact-support" }, { label: "Read community safety guidance", href: "/safety" }], sections: [
    ["When a nearby stay affects you", "Concerns may involve noise, property conditions, community disruption or unsafe behavior. Include the location, time and a clear description when reporting an issue through the supported contact path."],
    ["Immediate danger", "If anyone is in immediate danger, contact the appropriate local emergency services first. Homyz support is not an emergency service."],
    ["Report a concern", "Use Contact Support to find the current reporting route. If you have a Homyz account, sign in to create and track a support request. Do not share sensitive personal information publicly."],
    ["Responsible hosting", "Hosts should set accurate house rules, communicate expectations to guests and respond to concerns about their property. The linked policies provide the authoritative standards."],
  ], faqs: [["Can I report noise from a nearby property?", "Use Contact Support with the property location, approximate time and a description of the concern."], ["What should I do in an emergency?", "Contact your local emergency services immediately."]], related: ["complaint-handling-and-escalation-policy", "permitted-gatherings-and-special-event-rules", "trust-and-safety-guidelines"] },
  { slug: "accessibility-support", title: "Accessibility Support", subtitle: "Find accommodation information and assistance with accessibility questions.", actions: [{ label: "Contact support", href: "/contact-support" }, { label: "Read accessibility policy", href: "/policies/accessibility-and-accessible-stays-policy" }], sections: [
    ["Find a suitable stay", "Review each listing's described accessibility features, photographs and space details. Ask the host about a feature before booking when the information is unclear or essential to your stay."],
    ["Communicate your needs", "Use Homyz messaging to ask specific questions about entrances, paths, bathrooms, sleeping areas and other requirements. Do not assume a feature is present unless the listing or host confirms it."],
    ["Service animals", "Read the current Pets and Service Animals policy for the authoritative guidance. Contact Support if a listing or reservation raises a service animal concern."],
    ["For hosts", "Describe accessible features accurately, keep photographs and measurements current where supplied, and respond clearly to guest questions. Report accessibility issues through the existing support route."],
  ], faqs: [["How do I verify an accessibility feature?", "Review the listing details and message the host with a specific question before booking."], ["How can I report a concern?", "Open Contact Support and provide the listing or reservation details available to you."]], related: ["accessibility-and-accessible-stays-policy", "pets-and-service-animals-policy"] },
  { slug: "trust-and-safety", title: "Safety and Security", subtitle: "Practical guidance for safer stays, hosting and account access.", actions: [{ label: "Contact support", href: "/contact-support" }, { label: "Browse safety articles", href: "/help/trust-and-safety" }], sections: [
    ["Guest and host safety", "Read listing details and house rules before booking. Hosts should provide accurate safety information and keep guest instructions clear. Use the relevant support flow to report a safety concern."],
    ["Account security", "Use a strong password, protect verification codes and check that messages and links originate from Homyz. Report suspicious account activity through support."],
    ["Identity and fraud", "Verification and account integrity checks are handled through existing account workflows. Do not send identity documents or payment information through an unverified external link."],
    ["Communicate safely", "Keep reservation communication in supported Homyz messaging so the conversation is linked to the booking. Review the messaging policy before sharing contact details."],
    ["Emergency guidance", "For immediate danger or a medical emergency, contact the appropriate local emergency services first. Then use Homyz support for account or reservation follow-up."],
  ], faqs: [["How do I report suspicious activity?", "Use Contact Support and include the relevant account, message or reservation details."], ["Is Homyz support an emergency service?", "No. Contact local emergency services first for immediate danger."]], related: ["trust-and-safety-guidelines", "identity-verification-and-risk-screening", "account-integrity-fraud-and-abuse-policy", "phishing-account-takeover-and-security-alerts"] },
  { slug: "cancellation-and-refunds", title: "Cancellation and Refunds", subtitle: "Find the terms that apply to your reservation and manage a change or cancellation.", actions: [{ label: "Manage a reservation", href: "/profile/tab/trips" }, { label: "Contact support", href: "/contact-support" }], sections: [
    ["Check your reservation terms", "Cancellation terms can depend on the listing and reservation. Open your booking details and review the terms shown there before making a change."],
    ["Change or cancel a stay", "Use the reservation management flow for your booking. Review the result shown before confirming a modification or cancellation."],
    ["Refund information", "Any refund depends on the applicable reservation terms and payment state. The reservation and payment records show the relevant outcome; this page does not set a refund percentage or deadline."],
    ["Special circumstances", "Review the Extenuating Circumstances and Rebooking and Refund policies for their current wording. Contact Support with booking details when you need help applying them."],
    ["For hosts", "Open the host booking workspace to review a reservation and the cancellation options available to your account. Do not promise a guest a refund outside the supported workflow."],
  ], faqs: [["Where can I see my cancellation terms?", "Open the reservation details for your booking."], ["How do I ask about a refund?", "Use Contact Support with your reservation details."]], related: ["guest-cancellation-policies", "extenuating-circumstances-policy", "rebooking-and-refund-policy", "reservation-modifications-policy"] },
  { slug: "payments-and-fees", title: "Payments and Fees", subtitle: "Understand charges, refunds and the payment records available to guests and hosts.", actions: [{ label: "View trips", href: "/profile/tab/trips" }, { label: "Contact support", href: "/contact-support" }], sections: [
    ["Before you pay", "The booking checkout displays the payment methods and charge breakdown available for the selected reservation. Review the total, applicable fees and taxes before confirming."],
    ["Payment methods and issues", "Use only the methods offered in the current Homyz checkout. If a payment fails, check the displayed error and your payment details, then contact Support if the issue continues."],
    ["Fees and taxes", "Charges vary with the booking and applicable rules. The checkout and reservation record provide the amount for a specific stay. This page does not publish a universal fee or tax rate."],
    ["Refunds", "Refund outcomes depend on the reservation terms and payment state. Review your reservation and the cancellation policies for the applicable process."],
    ["Host earnings and payouts", "Eligible hosts can review available earnings and payout records in their authenticated workspace. Payout availability and timing depend on the account and payment workflow."],
  ], faqs: [["Which payment methods can I use?", "The checkout shows the methods available for your booking."], ["Where can I see a booking charge?", "Open the booking details and payment record in your account."]], related: ["payments-terms-of-service", "guest-cancellation-policies", "cleaning-fees-and-local-taxes-policy"] },
  { slug: "newsroom", title: "Homyz Newsroom", subtitle: "Company announcements and product updates published by Homyz.", actions: [{ label: "About Homyz", href: "/about" }, { label: "Contact us", href: "/contact" }], sections: [
    ["Company news", "There are no approved newsroom articles to display at present. Future announcements and product updates will appear here after publication review."],
    ["About Homyz", "Learn about the Homyz mission and how the accommodation platform works through the published About Us and How Homyz Works pages."],
    ["Media inquiries", "Use the published Contact Us page for a company inquiry. This page does not list an unverified press address or telephone number."],
  ], faqs: [["Where are press releases?", "No press releases are currently approved for publication on this page."], ["How can I contact Homyz?", "Use the Contact Us page for the available contact options."]], related: [] },
  { slug: "careers", title: "Careers at Homyz", subtitle: "Learn about Homyz and check current career opportunities.", actions: [{ label: "About Homyz", href: "/about" }, { label: "Contact us", href: "/contact" }], sections: [
    ["Our work", "Homyz builds tools that connect guests with accommodation and help hosts manage their places. The published About Us page describes the company mission and values."],
    ["Working at Homyz", "Our teams work across the guest experience, host tools, support, trust and platform operations. Specific roles and working arrangements are described only in approved vacancy listings."],
    ["Open positions", "There are no verified open positions listed here at present. Any future vacancy should include its own role description and application instructions after approval."],
    ["Applications and inquiries", "No public job application form is available on this page. Use Contact Us for a general company inquiry; do not send sensitive identity documents unless requested through an official hiring process."],
  ], faqs: [["Are there open jobs?", "No verified vacancy is currently listed on this page."], ["Can I apply here?", "This page does not have an application form. Check back for approved vacancy listings."]], related: [] },
  { slug: "giftcards", title: "Gift Cards", subtitle: "Homyz gift card purchasing and redemption are not currently available.", actions: [{ label: "Contact support", href: "/contact-support" }], sections: [
    ["Availability", "Homyz does not currently provide a gift card purchase or redemption flow. Do not make a payment or share a code with anyone claiming to sell a Homyz gift card through an external channel."],
    ["Other account balances", "StayElite rewards, referral credits and promotional offers have their own rules. They are not gift cards and cannot be treated as a gift card balance."],
    ["Existing vouchers", "If you have a question about an offer or voucher associated with your account, contact Support with the relevant details. Review the linked source material for any applicable terms."],
  ], faqs: [["Can I buy a Homyz gift card?", "No. Gift card purchasing is not available at present."], ["Can I redeem a gift card at checkout?", "No. Gift card redemption is not currently supported."]], related: ["gift-cards-and-travel-vouchers-policy"] },
  { slug: "contact-support", title: "Contact Support", subtitle: "Find guidance or open an account-specific support request.", actions: [{ label: "Search Help Center", href: "/help/search" }, { label: "Open support requests", href: "/profile/tab/support" }], sections: [
    ["Start with the Help Center", "Search published guidance for reservation changes, account access, payment questions, hosting and safety. The public Help Center can be browsed without signing in."],
    ["Reservation help", "Open your Trips area for booking details, then use the authenticated support area to create a request tied to your account."],
    ["Account and payment help", "Use account security guidance for sign-in issues. For a specific payment or refund, provide the reservation details through the signed-in support flow."],
    ["Hosting help", "Hosts can use the Host Support area and Hosting Resources for listing, calendar, reservation and account questions."],
    ["Safety concerns", "For immediate danger, contact local emergency services. For non-emergency platform concerns, use the supported account or contact path."],
  ], faqs: [["Can I browse help without an account?", "Yes. Published Help Center guidance is public."], ["How do I follow a support request?", "Sign in and open the Support area of your profile."]], related: ["get-help-with-a-reservation", "technical-troubleshooting-and-platform-status-guide", "complaint-handling-and-escalation-policy"] },
];

const paragraph = (text: string): InformationBlock[] => [{ type: "paragraph", content: [{ text }] }];

async function main() {
  if (!process.argv.includes("--commit") || !process.env.INFORMATION_STAGING_DATABASE_URL || process.env.DATABASE_URL !== process.env.INFORMATION_STAGING_DATABASE_URL) {
    throw new Error("Refusing write: pass --commit and set INFORMATION_STAGING_DATABASE_URL to the exact authorized development/staging DATABASE_URL.");
  }
  for (const page of pages) {
    const current = await prisma.informationDocument.findUnique({ where: { slug: page.slug }, include: { translations: { where: { locale: "en" } } } });
    if (current && current.kind !== InformationDocumentKind.LANDING) throw new Error(`${page.slug} already belongs to another document kind`);
    const oldMetadata = current?.metadata && typeof current.metadata === "object" && !Array.isArray(current.metadata) ? current.metadata as Record<string, unknown> : {};
    const document = await prisma.informationDocument.upsert({ where: { slug: page.slug }, create: { kind: InformationDocumentKind.LANDING, slug: page.slug, audience: "PUBLIC", status: InformationPublicationStatus.PUBLISHED, approvalStatus: InformationApprovalStatus.APPROVED, publishedAt: new Date(), metadata: { source: "phase17.2-editorial", actions: page.actions } }, update: { status: InformationPublicationStatus.PUBLISHED, approvalStatus: InformationApprovalStatus.APPROVED, publishedAt: current?.publishedAt ?? new Date(), metadata: { ...oldMetadata, source: "phase17.2-editorial", actions: page.actions } } });
    await prisma.informationDocumentTranslation.upsert({ where: { documentId_locale: { documentId: document.id, locale: "en" } }, create: { documentId: document.id, locale: "en", title: page.title, excerpt: page.subtitle, heroTitle: page.title, heroDescription: page.subtitle, metaTitle: `${page.title} | Homyz`, metaDescription: page.subtitle }, update: { title: page.title, excerpt: page.subtitle, heroTitle: page.title, heroDescription: page.subtitle, metaTitle: `${page.title} | Homyz`, metaDescription: page.subtitle } });
    for (const [index, [heading, body]] of page.sections.entries()) {
      const section = await prisma.informationSection.upsert({ where: { documentId_key: { documentId: document.id, key: `editorial-${index + 1}` } }, create: { documentId: document.id, key: `editorial-${index + 1}`, displayOrder: index }, update: { displayOrder: index } });
      await prisma.informationSectionTranslation.upsert({ where: { sectionId_locale: { sectionId: section.id, locale: "en" } }, create: { sectionId: section.id, locale: "en", heading, content: paragraph(body) }, update: { heading, content: paragraph(body) } });
    }
    for (const [index, [question, answer]] of page.faqs.entries()) {
      const existing = await prisma.informationFaq.findFirst({ where: { documentId: document.id, displayOrder: index } });
      const faq = existing ?? await prisma.informationFaq.create({ data: { documentId: document.id, audience: "PUBLIC", displayOrder: index, status: InformationPublicationStatus.PUBLISHED, publishedAt: new Date() } });
      if (existing) await prisma.informationFaq.update({ where: { id: faq.id }, data: { status: InformationPublicationStatus.PUBLISHED, publishedAt: existing.publishedAt ?? new Date() } });
      await prisma.informationFaqTranslation.upsert({ where: { faqId_locale: { faqId: faq.id, locale: "en" } }, create: { faqId: faq.id, locale: "en", question, answer: paragraph(answer) }, update: { question, answer: paragraph(answer) } });
    }
    const related = await prisma.informationDocument.findMany({ where: { slug: { in: page.related }, status: InformationPublicationStatus.PUBLISHED, approvalStatus: InformationApprovalStatus.APPROVED }, select: { id: true, slug: true } });
    for (const [index, target] of related.entries()) {
      const existing = await prisma.informationDocumentRelation.findFirst({ where: { sourceDocumentId: document.id, targetDocumentId: target.id } });
      if (!existing) await prisma.informationDocumentRelation.create({ data: { sourceDocumentId: document.id, targetDocumentId: target.id, kind: "RELATED", displayOrder: index } });
    }
    console.log(`Published ${page.slug}: ${page.sections.length} sections, ${page.faqs.length} FAQs, ${related.length} related records`);
  }
  const host = await prisma.informationDocument.findUnique({ where: { slug: "become-a-host" } });
  if (host?.metadata && typeof host.metadata === "object" && !Array.isArray(host.metadata)) {
    const metadata = host.metadata as Record<string, unknown>;
    const config = metadata.hostLanding as Record<string, unknown> | undefined;
    if (config) {
      const heroActions = Array.isArray(config.heroActions) ? config.heroActions.map((action: { href?: string }) => action.href === "/become-a-host" ? { ...action, href: "/host/start" } : action) : [];
      const finalCta = config.finalCta as Record<string, unknown> | undefined;
      const action = finalCta?.action as Record<string, unknown> | undefined;
      await prisma.informationDocument.update({ where: { id: host.id }, data: { status: InformationPublicationStatus.PUBLISHED, approvalStatus: InformationApprovalStatus.APPROVED, publishedAt: host.publishedAt ?? new Date(), metadata: { ...metadata, hostLanding: { ...config, heroActions, finalCta: { ...finalCta, action: { ...action, href: "/host/start" } } } } } });
    }
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
