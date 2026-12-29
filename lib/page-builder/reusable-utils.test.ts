import assert from "node:assert/strict";
import test from "node:test";
import {
  applyLocaleOverrides,
  cloneNodesWithNewIds,
  containsGlobalSection,
  extractGlobalSectionIds,
  replaceGlobalNodeWithClone,
  stripPageSpecificRootProps,
  type PuckNode,
} from "./reusable-utils";

const sampleNodes: PuckNode[] = [
  {
    type: "Section",
    props: {
      id: "sec-1",
      content: [
        { type: "Heading", props: { id: "hd-1", text: "Contact Support" } },
        { type: "Button", props: { id: "btn-1", label: "Get help", href: "/contact-support" } },
      ],
    },
  } as unknown as PuckNode,
];

test("cloneNodesWithNewIds generates fresh unique IDs recursively while preserving props", () => {
  const cloned = cloneNodesWithNewIds(sampleNodes, "t1");
  assert.equal(cloned.length, 1);
  assert.notEqual(cloned[0].props.id, "sec-1");
  const childIds = (cloned[0].props as { content: PuckNode[] }).content.map((c) => c.props.id);
  assert.equal(new Set(childIds).size, 2);
  assert.ok(!childIds.includes("hd-1"));
  assert.ok(!childIds.includes("btn-1"));
  assert.equal((cloned[0].props as { content: Array<{ props: { text: string } }> }).content[0].props.text, "Contact Support");
});

test("extractGlobalSectionIds and containsGlobalSection detect nested GlobalSection blocks", () => {
  const tree: PuckNode[] = [
    {
      type: "Container",
      props: {
        id: "c1",
        content: [
          { type: "GlobalSection", props: { id: "gs-node-1", globalSectionId: "glob_abc", label: "Support CTA" } },
        ],
      },
    } as unknown as PuckNode,
  ];
  assert.equal(containsGlobalSection(sampleNodes), false);
  assert.equal(containsGlobalSection(tree), true);
  assert.deepEqual(Array.from(extractGlobalSectionIds(tree)), ["glob_abc"]);
});

test("replaceGlobalNodeWithClone detaches one global node with fresh independent IDs", () => {
  const page: PuckNode[] = [
    { type: "GlobalSection", props: { id: "g1", globalSectionId: "glob_abc", label: "Support CTA" } } as unknown as PuckNode,
    { type: "Heading", props: { id: "keep-1", text: "Footer note" } } as unknown as PuckNode,
  ];
  const { nodes, replaced } = replaceGlobalNodeWithClone(page, "g1", sampleNodes);
  assert.equal(replaced, true);
  assert.equal(containsGlobalSection(nodes), false);
  assert.equal(nodes.length, 2);
  assert.equal(nodes[0].type, "Section");
  assert.notEqual(nodes[0].props.id, "sec-1");
  assert.equal(nodes[1].props.id, "keep-1");
});

test("stripPageSpecificRootProps removes slug, canonicalUrl, and page identity fields", () => {
  const stripped = stripPageSpecificRootProps(
    {
      title: "Template Title",
      description: "Desc",
      background: "mist",
      slug: "old-slug",
      canonicalUrl: "https://homyz.com/old",
      statusDisplay: "PUBLISHED",
      internalName: "Old Internal",
      publicTitle: "Old Public",
      ogUrl: "https://homyz.com/old",
      localizedSlugs: { ar: "old-ar" },
    } as never,
    "New Independent Draft",
  );
  assert.equal(stripped.title, "New Independent Draft");
  assert.equal(stripped.background, "mist");
  assert.equal((stripped as Record<string, unknown>).slug, undefined);
  assert.equal((stripped as Record<string, unknown>).canonicalUrl, undefined);
  assert.equal((stripped as Record<string, unknown>).statusDisplay, undefined);
  assert.equal((stripped as Record<string, unknown>).localizedSlugs, undefined);
});

test("applyLocaleOverrides applies localized field overrides on shared layout without mutating source", () => {
  const localized = applyLocaleOverrides(
    sampleNodes,
    { ar: { fields: { "hd-1": { text: "تواصل مع الدعم" }, "btn-1": { label: "احصل على المساعدة" } } } },
    "ar",
  );
  const arChildren = (localized[0].props as { content: Array<{ props: Record<string, string> }> }).content;
  assert.equal(arChildren[0].props.text, "تواصل مع الدعم");
  assert.equal(arChildren[1].props.label, "احصل على المساعدة");
  // Original English remains untouched
  const enChildren = (sampleNodes[0].props as { content: Array<{ props: Record<string, string> }> }).content;
  assert.equal(enChildren[0].props.text, "Contact Support");
});

