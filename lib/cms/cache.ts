import { revalidatePath, revalidateTag } from "next/cache";
import { incrCounter } from "@/lib/redis/cache";
import { CACHE_KEYS } from "@/lib/redis/keys";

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
    // Invalidate affected frontend pages
    switch (type) {
      case "HOMEPAGE_BANNER":
      case "HERO_SECTION":
      case "FEATURED_CITIES":
        // Homepage discovery has its own Redis cache. A scoped version bump
        // makes every process resolve a fresh entry without scanning or
        // clearing unrelated discovery keys.
        await incrCounter(CACHE_KEYS.FEATURED_DESTINATIONS_VER());
        revalidatePath("/");
        break;
      case "FEATURED_LISTINGS":
      case "PROPERTY_COLLECTION":
      case "PROMOTIONAL_CAMPAIGN":
        // These published CMS documents are projected into the homepage
        // discovery payload. Bump only that payload's version so drafts never
        // leak into an existing Redis response and no unrelated caches are
        // flushed.
        await incrCounter(CACHE_KEYS.HOMEPAGE_CMS_VER());
        revalidatePath("/");
        break;
      case "ANNOUNCEMENT_BAR":
        revalidatePath("/");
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
    console.warn("[cms-cache] Route cache revalidation warning:", err);
  }
}

/** Invalidate only the public discovery payload that projects homepage rows. */
export async function invalidateHomepagePropertySectionsCache() {
  try {
    await incrCounter(CACHE_KEYS.HOMEPAGE_CMS_VER());
    revalidatePath("/");
  } catch (err) {
    console.warn("[cms-cache] Homepage section cache revalidation warning:", err);
  }
}
