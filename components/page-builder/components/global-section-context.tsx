"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Config } from "@puckeditor/core";
import type { PageBuilderData } from "../types/data";

export type ResolvedGlobalSectionClient = {
  id: string;
  slug: string;
  title: string;
  status: string;
  version: number;
  publishedRevisionId: string | null;
  hasUnpublishedChanges: boolean;
  isDraftPreview: boolean;
  nodes: PageBuilderData["content"];
};

export type GlobalSectionResolutionValue = {
  mode: "public" | "admin_preview";
  sections: Record<string, ResolvedGlobalSectionClient>;
  onDetach?: (nodeId: string, globalSectionId: string) => void;
  onViewUsage?: (globalSectionId: string) => void;
  config?: Config;
};

const GlobalSectionContext = createContext<GlobalSectionResolutionValue | null>(null);

export function GlobalSectionResolutionProvider({
  value,
  children,
}: {
  value: GlobalSectionResolutionValue;
  children: ReactNode;
}) {
  return <GlobalSectionContext.Provider value={value}>{children}</GlobalSectionContext.Provider>;
}

export function useGlobalSectionContext() {
  return useContext(GlobalSectionContext);
}

