import type { Metadata } from "next";
import type { PublishedPuckPage } from "@/services/information-puck-public.service";
import { seoService } from "@/services/seo.service";
import { formatSeoTitle } from "@/lib/seo/seo-config";

export async function puckPageMetadata(page: PublishedPuckPage, fallbackPath: string): Promise<Metadata> {
  const settings = page.pageSettings;
  const rawTitle = settings?.effectiveSeoTitle || settings?.effectivePublicTitle || page.data.root.props?.title || "Homyz";
  const seoBundle = await seoService.getPublishedBundle();
  const title = formatSeoTitle(rawTitle, seoBundle.titleTemplate, seoBundle.siteName);
  const description = settings?.effectiveMetaDescription || page.data.root.props?.description || undefined;
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://homyz.com";
  const routePath = fallbackPath.replace(/^\//, "");
  const slug = settings?.effectiveSlug;
  // Slug settings contain the leaf slug; category/article routes keep their prefix.
  const publicPath = slug && !slug.includes("/") && routePath.includes("/")
    ? `${routePath.slice(0, routePath.lastIndexOf("/"))}/${slug}`
    : slug || routePath;
  const url = settings?.canonicalUrl || `${baseUrl}/${publicPath}`;
  return {
    title: { absolute: title },
    description,
    alternates: {
      canonical: url,
      languages: settings?.localizedSlugs
        ? Object.fromEntries(Object.entries(settings.localizedSlugs).map(([locale, slug]) => [locale, `${baseUrl}/${slug}`]))
        : undefined,
    },
    robots: {
      index: settings?.robotsIndex !== false && settings?.searchVisibility !== false && settings?.noindex !== true,
      follow: settings?.robotsFollow !== false && settings?.nofollow !== true,
    },
    openGraph: {
      title: settings?.effectiveOgTitle || title,
      description: settings?.effectiveOgDescription || description,
      url: settings?.ogUrl || url,
      type: "website",
    },
    twitter: {
      card: settings?.twitterCard === "SUMMARY" ? "summary" : "summary_large_image",
      title: settings?.effectiveOgTitle || title,
      description: settings?.effectiveOgDescription || description,
    },
  };
}
