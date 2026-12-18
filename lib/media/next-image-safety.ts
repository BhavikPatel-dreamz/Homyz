const OPTIMIZABLE_EXACT_HOSTS = new Set([
  "images.unsplash.com",
  "via.placeholder.com",
]);

const OPTIMIZABLE_SUFFIX_HOSTS = [
  ".amazonaws.com",
  ".cloudfront.net",
  ".dynamicdreamz.net",
  ".googleusercontent.com",
];

/**
 * Returns true when Next.js `<Image>` optimization can safely process the URL
 * according to `next.config.ts` localPatterns and remotePatterns.
 */
export function isNextImageOptimizable(src: string | null | undefined): boolean {
  if (!src) return false;
  if (src.startsWith("/")) {
    return src.startsWith("/images/") || src.startsWith("/uploads/");
  }
  if (!src.startsWith("http://") && !src.startsWith("https://")) {
    return false;
  }
  try {
    const { hostname } = new URL(src);
    const lower = hostname.toLowerCase();
    if (OPTIMIZABLE_EXACT_HOSTS.has(lower)) return true;
    return OPTIMIZABLE_SUFFIX_HOSTS.some((suffix) => lower.endsWith(suffix));
  } catch {
    return false;
  }
}

