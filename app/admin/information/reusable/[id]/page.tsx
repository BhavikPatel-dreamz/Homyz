import type { Metadata } from "next";
import { ReusableEditorClient } from "@/components/page-builder/editor/reusable-editor-client";

export const metadata: Metadata = {
  title: "Reusable Editor | Information | Homyz",
};

export default async function ReusableEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ReusableEditorClient id={id} />;
}

