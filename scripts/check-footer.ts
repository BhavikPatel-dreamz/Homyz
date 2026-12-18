import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "/media/drive/shihab/Homyz/generated/prisma/client";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set");
}

const adapter = new PrismaPg({ connectionString: databaseUrl });
const prisma = new PrismaClient({ adapter });

async function main() {
  const footerContent = await prisma.cmsContent.findFirst({
    where: { type: "FOOTER_CONFIG" },
    include: {
      versions: {
        orderBy: { versionNumber: 'desc' },
        take: 1,
      },
    },
  });

  if (footerContent) {
    console.log("Footer Content:", {
      id: footerContent.id,
      slug: footerContent.slug,
      status: footerContent.status,
      draftVersionId: footerContent.draftVersionId,
      publishedVersionId: footerContent.publishedVersionId,
    });
    
    if (footerContent.versions[0]) {
      console.log("\nLatest Version Payload:");
      console.log(JSON.stringify(footerContent.versions[0].payload, null, 2));
    }
  } else {
    console.log("No footer content found");
  }

  await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });