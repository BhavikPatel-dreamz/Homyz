import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "/media/drive/shihab/Homyz/generated/prisma/client";

const databaseUrl = process.env.DATABASE_URL;
const adapter = new PrismaPg({ connectionString: databaseUrl });
const prisma = new PrismaClient({ adapter });

async function main() {
  // Check legal-privacy category documents
  const cat = await prisma.informationCategory.findFirst({
    where: { slug: 'legal-privacy' },
    include: { documents: { include: { document: { include: { translations: true } } } } }
  });
  console.log('Category:', cat?.slug);
  console.log('Documents:', cat?.documents.length);
  cat?.documents.forEach(d => {
    const title = d.document.translations[0]?.title || d.document.slug;
    console.log('  -', d.document.slug, '(', d.document.kind, ') -', title);
  });

  // Check which policies should be in legal-privacy
  const policySlugs = [
    'homyz-privacy-policy', 'homyz-terms-of-service', 'homyz-cookie-policy', 
    'homyz-nondiscrimination-policy', 'digital-accessibility-statement', 
    'data-subject-requests-and-account-deletion-guide', 'master-sitemap-and-policy-index', 
    'vulnerability-disclosure-and-security-reporting', 'about-us-and-brand-mission', 
    'policy-updates-and-notification-policy', 'business-travel-and-corporate-stays-policy', 
    'ai-assistance-and-automated-translation-policy', 'anti-trafficking-and-community-safety-report', 
    'law-enforcement-and-ip-policy', 'complaint-handling-and-escalation-policy', 
    'parking-vehicle-safety-and-ev-charging-rules', 'pets-and-service-animals-policy', 
    'permitted-gatherings-and-special-event-rules', 'shared-amenities-pools-and-facilities-policy', 
    'service-outage-and-payment-gateway-fallback-policy', 'billing-disputes-and-invoice-corrections-policy', 
    'currency-conversion-and-exchange-rate-policy', 'experiences-and-local-tours-policy', 
    'gift-cards-and-travel-vouchers-policy', 'heritage-homes-farms-and-seasonal-cabins-policy', 
    'host-damage-protection-and-liability-terms', 'hosting-standards-and-ground-rules', 
    'identity-verification-and-risk-screening', 'individual-emergencies-and-flexible-exceptions', 
    'listing-deactivation-appeals-and-account-suspension', 'listing-photography-and-content-standards', 
    'long-term-stays-policy', 'lost-and-found-policy', 'luxury-and-boutique-stays-standards', 
    'messaging-and-offplatform-contact-policy', 'payments-terms-of-service', 
    'rebooking-and-refund-policy', 'reservation-modifications-credits-and-promotions', 
    'resolution-center-and-damage-protection', 'responsible-hosting-and-licensing', 
    'reviews-policy', 'security-deposits-and-preauthorization-policy', 
    'staff-and-domestic-workers-policy', 'superhost-program-and-assessment-rules', 
    'timeshare-and-shared-ownership-stays-policy'
  ];

  const policies = await prisma.informationDocument.findMany({
    where: { kind: 'POLICY', slug: { in: policySlugs } },
    include: { categories: { include: { category: true } } }
  });
  console.log('\nPolicies and their categories:');
  policies.forEach(p => {
    const cats = p.categories.map(c => c.category.slug).join(', ');
    console.log(' ', p.slug, '->', cats || 'NONE');
  });

  await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });