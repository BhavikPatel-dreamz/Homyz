/**
 * Strictly read-only global URL, route, relationship, breadcrumb, footer,
 * and canonical integrity audit across Homyz.
 *
 * Sets Postgres transaction READ ONLY before any query. Never writes to DB.
 * Usage: npx tsx --env-file=.env scripts/audit-global-urls.ts
 */
import { existsSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Pool } from "pg";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { isSafeInformationHref } from "../lib/information/content";
import { isSafeHref } from "../components/page-builder/types/style-tokens";
import { DEFAULT_FOOTER_CONFIG } from "../lib/cms/footer-config";
import { informationCardPath } from "../lib/information/paths";
import { INFORMATION_LANDING_ROUTE_OWNERS } from "../lib/page-builder/route-ownership";

function collectAppRoutes(dir = "app", prefix = "", out = new Set<string>()): Set<string> {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (entry.startsWith("(") && entry.endsWith(")")) {
        collectAppRoutes(full, prefix, out);
      } else {
        collectAppRoutes(full, `${prefix}/${entry}`, out);
      }
    } else if (entry === "page.tsx") {
      out.add(prefix || "/");
    }
  }
  return out;
}

function matchRoute(rawHref: string, routes: Set<string>, docSlugs: Set<string>, catSlugs: Set<string>): { ok: boolean; reason?: string; target?: string } {
  const clean = rawHref.split("#")[0].split("?")[0].replace(/\/+$/, "") || "/";
  if (/^https?:\/\//i.test(rawHref) || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:")) {
    return { ok: true, target: "external" };
  }
  if (rawHref.startsWith("#")) return { ok: true, target: "anchor" };
  if (routes.has(clean)) return { ok: true, target: clean };

  // Dynamic route checks
  const segs = clean.split("/").filter(Boolean);
  if (clean === "/trips" || clean === "/host/referrals") {
    return { ok: true, target: `${clean} (308 redirect)` };
  }
  if (segs[0] === "profile" && segs[1] === "tab") {
    return { ok: true, target: "/profile/tab/[[...slug]]" };
  }
  if (segs[0] === "policies" && segs.length === 2) {
    return docSlugs.has(segs[1]) || catSlugs.has(segs[1])
      ? { ok: true, target: docSlugs.has(segs[1]) ? "/policies/[slug]" : "/policies/[category]" }
      : { ok: false, reason: `Unknown policy or category slug: ${segs[1]}` };
  }
  if ((segs[0] === "help" || segs[0] === "hosting-resources") && segs.length === 2) {
    if (segs[1] === "search") return { ok: true, target: `/${segs[0]}/search` };
    if (catSlugs.has(segs[1])) return { ok: true, target: `/${segs[0]}/[category]` };
    return { ok: false, reason: `Missing category prefix or unknown category: ${clean}` };
  }
  if ((segs[0] === "help" || segs[0] === "hosting-resources") && segs.length === 3) {
    return catSlugs.has(segs[1]) && docSlugs.has(segs[2])
      ? { ok: true, target: `/${segs[0]}/[category]/[article]` }
      : { ok: false, reason: `Invalid category/article pair: ${clean}` };
  }
  if (segs.length === 1 && docSlugs.has(segs[0])) {
    return { ok: true, target: "/[slug]" };
  }
  // Known literal owner alias check (e.g. /safety -> trust-and-safety, /cancellation-policy -> cancellation-and-refunds)
  if (segs.length === 1 && INFORMATION_LANDING_ROUTE_OWNERS[segs[0]]) {
    return { ok: true, target: `/${segs[0]} (owner)` };
  }
  return { ok: false, reason: `No matching app route or CMS slug for ${clean}` };
}

function collectHrefsFromJson(val: unknown, out: string[] = []): string[] {
  if (!val || typeof val !== "object") return out;
  if (Array.isArray(val)) {
    for (const item of val) collectHrefsFromJson(item, out);
    return out;
  }
  for (const [k, v] of Object.entries(val)) {
    if ((k === "href" || k === "primaryHref" || k === "secondaryHref" || k === "ctaHref") && typeof v === "string" && v.trim()) {
      out.push(v.trim());
    } else if (k === "content" && typeof v === "string") {
      for (const m of v.matchAll(/href="([^"]+)"/g)) out.push(m[1]);
    } else {
      collectHrefsFromJson(v, out);
    }
  }
  return out;
}

