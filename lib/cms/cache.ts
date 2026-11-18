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

    // Invalidate affected frontend pages
    switch (type) {
      case "HOMEPAGE_BANNER":
      case "HERO_SECTION":
      case "FEATURED_CITIES":
        // Homepage discovery is cached in Redis independently of the Next
        // route cache. Bump its scoped version so a publish/unpublish never
        // leaves an older destination selection visible until TTL expiry.
        await incrCounter(CACHE_KEYS.FEATURED_DESTINATIONS_VER());
        revalidatePath("/");
        break;
      case "FEATURED_LISTINGS":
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
    console.warn("[cms-cache] Cache revalidation warning:", err);
  }
}
