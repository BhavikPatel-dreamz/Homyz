import assert from "node:assert/strict";
import test from "node:test";

import { isValidPageBuilderData } from "../adapters/local-draft-adapter";
import { pageBuilderConfig } from "./page-builder-config";
import { ALL_ACTIVE_COMPONENT_IDS, PAGE_BUILDER_CATEGORIES } from "./page-builder-registry";
import { getSampleTemplateData } from "./sample-templates";
import { REGISTERED_COMPONENT_COUNT, pageBuilderComponentSlots } from "../types/schema";
import {
  isSafeCssColor,
  isSafeHref,
  isSafeMediaUrl,
  isUnsafeRichText,
  toSafeVideoEmbedUrl,
} from "../types/style-tokens";

test("all 72 active components are registered across 16 categories with matching slot contracts", () => {
  assert.equal(PAGE_BUILDER_CATEGORIES.length, 16);
  assert.equal(ALL_ACTIVE_COMPONENT_IDS.length, 72);
  assert.equal(REGISTERED_COMPONENT_COUNT, 72);

  const unique = new Set(ALL_ACTIVE_COMPONENT_IDS);
  assert.equal(unique.size, 72, "Duplicate component ID found in categories");

  for (const id of ALL_ACTIVE_COMPONENT_IDS) {
    assert.ok(pageBuilderComponentSlots[id], `Missing slot entry for ${id}`);
    assert.ok(
      pageBuilderConfig.components[id as keyof typeof pageBuilderConfig.components],
      `Missing Puck config definition for ${id}`,
    );
  }
});

test("all 6 Phase 1.3 sample templates validate cleanly and showcase covers all 70 blocks", () => {
  const templateIds = ["showcase", "help-center", "hosting-resources", "about", "policy", "contact-support"] as const;
  for (const id of templateIds) {
    const { templateId, data } = getSampleTemplateData(id);
    assert.equal(templateId, id);
    assert.equal(isValidPageBuilderData(data), true, `Template ${id} failed schema validation`);
    assert.ok(data.content.length > 0, `Template ${id} should not be empty`);
  }

  const showcase = getSampleTemplateData("showcase").data;
  const presentTypes = new Set(showcase.content.map((node) => node.type));
  for (const id of ALL_ACTIVE_COMPONENT_IDS) {
    assert.ok(presentTypes.has(id as never), `Showcase missing component: ${id}`);
  }
});

test("security validators reject unsafe URLs, colors, video embeds, and rich text HTML", () => {
  assert.equal(isSafeHref("/help"), true);
  assert.equal(isSafeHref("#section"), true);
  assert.equal(isSafeHref("https://homyz.com/about"), true);
  assert.equal(isSafeHref("mailto:support@homyz.com"), true);
  assert.equal(isSafeHref("javascript:alert(1)"), false);
  assert.equal(isSafeHref("data:text/html,<script>alert(1)</script>"), false);
  assert.equal(isSafeHref("//evil.example"), false);

  assert.equal(isSafeMediaUrl("/images/information/host-landing-hero.png"), true);
  assert.equal(isSafeMediaUrl("javascript:alert(1)"), false);

  assert.equal(isSafeCssColor("#157a55"), true);
  assert.equal(isSafeCssColor("rgba(21, 122, 85, 0.5)"), true);
  assert.equal(isSafeCssColor("expression(alert(1))"), false);

  assert.equal(toSafeVideoEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ").kind, "iframe");
  assert.equal(toSafeVideoEmbedUrl("https://vimeo.com/123456").kind, "iframe");
  assert.equal(toSafeVideoEmbedUrl("/videos/tour.mp4").kind, "video");
  assert.equal(toSafeVideoEmbedUrl("javascript:alert(1)").kind, "invalid");
  assert.equal(toSafeVideoEmbedUrl("https://evil.example/embed").kind, "invalid");

  assert.equal(isUnsafeRichText("<p>Hello <strong>bold</strong> and <em>emphasized</em> world</p>"), false);
  assert.equal(isUnsafeRichText("<h2>Privacy</h2><p>Transaction &amp; Communication Data: are used for bookings.</p><ul><li><a href=\"/help\">Help</a></li></ul>"), false);
  assert.equal(isUnsafeRichText("<script>alert(1)</script>"), true);
  assert.equal(isUnsafeRichText('<img src="x" onerror="alert(1)">'), true);
  assert.equal(isUnsafeRichText('<a href="data:text/html,alert(1)">bad</a>'), true);
  assert.equal(isUnsafeRichText('<a href="javascript:alert(1)">bad</a>'), true);
  assert.equal(isUnsafeRichText('<a href="vbscript:msgbox(1)">bad</a>'), true);
});

