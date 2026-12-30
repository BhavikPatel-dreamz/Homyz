import { redirect } from "next/navigation";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";

export default async function PuckDraftsIndexPage() {
  await requirePagePermission(PERMISSIONS.CMS_VIEW, "/admin/information");
  redirect("/admin/information");
}
