import type { DraftReadResult, PageBuilderData, StoredPageBuilderDraft } from "../types/data";
import { pageBuilderComponentSlots } from "../types/schema";

const DRAFT_PREFIX = "homyz:puck:phase-1-1:draft:";
const RECOVERY_PREFIX = "homyz:puck:phase-1-1:recovery:";

export function draftStorageKey(id: string): string {
  return `${DRAFT_PREFIX}${id}`;
}

export function createDraftId(): string {
  return globalThis.crypto?.randomUUID?.().replaceAll("-", "").slice(0, 16)
    ?? `test-${Date.now().toString(36)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPageBuilderData(value: unknown): value is PageBuilderData {
  if (!isRecord(value) || !isRecord(value.root) || !Array.isArray(value.content)) return false;
  if ("props" in value.root && !isRecord(value.root.props)) return false;

  const ids = new Set<string>();
  let nodeCount = 0;
  const isNode = (node: unknown, depth: number): boolean => {
    if (!isRecord(node) || !isRecord(node.props) || typeof node.type !== "string") return false;
    const slotNames = pageBuilderComponentSlots[node.type];
    if (!slotNames || depth > 16 || ++nodeCount > 2000) return false;
    const id = node.props.id;
    if (typeof id !== "string" || !id || ids.has(id)) return false;
    ids.add(id);
    for (const slotName of slotNames) {
      const contents = node.props[slotName];
      if (!Array.isArray(contents) || !contents.every((child) => isNode(child, depth + 1))) return false;
    }
    return true;
  };
  return value.content.every((node) => isNode(node, 0));
}

export function isValidPageBuilderData(value: unknown): value is PageBuilderData {
  return isPageBuilderData(value);
}

function recoveryStorageKey(id: string | null): string {
  return `${RECOVERY_PREFIX}${id ?? "new"}`;
}

export function readLocalRecovery(id: string | null): PageBuilderData | null {
  try {
    const raw = window.sessionStorage.getItem(recoveryStorageKey(id));
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    return isPageBuilderData(value) ? value : null;
  } catch {
    return null;
  }
}

export function writeLocalRecovery(id: string | null, data: PageBuilderData): void {
  try {
    window.sessionStorage.setItem(recoveryStorageKey(id), JSON.stringify(data));
  } catch {
    // The explicit save action still reports storage failures to the editor.
  }
}

export function removeLocalRecovery(id: string | null): void {
  try {
    window.sessionStorage.removeItem(recoveryStorageKey(id));
  } catch {
    // The browser may disable session storage independently of local storage.
  }
}

export function readLocalDraft(id: string): DraftReadResult {
  const raw = window.localStorage.getItem(draftStorageKey(id));
  if (!raw) return { status: "missing" };

  try {
    const value: unknown = JSON.parse(raw);
    if (
      !isRecord(value)
      || value.schemaVersion !== 1
      || value.id !== id
      || typeof value.savedAt !== "string"
      || !isPageBuilderData(value.data)
    ) {
      return { status: "invalid", raw };
    }

    return { status: "found", draft: value as unknown as StoredPageBuilderDraft };
  } catch {
    return { status: "invalid", raw };
  }
}

export function writeLocalDraft(id: string, data: PageBuilderData): StoredPageBuilderDraft {
  if (!isPageBuilderData(data)) {
    throw new Error("Puck returned invalid test draft data. The existing saved draft was preserved.");
  }
  const draft: StoredPageBuilderDraft = {
    schemaVersion: 1,
    id,
    savedAt: new Date().toISOString(),
    data,
  };
  window.localStorage.setItem(draftStorageKey(id), JSON.stringify(draft));
  return draft;
}

export function removeLocalDraft(id: string): void {
  window.localStorage.removeItem(draftStorageKey(id));
}
