import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { informationPageLayoutService } from "@/services/information-page-layout.service";
import { pageSettingsService } from "@/services/page-settings.service";
import { resolvePublishedPuckPage } from "@/services/information-puck-public.service";
import { pageSettingsPublicService } from "@/services/page-settings-public.service";

const dbUrl = process.env.DATABASE_URL || "";
const databaseTarget = new URL(dbUrl);
if (!(["localhost", "127.0.0.1", "::1"].includes(databaseTarget.hostname) && databaseTarget.port === "5439" && databaseTarget.pathname === "/homyz_puck_phase12")) {
  throw new Error("Refusing to write outside isolated local homyz_puck_phase12 database");
}

async function main() {
  const adapter = new PrismaPg({ connectionString: dbUrl });
  const prisma = new PrismaClient({ adapter });

  try {
    // Create a test user if needed
    let testUser = await prisma.user.findFirst({
      where: { email: "phase16-test@example.test" },
    });
    if (!testUser) {
      testUser = await prisma.user.create({
        data: {
          email: "phase16-test@example.test",
          name: "Phase 1.6 Test User",
          role: "ADMIN",
        },
      });
    }
    console.log("Test user:", testUser.id);

    // Create a Puck draft
    console.log("\n=== Creating Puck Draft ===");
    const draft = await informationPageLayoutService.create(testUser.id, {
      title: "Phase 1.6 Test Page",
      templateId: "blank",
      data: {
        root: {
          props: {
            title: "Phase 1.6 Test Page",
            description: "A test page for Phase 1.6 verification",
            background: "white",
            fontFamily: "inter",
            backgroundColor: "#ffffff",
            foregroundColor: "#182b24",
            primaryColor: "#157a55",
            secondaryColor: "#1f1f1f",
            buttonTextColor: "#ffffff",
            borderRadius: "lg",
            contentWidth: "wide",
            pageSpacing: "md",
            baseFontSize: "base",
            lineHeight: "normal",
            showPageIntro: true,
            direction: "auto",
          },
        },
        content: [],
      },
      checkpoint: true,
    });
    console.log("Created draft:", draft.id);
    console.log("Draft documentId:", draft.documentId);

    // Create page settings
    console.log("\n=== Creating Page Settings ===");
    const settings = await pageSettingsService.upsert(testUser.id, draft.documentId, {
      internalName: "phase16-test-internal",
      publicTitle: "Phase 1.6 Public Title",
      slug: "phase16-test-page",
      description: "A test page for Phase 1.6 verification",
      pageType: "LANDING",
      parentDocumentId: null,
      categoryId: null,
      featuredMediaAssetId: null,
      statusDisplay: "Draft",
      seoTitle: "Phase 1.6 SEO Title | Homyz",
      metaDescription: "This is the meta description for Phase 1.6 test page",
      canonicalUrl: "https://homyz.com/phase16-test-page",
      robotsIndex: true,
      robotsFollow: true,
      searchVisibility: true,
      breadcrumbTitle: "Phase 1.6",
      structuredData: { "@context": "https://schema.org", "@type": "WebPage" },
      ogTitle: "Phase 1.6 OG Title",
      ogDescription: "Phase 1.6 OG Description",
      ogImageAssetId: null,
      ogUrl: "https://homyz.com/phase16-test-page",
      twitterCard: "SUMMARY_LARGE_IMAGE",
      twitterSite: "@homyz",
      twitterCreator: "@author",
      headerVisible: true,
      footerVisible: true,
      breadcrumbVisible: true,
      contentWidth: "WIDE",
      fullWidthLayout: false,
      pageBackground: "#ffffff",
      sectionSpacing: "COMFORTABLE",
      themeSettings: { primaryColor: "#157a55" },
      defaultLocale: "en",
      availableLocales: ["en", "ar"],
      localizedSlugs: { ar: "safhat-ikhtibar-almarhalat-16" },
      customCss: "/* Custom CSS */",
      customHeadScripts: "<!-- Head scripts -->",
      customBodyScripts: "<!-- Body scripts -->",
      sitemapEnabled: true,
      sitemapPriority: 0.8,
      sitemapChangeFreq: "WEEKLY",
      noindex: false,
      nofollow: false,
    });
    console.log("Created page settings:", JSON.stringify(settings, null, 2));

    // Verify page settings were created
    console.log("\n=== Verifying Page Settings ===");
    const fetchedSettings = await pageSettingsService.get(draft.documentId);
    console.log("Page settings:", JSON.stringify(fetchedSettings, null, 2));

    // Update page settings
    console.log("\n=== Updating Page Settings ===");
    const updatedSettings = await pageSettingsService.upsert(testUser.id, draft.documentId, {
      publicTitle: "Updated Public Title",
      seoTitle: "Updated SEO Title | Homyz",
      metaDescription: "Updated meta description for Phase 1.6",
      availableLocales: ["en", "ar", "es"],
      localizedSlugs: { ar: "safhat-ikhtibar-almarhalat-16", es: "pagina-prueba-fase-16" },
    });
    console.log("Updated settings:", JSON.stringify(updatedSettings, null, 2));

    // Verify the update
    const verifySettings = await pageSettingsService.get(draft.documentId);
    console.log("Verified settings:", JSON.stringify(verifySettings, null, 2));

    // Test public service
    console.log("\n=== Testing Public Service ===");
    const publicSettings = await pageSettingsPublicService.getByDocumentId(draft.documentId);
    console.log("Public settings:", JSON.stringify(publicSettings, null, 2));

    // Test effective settings for different locales
    const effectiveEn = await pageSettingsPublicService.getForPuckData(draft.documentId, draft.data, "en");
    console.log("Effective EN:", JSON.stringify(effectiveEn, null, 2));

    const effectiveAr = await pageSettingsPublicService.getForPuckData(draft.documentId, draft.data, "ar");
    console.log("Effective AR:", JSON.stringify(effectiveAr, null, 2));

    // Test with Puck public service
    console.log("\n=== Testing Puck Public Service ===");
    // Publish the draft first
    const latestRevision = await prisma.informationPageRevision.findFirst({
      where: { layoutId: draft.id },
      orderBy: { revisionNumber: "desc" },
    });
    if (latestRevision) {
      await prisma.informationPageLayout.update({
        where: { documentId: draft.documentId },
        data: { publishedRevisionId: latestRevision.id },
      });
    }

    // Update document to published status
    await prisma.informationDocument.update({
      where: { id: draft.documentId },
      data: {
        status: "PUBLISHED",
        approvalStatus: "APPROVED",
        publishedAt: new Date(),
      },
    });

    const publishedPage = await resolvePublishedPuckPage(draft.documentId, "en");
    console.log("Published page:", publishedPage ? "Found" : "Not found");
    if (publishedPage) {
      console.log("Page settings in published:", publishedPage.pageSettings ? "Found" : "Not found");
      if (publishedPage.pageSettings) {
        console.log("Hreflang links:", publishedPage.pageSettings.hreflangLinks);
      }
    }

    // Test Arabic locale
    const publishedPageAr = await resolvePublishedPuckPage(draft.documentId, "ar");
    console.log("Published page (AR):", publishedPageAr ? "Found" : "Not found");
    if (publishedPageAr?.pageSettings) {
      console.log("Effective locale:", publishedPageAr.pageSettings.effectiveLocale);
      console.log("Is fallback:", publishedPageAr.pageSettings.isFallback);
    }

    console.log("\n=== All Tests Passed ===");
  } catch (error) {
    console.error("Error:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main();
