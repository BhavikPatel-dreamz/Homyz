const CANONICAL_LANDING_ROUTES: Readonly<Record<string, string>> = {
  "cancellation-and-refunds": "/cancellation-policy",
  "trust-and-safety": "/safety",
};

/** Canonical discovery links shared by fallback pages and Puck blocks. */
export function informationCardPath(card: { slug: string; kind?: string; audience?: string; categorySlug?: string }, root = "/help"): string {
  if (card.kind === "POLICY") return `/policies/${card.slug}`;
  if (card.kind === "LANDING") return CANONICAL_LANDING_ROUTES[card.slug] ?? `/${card.slug}`;
  if (!card.kind) return `${card.audience === "HOST" ? "/hosting-resources" : root}/${card.slug}`;
  const base = card.audience === "HOST" ? "/hosting-resources" : "/help";
  return card.categorySlug ? `${base}/${card.categorySlug}/${card.slug}` : `${root}/${card.slug}`;
}
