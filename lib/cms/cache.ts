import { revalidatePath, revalidateTag } from "next/cache";
import { deleteCacheByPattern, incrCounter } from "@/lib/redis/cache";
import { CACHE_KEYS } from "@/lib/redis/keys";

/**
 * Cache mutations may also be run by a scheduler or an integration test, both
 * of which are outside Next's route/server-action revalidation context. The
 * Redis namespace bump remains authoritative in those environments; attempting
 * to call Next's APIs would otherwise turn an already committed CMS mutation
 * into a false failure. Real Next cache failures still propagate.
 */
function isMissingNextRevalidationContext(error: unknown) {
  return error instanceof Error && error.message.includes("static generation store missing");
}

function revalidatePathWhenAvailable(path: string, type?: "page" | "layout") {
  try {
    revalidatePath(path, type);
  } catch (error) {
    if (isMissingNextRevalidationContext(error)) {
      console.warn(`[cms-cache] Next route cache revalidation skipped outside a Next request: ${path}`);
      return;
    }
    throw error;
  }
}

function revalidateTagWhenAvailable(tag: string) {
  try {
    revalidateTag(tag, "max");
  } catch (error) {
    if (isMissingNextRevalidationContext(error)) {
      console.warn(`[cms-cache] Next data cache revalidation skipped outside a Next request: ${tag}`);
      return;
    }
    throw error;
  }
}

/**
 * Makes every public homepage variant stale after a published homepage
 * mutation. The namespace bump is the authoritative operation: requests that
 * began before it can only repopulate the old versioned key. The narrow
 * pattern delete additionally clears L1/Redis entries immediately, without
 * touching listing, booking, or user caches.
 */
export async function invalidateHomepageCache(options: { featuredDestinations?: boolean } = {}) {
  const operations: Promise<void>[] = [
    incrCounter(CACHE_KEYS.HOMEPAGE_CMS_VER()),
    incrCounter(CACHE_KEYS.SEO_SITEMAP_VER()),
    deleteCacheByPattern("homyz:home:*"),
    deleteCacheByPattern("homyz:cms:sitemap:doc:*"),
  ];

  if (options.featuredDestinations) {
    operations.push(incrCounter(CACHE_KEYS.FEATURED_DESTINATIONS_VER()));
  }

  try {
    await Promise.all(operations);
    // The homepage route is intentionally dynamic, but this also clears any
    // Next.js client/router route entry created before the CMS mutation.
    revalidatePathWhenAvailable("/");
    revalidatePathWhenAvailable("/listings");
    revalidatePathWhenAvailable("/sitemap.xml");
  } catch (err) {
    console.error("[cms-cache] Homepage cache invalidation failed after a published mutation:", err);
    throw err;
  }
}

/**
 * Perform targeted cache invalidation when CMS content is published, unpublished, or rolled back.
 * Never flushes unrelated application routes or bookings.
 */
export async function invalidateCmsCache(type: string, slug?: string | null) {
  try {
    // Invalidate global CMS cache tag
    revalidateTagWhenAvailable("cms-content");
    revalidateTagWhenAvailable(`cms-${type.toLowerCase()}`);
    if (slug) {
      revalidateTagWhenAvailable(`cms-${type.toLowerCase()}-${slug}`);
    }

  } catch (err) {
    // Tag invalidation is supplementary here: the homepage's Redis cache is
    // keyed by a version counter below, so a tag failure must not prevent the
    // authoritative public data from being refreshed.
    console.warn("[cms-cache] Tag revalidation warning:", err);
  }

  try {
    // Invalidate affected frontend pages. Only callers that have already
    // changed published state reach this function; draft saves never do.
    switch (type) {
      case "HOMEPAGE_BANNER":
      case "HERO_SECTION":
      case "FEATURED_CITIES":
      case "FEATURED_LISTINGS":
      case "PROPERTY_COLLECTION":
      case "PROMOTIONAL_CAMPAIGN":
      case "ANNOUNCEMENT_BAR":
        await invalidateHomepageCache({
          featuredDestinations: type === "HOMEPAGE_BANNER" || type === "HERO_SECTION" || type === "FEATURED_CITIES",
        });
        break;
      case "STATIC_PAGE":
        await Promise.all([
          incrCounter(CACHE_KEYS.SEO_SITEMAP_VER()),
          deleteCacheByPattern("homyz:cms:sitemap:doc:*"),
        ]);
        if (slug) {
          revalidatePathWhenAvailable(`/${slug}`);
        }
        revalidatePathWhenAvailable("/sitemap.xml");
        break;
      case "FAQ_ITEM":
      case "FAQ_CATEGORY":
        revalidatePathWhenAvailable("/help");
        break;
      case "NAVIGATION_CONFIG":
        revalidatePathWhenAvailable("/", "layout");
        break;
      case "FOOTER_CONFIG":
        await invalidateFooterCache();
        break;
      default:
        break;
    }
  } catch (err) {
    console.error("[cms-cache] Route cache invalidation failed after a published mutation:", err);
    throw err;
  }
}

/** Invalidate only the public discovery payload that projects homepage rows. */
export async function invalidateHomepagePropertySectionsCache() {
  return invalidateHomepageCache();
}

/**
 * Invalidate only cached SEO defaults / page overrides and the specific
 * public routes whose metadata changed. Never clears unrelated caches.
 */
export async function invalidateSeoCache(options: { paths?: string[]; includeRootLayout?: boolean } = {}) {
  try {
    await Promise.all([
      incrCounter(CACHE_KEYS.SEO_CONFIG_VER()),
      incrCounter(CACHE_KEYS.SEO_SITEMAP_VER()),
      deleteCacheByPattern("homyz:cms:seo:bundle:*"),
      deleteCacheByPattern("homyz:cms:sitemap:doc:*"),
    ]);
  } catch (err) {
    console.warn("[cms-cache] SEO Redis version bump warning:", err);
  }

  try {
    revalidateTagWhenAvailable("cms-seo");
    revalidateTagWhenAvailable("cms-sitemap");
    revalidatePathWhenAvailable("/sitemap.xml");
    revalidatePathWhenAvailable("/robots.txt");
    if (options.includeRootLayout) {
      revalidateTagWhenAvailable("app-settings");
      revalidatePathWhenAvailable("/", "layout");
    }
    const uniquePaths = [...new Set((options.paths || []).map((p) => p.trim()).filter((p) => p.startsWith("/")))];
    for (const path of uniquePaths) {
      revalidatePathWhenAvailable(path);
    }
  } catch (err) {
    console.warn("[cms-cache] SEO Next.js cache revalidation warning:", err);
  }
}

/**
 * Invalidate published footer caches across L1, Redis, Next.js tags, and
 * client/host layouts when a footer publish/rollback/reset occurs.
 */
export async function invalidateFooterCache() {
  try {
    await Promise.all([
      incrCounter(CACHE_KEYS.FOOTER_CONFIG_VER()),
      deleteCacheByPattern("homyz:cms:footer:bundle:*"),
    ]);
  } catch (err) {
    console.warn("[cms-cache] Footer Redis version bump warning:", err);
  }

  try {
    revalidateTagWhenAvailable("cms-footer");
    revalidatePathWhenAvailable("/", "layout");
    revalidatePathWhenAvailable("/host", "layout");
  } catch (err) {
    console.warn("[cms-cache] Footer Next.js cache revalidation warning:", err);
  }
}
