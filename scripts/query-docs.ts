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
  const docs = await prisma.informationDocument.findMany({
    select: { slug: true, kind: true, audience: true, status: true, approvalStatus: true, publishedAt: true },
    orderBy: [{ kind: 'asc' }, { slug: 'asc' }]
  });
  console.log('Total documents:', docs.length);
  docs.forEach(d => console.log(JSON.stringify(d)));

  const categories = await prisma.informationCategory.findMany({
    select: { slug: true, audience: true, status: true, parentId: true },
    orderBy: { slug: 'asc' }
  });
  console.log('\nTotal categories:', categories.length);
  categories.forEach(c => console.log(JSON.stringify(c)));

  const faqs = await prisma.informationFaq.findMany({
    select: { id: true, audience: true, status: true, categoryId: true, documentId: true },
    orderBy: { id: 'asc' }
  });
  console.log('\nTotal FAQs:', faqs.length);
  faqs.forEach(f => console.log(JSON.stringify(f)));

  const navigation = await prisma.informationNavigationItem.findMany({
    select: { id: true, placement: true, audience: true, status: true, categoryId: true, documentId: true, href: true },
    orderBy: { id: 'asc' }
  });
  console.log('\nTotal navigation items:', navigation.length);
  navigation.forEach(n => console.log(JSON.stringify(n)));

  await prisma.$disconnect();
}

main().catch(e => { console.error(e); process.exit(1); });