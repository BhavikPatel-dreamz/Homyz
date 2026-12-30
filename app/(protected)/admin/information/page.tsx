import { PagesManagementClient } from "@/components/admin/information/pages-management-client";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";

export const metadata = {
  title: "Pages | Admin | Homyz",
  description: "Manage Homyz help, hosting, policy, and visual pages.",
};

export default async function AdminInformationManagementPage() {
  await requirePagePermission(PERMISSIONS.CMS_VIEW, "/admin/information");
  return <PagesManagementClient />;
}
