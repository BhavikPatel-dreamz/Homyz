import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "/media/drive/shihab/Homyz/generated/prisma/client";
import { InformationPublicationStatus, InformationApprovalStatus } from "/media/drive/shihab/Homyz/generated/prisma/enums";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const adapter = new PrismaPg({ connectionString: databaseUrl });
const prisma = new PrismaClient({ adapter });

async function main() {
  const now = new Date();
  
  console.log("=== Publishing Information Categories ===");
  const categories = await prisma.informationCategory.updateMany({
    where: { status: InformationPublicationStatus.DRAFT },
    data: { 
      status: InformationPublicationStatus.PUBLISHED,
      publishedAt: now,
    },
  });
  console.log(`Published ${categories.count} categories`);

  console.log("\n=== Publishing Information Documents ===");
  const documents = await prisma.informationDocument.updateMany({
    where: { 
      status: InformationPublicationStatus.DRAFT,
      approvalStatus: { in: [InformationApprovalStatus.PENDING, InformationApprovalStatus.APPROVED] }
    },
    data: { 
      status: InformationPublicationStatus.PUBLISHED,
      approvalStatus: InformationApprovalStatus.APPROVED,
      publishedAt: now,
    },
  });
  console.log(`Published ${documents.count} documents`);

  // Also publish the one IN_REVIEW document
  const inReviewDocs = await prisma.informationDocument.updateMany({
    where: { 
      status: InformationPublicationStatus.IN_REVIEW,
    },
    data: { 
      status: InformationPublicationStatus.PUBLISHED,
      approvalStatus: InformationApprovalStatus.APPROVED,
      publishedAt: now,
    },
  });
  console.log(`Published ${inReviewDocs.count} IN_REVIEW documents`);

  console.log("\n=== Publishing Information FAQs ===");
  const faqs = await prisma.informationFaq.updateMany({
    where: { status: InformationPublicationStatus.DRAFT },
    data: { 
      status: InformationPublicationStatus.PUBLISHED,
      publishedAt: now,
    },
  });
  console.log(`Published ${faqs.count} FAQs`);

  console.log("\n=== Publishing Information Navigation Items ===");
  const navigation = await prisma.informationNavigationItem.updateMany({
    where: { status: InformationPublicationStatus.DRAFT },
    data: { 
      status: InformationPublicationStatus.PUBLISHED,
      publishedAt: now,
    },
  });
  console.log(`Published ${navigation.count} navigation items`);

  // Verify final state
  console.log("\n=== Final State ===");
  const docCounts = await prisma.informationDocument.groupBy({
    by: ['status'],
    _count: true,
  });
  console.log("Documents by status:", docCounts);

  const catCounts = await prisma.informationCategory.groupBy({
    by: ['status'],
    _count: true,
  });
  console.log("Categories by status:", catCounts);

  const faqCounts = await prisma.informationFaq.groupBy({
    by: ['status'],
    _count: true,
  });
  console.log("FAQs by status:", faqCounts);

  const navCounts = await prisma.informationNavigationItem.groupBy({
    by: ['status'],
    _count: true,
  });
  console.log("Navigation by status:", navCounts);

  await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });