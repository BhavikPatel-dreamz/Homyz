/** Split imported rich text at its existing headings without changing any source wording or provenance. */
import "dotenv/config";
import { prisma } from "../lib/db/prisma";
import { parseInformationBlocks, type InformationBlock } from "../lib/information/content";

async function main() {
  if (!process.argv.includes("--commit") || !process.env.INFORMATION_STAGING_DATABASE_URL || process.env.DATABASE_URL !== process.env.INFORMATION_STAGING_DATABASE_URL) throw new Error("Refusing write: pass --commit and set INFORMATION_STAGING_DATABASE_URL to the exact authorized development/staging DATABASE_URL.");
  const documents = await prisma.informationDocument.findMany({ where: { sourceChecksum: { not: null } }, include: { sections: { include: { translations: true } } } });
  let structured = 0;
  for (const document of documents) {
    if (document.sections.length !== 1 || document.sections[0].key !== "imported-content") continue;
    const original = document.sections[0];
    const english = original.translations.find((item) => item.locale === "en");
    if (!english) continue;
    const blocks = parseInformationBlocks(english.content);
    const groups: { heading: string | null; blocks: InformationBlock[] }[] = [];
    for (const block of blocks) {
      if (block.type === "heading") groups.push({ heading: block.content.map((item) => item.text).join(""), blocks: [block] });
      else {
        if (!groups.length) groups.push({ heading: null, blocks: [] });
        groups[groups.length - 1].blocks.push(block);
      }
    }
    if (groups.length < 2) continue;
    await prisma.$transaction(async (tx) => {
      for (const [index, group] of groups.entries()) {
        const section = await tx.informationSection.upsert({ where: { documentId_key: { documentId: document.id, key: `source-section-${index + 1}` } }, create: { documentId: document.id, key: `source-section-${index + 1}`, displayOrder: index, kind: original.kind }, update: { displayOrder: index } });
        await tx.informationSectionTranslation.upsert({ where: { sectionId_locale: { sectionId: section.id, locale: "en" } }, create: { sectionId: section.id, locale: "en", heading: group.heading, content: group.blocks }, update: { heading: group.heading, content: group.blocks } });
      }
      await tx.informationSection.delete({ where: { id: original.id } });
    });
    structured++;
  }
  console.log(`Structured ${structured} imported documents; source text, IDs and checksums unchanged.`);
}
main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