async function main() {
  const routes = collectAppRoutes();
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
  await pool.query("SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY");
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  try {
    const [docs, cats, relations, navItems, layouts, cmsFooter] = await Promise.all([
      prisma.informationDocument.findMany({
        include: {
          categories: { include: { category: { select: { slug: true } } } },
          sections: { include: { translations: true } },
          pageSettings: { select: { slug: true, canonicalUrl: true } },
        },
      }),
      prisma.informationCategory.findMany({ select: { id: true, slug: true, audience: true, parentId: true } }),
      prisma.informationDocumentRelation.findMany({
        include: {
          sourceDocument: { select: { slug: true, kind: true, audience: true, status: true } },
          targetDocument: {
            select: {
              slug: true,
              kind: true,
              audience: true,
              status: true,
              categories: { take: 1, include: { category: { select: { slug: true } } } },
            },
          },
        },
      }),
      prisma.informationNavigationItem.findMany({
        include: {
          document: { select: { slug: true, kind: true, audience: true, status: true } },
          category: { select: { slug: true, audience: true } },
        },
      }),
      prisma.informationPageLayout.findMany({ select: { documentId: true, workingData: true } }),
      prisma.cmsContent.findMany({ where: { type: "STATIC_PAGE" }, select: { slug: true, status: true } }),
    ]);

    const docSlugs = new Set([...docs.map((d) => d.slug), ...cmsFooter.map((c) => c.slug).filter((s): s is string => Boolean(s))]);
    const catSlugs = new Set(cats.map((c) => c.slug));

    const broken: Array<{ source: string; href: string; reason: string }> = [];
    let checked = 0;

    const check = (source: string, href: string | null | undefined) => {
      if (!href) return;
      checked += 1;
      if (!isSafeInformationHref(href) && !isSafeHref(href)) {
        broken.push({ source, href, reason: "Unsafe href" });
        return;
      }
      const match = matchRoute(href, routes, docSlugs, catSlugs);
      if (!match.ok) broken.push({ source, href, reason: match.reason ?? "Unresolved" });
    };

    // 1. Check all document outgoing relations using canonical helper
    for (const rel of relations) {
      const target = rel.targetDocument;
      const href = informationCardPath({
        slug: target.slug,
        kind: target.kind,
        audience: target.audience,
        categorySlug: target.categories[0]?.category.slug,
      });
      check(`relation:${rel.sourceDocument.slug}->${target.slug}`, href);
    }

    // 2. Check all document section inline links & route CTAs
    for (const d of docs) {
      for (const s of d.sections) {
        for (const st of s.translations) {
          for (const href of collectHrefsFromJson(st.content)) {
            check(`section:${d.slug}/${s.key}`, href);
          }
        }
      }
      const meta = d.metadata && typeof d.metadata === "object" && !Array.isArray(d.metadata)
        ? d.metadata as { actions?: Array<{ href?: string }>; supportPage?: { actions?: Array<{ href?: string }> }; phase14_2?: { route?: string } }
        : null;
      for (const a of [...(meta?.actions ?? []), ...(meta?.supportPage?.actions ?? [])]) check(`action:${d.slug}`, a.href);
      if (meta?.phase14_2?.route && !meta.phase14_2.route.includes("[")) check(`app-cta:${d.slug}`, meta.phase14_2.route);
    }

    // 3. Check all navigation items
    for (const n of navItems) {
      check(`nav:${n.placement}:${n.id}`, n.href);
    }

    // 4. Check all default footer links
    for (const col of DEFAULT_FOOTER_CONFIG.columns) {
      for (const lnk of col.links) check(`footer:${col.title}:${lnk.label}`, lnk.href);
    }
    for (const lnk of DEFAULT_FOOTER_CONFIG.bottomLinks) check(`footer-legal:${lnk.label}`, lnk.href);

    // 5. Check all saved Puck layout links
    for (const l of layouts) {
      for (const href of collectHrefsFromJson(l.workingData)) check(`puck:${l.documentId}`, href);
    }

    // 6. Check duplicate slugs / canonical URLs
    const slugMap = new Map<string, string[]>();
    for (const d of docs) {
      slugMap.set(d.slug, [...(slugMap.get(d.slug) ?? []), d.id]);
    }
    const duplicateSlugs = [...slugMap.entries()].filter(([, ids]) => ids.length > 1);

    const canonicalMap = new Map<string, string[]>();
    for (const d of docs) {
      if (d.pageSettings?.canonicalUrl) {
        canonicalMap.set(d.pageSettings.canonicalUrl, [...(canonicalMap.get(d.pageSettings.canonicalUrl) ?? []), d.slug]);
      }
    }
    const duplicateCanonicals = [...canonicalMap.entries()].filter(([, s]) => s.length > 1);

    const report = {
      generatedAt: new Date().toISOString(),
      totalAppRoutes: routes.size,
      totalDocuments: docs.length,
      totalCategories: cats.length,
      totalRelations: relations.length,
      totalNavItems: navItems.length,
      totalLinksChecked: checked,
      brokenLinksCount: broken.length,
      duplicateSlugs,
      duplicateCanonicals,
      brokenLinks: broken,
    };

    writeFileSync("artifacts/global-url-audit.json", JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
