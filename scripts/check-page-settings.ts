import "dotenv/config";
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/generated/prisma/client';

const dbUrl = process.env.DATABASE_URL || "";
console.log("Connecting to:", dbUrl.replace(/:[^:@]+@/, ':****@'));

const adapter = new PrismaPg({ connectionString: dbUrl });
const prisma = new PrismaClient({ adapter });

async function main() {
  // Check if PageSettings table exists
  const result = await prisma.$queryRaw`SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'PageSettings')`;
  console.log('PageSettings table exists:', result);
  
  // Check enum types
  const enums = await prisma.$queryRaw`SELECT typname FROM pg_type WHERE typname IN ('PageType', 'TwitterCardType', 'ContentWidth', 'SectionSpacing', 'SitemapChangeFreq')`;
  console.log('Enum types:', enums);
  
  await prisma.$disconnect();
}

main().catch(console.error);
