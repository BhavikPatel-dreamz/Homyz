"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { CmsResolvedItem } from "../types/cms-source";

export type CmsResolutionContextValue = {
  mode: "admin" | "public";
  sources: Record<string, CmsResolvedItem[]>;
};

const context = createContext<CmsResolutionContextValue | null>(null);

export function CmsResolutionProvider({ value, children }: { value: CmsResolutionContextValue; children: ReactNode }) {
  return <context.Provider value={value}>{children}</context.Provider>;
}

export function useCmsResolutionContext() {
  return useContext(context);
}
