import type { PageBuilderData } from "@/components/page-builder/types/data";
import { applyPuckTranslations, collectPuckTranslationSlots } from "@/lib/page-builder/puck-translation";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@/lib/i18n/config";

const ENDPOINT = "https://api.openai.com/v1/chat/completions";

export async function generateLocalizedPuckDraft(english: PageBuilderData, targetLocale: SupportedLocale): Promise<PageBuilderData> {
  if (targetLocale === "en") throw new Error("English is the source language");
  const target = SUPPORTED_LOCALES.find((locale) => locale.code === targetLocale)!;
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_TRANSLATION_MODEL;
  if (!apiKey || !model) throw new Error("Set OPENAI_API_KEY and OPENAI_TRANSLATION_MODEL on the server to generate Arabic drafts");
  const slots = collectPuckTranslationSlots(english);
  const translated: string[] = [];
  let batch: string[] = [];
  let size = 0;
  const batches: string[][] = [];
  for (const slot of slots) {
    if (batch.length && (batch.length >= 45 || size + slot.value.length > 14000)) {
      batches.push(batch);
      batch = [];
      size = 0;
    }
    batch.push(slot.value);
    size += slot.value.length;
  }
  if (batch.length) batches.push(batch);

  for (const values of batches) {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: `Translate each numbered English website text into clear, professional ${target.label}${targetLocale === "ar" ? " (Modern Standard Arabic suitable for Saudi Arabia)" : ""}. Preserve meaning exactly, especially legal and policy terms, numbers, placeholders, HTML tags, and brand names. Never add commitments. Return only JSON with a translations array of strings in the same order.` },
          { role: "user", content: JSON.stringify({ texts: values }) },
        ],
      }),
      signal: AbortSignal.timeout(120000),
    });
    if (!response.ok) throw new Error(`${target.label} translation provider returned ${response.status}`);
    const payload = await response.json();
    const content = payload?.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new Error("Arabic translation provider returned no content");
    const parsed = JSON.parse(content);
    if (!Array.isArray(parsed.translations) || parsed.translations.length !== values.length || parsed.translations.some((item: unknown) => typeof item !== "string" || !item.trim())) {
      throw new Error("Arabic translation provider returned an incomplete batch");
    }
    for (let index = 0; index < values.length; index += 1) {
      const source = values[index];
      const result = parsed.translations[index] as string;
      const protectedParts = (text: string) => ({
        placeholders: text.match(/\{[^{}]+\}|\$\{[^{}]+\}|%[sd]/g) ?? [],
        numbers: text.match(/[0-9]+(?:[.,][0-9]+)*/g) ?? [],
        tags: text.match(/<\/?[a-z][^>]*>/gi) ?? [],
      });
      const a = protectedParts(source);
      const b = protectedParts(result);
      if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`Arabic translation changed a number, placeholder or HTML tag in field ${index + 1}`);
    }
    translated.push(...parsed.translations);
  }
  return applyPuckTranslations(english, slots, translated);
}
