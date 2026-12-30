import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { resolvePublishedPuckPage } from "@/services/information-puck-public.service";
import { PuckPublicClient } from "@/components/page-builder/renderer/puck-public-client";
import type { CmsResolutionContextValue } from "@/components/page-builder/components/cms-resolution-context";
import { JsonLdScript } from "@/components/seo/json-ld";
import { cache } from "react";
import "@/components/page-builder/page-builder.css";

const getPublishedPage = cache(resolvePublishedPuckPage);

export async function generateMetadata({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ locale?: string }> }): Promise<Metadata> {
  const databaseUrl = process.env.DATABASE_URL;
  if (process.env.HOMYZ_ISOLATED_PREVIEW !== "1" || !databaseUrl || new URL(databaseUrl).pathname !== "/homyz_puck_phase12") return { title: "Not Found" };
  const { id } = await params;
  if (!/^[a-z0-9-]{6,64}$/i.test(id)) return { title: "Not Found" };
  const { locale = "en" } = await searchParams;
  const page = await getPublishedPage(id, locale);
  if (!page) return { title: "Not Found" };

  const settings = page.pageSettings;
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://homyz.com";
  const canonicalUrl = settings?.canonicalUrl || (settings?.effectiveSlug ? `${baseUrl}/${locale}/${settings.effectiveSlug}` : `${baseUrl}/${locale}/puck/${id}`);

  return {
    title: settings?.effectiveSeoTitle || settings?.effectivePublicTitle || page.data.root.props?.title || "Homyz",
    description: settings?.effectiveMetaDescription || page.data.root.props?.description || undefined,
    openGraph: {
      title: settings?.effectiveOgTitle || settings?.effectiveSeoTitle || settings?.effectivePublicTitle || page.data.root.props?.title || "Homyz",
      description: settings?.effectiveOgDescription || settings?.effectiveMetaDescription || page.data.root.props?.description || undefined,
      url: canonicalUrl,
      type: "website",
      locale: locale,
      siteName: "Homyz",
    },
    twitter: {
      card: settings?.twitterCard === "SUMMARY" ? "summary" : "summary_large_image",
      title: settings?.effectiveOgTitle || settings?.effectiveSeoTitle || settings?.effectivePublicTitle || page.data.root.props?.title || "Homyz",
      description: settings?.effectiveOgDescription || settings?.effectiveMetaDescription || page.data.root.props?.description || undefined,
    },
    robots: {
      index: settings?.robotsIndex !== false && settings?.searchVisibility !== false && settings?.noindex !== true,
      follow: settings?.robotsFollow !== false && settings?.nofollow !== true,
    },
    alternates: {
      canonical: canonicalUrl,
      languages: settings?.hreflangLinks?.reduce((acc, link) => {
        acc[link.locale] = link.href;
        return acc;
      }, {} as Record<string, string>) || {},
    },
  };
}

export default async function PuckPublicFixturePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ locale?: string }> }) {
  const databaseUrl = process.env.DATABASE_URL;
  if (process.env.HOMYZ_ISOLATED_PREVIEW !== "1" || !databaseUrl || new URL(databaseUrl).pathname !== "/homyz_puck_phase12") notFound();
  const { id } = await params;
  if (!/^[a-z0-9-]{6,64}$/i.test(id)) notFound();
  const { locale = "en" } = await searchParams;
  const page = await getPublishedPage(id, locale);
  if (!page) notFound();

  const settings = page.pageSettings;

  // Build structured data
  const structuredData = settings?.structuredData ? [settings.structuredData] : [];

  return (
    <>
      <JsonLdScript data={structuredData} />
      <PuckPublicClient
        data={page.data}
        resolution={page.resolution as CmsResolutionContextValue}
        globalSections={page.globalSections}
        pageSettings={settings}
      />
    </>
  );
}
