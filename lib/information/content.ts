import { z } from "zod";

const inlineSchema = z.object({
  text: z.string().max(20_000),
  href: z.string().max(2_048).optional(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  underline: z.boolean().optional(),
});

const blockSchema: z.ZodType<InformationBlock> = z.lazy(() =>
  z.discriminatedUnion("type", [
    z.object({ type: z.literal("paragraph"), content: z.array(inlineSchema).min(1) }),
    z.object({ type: z.literal("heading"), level: z.union([z.literal(2), z.literal(3), z.literal(4)]), content: z.array(inlineSchema).min(1), id: z.string().max(240).optional() }),
    z.object({ type: z.literal("list"), ordered: z.boolean(), items: z.array(z.object({ content: z.array(inlineSchema).min(1), children: z.array(blockSchema).optional() })).min(1) }),
    z.object({ type: z.literal("table"), headers: z.array(z.string().max(2_000)), rows: z.array(z.array(z.string().max(2_000))) }),
    z.object({ type: z.literal("image"), mediaAssetId: z.string().optional(), alt: z.string().max(500).optional(), caption: z.string().max(2_000).optional() }),
    z.object({ type: z.literal("accordion"), items: z.array(z.object({ label: z.string().max(500), content: z.array(blockSchema) })).min(1) }),
  ]),
);

export type InformationInline = z.infer<typeof inlineSchema>;
export type InformationBlock =
  | { type: "paragraph"; content: InformationInline[] }
  | { type: "heading"; level: 2 | 3 | 4; content: InformationInline[]; id?: string }
  | { type: "list"; ordered: boolean; items: Array<{ content: InformationInline[]; children?: InformationBlock[] }> }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "image"; mediaAssetId?: string; alt?: string; caption?: string; url?: string | null }
  | { type: "accordion"; items: Array<{ label: string; content: InformationBlock[] }> };

export const informationBlocksSchema = z.array(blockSchema).max(2_000);

export function parseInformationBlocks(value: unknown): InformationBlock[] {
  const parsed = informationBlocksSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}

export function isSafeInformationHref(href: string | undefined): boolean {
  if (!href) return false;
  if (href.startsWith("/")) return !href.startsWith("//") && !href.includes("\\");
  return href.startsWith("mailto:") || /^https?:\/\//i.test(href);
}

export function normalizeInformationHeading(value: string | null | undefined): string {
  return (value ?? "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[:.\s]+$/g, "")
    .trim();
}

export function inlinePlainText(inlines: InformationInline[] | undefined): string {
  if (!Array.isArray(inlines)) return "";
  return inlines.map((item) => item.text ?? "").join("");
}

/**
 * Strip leading heading block(s) inside `section.content` that duplicate
 * `section.heading`. Never alters distinct subheadings, numbering, body
 * paragraphs, lists, tables, links, or images.
 */
export function stripDuplicateLeadingHeading(
  heading: string | null | undefined,
  blocks: InformationBlock[],
): InformationBlock[] {
  const normHeading = normalizeInformationHeading(heading);
  if (!normHeading || !Array.isArray(blocks) || blocks.length === 0) return blocks;
  let start = 0;
  while (start < blocks.length && blocks[start]?.type === "heading") {
    const candidate = blocks[start] as Extract<InformationBlock, { type: "heading" }>;
    if (normalizeInformationHeading(inlinePlainText(candidate.content)) === normHeading) {
      start += 1;
    } else {
      break;
    }
  }
  return start > 0 ? blocks.slice(start) : blocks;
}

export const informationImportManifestSchema = z.object({
  version: z.literal(1),
  categories: z.array(z.object({
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    title: z.string().min(1).max(200),
    parentSlug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
    audience: z.enum(["PUBLIC", "GUEST", "HOST"]).default("PUBLIC"),
    locale: z.string().min(2).max(12).default("en"),
  })).default([]),
  documents: z.array(z.object({
    path: z.string().min(1),
    slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    kind: z.enum(["ARTICLE", "POLICY"]).default("ARTICLE"),
    categorySlug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    audience: z.enum(["PUBLIC", "GUEST", "HOST"]).default("PUBLIC"),
    locale: z.string().min(2).max(12).default("en"),
    documentNumber: z.string().max(100).optional(),
    documentVersion: z.string().max(100).optional(),
    effectiveAt: z.string().date().optional(),
    jurisdiction: z.string().max(200).optional(),
  })).default([]),
});

export type InformationImportManifest = z.infer<typeof informationImportManifestSchema>;
