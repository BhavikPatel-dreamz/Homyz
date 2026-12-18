import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { informationBlocksSchema, informationImportManifestSchema, isSafeInformationHref, parseInformationBlocks } from "../lib/information/content";

describe("information-content foundation", () => {
  it("accepts structured rich text and rejects unsafe navigation", () => {
    const parsed = informationBlocksSchema.parse([
      { type: "heading", level: 2, id: "welcome", content: [{ text: "Welcome" }] },
      { type: "paragraph", content: [{ text: "Read more", href: "/help/topic/article" }] },
      { type: "table", headers: ["Name"], rows: [["Value"]] },
    ]);
    assert.equal(parsed.length, 3);
    assert.equal(isSafeInformationHref("/help"), true);
    assert.equal(isSafeInformationHref("https://example.com"), true);
    assert.equal(isSafeInformationHref("javascript:alert(1)"), false);
    assert.equal(isSafeInformationHref("//example.com/redirect"), false);
  });

  it("allows an empty manifest template and keeps document imports explicit", () => {
    const parsed = informationImportManifestSchema.parse({ version: 1, categories: [], documents: [] });
    assert.deepEqual(parsed.documents, []);
  });

  it("retains imported policy text when a source heading has a long anchor", () => {
    const blocks = parseInformationBlocks([
      { type: "heading", level: 2, id: "pre-authorization-hold-" + "details-".repeat(20), content: [{ text: "Pre-authorization hold" }] },
      { type: "paragraph", content: [{ text: "Original source policy body must remain visible." }] },
    ]);
    assert.equal(blocks.length, 2);
    assert.equal(blocks[1].type, "paragraph");
  });
});
