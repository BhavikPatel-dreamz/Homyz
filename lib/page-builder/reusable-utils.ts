import type { PageBuilderData } from "@/components/page-builder/types/data";
import { pageBuilderComponentSlots } from "@/components/page-builder/types/schema";

export type PuckNode = PageBuilderData["content"][number];

const MAX_WALK_DEPTH = 16;

function makeUniqueNodeId(type: string, seq: number, seed: string): string {
  const cleanType = type.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "block";
  const rand = typeof globalThis.crypto?.randomUUID === "function"
    ? globalThis.crypto.randomUUID().slice(0, 8)
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return `${cleanType}-${seed}-${seq}-${rand}`;
}

/**
 * Deeply clones Puck component nodes and assigns brand-new unique IDs to every
 * node (including nested slot children). Preserves props, media references,
 * responsive visibility, and translations cleanly.
 */
export function cloneNodesWithNewIds(
  nodes: PuckNode[],
  seed = "copy",
): PuckNode[] {
  let seq = 0;

  const cloneNode = (node: PuckNode, depth: number): PuckNode => {
    if (depth > MAX_WALK_DEPTH) return node;
    const rawProps = (node.props ?? {}) as Record<string, unknown>;
    const nextProps: Record<string, unknown> = structuredClone(rawProps);
    nextProps.id = makeUniqueNodeId(String(node.type), ++seq, seed);

    const slotNames = pageBuilderComponentSlots[String(node.type)] ?? [];
    for (const slot of slotNames) {
      const slotVal = nextProps[slot];
      if (Array.isArray(slotVal)) {
        nextProps[slot] = slotVal.map((child) => cloneNode(child as PuckNode, depth + 1));
      }
    }

    return {
      ...node,
      props: nextProps,
    } as PuckNode;
  };

  return nodes.map((node) => cloneNode(node, 0));
}

/**
 * Recursively extracts all referenced GlobalSection IDs from a Puck tree.
 */
export function extractGlobalSectionIds(
  nodes: PuckNode[] | undefined | null,
): Set<string> {
  const ids = new Set<string>();
  if (!Array.isArray(nodes)) return ids;

  const walk = (list: PuckNode[], depth: number) => {
    if (depth > MAX_WALK_DEPTH) return;
    for (const node of list) {
      if (!node || typeof node !== "object") continue;
      const props = (node.props ?? {}) as Record<string, unknown>;
      if (node.type === "GlobalSection" && typeof props.globalSectionId === "string" && props.globalSectionId.trim()) {
        ids.add(props.globalSectionId.trim());
      }
      const slotNames = pageBuilderComponentSlots[String(node.type)] ?? [];
      for (const slot of slotNames) {
        if (Array.isArray(props[slot])) {
          walk(props[slot] as PuckNode[], depth + 1);
        }
      }
    }
  };

  walk(nodes, 0);
  return ids;
}

/**
 * Returns true if the node list contains any GlobalSection block
 * (used to block circular or nested GlobalSection references).
 */
export function containsGlobalSection(nodes: PuckNode[] | undefined | null): boolean {
  return extractGlobalSectionIds(nodes).size > 0;
}

/**
 * Replaces a specific GlobalSection node (by its component node id) with
 * an independent local clone of the supplied replacement nodes.
 */
export function replaceGlobalNodeWithClone(
  nodes: PuckNode[],
  targetNodeId: string,
  replacementNodes: PuckNode[],
): { nodes: PuckNode[]; replaced: boolean } {
  let replaced = false;

  const walk = (list: PuckNode[], depth: number): PuckNode[] => {
    if (depth > MAX_WALK_DEPTH) return list;
    const out: PuckNode[] = [];

    for (const node of list) {
      const props = (node.props ?? {}) as Record<string, unknown>;
      if (node.type === "GlobalSection" && props.id === targetNodeId) {
        replaced = true;
        out.push(...cloneNodesWithNewIds(replacementNodes, "detached"));
        continue;
      }

      const slotNames = pageBuilderComponentSlots[String(node.type)] ?? [];
      let nextProps = props;
      let changed = false;
      for (const slot of slotNames) {
        if (Array.isArray(props[slot])) {
          const nextSlot = walk(props[slot] as PuckNode[], depth + 1);
          if (nextSlot !== props[slot]) {
            if (!changed) {
              nextProps = { ...props };
              changed = true;
            }
            nextProps[slot] = nextSlot;
          }
        }
      }
      out.push(changed ? ({ ...node, props: nextProps } as PuckNode) : node);
    }

    return out;
  };

  return { nodes: walk(nodes, 0), replaced };
}

