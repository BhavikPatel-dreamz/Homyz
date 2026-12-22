import { notFound } from "next/navigation";

import { PuckPreviewClient } from "@/components/page-builder/renderer/puck-preview-client";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";

export default async function PuckTestDraftPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW, "/admin/information/editor");
  const { id } = await params;
  if (!/^[a-z0-9-]{6,64}$/i.test(id)) notFound();
  return <PuckPreviewClient draftId={id} />;
}
