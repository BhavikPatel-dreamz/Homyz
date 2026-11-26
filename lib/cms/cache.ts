import { revalidatePath, revalidateTag } from "next/cache";
import { deleteCacheByPattern, incrCounter } from "@/lib/redis/cache";
import { CACHE_KEYS } from "@/lib/redis/keys";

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
    deleteCacheByPattern("homyz:home:*"),
  ];

  if (options.featuredDestinations) {
    operations.push(incrCounter(CACHE_KEYS.FEATURED_DESTINATIONS_VER()));
  }

  try {
    await Promise.all(operations);
    // The homepage route is intentionally dynamic, but this also clears any
    // Next.js client/router route entry created before the CMS mutation.
    revalidatePath("/");
    revalidatePath("/listings");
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
    revalidateTag("cms-content", "max");
    revalidateTag(`cms-${type.toLowerCase()}`, "max");
    if (slug) {
      revalidateTag(`cms-${type.toLowerCase()}-${slug}`, "max");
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
        if (slug) {
          revalidatePath(`/${slug}`);
        }
        break;
      case "FAQ_ITEM":
      case "FAQ_CATEGORY":
        revalidatePath("/help");
        break;
      case "NAVIGATION_CONFIG":
      case "FOOTER_CONFIG":
        revalidatePath("/", "layout");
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
