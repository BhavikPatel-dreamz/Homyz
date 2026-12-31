import type { Metadata } from "next";
import type { PublishedPuckPage } from "@/services/information-puck-public.service";
import { seoService } from "@/services/seo.service";

export async function puckPageMetadata(page: PublishedPuckPage, fallbackPath: string): Promise<Metadata> {
  const canonicalPath = page.locale !== "en" && page.localizedPaths[page.locale] && !page.isFallback ? page.localizedPaths[page.locale] : page.canonicalPath || fallbackPath;
  const metadata = await seoService.resolveInformationPageMetadata({
    canonicalPath,
    title: page.data.root.props?.title,
    description: page.data.root.props?.description,
    pageSettings: page.pageSettings,
    forceNoIndex: page.isFallback,
  });
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "https://homyz.com").replace(/\/$/, "");
  return {
    ...metadata,
    alternates: {
      ...metadata.alternates,
      canonical: `${baseUrl}${canonicalPath}`,
      languages: { en: `${baseUrl}${page.canonicalPath}`, ...Object.fromEntries(Object.entries(page.localizedPaths).map(([locale, path]) => [locale, `${baseUrl}${path}`])) },
    },
  };
}
