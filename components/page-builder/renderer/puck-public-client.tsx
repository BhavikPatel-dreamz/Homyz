"use client";

import { Render } from "@puckeditor/core";
import { pageBuilderConfig } from "../config/page-builder-config";
import type { PageBuilderData } from "../types/data";
import { CmsResolutionProvider, type CmsResolutionContextValue } from "../components/cms-resolution-context";

export function PuckPublicClient({ data, resolution }: { data: PageBuilderData; resolution: CmsResolutionContextValue }) {
  return <CmsResolutionProvider value={resolution}><Render config={pageBuilderConfig} data={data} /></CmsResolutionProvider>;
}
