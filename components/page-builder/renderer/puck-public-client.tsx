"use client";

import { Render } from "@puckeditor/core";
import { pageBuilderConfig } from "../config/page-builder-config";
import type { PageBuilderData } from "../types/data";
import { CmsResolutionProvider, type CmsResolutionContextValue } from "../components/cms-resolution-context";
import {
  GlobalSectionResolutionProvider,
  type ResolvedGlobalSectionClient,
} from "../components/global-section-context";
import type { EffectivePageSettings } from "@/services/page-settings-public.service";

export function PuckPublicClient({
  data,
  resolution,
  globalSections = {},
  pageSettings,
}: {
  data: PageBuilderData;
  resolution: CmsResolutionContextValue;
  globalSections?: Record<string, ResolvedGlobalSectionClient>;
  pageSettings?: EffectivePageSettings | null;
}) {
  const contentWidth = {
    NARROW: "narrow",
    STANDARD: "standard",
    WIDE: "wide",
    FULL: "full",
  } as const;
  const rootProps = data.root.props;
  const renderData: PageBuilderData = pageSettings && rootProps ? {
    ...data,
    root: {
      ...data.root,
      props: {
        ...rootProps,
        direction: pageSettings.effectiveLocale === "ar" ? "rtl" : "ltr",
        contentWidth: contentWidth[pageSettings.contentWidth as keyof typeof contentWidth] ?? rootProps.contentWidth,
        backgroundColor: pageSettings.pageBackground ?? rootProps.backgroundColor,
        sectionSpacing: pageSettings.sectionSpacing === "COMPACT" || pageSettings.sectionSpacing === "SPACIOUS" ? pageSettings.sectionSpacing : "COMFORTABLE",
      },
    },
    content: data.content.filter((item) =>
      (pageSettings.headerVisible || item.type !== "Header") &&
      (pageSettings.footerVisible || item.type !== "Footer") &&
      (pageSettings.breadcrumbVisible || item.type !== "Breadcrumb")
    ),
  } : data;
  const effectiveLocale = pageSettings?.effectiveLocale ?? "en";
  const direction = effectiveLocale === "ar" ? "rtl" : "ltr";
  return (
    <div dir={direction} lang={effectiveLocale} className="homyz-puck-public-root">
      <CmsResolutionProvider value={resolution}>
        <GlobalSectionResolutionProvider value={{ mode: "public", sections: globalSections, config: pageBuilderConfig }}>
          <Render config={pageBuilderConfig} data={renderData} />
        </GlobalSectionResolutionProvider>
      </CmsResolutionProvider>
    </div>
  );
}
