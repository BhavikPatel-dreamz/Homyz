import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { prisma } from "../lib/db/prisma";
import { informationDocumentHref } from "../services/information-public.service";
import { INFORMATION_LANDING_ROUTE_OWNERS } from "../lib/page-builder/route-ownership";
const target = new URL(process.env.DATABASE_URL ?? "");
assert.ok(target.hostname === "127.0.0.1" && target.port === "5439" && target.pathname === "/homyz_puck_task11", "Disposable local test DB only");
async function main() {
  const [documents, cmsRows] = await Promise.all([
    prisma.informationDocument.findMany({
      include: {
        translations: { select: { locale: true, title: true, metaTitle: true, metaDescription: true } },
        categories: { include: { category: { select: { slug: true } } } },
        pageSettings: { select: { slug: true, seoTitle: true, metaDescription: true, canonicalUrl: true } },
        pageLayout: {
          select: {
            id: true,
            publishedRevisionId: true,
            revisions: { select: { id: true, action: true, revisionNumber: true }, orderBy: { revisionNumber: "asc" } },
          },
        },
      },
      orderBy: { slug: "asc" },
    }),
    prisma.cmsContent.findMany({ where: { type: "STATIC_PAGE" }, select: { id: true, slug: true, status: true, locale: true } }),
  ]);
  const bySlug = new Map(documents.map(d => [d.slug, d]));
  const mapping = documents.map(d => {
    const publicUrl = informationDocumentHref(d);
    const literalOwner = publicUrl && !publicUrl.slice(1).includes("/") ? INFORMATION_LANDING_ROUTE_OWNERS[publicUrl.slice(1)] : undefined;
    return { documentId: d.id, slug: d.slug, publicUrl, routeOwner: literalOwner ?? d.slug, shadowedBy: literalOwner && literalOwner !== d.slug ? literalOwner : null, kind: d.kind, status: d.status, approvalStatus: d.approvalStatus, locales: d.translations.map(t => t.locale), categorySlugs: d.categories.map(c => c.category.slug), seo: { translations: d.translations.map(t => ({ locale: t.locale, title: t.metaTitle, description: t.metaDescription })), pageSettings: d.pageSettings }, source: (d.metadata as { migrationSource?: string } | null)?.migrationSource === "CMS_STATIC_PAGE" ? "cms_static_projection" : "information", layout: d.pageLayout?.revisions.some(r => r.action === "MIGRATE_PHASE_2") ? "would_create" : "preserve_existing", publishedRevision: Boolean(d.pageLayout?.publishedRevisionId), layoutId: d.pageLayout?.id, importRevisionId: d.pageLayout?.revisions.find(r => r.action === "MIGRATE_PHASE_2")?.id };
  });
  const cms = cmsRows.map(row => { const existing = row.slug ? bySlug.get(row.slug) : undefined; return { ...row, outcome: (existing?.metadata as { migrationSource?: string } | null)?.migrationSource === "CMS_STATIC_PAGE" ? "would_project" : "overlap_skip_preserve_both", documentId: existing?.id }; });
  const preview = { source: "isolated local clone; production remains unchanged", counts: { cmsSourceRows: cmsRows.length, informationBeforeProjection: documents.length - mapping.filter(m => m.source === "cms_static_projection").length, cmsProjectionCreates: mapping.filter(m => m.source === "cms_static_projection").length, layoutCreates: mapping.filter(m => m.layout === "would_create").length, existingLayoutsPreserved: mapping.filter(m => m.layout === "preserve_existing").length, skippedOverlaps: cms.filter(m => m.outcome === "overlap_skip_preserve_both").length, shadowedDrafts: mapping.filter(m => m.shadowedBy && m.status === "DRAFT").length, duplicateSlugs: documents.length - new Set(documents.map(d => d.slug)).size, missingLayout: mapping.filter(m => !m.layoutId).length, missingRoute: mapping.filter(m => !m.publicUrl).length }, mapping, cms };
  assert.deepEqual(mapping.filter(m => m.shadowedBy && m.source === "cms_static_projection" && m.status === "PUBLISHED").map(m => m.slug), [], "No shadowed CMS projection may publish over a route owner");
  await writeFile("artifacts/task22-migration-preview.json", JSON.stringify(preview, null, 2));
  console.log(JSON.stringify(preview.counts));
}
main().finally(() => prisma.$disconnect());
