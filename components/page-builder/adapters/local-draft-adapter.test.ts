import assert from "node:assert/strict";
import test from "node:test";

import {
  draftStorageKey,
  isValidPageBuilderData,
  readLocalDraft,
  readLocalRecovery,
  removeLocalRecovery,
  writeLocalDraft,
  writeLocalRecovery,
} from "./local-draft-adapter";
import type { PageBuilderData } from "../types/data";

class MemoryStorage {
  private values = new Map<string, string>();

  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

const sample: PageBuilderData = {
  root: { props: { title: "Local page", description: "Test", background: "white" } },
  content: [{
    type: "Section",
    props: {
      id: "section-1",
      eyebrow: "Example",
      title: "Nested page",
      background: "#ffffff",
      padding: "compact",
      content: [{
        type: "Text",
        props: { id: "text-1", text: "This stays in the browser.", align: "left" },
      }],
    },
  }],
};

test("isolated Puck draft saves and reloads nested component data", () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const localStorage = new MemoryStorage();
  const sessionStorage = new MemoryStorage();
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage, sessionStorage } });

  try {
    const saved = writeLocalDraft("test-draft-1", sample);
    assert.equal(saved.id, "test-draft-1");
    assert.match(draftStorageKey("test-draft-1"), /^homyz:puck:phase-1-1:draft:/);
    const loaded = readLocalDraft("test-draft-1");
    assert.equal(loaded.status, "found");
    if (loaded.status === "found") assert.deepEqual(loaded.draft.data, sample);

    writeLocalRecovery("test-draft-1", sample);
    assert.deepEqual(readLocalRecovery("test-draft-1"), sample);
    removeLocalRecovery("test-draft-1");
    assert.equal(readLocalRecovery("test-draft-1"), null);
  } finally {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

test("invalid or duplicate nested component IDs cannot replace a saved draft", () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const localStorage = new MemoryStorage();
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage, sessionStorage: new MemoryStorage() } });

  try {
    writeLocalDraft("test-draft-2", sample);
    const original = localStorage.getItem(draftStorageKey("test-draft-2"));
    const duplicateIds = structuredClone(sample);
    const section = duplicateIds.content[0];
    if (section.type !== "Section") throw new Error("Fixture must start with a Section");
    section.props.content[0].props.id = "section-1";
    assert.equal(isValidPageBuilderData(duplicateIds), false);
    assert.throws(() => writeLocalDraft("test-draft-2", duplicateIds));
    assert.equal(localStorage.getItem(draftStorageKey("test-draft-2")), original);

    localStorage.setItem(draftStorageKey("broken-draft"), JSON.stringify({ schemaVersion: 1, id: "broken-draft", savedAt: new Date().toISOString(), data: { root: {}, content: [{ type: "Unknown", props: { id: "x" } }] } }));
    assert.equal(readLocalDraft("broken-draft").status, "invalid");
  } finally {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
  }
});
