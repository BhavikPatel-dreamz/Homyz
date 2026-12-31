/**
 * Idempotently add the "Policies" link (/policies) to the published CMS footer's
 * bottomLinks row without overwriting any existing columns, links, or styles.
 *
 * Dry-run by default:
 *   pnpm exec tsx -r dotenv/config scripts/add-policies-footer-link.ts
 * Apply to DB:
 *   pnpm exec tsx -r dotenv/config scripts/add-policies-footer-link.ts --commit
 */
import "dotenv/config";
import { prisma } from "../lib/db/prisma";
import { CmsContentStatus, CmsContentTypeEnum } from "../generated/prisma/enums";
import { DEFAULT_FOOTER_CONFIG, FooterConfigPayloadSchema } from "../lib/cms/footer-config";
import { invalidateFooterCache } from "../lib/cms/cache";

const POLICY_LINK_ID = "bot-policies";
const POLICY_HREF = "/policies";

async function main() {
  const commit = process.argv.includes("--commit");

  const content = await prisma.cmsContent.findFirst({
    where: {
      type: CmsContentTypeEnum.FOOTER_CONFIG,
      locale: "en",
      slug: "footer-main",
    },
    include: {
      publication: { include: { version: true } },
    },
  });

  if (!content) {
    throw new Error("Published footer content (footer-main, en) not found.");
  }

  const parsed = FooterConfigPayloadSchema.safeParse(
    content.publication?.version.payload ?? DEFAULT_FOOTER_CONFIG,
  );
  if (!parsed.success) {
    throw new Error(`Current footer payload failed validation: ${parsed.error.message}`);
  }

  const payload = parsed.data;
  const bottomLinks = payload.bottomLinks ?? [];
  const alreadyPresent = bottomLinks.some(
    (link) => link.href === POLICY_HREF || link.id === POLICY_LINK_ID,
  );

  if (alreadyPresent) {
    console.log(
      `No change needed: "${POLICY_HREF}" already exists in footer-main bottomLinks (version ${content.publication?.version.versionNumber ?? "?"}).`,
    );
    return;
  }

  const maxOrder = bottomLinks.reduce(
    (max, link) => Math.max(max, link.displayOrder ?? 0),
    0,
  );

  payload.bottomLinks = [
    ...bottomLinks,
    {
      id: POLICY_LINK_ID,
      label: "Policies",
      href: POLICY_HREF,
      linkType: "INTERNAL",
      openInNewTab: false,
      enabled: true,
      displayOrder: maxOrder + 1,
      authVisibility: "ALL",
    },
  ];

  console.log("Planned bottomLinks:", payload.bottomLinks.map((l) => `${l.displayOrder}. ${l.label} -> ${l.href}`));

  if (!commit) {
    console.log("Dry run only. Re-run with --commit to publish a new footer version.");
    return;
  }

  const latest = await prisma.cmsContentVersion.findFirst({
    where: { contentId: content.id },
    orderBy: { versionNumber: "desc" },
  });
  const nextVersionNumber = (latest?.versionNumber ?? 0) + 1;

  const version = await prisma.$transaction(async (tx) => {
    const created = await tx.cmsContentVersion.create({
      data: {
        contentId: content.id,
        versionNumber: nextVersionNumber,
        title: "Footer links with Policy Center",
        slug: content.slug ?? "footer-main",
        locale: content.locale,
        payload,
        changeSummary: "Add dynamic Policies link (/policies) to footer bottom bar",
      },
    });

    await tx.cmsPublication.upsert({
      where: { contentId: content.id },
      create: { contentId: content.id, versionId: created.id },
      update: { versionId: created.id, publishedAt: new Date() },
    });

    await tx.cmsContent.update({
      where: { id: content.id },
      data: {
        status: CmsContentStatus.PUBLISHED,
        publishedVersionId: created.id,
        draftVersionId: created.id,
      },
    });

    return created;
  });

  await invalidateFooterCache();
  console.log(`Published footer-main version ${version.versionNumber} with Policies -> /policies.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

