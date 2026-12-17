import { InformationManagementClient } from "@/components/admin/information/information-management-client";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";

export const metadata = {
  title: "Information Management | Admin | Homyz",
  description: "Manage draft, review and approved Homyz help and policy information.",
};

export default async function AdminInformationManagementPage() {
  await requirePagePermission(PERMISSIONS.CMS_VIEW, "/admin/information");
  return <InformationManagementClient />;
}
