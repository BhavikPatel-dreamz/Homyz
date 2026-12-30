import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { basename } from "node:path";
import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";
import { CmsContentTypeEnum } from "../generated/prisma/enums";
import { prisma } from "../lib/db/prisma";

const execFile = promisify(execFileCallback);

const outputPath = resolve(process.argv[2] ?? "artifacts/homyz-puck-migration-source-audit.json");

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function digest(value: unknown): string {
  return createHash("sha256").update(stableJson(value)).digest("hex");
}

async function inspectDocx(path: string) {
  const bytes = await import("node:fs/promises").then(({ readFile }) => readFile(path));
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const readEntry = async (entry: string) => (await execFile("unzip", ["-p", path, entry], { maxBuffer: 16 * 1024 * 1024 })).stdout;
  const [documentXml, coreXml, appXml, relsXml] = await Promise.all([
    readEntry("word/document.xml"),
    readEntry("docProps/core.xml").catch(() => ""),
    readEntry("docProps/app.xml").catch(() => ""),
    readEntry("word/_rels/document.xml.rels").catch(() => ""),
  ]);
  const decode = (value: string) => value.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  const paragraphs = [...documentXml.matchAll(/<w:p\b[\s\S]*?<\/w:p>/g)].map((match) => decode([...match[0].matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)].map((item) => item[1]).join(""))).filter(Boolean);
  const prop = (name: string) => decode(coreXml.match(new RegExp(`<[^:>]*:?${name}[^>]*>([\\s\\S]*?)<\\/[^>]*:?${name}\\s*>`))?.[1] ?? "").trim();
  const links = [...relsXml.matchAll(/<Relationship\b[^>]*\bTarget="([^"]+)"[^>]*>/g)].map((match) => decode(match[1])).filter((target) => /^https?:\/\//i.test(target));
  const media = (await execFile("unzip", ["-Z1", path], { maxBuffer: 1024 * 1024 })).stdout.split("\n").filter((entry) => entry.startsWith("word/media/") && entry.trim());
  const text = paragraphs.join("\n");
  return {
    filename: basename(path),
    byteLength: bytes.length,
    sha256,
    coreProperties: { title: prop("title"), subject: prop("subject"), creator: prop("creator"), created: prop("created"), modified: prop("modified"), lastModifiedBy: prop("lastModifiedBy") },
    applicationPropertiesXml: appXml,
    paragraphCount: paragraphs.length,
    tableCount: [...documentXml.matchAll(/<w:tbl\b/g)].length,
    mediaEntries: media,
    externalLinks: links,
    extractedText: { sha256: createHash("sha256").update(text).digest("hex"), characterCount: text.length, paragraphs },
  };
}

function textMetrics(value: unknown): { characters: number; lines: number; sha256: string } {
  const values: string[] = [];
  const walk = (part: unknown) => {
    if (typeof part === "string") values.push(part);
    else if (Array.isArray(part)) part.forEach(walk);
    else if (part && typeof part === "object") Object.values(part as Record<string, unknown>).forEach(walk);
  };
  walk(value);
  const text = values.join("\n");
  return { characters: text.length, lines: values.length, sha256: createHash("sha256").update(text).digest("hex") };
}

function toInformationBlocks(payload: Record<string, unknown>) {
  const sections = Array.isArray(payload.sections) ? payload.sections : [];
  return sections.flatMap((rawSection, index) => {
    const section = rawSection && typeof rawSection === "object" ? rawSection as Record<string, unknown> : {};
    const title = typeof section.title === "string" ? section.title : "";
    const blocks: Array<Record<string, unknown>> = [];
    const body = typeof section.body === "string" ? section.body : "";
    if (body) blocks.push({ type: "paragraph", content: [{ text: body }] });
    if (Array.isArray(section.items) && section.items.length) {
      blocks.push({
        type: "list",
        ordered: false,
        items: section.items.map((rawItem) => {
          const item = rawItem && typeof rawItem === "object" ? rawItem as Record<string, unknown> : {};
          return { content: [{ text: [item.label, item.text].filter((v) => typeof v === "string" && v).join(" — ") }] };
        }),
      });
    }
    if (typeof section.imageUrl === "string" && section.imageUrl) {
      blocks.push({ type: "image", url: section.imageUrl, alt: String(section.imageAlt || ""), caption: "" });
    }
    return [{
      key: String(section.id || `cms-section-${index + 1}`),
      kind: "RICH_TEXT",
      displayOrder: index,
      heading: title || null,
      content: blocks,
      sourceLayout: section.layout ?? "STANDARD",
      sourceCalloutVariant: section.calloutVariant ?? null,
    }];
  });
}

