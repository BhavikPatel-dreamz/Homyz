import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "/media/drive/shihab/Homyz/generated/prisma/client";
import { CmsContentTypeEnum, CmsContentStatus } from "/media/drive/shihab/Homyz/generated/prisma/enums";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const adapter = new PrismaPg({ connectionString: databaseUrl });
const prisma = new PrismaClient({ adapter });

// New footer configuration matching Phase 17.2 requirements
const newFooterPayload = {
  columns: [
    {
      id: "col-support",
      title: "Support",
      internalName: "support",
      displayOrder: 1,
      enabled: true,
      placement: "ALL",
      authVisibility: "ALL",
      links: [
        { id: "lnk-help", label: "Help Center", href: "/help", linkType: "INTERNAL", openInNewTab: false, enabled: true, displayOrder: 1, authVisibility: "ALL" },
        { id: "lnk-contact-support", label: "Contact Support", href: "/contact-support", linkType: "INTERNAL", openInNewTab: false, enabled: true, displayOrder: 2, authVisibility: "ALL" },
        { id: "lnk-safety", label: "Safety & Security", href: "/safety", linkType: "CMS_PAGE", targetPageSlug: "safety", openInNewTab: false, enabled: true, displayOrder: 3, authVisibility: "ALL" },
        { id: "lnk-cancellation", label: "Cancellation Options", href: "/cancellation-policy", linkType: "CMS_PAGE", targetPageSlug: "cancellation-policy", openInNewTab: false, enabled: true, displayOrder: 4, authVisibility: "ALL" },
        { id: "lnk-payments", label: "Payments & Fees", href: "/payments-and-fees", linkType: "CMS_PAGE", targetPageSlug: "payments-and-fees", openInNewTab: false, enabled: true, displayOrder: 5, authVisibility: "ALL" },
        { id: "lnk-accessibility", label: "Accessibility", href: "/accessibility", linkType: "CMS_PAGE", targetPageSlug: "accessibility", openInNewTab: false, enabled: true, displayOrder: 6, authVisibility: "ALL" },
        { id: "lnk-nondiscrimination", label: "Nondiscrimination Policy", href: "/anti-discrimination", linkType: "CMS_PAGE", targetPageSlug: "anti-discrimination", openInNewTab: false, enabled: true, displayOrder: 7, authVisibility: "ALL" },
      ],
    },
    {
      id: "col-hosting",
      title: "Hosting",
      internalName: "hosting",
      displayOrder: 2,
      enabled: true,
      placement: "ALL",
      authVisibility: "ALL",
      links: [
        { id: "lnk-become-host", label: "Become a Host", href: "/hosting", linkType: "INTERNAL", openInNewTab: false, enabled: true, displayOrder: 1, authVisibility: "ALL" },
        { id: "lnk-homyz-for-hosts", label: "Homyz for Hosts", href: "/help?audience=host", linkType: "INTERNAL", openInNewTab: false, enabled: true, displayOrder: 2, authVisibility: "ALL" },
        { id: "lnk-hosting-resources", label: "Hosting Resources", href: "/hosting-resources", linkType: "CMS_PAGE", targetPageSlug: "hosting-resources", openInNewTab: false, enabled: true, displayOrder: 3, authVisibility: "ALL" },
        { id: "lnk-hosting-responsibly", label: "Hosting Responsibly", href: "/hosting-responsibly", linkType: "CMS_PAGE", targetPageSlug: "hosting-responsibly", openInNewTab: false, enabled: true, displayOrder: 4, authVisibility: "ALL" },
        { id: "lnk-help-for-hosts", label: "Help for Hosts", href: "/help?audience=host", linkType: "INTERNAL", openInNewTab: false, enabled: true, displayOrder: 5, authVisibility: "ALL" },
      ],
    },
    {
      id: "col-homyz",
      title: "Homyz",
      internalName: "homyz",
      displayOrder: 3,
      enabled: true,
      placement: "ALL",
      authVisibility: "ALL",
      links: [
        { id: "lnk-about", label: "About Us", href: "/about", linkType: "CMS_PAGE", targetPageSlug: "about", openInNewTab: false, enabled: true, displayOrder: 1, authVisibility: "ALL" },
        { id: "lnk-how-it-works", label: "How Homyz Works", href: "/how-it-works", linkType: "CMS_PAGE", targetPageSlug: "how-it-works", openInNewTab: false, enabled: true, displayOrder: 2, authVisibility: "ALL" },
        { id: "lnk-stayelite", label: "StayElite Rewards", href: "/stayelite", linkType: "INTERNAL", openInNewTab: false, enabled: true, displayOrder: 3, authVisibility: "ALL" },
        { id: "lnk-referrals", label: "Invite & Earn", href: "/referrals", linkType: "INTERNAL", openInNewTab: false, enabled: true, displayOrder: 4, authVisibility: "ALL" },
        { id: "lnk-newsroom", label: "Newsroom", href: "/newsroom", linkType: "CMS_PAGE", targetPageSlug: "newsroom", openInNewTab: false, enabled: true, displayOrder: 5, authVisibility: "ALL" },
        { id: "lnk-careers", label: "Careers", href: "/careers", linkType: "CMS_PAGE", targetPageSlug: "careers", openInNewTab: false, enabled: true, displayOrder: 6, authVisibility: "ALL" },
        { id: "lnk-contact", label: "Contact Us", href: "/contact", linkType: "CMS_PAGE", targetPageSlug: "contact", openInNewTab: false, enabled: true, displayOrder: 7, authVisibility: "ALL" },
      ],
    },
  ],
  socialLinks: [
    { id: "soc-fb", platform: "facebook", url: "https://facebook.com", label: "Facebook", enabled: true, openInNewTab: true, displayOrder: 1 },
    { id: "soc-tw", platform: "twitter", url: "https://twitter.com", label: "X (Twitter)", enabled: true, openInNewTab: true, displayOrder: 2 },
    { id: "soc-ig", platform: "instagram", url: "https://instagram.com", label: "Instagram", enabled: true, openInNewTab: true, displayOrder: 3 },
  ],
  bottomLinks: [
    { id: "bot-privacy", label: "Privacy", href: "/privacy", linkType: "CMS_PAGE", targetPageSlug: "privacy", openInNewTab: false, enabled: true, displayOrder: 1, authVisibility: "ALL" },
    { id: "bot-terms", label: "Terms", href: "/terms", linkType: "CMS_PAGE", targetPageSlug: "terms", openInNewTab: false, enabled: true, displayOrder: 2, authVisibility: "ALL" },
    { id: "bot-cookies", label: "Cookies", href: "/cookies", linkType: "CMS_PAGE", targetPageSlug: "cookies", openInNewTab: false, enabled: true, displayOrder: 3, authVisibility: "ALL" },
  ],
  copyrightNotice: "© 2026 Homyz Inc. All rights reserved.",
  companyName: "Homyz Inc.",
  copyrightYear: "2026",
  autoCopyrightYear: false,
  licensingInfo: "",
  commercialRegistration: "",
  legalNotice: "",
  showBackToTop: true,
  showSocialIcons: true,
  displaySettings: {
    footerVisible: true,
    showLegalLinks: true,
    showCopyright: true,
    showLicensingInfo: true,
    showDividers: true,
    authVisibility: "ALL",
    clientEnabled: true,
    hostEnabled: true,
    hostMode: "workspace_bar",
    copyrightPlacement: "left",
    legalLinksPlacement: "inline_with_copyright",
    licensingPlacement: "right",
    bottomLinksOrder: "after_copyright",
    showLegalSeparatorDot: true,
    hiddenRoutes: [],
    visibleRoutes: [],
  },
  appearance: {
    backgroundColor: "#F3F4F5",
    textColor: "#000000",
    headingColor: "#1F1F1F",
    linkColor: "#000000",
    mutedTextColor: "#727272",
    borderColor: "rgba(31,31,31,0.9)",
    accentColor: "#FCDF9C",
    columnLayout: "3-col",
    sectionSpacing: "default",
    footerPadding: "default",
  },
};

