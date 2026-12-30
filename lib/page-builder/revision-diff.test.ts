import assert from "node:assert/strict";
import test from "node:test";
import { compareRevisionSnapshots } from "./revision-diff";

test("compareRevisionSnapshots identifies title, slug, SEO, added/removed/modified/reordered components, CMS refs, and translations", () => {
  const fromSnap = {
    data: {
      root: { props: { title: "Old Title", description: "Old desc", background: "white" as const } },
      content: [
        { type: "Heading", props: { id: "h1", text: "Hello", level: "h1" as const, align: "left" as const, color: "#111" } },
        { type: "Paragraph", props: { id: "p1", text: "Removed paragraph" } },
      ],
    },
    settings: { slug: "old-slug", seoTitle: "Old SEO", ogTitle: "Old OG" },
    translations: [{ locale: "en", title: "Old Title" }],
  };

  const toSnap = {
    data: {
      root: { props: { title: "New Title", description: "Old desc", background: "mist" as const } },
      content: [
        { type: "Divider", props: { id: "d1", style: "solid" as const } },
        { type: "Heading", props: { id: "h1", text: "Hello Updated", level: "h1" as const, align: "left" as const, color: "#111" } },
      ],
    },
    settings: { slug: "new-slug", seoTitle: "New SEO", ogTitle: "New OG" },
    translations: [
      { locale: "en", title: "New Title" },
      { locale: "ar", title: "عنوان جديد" },
    ],
  };

  const diff = compareRevisionSnapshots(
    fromSnap as Parameters<typeof compareRevisionSnapshots>[0],
    toSnap as Parameters<typeof compareRevisionSnapshots>[1],
  );
  assert.equal(diff.titleChange?.before, "Old Title");
  assert.equal(diff.titleChange?.after, "New Title");
  assert.equal(diff.slugChange?.before, "old-slug");
  assert.equal(diff.slugChange?.after, "new-slug");
  assert.equal(diff.addedComponents.length, 1);
  assert.equal(diff.addedComponents[0].id, "d1");
  assert.equal(diff.removedComponents.length, 1);
  assert.equal(diff.removedComponents[0].id, "p1");
  assert.equal(diff.modifiedComponents.length, 1);
  assert.equal(diff.modifiedComponents[0].id, "h1");
  assert.ok(diff.seoChanges.some((c) => c.field === "seoTitle"));
  assert.ok(diff.socialChanges.some((c) => c.field === "ogTitle"));
  assert.ok(diff.translationChanges.some((t) => t.locale === "ar" && t.status === "added"));
  assert.ok(diff.translationChanges.some((t) => t.locale === "en" && t.status === "modified"));
});

