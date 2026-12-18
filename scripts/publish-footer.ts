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

async function main() {
  // Get the footer content
  const footerContent = await prisma.cmsContent.findFirst({
    where: { type: CmsContentTypeEnum.FOOTER_CONFIG },
    include: { versions: { orderBy: { versionNumber: 'desc' }, take: 1 } },
  });

  if (!footerContent) {
    console.log("No footer content found");
    await prisma.$disconnect();
    return;
  }

  const latestVersion = footerContent.versions[0];
  if (!latestVersion) {
    console.log("No versions found");
    await prisma.$disconnect();
    return;
  }

  // Publish the footer by creating a publication record
  const publication = await prisma.cmsPublication.upsert({
    where: { contentId: footerContent.id },
    create: {
      contentId: footerContent.id,
      versionId: latestVersion.id,
      publishedAt: new Date(),
    },
    update: {
      versionId: latestVersion.id,
      publishedAt: new Date(),
    },
  });

  // Update the content status to PUBLISHED
  await prisma.cmsContent.update({
    where: { id: footerContent.id },
    data: {
      status: CmsContentStatus.PUBLISHED,
      publishedVersionId: latestVersion.id,
    },
  });

  console.log("Footer published successfully!");
  console.log("Publication:", publication);

  await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });