import { InformationManagementClient } from "@/components/admin/information/information-management-client";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";

export default async function InformationEditorPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_VIEW, "/admin/information");
  const { id } = await params;
  return <InformationManagementClient initialEditorId={id} />;
}
