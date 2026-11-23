#!/usr/bin/env tsx
import { prisma } from "@/lib/db/prisma";

async function main() {
  const hp = await prisma.cmsHomepage.findUnique({
    where: { key: "homepage-property-sections" },
    include: {
      CmsHomepageRevision: {
        orderBy: { revisionNumber: "desc" },
        take: 5,
      },
    },
  });

  console.log("Homepage:", hp?.id, hp?.key);
  console.log("Published revision:", hp?.publishedRevisionId);
  console.log("Draft revision:", hp?.draftRevisionId);
  console.log("Published at:", hp?.publishedAt);

  if (hp?.CmsHomepageRevision) {
    for (const rev of hp.CmsHomepageRevision) {
      const config = rev.configuration as any;
      const sections = config?.sections || [];
      console.log(`\nRevision ${rev.revisionNumber} (${rev.id}):`);
      console.log(`  Sections: ${sections.length}`);
      for (const s of sections) {
        console.log(`  - ${s.title} (${s.sectionKey}) [${s.templateId}] visible=${s.isVisible} order=${s.displayOrder}`);
      }
    }
  }
}

main()
  .catch((e) => console.error(e))
  .finally(() => prisma.$disconnect());