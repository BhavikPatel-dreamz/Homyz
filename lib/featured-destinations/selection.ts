export type DestinationSelectionMode = "AUTOMATIC" | "MANUAL" | "HYBRID";

export type SelectableDestination = { key: string };

/** Pure selection policy used by the homepage resolver and unit tests. */
export function selectFeaturedDestinations<T extends SelectableDestination>(input: {
  mode: DestinationSelectionMode;
  maxDestinations: number;
  pinned: T[];
  automatic: T[];
}): T[] {
  const max = Math.max(1, input.maxDestinations);
  const uniquePinned: T[] = [];
  const pinnedKeys = new Set<string>();
  for (const item of input.pinned) {
    if (!pinnedKeys.has(item.key)) {
      pinnedKeys.add(item.key);
      uniquePinned.push(item);
    }
  }
  if (input.mode === "MANUAL") return uniquePinned.slice(0, max);
  if (input.mode === "AUTOMATIC") return input.automatic.slice(0, max);
  return [...uniquePinned, ...input.automatic.filter((item) => !pinnedKeys.has(item.key))].slice(0, max);
}
