import { notFound } from "next/navigation";

import { PuckPreviewClient } from "@/components/page-builder/renderer/puck-preview-client";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { HomepagePuckDraftPreview } from "@/components/page-builder/renderer/homepage-puck-preview";
import { HOMEPAGE_PUCK_DOCUMENT_ID } from "@/lib/page-builder/homepage-puck";

export default async function PuckTestDraftPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW, "/admin/information/editor");
  const { id } = await params;
  if (!/^[a-z0-9-]{6,64}$/i.test(id)) notFound();
  if (id === HOMEPAGE_PUCK_DOCUMENT_ID) return <HomepagePuckDraftPreview />;
  return <PuckPreviewClient draftId={id} />;
}