/**
 * Strips page-unique identifiers, canonical URLs, SEO slugs, and publication status
 * when initializing a new page draft from a reusable template.
 */
export function stripPageSpecificRootProps(
  rootProps: PageBuilderData["root"]["props"] | undefined,
  title: string,
): NonNullable<PageBuilderData["root"]["props"]> {
  const base = structuredClone((rootProps ?? {}) as Record<string, unknown>);
  delete base.slug;
  delete base.canonicalUrl;
  delete base.statusDisplay;
  delete base.parentDocumentId;
  delete base.internalName;
  delete base.publicTitle;
  delete base.ogUrl;
  delete base.localizedSlugs;

  return {
    ...base,
    title: title.trim() || "Untitled page",
    description: typeof base.description === "string" ? base.description : "",
    background: base.background === "mist" ? "mist" : "white",
  } as NonNullable<PageBuilderData["root"]["props"]>;
}

/**
 * Applies optional locale-specific text overrides onto a single shared layout.
 * Never duplicates layout structure per language.
 */
export function applyLocaleOverrides(
  nodes: PuckNode[],
  translations: unknown,
  locale: string,
): PuckNode[] {
  if (!locale || locale === "en" || !translations || typeof translations !== "object") {
    return nodes;
  }
  const byLocale = (translations as Record<string, unknown>)[locale];
  if (!byLocale || typeof byLocale !== "object") return nodes;
  const fieldsMap = (byLocale as { fields?: Record<string, Record<string, unknown>> }).fields;
  if (!fieldsMap || typeof fieldsMap !== "object") return nodes;

  const walk = (list: PuckNode[], depth: number): PuckNode[] => {
    if (depth > MAX_WALK_DEPTH) return list;
    return list.map((node) => {
      const props = (node.props ?? {}) as Record<string, unknown>;
      const id = typeof props.id === "string" ? props.id : "";
      const override = id ? fieldsMap[id] : undefined;
      const nextProps: Record<string, unknown> = override ? { ...props, ...override } : { ...props };

      const slotNames = pageBuilderComponentSlots[String(node.type)] ?? [];
      for (const slot of slotNames) {
        if (Array.isArray(nextProps[slot])) {
          nextProps[slot] = walk(nextProps[slot] as PuckNode[], depth + 1);
        }
      }
      return { ...node, props: nextProps } as PuckNode;
    });
  };

  return walk(nodes, 0);
}

/**
 * Slugifies an internal reusable identifier safely.
 */
export function toReusableSlug(input: string, suffix?: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "reusable";
  return suffix ? `${base}-${suffix}` : base;
}

/**
 * Ensures any arbitrary node array is wrapped as a valid PageBuilderData envelope
 * for uniform editing, previewing, validation, and revision comparison.
 */
export function ensureEnvelope(
  data: unknown,
  fallbackTitle = "Reusable item",
): PageBuilderData {
  if (
    data
    && typeof data === "object"
    && "root" in data
    && "content" in data
    && Array.isArray((data as PageBuilderData).content)
  ) {
    return data as PageBuilderData;
  }
  if (Array.isArray(data)) {
    return {
      root: { props: { title: fallbackTitle, description: "", background: "white" } },
      content: data as PuckNode[],
    };
  }
  return {
    root: { props: { title: fallbackTitle, description: "", background: "white" } },
    content: [],
  };
}

