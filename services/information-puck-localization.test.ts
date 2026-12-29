import assert from "node:assert/strict";
import test from "node:test";
import { normalizeSupportedLocale, SUPPORTED_LOCALES } from "@/lib/i18n/config";
import { selectLocalizedPuckData } from "@/lib/page-builder/localized-puck-data";
import type { PageBuilderData } from "@/components/page-builder/types/data";

const english = { root: { props: { title: "English", description: "", background: "white" } }, content: [] } as PageBuilderData;
const arabic = { root: { props: { title: "العربية", description: "", background: "white" } }, content: [] } as PageBuilderData;

test("all configured locales normalize consistently and unsupported locales fall back to English", () => {
  assert.deepEqual(SUPPORTED_LOCALES.map(locale => locale.code), ["en", "es", "fr", "de", "hi", "ar"]);
  assert.equal(normalizeSupportedLocale("ar-SA"), "ar");
  assert.equal(normalizeSupportedLocale("xx"), "en");
});

test("approved localized Puck JSON is selected and draft or missing translations use English fallback", () => {
  assert.deepEqual(selectLocalizedPuckData({ defaultData: english, localizedData: arabic, locale: "ar", translationStatus: "APPROVED" }), { data: arabic, isFallback: false });
  assert.deepEqual(selectLocalizedPuckData({ defaultData: english, localizedData: arabic, locale: "ar", translationStatus: "DRAFT" }), { data: english, isFallback: true });
  assert.deepEqual(selectLocalizedPuckData({ defaultData: english, localizedData: null, locale: "ar", translationStatus: "PUBLISHED" }), { data: english, isFallback: true });
  assert.deepEqual(selectLocalizedPuckData({ defaultData: english, localizedData: arabic, locale: "en", translationStatus: "APPROVED" }), { data: english, isFallback: false });
});
