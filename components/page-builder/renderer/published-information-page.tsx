import { AppHeader } from "@/components/dashboard/app-header";
import { Footer } from "@/components/dashboard/footer";
import { informationPublicService } from "@/services/information-public.service";
import { informationCardPath } from "@/lib/information/paths";
import type { PageBuilderData } from "@/components/page-builder/types/data";
import { resolvePublishedPuckPage } from "@/services/information-puck-public.service";
import { PuckPublicClient } from "@/components/page-builder/renderer/puck-public-client";
import type { CmsResolutionContextValue } from "@/components/page-builder/components/cms-resolution-context";
import { JsonLdScript } from "@/components/seo/json-ld";
import "@/components/page-builder/page-builder.css";

function hasBlock(value: unknown, types: string[]): boolean {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some(item => hasBlock(item, types));
  const record = value as Record<string, unknown>;
  return (typeof record.type === "string" && types.includes(record.type)) || Object.values(record).some(item => hasBlock(item, types));
}

/** Render the currently published revision for an existing InformationDocument. */
export async function PublishedInformationPage({ documentId, locale, discoveryAudience, siteChrome = false }: { documentId: string; locale?: string; discoveryAudience?: "GUEST" | "HOST" | "PUBLIC"; siteChrome?: boolean }) {
  const page = await resolvePublishedPuckPage(documentId, locale);
  if (!page) return null;
  let data = page.data;
  // Supply database-backed discovery when an older landing layout has no article grid.
  // Editor-authored grids take precedence; persisted revision JSON stays untouched.
  if (discoveryAudience && !hasBlock(data.content, ["PopularArticles", "ResourceArticles"])) {
    const articles = await informationPublicService.listPublishedArticles(locale, discoveryAudience === "PUBLIC" ? undefined : discoveryAudience);
    if (articles.length) {
      const grid = { type: "PopularArticles", props: {
        id: "public-discovery-articles", heading: discoveryAudience === "HOST" ? "Hosting guidance" : "Featured guidance",
        audience: discoveryAudience === "PUBLIC" ? "ALL" : discoveryAudience, limit: 8, useLiveArticles: false,
        fallbackArticles: articles.map(article => ({ title: article.title, description: article.description ?? "", href: informationCardPath(article) })),
      } };
      const content = [...data.content];
      const footer = content.findIndex(node => node.type === "Footer");
      content.splice(footer < 0 ? content.length : footer, 0, grid as PageBuilderData["content"][number]);
      data = { ...data, content };
    }
  }
  const structuredData = page.pageSettings?.structuredData ? [page.pageSettings.structuredData] : [];

  return (
    <>
      <JsonLdScript data={structuredData} />
      {siteChrome && page.pageSettings?.headerVisible !== false && !hasBlock(data.content, ["Header"]) ? <AppHeader showBottomBorder /> : null}
      <PuckPublicClient
        data={data}
        resolution={page.resolution as CmsResolutionContextValue}
        globalSections={page.globalSections}
        pageSettings={page.pageSettings}
      />
      {siteChrome && page.pageSettings?.footerVisible !== false && !hasBlock(data.content, ["Footer"]) ? <Footer /> : null}
    </>
  );
}
