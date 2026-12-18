/** Apply Phase 17.2 links to the existing CMS footer while keeping its design settings. */
import "dotenv/config";
import { prisma } from "../lib/db/prisma";
import { CmsContentStatus, CmsContentTypeEnum } from "../generated/prisma/enums";
import { DEFAULT_FOOTER_CONFIG, FooterConfigPayloadSchema } from "../lib/cms/footer-config";
import { invalidateFooterCache } from "../lib/cms/cache";

const groups = [
  ["Support", [["Help Center", "/help"], ["Get Help with a Safety Issue", "/safety"], ["Disability Support", "/accessibility-support"], ["Cancellation Options", "/cancellation-policy"], ["Payments & Fees", "/payments-and-fees"], ["Report Neighborhood Concern", "/neighborhood-support"], ["Contact Support", "/contact-support"]]],
  ["Hosting", [["Homyz Your Home", "/become-a-host"], ["Homyz Your Experience", "/host-experiences"], ["Homyz Your Service", "/host-services"], ["Homyz for Hosts", "/hosting"], ["Hosting Resources", "/hosting-resources"], ["Hosting Responsibly", "/hosting-responsibly"], ["Find a Co-host", "/find-a-co-host"]]],
  ["Homyz", [["Newsroom", "/newsroom"], ["Careers", "/careers"], ["About Us", "/about"], ["How Homyz Works", "/how-it-works"], ["StayElite Rewards", "/stayelite"], ["Invite & Earn", "/referrals"], ["Gift Cards", "/giftcards"], ["Contact Us", "/contact"]]],
] as const;

async function main() {
  if (!process.argv.includes("--commit") || !process.env.INFORMATION_STAGING_DATABASE_URL || process.env.DATABASE_URL !== process.env.INFORMATION_STAGING_DATABASE_URL) throw new Error("Refusing write: pass --commit and set INFORMATION_STAGING_DATABASE_URL to the exact authorized development/staging DATABASE_URL.");
  const content = await prisma.cmsContent.findFirst({ where: { type: CmsContentTypeEnum.FOOTER_CONFIG, locale: "en", slug: "footer-main" }, include: { publication: { include: { version: true } } } });
  if (!content) throw new Error("Published footer content is missing");
  const parsed = FooterConfigPayloadSchema.safeParse(content.publication?.version.payload ?? DEFAULT_FOOTER_CONFIG);
  if (!parsed.success) throw new Error("Current footer payload is invalid");
  const payload = parsed.data;
  payload.columns = groups.map(([title, links], index) => ({
    id: `col-${title.toLowerCase()}`, title, internalName: title.toLowerCase(), displayOrder: index + 1,
    enabled: true, placement: "ALL" as const, authVisibility: "ALL" as const,
    links: links.map(([label, href], linkIndex) => ({ id: `phase17-${index}-${linkIndex}`, label, href, linkType: "INTERNAL" as const, openInNewTab: false, enabled: true, displayOrder: linkIndex + 1, authVisibility: "ALL" as const })),
  }));
  payload.bottomLinks = [["Privacy", "/privacy"], ["Terms", "/terms"], ["Cookies", "/cookies"]].map(([label, href], index) => ({ id: `phase17-legal-${index}`, label, href, linkType: "INTERNAL" as const, openInNewTab: false, enabled: true, displayOrder: index + 1, authVisibility: "ALL" as const }));
  if (JSON.stringify(payload) === JSON.stringify(content.publication?.version.payload)) { console.log("Footer already current"); return; }
  const latest = await prisma.cmsContentVersion.findFirst({ where: { contentId: content.id }, orderBy: { versionNumber: "desc" } });
  const version = await prisma.cmsContentVersion.create({ data: { contentId: content.id, versionNumber: (latest?.versionNumber ?? 0) + 1, title: "Footer links for information pages", slug: "footer", locale: "en", payload, changeSummary: "Dedicated Phase 17.2 information destinations" } });
  await prisma.cmsPublication.upsert({ where: { contentId: content.id }, create: { contentId: content.id, versionId: version.id }, update: { versionId: version.id, publishedAt: new Date() } });
  await prisma.cmsContent.update({ where: { id: content.id }, data: { status: CmsContentStatus.PUBLISHED, publishedVersionId: version.id, draftVersionId: version.id } });
  await invalidateFooterCache();
  console.log(`Published footer version ${version.versionNumber}`);
}
main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