async function main() {
  const [cmsPages, informationDocs] = await Promise.all([
    prisma.cmsContent.findMany({
      where: { type: CmsContentTypeEnum.STATIC_PAGE },
      orderBy: [{ slug: "asc" }, { locale: "asc" }],
      include: {
        publication: { include: { version: { include: { mediaReferences: { include: { mediaAsset: true } } } } } },
        versions: { orderBy: { versionNumber: "desc" }, take: 1, include: { mediaReferences: { include: { mediaAsset: true } } } },
      },
    }),
    prisma.informationDocument.findMany({
      orderBy: { slug: "asc" },
      include: {
        translations: { orderBy: { locale: "asc" } },
        sections: { orderBy: { displayOrder: "asc" }, include: { translations: { orderBy: { locale: "asc" } } } },
        faqs: { orderBy: { displayOrder: "asc" }, include: { translations: { orderBy: { locale: "asc" } } } },
        categories: { include: { category: { select: { slug: true, translations: { select: { locale: true, title: true } } } } } },
        attachments: { orderBy: { displayOrder: "asc" } },
        pageSettings: true,
        pageLayout: { select: { id: true, version: true, latestRevisionNumber: true, publishedRevisionId: true, workingData: true } },
        outgoingRelations: { include: { targetDocument: { select: { slug: true, translations: { select: { locale: true, title: true } } } } } },
        incomingRelations: { include: { sourceDocument: { select: { slug: true, translations: { select: { locale: true, title: true } } } } } },
      },
    }),
  ]);

  const infoBySlug = new Map(informationDocs.map((doc) => [doc.slug.toLowerCase(), doc]));
  const cmsBySlug = new Map<string, typeof cmsPages>();
  for (const row of cmsPages) {
    const slug = row.slug?.toLowerCase();
    if (!slug) continue;
    cmsBySlug.set(slug, [...(cmsBySlug.get(slug) ?? []), row]);
  }

  const sourceRows = (rows: typeof cmsPages) => rows.map((row) => {
    const version = row.publication?.version ?? row.versions[0] ?? null;
    const payload = (version?.payload ?? {}) as Record<string, unknown>;
    return {
      cmsContentId: row.id,
      slug: row.slug,
      locale: row.locale,
      title: row.title,
      status: row.status,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      metadata: row.metadata,
      publication: row.publication ? { publishedAt: row.publication.publishedAt, versionId: row.publication.versionId } : null,
      version: version ? { id: version.id, versionNumber: version.versionNumber, locale: version.locale, title: version.title, slug: version.slug, createdAt: version.createdAt } : null,
      payload,
      seo: { metaTitle: payload.metaTitle ?? null, metaDescription: payload.metaDescription ?? null },
      contentMetrics: textMetrics(payload.sections ?? []),
      mediaReferences: version && "mediaReferences" in version ? version.mediaReferences.map((reference) => ({
        fieldPath: reference.fieldPath,
        assetId: reference.mediaAssetId,
        asset: reference.mediaAsset,
      })) : [],
    };
  });

  const overlaps = [...cmsBySlug.entries()].flatMap(([slug, rows]) => {
    const info = infoBySlug.get(slug);
    if (!info) return [];
    const cms = sourceRows(rows);
    const infoSnapshot = {
      id: info.id,
      slug: info.slug,
      kind: info.kind,
      audience: info.audience,
      status: info.status,
      approvalStatus: info.approvalStatus,
      publishedAt: info.publishedAt,
      createdAt: info.createdAt,
      updatedAt: info.updatedAt,
      lastUpdatedAt: info.lastUpdatedAt,
      metadata: info.metadata,
      translations: info.translations,
      sections: info.sections,
      faqs: info.faqs,
      categories: info.categories,
      relations: { outgoing: info.outgoingRelations, incoming: info.incomingRelations },
      attachments: info.attachments,
      pageSettings: info.pageSettings,
      existingPuckLayout: info.pageLayout,
      contentMetrics: textMetrics({ sections: info.sections, faqs: info.faqs }),
    };
    return [{
      slug,
      publicPath: slug === "about" ? "/about" : slug === "hosting-resources" ? "/hosting-resources" : `/${slug}`,
      servedSource: "InformationDocument (explicit route checks Information first)",
      proposedCanonical: "InformationDocument",
      preserveAlternative: "Keep the legacy CMS row and published-version snapshot unchanged; expose it as a recoverable unpublished CMS snapshot after migration.",
      cms: cms.map((record) => ({ ...record, contentSha256: digest(record) })),
      informationDocument: { ...infoSnapshot, contentSha256: digest(infoSnapshot) },
      compare: {
        cmsLocales: [...new Set(cms.map((record) => record.locale))].sort(),
        informationLocales: info.translations.map((translation) => translation.locale),
        cmsStatuses: [...new Set(cms.map((record) => record.status))].sort(),
        informationStatus: info.status,
        informationApprovalStatus: info.approvalStatus,
        updatedAt: { cms: cms.map((record) => record.updatedAt), information: info.updatedAt },
        fullCmsSnapshotSha256: digest(cms),
        fullInformationSnapshotSha256: digest(infoSnapshot),
      },
    }];
  });

  const cmsOnly = [...cmsBySlug.entries()].flatMap(([slug, rows]) => {
    if (infoBySlug.has(slug)) return [];
    const records = sourceRows(rows);
    const mappedSections = records.map((record) => ({
      locale: record.locale,
      title: record.title,
      sections: toInformationBlocks(record.payload),
      seo: record.seo,
    }));
    const allPublished = rows.every((row) => row.status === "PUBLISHED" && row.publication !== null);
    return [{
      sourceSlug: slug,
      target: {
        kind: "LANDING",
        audience: "PUBLIC",
        status: allPublished ? "PUBLISHED" : "DRAFT",
        approvalStatus: "APPROVED",
        slug,
        translations: mappedSections.map((mapped, index) => ({
          locale: mapped.locale,
          title: records[index]?.version?.title ?? records[index]?.title ?? slug,
          excerpt: String(records[index]?.payload.heroSubtitle ?? ""),
          heroTitle: String(records[index]?.payload.heroTitle ?? records[index]?.title ?? slug),
          heroDescription: String(records[index]?.payload.heroSubtitle ?? ""),
          metaTitle: String(records[index]?.seo.metaTitle ?? ""),
          metaDescription: String(records[index]?.seo.metaDescription ?? ""),
          sourcePayload: records[index]?.payload,
          sections: mapped.sections,
        })),
        pageSettings: {
          slug,
          pageType: "CUSTOM",
          defaultLocale: rows.find((row) => row.locale === "en")?.locale ?? rows[0]?.locale ?? "en",
          availableLocales: [...new Set(rows.map((row) => row.locale))].sort(),
          localizedSlugs: Object.fromEntries(rows.map((row) => [row.locale, slug])),
          seoByLocale: Object.fromEntries(mappedSections.map((record) => [record.locale, record.seo])),
        },
        metadata: { migrationSource: "CMS_STATIC_PAGE", sourceCmsContentIds: rows.map((row) => row.id), preserveLegacySnapshots: true },
      },
      cmsSources: records,
      fullSourceSha256: digest(records),
      sourcePublicationStatus: Object.fromEntries(rows.map((row) => [row.locale, row.status])),
      sourceLocaleCount: new Set(rows.map((row) => row.locale)).size,
    }];
  });

  const docxOriginalPath = resolve("private/client-documents/66_Homyz_Master_Sitemap_and_Policy_Index.docx");
  const docxExtraPath = resolve("private/client-documents/66_Homyz_Master_Sitemap_and_Policy_Index(1).docx");
  const [docxOriginal, docxExtra] = await Promise.all([inspectDocx(docxOriginalPath), inspectDocx(docxExtraPath)]);
  const originalText = docxOriginal.extractedText.paragraphs.join("\n");
  const extraText = docxExtra.extractedText.paragraphs.join("\n");
  let commonPrefixChars = 0;
  while (commonPrefixChars < Math.min(originalText.length, extraText.length) && originalText[commonPrefixChars] === extraText[commonPrefixChars]) commonPrefixChars += 1;
  let commonSuffixChars = 0;
  while (commonSuffixChars < Math.min(originalText.length, extraText.length) - commonPrefixChars && originalText.at(-1 - commonSuffixChars) === extraText.at(-1 - commonSuffixChars)) commonSuffixChars += 1;
  const originalWords = new Set(originalText.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  const extraWords = new Set(extraText.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  const overlapWords = [...originalWords].filter((word) => extraWords.has(word)).length;
  const docx66 = {
    listedManifestSource: docxOriginal,
    unlistedExtraSource: docxExtra,
    comparison: {
      binaryIdentical: docxOriginal.sha256 === docxExtra.sha256,
      textIdentical: originalText === extraText,
      commonPrefixChars,
      commonSuffixChars,
      uniqueWordJaccard: originalWords.size + extraWords.size - overlapWords === 0 ? 1 : overlapWords / (originalWords.size + extraWords.size - overlapWords),
      decision: "Do not import the unlisted extra automatically. It has a distinct checksum; compare the full extracted text and metadata with the document owner before selecting a canonical revision.",
    },
  };

  const report = {
    generatedAt: new Date().toISOString(),
    sourceCounts: { cmsStaticRows: cmsPages.length, cmsStaticSlugs: cmsBySlug.size, informationDocuments: informationDocs.length, overlaps: overlaps.length, cmsOnlySlugs: cmsOnly.length },
    docx66,
    overlapResolution: overlaps,
    cmsOnlyMapping: cmsOnly,
  };
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({ outputPath, sourceCounts: report.sourceCounts }, null, 2));
}

main().finally(() => prisma.$disconnect());