async function main() {
  // Get the footer content
  const footerContent = await prisma.cmsContent.findFirst({
    where: { type: CmsContentTypeEnum.FOOTER_CONFIG },
  });

  if (!footerContent) {
    console.log("No footer content found");
    await prisma.$disconnect();
    return;
  }

  console.log("Found footer content:", footerContent.id);

  // Get the latest version number
  const latestVersion = await prisma.cmsContentVersion.findFirst({
    where: { contentId: footerContent.id },
    orderBy: { versionNumber: 'desc' },
  });

  const newVersionNumber = (latestVersion?.versionNumber ?? 0) + 1;
  console.log("Creating new version:", newVersionNumber);

  // Create a new version with the updated payload
  const newVersion = await prisma.cmsContentVersion.create({
    data: {
      contentId: footerContent.id,
      versionNumber: newVersionNumber,
      title: "Footer Configuration - Phase 17.2 Update",
      slug: "footer",
      locale: "en",
      payload: newFooterPayload,
      changeSummary: "Updated footer structure per Phase 17.2: removed duplicates, unsupported links, corrected Homyz for Hosts navigation, added missing support links",
    },
  });

  console.log("Created new version:", newVersion.id, "v" + newVersionNumber);

  // Update the content to point to the new draft version
  await prisma.cmsContent.update({
    where: { id: footerContent.id },
    data: {
      draftVersionId: newVersion.id,
      status: CmsContentStatus.PUBLISHED,
    },
  });

  console.log("Updated content draft version");

  // Create/update publication record
  const publication = await prisma.cmsPublication.upsert({
    where: { contentId: footerContent.id },
    create: {
      contentId: footerContent.id,
      versionId: newVersion.id,
      publishedAt: new Date(),
    },
    update: {
      versionId: newVersion.id,
      publishedAt: new Date(),
    },
  });

  console.log("Updated publication:", publication.id);

  // Also update the content's publishedVersionId
  await prisma.cmsContent.update({
    where: { id: footerContent.id },
    data: {
      publishedVersionId: newVersion.id,
    },
  });

  console.log("Updated content published version");

  // Verify
  const verifyPub = await prisma.cmsPublication.findFirst({ where: { contentId: footerContent.id } });
  const verifyContent = await prisma.cmsContent.findFirst({ where: { id: footerContent.id } });
  console.log("Verified publication versionId:", verifyPub?.versionId);
  console.log("Verified content publishedVersionId:", verifyContent?.publishedVersionId);

  await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });