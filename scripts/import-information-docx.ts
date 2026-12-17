/**
 * Safe DOCX preparation/import command.
 *
 * Usage: tsx scripts/import-information-docx.ts --manifest path/to/manifest.json
 * Add --commit only after reviewing the dry-run report. Imports are always DRAFT.
 */
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve, basename, join } from "node:path";
import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";
import { informationImportManifestSchema, type InformationBlock } from "../lib/information/content";
import { InformationAudience, InformationDocumentKind, InformationPublicationStatus } from "../generated/prisma/enums";

const execFile = promisify(execFileCallback);
let prismaClient: typeof import("../lib/db/prisma").prisma | undefined;

async function database() {
  if (!prismaClient) ({ prisma: prismaClient } = await import("../lib/db/prisma"));
  return prismaClient;
}

type Args = { manifest: string; commit: boolean; report?: string; preserveDir: string };
type Extracted = { title: string; excerpt?: string; sourceDocumentVersion?: string; blocks: InformationBlock[]; media: string[] };
type Numbering = Map<string, boolean>;

function argsFrom(argv: string[]): Args {
  const value = (name: string) => {
    const index = argv.indexOf(name);
    return index >= 0 ? argv[index + 1] : undefined;
  };
  const manifest = value("--manifest");
  if (!manifest) throw new Error("--manifest is required");
  return { manifest, commit: argv.includes("--commit"), report: value("--report"), preserveDir: value("--preserve-dir") || "var/information-source" };
}

function decodeXml(value: string): string {
  return value.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}

function textFromXml(value: string): string {
  return decodeXml(value.replace(/<w:tab\b[^/]*\/>/g, "\t").replace(/<w:br\b[^/]*\/>/g, "\n").replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
}

function inlineFromXml(value: string, relationships: Map<string, string>) {
  const content: Array<{ text: string; href?: string }> = [];
  const addText = (fragment: string, href?: string) => {
    const text = textFromXml(fragment);
    if (text) content.push(href ? { text, href } : { text });
  };
  const hyperlinks = /<w:hyperlink\b[^>]*r:id="([^"]+)"[^>]*>([\s\S]*?)<\/w:hyperlink>/g;
  let cursor = 0;
  for (const match of value.matchAll(hyperlinks)) {
    addText(value.slice(cursor, match.index));
    addText(match[2], relationships.get(match[1]));
    cursor = (match.index ?? 0) + match[0].length;
  }
  addText(value.slice(cursor));
  return content;
}

function relationshipTargets(xml: string): Map<string, string> {
  return new Map([...xml.matchAll(/<Relationship\b[^>]*\bId="([^"]+)"[^>]*\bTarget="([^"]+)"[^>]*>/g)]
    .filter((match) => /^https?:\/\//i.test(match[2]))
    .map((match) => [match[1], decodeXml(match[2])]));
}

function numberingFromXml(xml: string): Numbering {
  const abstractFormats = new Map<string, Map<string, boolean>>();
  for (const abstract of xml.matchAll(/<w:abstractNum\b[^>]*w:abstractNumId="([^"]+)"[^>]*>([\s\S]*?)<\/w:abstractNum>/g)) {
    const levels = new Map<string, boolean>();
    for (const level of abstract[2].matchAll(/<w:lvl\b[^>]*w:ilvl="([^"]+)"[^>]*>([\s\S]*?)<\/w:lvl>/g)) {
      const format = level[2].match(/<w:numFmt\b[^>]*w:val="([^"]+)"/i)?.[1];
      levels.set(level[1], format !== "bullet");
    }
    abstractFormats.set(abstract[1], levels);
  }
  const result: Numbering = new Map();
  for (const numbered of xml.matchAll(/<w:num\b[^>]*w:numId="([^"]+)"[^>]*>([\s\S]*?)<\/w:num>/g)) {
    const abstractId = numbered[2].match(/<w:abstractNumId\b[^>]*w:val="([^"]+)"/i)?.[1];
    const formats = abstractId ? abstractFormats.get(abstractId) : undefined;
    for (const [level, ordered] of formats ?? []) result.set(`${numbered[1]}:${level}`, ordered);
  }
  return result;
}

function headingSlug(text: string, index: number): string {
  const value = text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 120).replace(/-+$/, "");
  return value ? `${value}-${index + 1}` : `section-${index + 1}`;
}

async function unzipText(file: string, entry: string): Promise<string> {
  const { stdout } = await execFile("unzip", ["-p", file, entry], { maxBuffer: 12 * 1024 * 1024 });
  return stdout;
}

async function unzipEntries(file: string): Promise<string[]> {
  const { stdout } = await execFile("unzip", ["-Z1", file], { maxBuffer: 12 * 1024 * 1024 });
  return stdout.split("\n").map((value) => value.trim()).filter(Boolean);
}

async function extractDocx(file: string): Promise<Extracted> {
  const xml = await unzipText(file, "word/document.xml");
  const entries = await unzipEntries(file);
  const relationships = relationshipTargets(await unzipText(file, "word/_rels/document.xml.rels").catch(() => ""));
  const numbering = numberingFromXml(await unzipText(file, "word/numbering.xml").catch(() => ""));
  const blocks: InformationBlock[] = [];
  const activeLists: Array<Extract<InformationBlock, { type: "list" }>> = [];
  let title = basename(file, ".docx");
  let excerpt: string | undefined;
  const sourceDocumentVersion = textFromXml(xml).match(/(?:last\s+updated|document\s+version|version)\s*:\s*([A-Za-z]+\s+\d{4}|\d{4}-\d{2}-\d{2}|\d+(?:\.\d+)+)/i)?.[1];
  let headingCount = 0;
  let openingParagraphs = 0;
  const tokens = xml.match(/<w:tbl\b[\s\S]*?<\/w:tbl>|<w:p\b[\s\S]*?<\/w:p>/g) ?? [];
  for (const token of tokens) {
    if (token.startsWith("<w:tbl")) {
      const rows = [...token.matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g)].map((row) => [...row[0].matchAll(/<w:tc\b[\s\S]*?<\/w:tc>/g)].map((cell) => textFromXml(cell[0])));
      if (rows.length) blocks.push({ type: "table", headers: rows[0] ?? [], rows: rows.slice(1) });
      activeLists.length = 0;
      continue;
    }
    const text = textFromXml(token);
    if (!text) continue;
    const style = token.match(/<w:pStyle\s+[^>]*w:val="([^"]+)"/i)?.[1] ?? "";
    const level = /^Heading([1-3])$/i.exec(style)?.[1];
    const inferredHeading = /^(\d+(?:\.\d+)*[.)]?)\s+/.exec(text);
    if (level) {
      const numericLevel = Math.min(4, Number(level) + 1) as 2 | 3 | 4;
      if (!blocks.length) title = text;
      else blocks.push({ type: "heading", level: numericLevel, id: headingSlug(text, headingCount++), content: inlineFromXml(token, relationships) });
      activeLists.length = 0;
    } else if (inferredHeading) {
      const numericDepth = inferredHeading[1].replace(/[.)]+$/, "").split(".").length;
      const numericLevel = Math.min(4, 1 + numericDepth) as 2 | 3 | 4;
      blocks.push({ type: "heading", level: numericLevel, id: headingSlug(text, headingCount++), content: inlineFromXml(token, relationships) });
      activeLists.length = 0;
    } else if (/<w:numPr\b/.test(token)) {
      const numberId = token.match(/<w:numId\s+[^>]*w:val="([^"]+)"/i)?.[1] ?? "0";
      const level = Number(token.match(/<w:ilvl\s+[^>]*w:val="([^"]+)"/i)?.[1] ?? "0");
      const listLevel = Math.max(0, Math.min(level, activeLists.length));
      const ordered = numbering.get(`${numberId}:${listLevel}`) ?? listLevel === 0;
      let list = activeLists[listLevel];
      if (!list || list.ordered !== ordered) {
        list = { type: "list", ordered, items: [] };
        if (listLevel === 0) blocks.push(list);
        else {
          const parent = activeLists[listLevel - 1]?.items.at(-1);
          if (parent) (parent.children ??= []).push(list);
          else blocks.push(list);
        }
        activeLists[listLevel] = list;
      }
      list.items.push({ content: inlineFromXml(token, relationships) });
      activeLists.length = listLevel + 1;
    } else {
      // Client DOCX files use ordinary paragraphs for their opening pillar and
      // title. Preserve those paragraphs in the body, but use the second one
      // as the document title instead of falling back to the filename.
      if (openingParagraphs === 1) title = text;
      if (openingParagraphs === 2) excerpt = text;
      openingParagraphs += 1;
      blocks.push({ type: "paragraph", content: inlineFromXml(token, relationships) });
      activeLists.length = 0;
    }
  }
  return { title, excerpt, sourceDocumentVersion, blocks, media: entries.filter((entry) => entry.startsWith("word/media/")) };
}

async function preserveSource(docx: string, outputDirectory: string, mediaEntries: string[]): Promise<{ sourceStoragePath: string; media: string[] }> {
  await mkdir(outputDirectory, { recursive: true });
  const sourcePath = join(outputDirectory, basename(docx));
  await copyFile(docx, sourcePath);
  const mediaPaths: string[] = [];
  for (const entry of mediaEntries) {
    const destination = join(outputDirectory, "media", basename(entry));
    await mkdir(dirname(destination), { recursive: true });
    const { stdout } = await execFile("unzip", ["-p", docx, entry], { encoding: "buffer", maxBuffer: 24 * 1024 * 1024 });
    await writeFile(destination, stdout);
    mediaPaths.push(destination);
  }
  return { sourceStoragePath: sourcePath, media: mediaPaths };
}

async function main() {
  const args = argsFrom(process.argv.slice(2));
  const manifestPath = resolve(args.manifest);
  const parsed = informationImportManifestSchema.parse(JSON.parse(await readFile(manifestPath, "utf8")));
  const root = dirname(manifestPath);
  const report: { mode: "dry-run" | "commit"; documents: Array<Record<string, unknown>>; errors: string[] } = { mode: args.commit ? "commit" : "dry-run", documents: [], errors: [] };

  if (args.commit) {
    const prisma = await database();
    for (const category of parsed.categories) {
      await prisma.informationCategory.upsert({
        where: { slug: category.slug },
        update: {},
        create: {
          slug: category.slug,
          audience: category.audience as InformationAudience,
          status: InformationPublicationStatus.DRAFT,
          translations: { create: { locale: category.locale, title: category.title } },
        },
      });
    }
    for (const category of parsed.categories.filter((item) => item.parentSlug)) {
      const parent = await prisma.informationCategory.findUnique({ where: { slug: category.parentSlug! }, select: { id: true } });
      if (!parent) throw new Error(`Parent category '${category.parentSlug}' was not found.`);
      await prisma.informationCategory.update({ where: { slug: category.slug }, data: { parentId: parent.id } });
    }
  }

  for (const item of parsed.documents) {
    const sourcePath = resolve(root, item.path);
    try {
      const source = await readFile(sourcePath);
      const checksum = createHash("sha256").update(source).digest("hex");
      const extracted = await extractDocx(sourcePath);
      const databaseClient = args.commit ? await database() : undefined;
      const existing = databaseClient ? await databaseClient.informationDocument.findFirst({ where: { OR: [{ sourceChecksum: checksum }, ...(item.documentNumber && item.documentVersion ? [{ sourceDocumentNumber: item.documentNumber, sourceDocumentVersion: item.documentVersion }] : [])] }, select: { id: true, sourceChecksum: true, sourceDocumentNumber: true, sourceDocumentVersion: true } }) : null;
      const sourceDocumentVersion = item.documentVersion ?? extracted.sourceDocumentVersion;
      const row: Record<string, unknown> = { slug: item.slug, source: item.path, checksum, title: extracted.title, sourceDocumentVersion, blocks: extracted.blocks.length, embeddedImages: extracted.media.length };
      if (existing) {
        if (existing.sourceChecksum === checksum) {
          if (!existing.sourceDocumentVersion && sourceDocumentVersion && databaseClient) {
            await databaseClient.informationDocument.update({ where: { id: existing.id }, data: { sourceDocumentVersion } });
            row.status = "updated-source-metadata";
          } else row.status = "skipped-idempotent";
        }
        else throw new Error(`Document number/version already exists with different checksum (${item.documentNumber}/${item.documentVersion}).`);
      } else if (databaseClient) {
        const category = await databaseClient.informationCategory.findUnique({ where: { slug: item.categorySlug }, select: { id: true } });
        if (!category) throw new Error(`Category '${item.categorySlug}' does not exist. Add it to the manifest and run the category setup first.`);
        const preserved = await preserveSource(sourcePath, resolve(args.preserveDir, checksum), extracted.media);
        await databaseClient.informationDocument.create({ data: {
          kind: item.kind === "POLICY" ? InformationDocumentKind.POLICY : InformationDocumentKind.ARTICLE,
          slug: item.slug, audience: item.audience as InformationAudience, status: InformationPublicationStatus.DRAFT,
          sourceDocumentNumber: item.documentNumber, sourceFilename: basename(sourcePath), sourceStoragePath: preserved.sourceStoragePath, sourceChecksum: checksum, sourceDocumentVersion, effectiveAt: item.effectiveAt ? new Date(`${item.effectiveAt}T00:00:00.000Z`) : undefined, jurisdiction: item.jurisdiction,
          translations: { create: { locale: item.locale, title: extracted.title, excerpt: extracted.excerpt } },
          sections: { create: { key: "imported-content", kind: "RICH_TEXT", displayOrder: 0, translations: { create: { locale: item.locale, content: extracted.blocks } } } },
          categories: { create: { categoryId: category.id } },
          attachments: preserved.media.length ? { create: preserved.media.map((storagePath, displayOrder) => ({ kind: "EMBEDDED_IMAGE", filename: basename(storagePath), storagePath, displayOrder })) } : undefined,
        } });
        row.status = "created-draft";
      } else row.status = "validated";
      report.documents.push(row);
    } catch (error) {
      report.errors.push(`${item.path}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  const output = JSON.stringify(report, null, 2);
  if (args.report) await writeFile(resolve(args.report), output);
  console.log(output);
  if (report.errors.length) process.exitCode = 1;
}

main().finally(() => prismaClient?.$disconnect());
