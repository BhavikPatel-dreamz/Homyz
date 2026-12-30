import type { Metadata } from "next";
import { Suspense } from "react";
import { ReusableLibraryClient } from "@/components/page-builder/editor/reusable-library-client";

export const metadata: Metadata = {
  title: "Templates & Global Sections | Information | Homyz",
};

export default function ReusableLibraryPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-zinc-500">Loading reusable library…</div>}>
      <ReusableLibraryClient />
    </Suspense>
  );
}

