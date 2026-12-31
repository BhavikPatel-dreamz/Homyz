import type { PageBuilderData } from "@/components/page-builder/types/data";

// Only values with editorial keys are sent to translation. Everything else,
// including IDs, URLs, tokens, images, layout and component types, is cloned.
const TEXT_KEYS = new Set([
  "title", "publicTitle", "description", "heading", "subheading", "subtitle",
  "text", "content", "body", "label", "buttonLabel", "ctaLabel",
  "primaryLabel", "secondaryLabel", "question", "answer", "placeholder",
  "alt", "altText", "caption", "eyebrow", "quote", "authorRole",
  "name", "summary", "intro", "helperText", "note", "hoursNote",
  "seoTitle", "metaDescription", "ogTitle", "ogDescription", "breadcrumbTitle",
  "items", "listItems", "bullets", "headers", "rows", "cells",
]);
const TECHNICAL_KEYS = new Set([
  "id", "key", "type", "slug", "href", "url", "src", "icon", "variant",
  "size", "color", "background", "font", "direction", "locale", "className",
  "style", "mediaAssetId", "imageMediaAssetId", "cmsSource",
  "component", "templateId", "alignment", "align", "target", "rel", "internalName",
]);

function isEditorialKey(key: string): boolean {
  return TEXT_KEYS.has(key) || /(?:Title|Heading|Text|Label|Description|Caption|Placeholder|Question|Answer|Summary|Subtitle|Name|Note|Excerpt|Alt)$/i.test(key);
}

export type TranslationSlot = { path: Array<string | number>; value: string };

export function collectPuckTranslationSlots(data: PageBuilderData): TranslationSlot[] {
  const slots: TranslationSlot[] = [];
  const walk = (value: unknown, path: Array<string | number>, key?: string): void => {
    if (typeof value === "string") {
      if (key && isEditorialKey(key) && value.trim()) slots.push({ path, value });
      return;
    }
    if (Array.isArray(value)) {
      value.forEach((child, index) => walk(child, [...path, index], key));
      return;
    }
    if (!value || typeof value !== "object") return;
    for (const [childKey, child] of Object.entries(value)) {
      if (TECHNICAL_KEYS.has(childKey)) continue;
      walk(child, [...path, childKey], childKey);
    }
  };
  walk(data.root?.props, ["root", "props"]);
  walk(data.content, ["content"]);
  return slots;
}

export function applyPuckTranslations(data: PageBuilderData, slots: TranslationSlot[], values: string[]): PageBuilderData {
  if (slots.length !== values.length) throw new Error("Translation response has the wrong number of fields");
  const copy = structuredClone(data) as unknown as Record<string, unknown>;
  slots.forEach((slot, index) => {
    if (typeof values[index] !== "string" || !values[index].trim()) throw new Error(`Translation field ${index + 1} is empty`);
    let node: unknown = copy;
    for (const part of slot.path.slice(0, -1)) node = (node as Record<string | number, unknown>)[part];
    (node as Record<string | number, unknown>)[slot.path.at(-1)!] = values[index];
  });
  return copy as unknown as PageBuilderData;
}
