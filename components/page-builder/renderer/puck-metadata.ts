import type { Metadata } from "next";
import type { PublishedPuckPage } from "@/services/information-puck-public.service";
import { seoService } from "@/services/seo.service";

export async function puckPageMetadata(page: PublishedPuckPage, fallbackPath: string): Promise<Metadata> {
  return seoService.resolveInformationPageMetadata({
    canonicalPath: fallbackPath,
    title: page.data.root.props?.title,
    description: page.data.root.props?.description,
    pageSettings: page.pageSettings,
  });
}
