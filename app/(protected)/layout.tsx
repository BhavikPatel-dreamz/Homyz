import type { Metadata } from "next";
import type { ReactNode } from "react";
import { requirePageUser } from "@/lib/permissions/page-guards";
import { ProtectedShell } from "./protected-shell";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function ProtectedLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requirePageUser();

  return <ProtectedShell>{children}</ProtectedShell>;
}
