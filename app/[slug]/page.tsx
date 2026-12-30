import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cmsPublicService } from "@/services/cms-public.service";
import { seoService } from "@/services/seo.service";
import { JsonLdScript } from "@/components/seo/json-ld";
import { buildStaticPageJsonLd } from "@/lib/seo/structured-data";
import { CmsContentTypeEnum } from "@/generated/prisma/enums";
import type { StaticPagePayload } from "@/lib/cms/content-types";
import { StaticPageClient } from "./static-page-client";
import { prisma } from "@/lib/db/prisma";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { SupportLandingPage } from "@/components/information/support-pages";
import { informationPublicService } from "@/services/information-public.service";
import { PublishedInformationPage } from "@/components/page-builder/renderer/published-information-page";
import { resolvePublishedPuckPage } from "@/services/information-puck-public.service";
import { puckPageMetadata } from "@/components/page-builder/renderer/puck-metadata";
import { EditorialLandingPage } from "@/components/information/editorial-landing-page";

const editorialSlugs = new Set(["host-experiences", "host-services", "find-a-co-host", "neighborhood-support", "accessibility-support", "newsroom", "careers"]);

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ preview?: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  if (editorialSlugs.has(slug)) {
    const document = await informationPublicService.getPublishedLanding(slug);
    if (document) {
      const puck = await resolvePublishedPuckPage(document.id);
      if (puck) return puckPageMetadata(puck, `/${slug}`);
    }
    return seoService.resolveInformationPageMetadata({
      canonicalPath: `/${slug}`,
      title: document?.title ?? slug,
      description: document?.description,
      forceNoIndex: !document,
    });
  }
  const informationDocument = await prisma.informationDocument.findUnique({ where: { slug: slug.toLowerCase() }, select: { id: true } });
  if (informationDocument) {
    const puck = await resolvePublishedPuckPage(informationDocument.id);
    if (puck) return puckPageMetadata(puck, `/${slug}`);
  }
  const item = await cmsPublicService.getPublishedContent<StaticPagePayload>(
    CmsContentTypeEnum.STATIC_PAGE,
    slug.toLowerCase(),
    "en"
  );

  return seoService.resolveStaticCmsPageMetadata({ slug, item });
}

export default async function StaticPageRoute({ params, searchParams }: PageProps) {
  const { slug } = await params;
  if (editorialSlugs.has(slug)) {
    const document = await informationPublicService.getPublishedLanding(slug);
    if (!document) notFound();
    const puckPage = await PublishedInformationPage({ documentId: document.id });
    if (puckPage) return puckPage;
    return <EditorialLandingPage document={document} />;
  }
  const informationDocument = await prisma.informationDocument.findUnique({
    where: { slug: slug.toLowerCase() },
    select: { id: true },
  });
  if (informationDocument) {
    const puckPage = await PublishedInformationPage({ documentId: informationDocument.id });
    if (puckPage) return puckPage;
  }
  const search = searchParams ? await searchParams : {};
  const isPreview = search?.preview === "true";

  // 1. Check for published static page
  const item = await cmsPublicService.getPublishedContent<StaticPagePayload>(
    CmsContentTypeEnum.STATIC_PAGE,
    slug.toLowerCase(),
    "en"
  );

  if (item) {
    const bundle = await seoService.getPublishedBundle();
    const jsonLd = buildStaticPageJsonLd({
      bundle,
      path: `/${item.slug || slug}`,
      title: item.payload.metaTitle || item.title,
      description: item.payload.metaDescription || item.payload.heroSubtitle || bundle.defaultMetaDescription,
    });
    return (
      <>
        <JsonLdScript data={jsonLd} />
        <StaticPageClient
          slug={item.slug || slug}
          title={item.title}
          payload={item.payload}
          publishedAt={item.publishedAt ? item.publishedAt.toISOString() : undefined}
          isPreview={false}
        />
      </>
    );
  }

  // 2. If not published and preview is requested, check for draft version
  if (isPreview) {
    await requirePagePermission(PERMISSIONS.CMS_PREVIEW, `/${slug}`);
    const draftContent = await prisma.cmsContent.findFirst({
      where: {
        type: CmsContentTypeEnum.STATIC_PAGE,
        slug: slug.toLowerCase(),
      },
      include: {
        versions: {
          orderBy: { versionNumber: "desc" },
          take: 1,
        },
      },
    });

    if (draftContent && draftContent.versions.length > 0) {
      const draftVersion = draftContent.versions[0];
      return (
        <StaticPageClient
          slug={draftContent.slug || slug}
          title={draftContent.title}
          payload={draftVersion.payload as unknown as StaticPagePayload}
          publishedAt={draftVersion.createdAt.toISOString()}
          isPreview={true}
        />
      );
    }
  }

  // 3. Not found
  notFound();
}

