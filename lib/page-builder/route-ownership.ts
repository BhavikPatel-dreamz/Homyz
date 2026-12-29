export const INFORMATION_LANDING_ROUTE_OWNERS: Readonly<Record<string, string>> = {
  home: "home",
  help: "help",
  "hosting-resources": "hosting-resources",
  about: "about",
  "become-a-host": "become-a-host",
  "contact-support": "contact-support",
  hosting: "hosting",
  safety: "trust-and-safety",
  "cancellation-policy": "cancellation-and-refunds",
};

/**
 * These literal routes resolve the published Information landing by canonical
 * slug and render its pinned Puck revision when available. Only that exact
 * document binding may use one of these reserved slugs.
 */
export function ownsReservedInformationLandingRoute(document: {
  slug: string;
  kind: string;
  pageSettings?: { slug: string | null } | null;
}, candidateSlug: string): boolean {
  const normalized = candidateSlug.trim().toLowerCase();
  return INFORMATION_LANDING_ROUTE_OWNERS[normalized] === document.slug
    && document.kind === "LANDING"
    && (!document.pageSettings?.slug || document.pageSettings.slug === normalized);
}
