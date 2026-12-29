import assert from "node:assert/strict";
import test from "node:test";
import { createHomepagePuckData, readHomepagePuckComposition } from "./homepage-puck";

test("homepage Puck starter stores only live section composition and presentation", () => {
  const data = createHomepagePuckData();
  const composition = readHomepagePuckComposition(data);
  assert.deepEqual(composition.map((item) => item.section), ["LISTINGS", "CAMPAIGNS", "MARKETING", "DESTINATIONS"]);
  assert.ok(composition.every((item) => item.visible && item.spacing === "STANDARD"));
  assert.equal(data.root.props?.slug, "home");
});

test("homepage composition follows Puck order and retains visibility controls", () => {
  const data = createHomepagePuckData();
  const destination = data.content.find((node) => node.type === "HomepageSection" && node.props.section === "DESTINATIONS");
  assert.ok(destination);
  const props = destination.props as unknown as { heading: string; visible: boolean };
  props.heading = "Explore destinations";
  props.visible = false;
  data.content = [destination, ...data.content.filter((node) => node !== destination)];

  const composition = readHomepagePuckComposition(data);
  assert.equal(composition[0].section, "DESTINATIONS");
  assert.equal(composition[0].heading, "Explore destinations");
  assert.equal(composition[0].visible, false);
});
