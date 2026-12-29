/**
 * Read-only inventory-wide duplicate-heading audit for Information documents,
 * sections, Puck layouts, and Puck revisions.
 *
 * Strictly READ ONLY — sets Postgres transaction read-only mode on every run.
 * Usage: npx tsx --env-file=.env scripts/audit-duplicate-headings.ts
 */
import { writeFileSync } from "node:fs";
import { PrismaClient } from "../generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import type { InformationBlock } from "../lib/information/content";

function normalizeHeading(value: string | null | undefined): string {
  return (value ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[:.\s]+$/g, "")
    .trim();
}

function inlineText(inlines: unknown): string {
  if (!Array.isArray(inlines)) return "";
  return inlines
    .map((item) => (item && typeof item === "object" && "text" in item ? String((item as { text?: unknown }).text ?? "") : ""))
    .join("");
}

function collectPuckHeadings(node: unknown, out: Array<{ source: string; text: string; norm: string; level?: string }> = []): Array<{ source: string; text: string; norm: string; level?: string }> {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const item of node) collectPuckHeadings(item, out);
    return out;
  }
  const rec = node as Record<string, unknown>;
  if (rec.type === "Heading" && rec.props && typeof rec.props === "object") {
    const props = rec.props as Record<string, unknown>;
    const text = String(props.text ?? "").trim();
    if (text) out.push({ source: "Heading", text, norm: normalizeHeading(text), level: String(props.level ?? "h2") });
  }
  if (rec.type === "Page Header" && rec.props && typeof rec.props === "object") {
    const props = rec.props as Record<string, unknown>;
    const text = String(props.title ?? "").trim();
    if (text) out.push({ source: "Page Header", text, norm: normalizeHeading(text), level: "h1" });
  }
  if (rec.type === "Rich Text" && rec.props && typeof rec.props === "object") {
    const props = rec.props as Record<string, unknown>;
    const html = typeof props.content === "string" ? props.content : "";
    for (const match of html.matchAll(/<(h[1-4])\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
      const text = match[2].replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
      if (text) out.push({ source: "Rich Text", text, norm: normalizeHeading(text), level: match[1].toLowerCase() });
    }
  }
  if (rec.type === "PolicyContent" && rec.props && typeof rec.props === "object") {
    const props = rec.props as Record<string, unknown>;
    const pt = String(props.policyTitle ?? "").trim();
    if (pt) out.push({ source: "PolicyContent.policyTitle", text: pt, norm: normalizeHeading(pt), level: "h2" });
    if (Array.isArray(props.sections)) {
      for (const s of props.sections) {
        if (s && typeof s === "object" && "heading" in s) {
          const text = String((s as { heading?: unknown }).heading ?? "").trim();
          if (text) out.push({ source: "PolicyContent.sections", text, norm: normalizeHeading(text), level: "h3" });
        }
      }
    }
    if (Array.isArray(props.contentSlot)) collectPuckHeadings(props.contentSlot, out);
  }
  for (const [k, v] of Object.entries(rec)) {
    if (k === "content" && rec.type === "Rich Text") continue;
    if (k === "contentSlot" && rec.type === "PolicyContent") continue;
    if (k === "sections" && rec.type === "PolicyContent") continue;
    if (k === "props" || k === "content" || k === "left" || k === "right" || k === "col1" || k === "col2" || k === "col3" || k === "children") {
      collectPuckHeadings(v, out);
    }
  }
  return out;
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required.");
  const pool = new Pool({ connectionString, max: 2 });
  await pool.query("SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY");
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  try {
    const docs = await prisma.informationDocument.findMany({
      orderBy: [{ kind: "asc" }, { slug: "asc" }],
      include: {
        translations: true,
        sections: {
          orderBy: { displayOrder: "asc" },
          include: { translations: true },
        },
        pageLayout: {
          include: {
            revisions: { orderBy: { revisionNumber: "desc" }, take: 5 },
          },
        },
      },
    });

    const summary = {
      generatedAt: new Date().toISOString(),
      totalDocuments: docs.length,
      byKind: {} as Record<string, number>,
      documentsWithSourceSectionDup: 0,
      documentsWithLeadingContentHeadingDup: 0,
      documentsWithInnerConsecutiveHeadingDup: 0,
      documentsWithDuplicateTitleInFirstSection: 0,
      documentsWithDuplicateSectionHeadingAcrossSections: 0,
      documentsWithPuckLayout: 0,
      documentsWithPuckLayoutDup: 0,
      totalLeadingContentHeadingDupSections: 0,
      totalInnerConsecutiveHeadingDupPairs: 0,
      affectedDocuments: [] as Array<{
        id: string;
        slug: string;
        kind: string;
        status: string;
        sourceDocumentNumber: string | null;
        title: string;
        hasPuckLayout: boolean;
        leadingHeadingDups: Array<{ sectionKey: string; locale: string; heading: string; contentHeading: string }>;
        innerConsecutiveDups: Array<{ sectionKey: string; locale: string; heading: string }>;
        titleInFirstSection: Array<{ sectionKey: string; locale: string; title: string; heading: string }>;
        duplicateSectionHeadings: Array<{ locale: string; heading: string; keys: string[] }>;
        puckConsecutiveDups: Array<{ a: string; b: string; sources: string }>;
      }>,
    };

    for (const doc of docs) {
      summary.byKind[doc.kind] = (summary.byKind[doc.kind] ?? 0) + 1;
      if (doc.pageLayout) summary.documentsWithPuckLayout += 1;
      const enTitle = doc.translations.find((t) => t.locale === "en")?.title ?? doc.translations[0]?.title ?? doc.slug;

      const leadingHeadingDups: Array<{ sectionKey: string; locale: string; heading: string; contentHeading: string }> = [];
      const innerConsecutiveDups: Array<{ sectionKey: string; locale: string; heading: string }> = [];
      const titleInFirstSection: Array<{ sectionKey: string; locale: string; title: string; heading: string }> = [];
      const duplicateSectionHeadings: Array<{ locale: string; heading: string; keys: string[] }> = [];
      const seenHeadingsByLocale = new Map<string, Map<string, string[]>>();

      for (const sec of doc.sections) {
        for (const st of sec.translations) {
          const normSecHeading = normalizeHeading(st.heading);
          const blocks = Array.isArray(st.content) ? (st.content as InformationBlock[]) : [];

          if (normSecHeading) {
            const locMap = seenHeadingsByLocale.get(st.locale) ?? new Map<string, string[]>();
            locMap.set(normSecHeading, [...(locMap.get(normSecHeading) ?? []), sec.key]);
            seenHeadingsByLocale.set(st.locale, locMap);
          }

          // Check 1: section.heading duplicates leading heading block inside section.content
          if (normSecHeading && blocks.length > 0 && blocks[0]?.type === "heading") {
            const contentHeading = inlineText(blocks[0].content);
            if (normalizeHeading(contentHeading) === normSecHeading) {
              leadingHeadingDups.push({
                sectionKey: sec.key,
                locale: st.locale,
                heading: st.heading ?? "",
                contentHeading,
              });
            }
          }

          // Check 2: consecutive duplicate heading blocks inside section.content
          for (let i = 1; i < blocks.length; i += 1) {
            if (blocks[i]?.type === "heading" && blocks[i - 1]?.type === "heading") {
              const prevText = inlineText((blocks[i - 1] as Extract<InformationBlock, { type: "heading" }>).content);
              const currText = inlineText((blocks[i] as Extract<InformationBlock, { type: "heading" }>).content);
              if (normalizeHeading(prevText) && normalizeHeading(prevText) === normalizeHeading(currText)) {
                innerConsecutiveDups.push({ sectionKey: sec.key, locale: st.locale, heading: currText });
              }
            }
          }

          // Check 3: document title duplicated as first section heading or opening paragraph
          if (sec.displayOrder === 0) {
            const docTransTitle = doc.translations.find((t) => t.locale === st.locale)?.title ?? enTitle;
            if (normSecHeading && normalizeHeading(docTransTitle) === normSecHeading) {
              titleInFirstSection.push({ sectionKey: sec.key, locale: st.locale, title: docTransTitle, heading: st.heading ?? "" });
            }
          }
        }
      }

      for (const [locale, map] of seenHeadingsByLocale.entries()) {
        for (const [norm, keys] of map.entries()) {
          if (keys.length > 1) {
            duplicateSectionHeadings.push({ locale, heading: norm, keys });
          }
        }
      }

      const puckConsecutiveDups: Array<{ a: string; b: string; sources: string }> = [];
      if (doc.pageLayout?.workingData) {
        const puckHeadings = collectPuckHeadings(doc.pageLayout.workingData);
        for (let i = 1; i < puckHeadings.length; i += 1) {
          if (puckHeadings[i].norm && puckHeadings[i].norm === puckHeadings[i - 1].norm) {
            puckConsecutiveDups.push({
              a: puckHeadings[i - 1].text,
              b: puckHeadings[i].text,
              sources: `${puckHeadings[i - 1].source} -> ${puckHeadings[i].source}`,
            });
          }
        }
      }

      if (leadingHeadingDups.length) {
        summary.documentsWithLeadingContentHeadingDup += 1;
        summary.totalLeadingContentHeadingDupSections += leadingHeadingDups.length;
      }
      if (innerConsecutiveDups.length) {
        summary.documentsWithInnerConsecutiveHeadingDup += 1;
        summary.totalInnerConsecutiveHeadingDupPairs += innerConsecutiveDups.length;
      }
      if (titleInFirstSection.length) summary.documentsWithDuplicateTitleInFirstSection += 1;
      if (duplicateSectionHeadings.length) summary.documentsWithDuplicateSectionHeadingAcrossSections += 1;
      if (puckConsecutiveDups.length) summary.documentsWithPuckLayoutDup += 1;

      if (
        leadingHeadingDups.length ||
        innerConsecutiveDups.length ||
        titleInFirstSection.length ||
        duplicateSectionHeadings.length ||
        puckConsecutiveDups.length
      ) {
        summary.affectedDocuments.push({
          id: doc.id,
          slug: doc.slug,
          kind: doc.kind,
          status: doc.status,
          sourceDocumentNumber: doc.sourceDocumentNumber,
          title: enTitle,
          hasPuckLayout: Boolean(doc.pageLayout),
          leadingHeadingDups,
          innerConsecutiveDups,
          titleInFirstSection,
          duplicateSectionHeadings,
          puckConsecutiveDups,
        });
      }
    }

    const outPath = "artifacts/duplicate-headings-audit.json";
    writeFileSync(outPath, JSON.stringify(summary, null, 2));
    console.log(JSON.stringify({
      ...summary,
      affectedDocuments: summary.affectedDocuments.map((d) => ({
        slug: d.slug,
        kind: d.kind,
        src: d.sourceDocumentNumber,
        hasPuck: d.hasPuckLayout,
        leadDup: d.leadingHeadingDups.length,
        innerDup: d.innerConsecutiveDups.length,
        titleDup: d.titleInFirstSection.length,
        crossSecDup: d.duplicateSectionHeadings.length,
        puckDup: d.puckConsecutiveDups.length,
      })),
    }, null, 2));
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

