"use client";

import type { ReactNode } from "react";
import { SearchableComponentDrawer } from "./searchable-drawer";

export function ReusableSidebarDrawer({ children }: { children: ReactNode }) {
  return <SearchableComponentDrawer>{children}</SearchableComponentDrawer>;
}
