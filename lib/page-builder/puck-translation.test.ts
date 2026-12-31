import assert from "node:assert/strict";
import test from "node:test";
import type { PageBuilderData } from "@/components/page-builder/types/data";
import { applyPuckTranslations, collectPuckTranslationSlots } from "./puck-translation";

test("nested editorial text is translated while ids, links, images and layout stay fixed", () => {
  const source = {
    root: { props: { title: "About", description: "Our story", background: "white" } },
    content: [{ type: "FAQ", props: { id: "faq-1", heading: "Questions", items: [{ question: "When?", answer: "Tomorrow", href: "/help", imageUrl: "/image.png", alt: "Helpful photo" }] } }],
  } as unknown as PageBuilderData;
  const slots = collectPuckTranslationSlots(source);
  assert.deepEqual(slots.map((slot) => slot.value), ["About", "Our story", "Questions", "When?", "Tomorrow", "Helpful photo"]);
  const translated = applyPuckTranslations(source, slots, ["حول", "قصتنا", "أسئلة", "متى؟", "غداً", "صورة مفيدة"]);
  assert.equal(translated.root.props?.title, "حول");
  assert.equal((translated.content[0] as unknown as { props: { id: string; items: Array<{ href: string; imageUrl: string; alt: string }> } }).props.id, "faq-1");
  assert.equal((translated.content[0] as unknown as { props: { items: Array<{ href: string; imageUrl: string; alt: string }> } }).props.items[0].href, "/help");
  assert.equal((translated.content[0] as unknown as { props: { items: Array<{ href: string; imageUrl: string; alt: string }> } }).props.items[0].alt, "صورة مفيدة");
  assert.equal(source.root.props?.title, "About");
});
