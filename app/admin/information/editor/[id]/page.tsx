import { notFound } from "next/navigation";

import { PuckEditorWorkspace } from "@/components/page-builder/editor/puck-editor-workspace";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";

export default async function PuckTestDraftPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_EDIT, "/admin/information/editor");
  const { id } = await params;
  if (!/^[a-z0-9-]{6,64}$/i.test(id)) notFound();
  return <PuckEditorWorkspace key={id} draftId={id} />;
}
