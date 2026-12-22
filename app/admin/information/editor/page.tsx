import { AdminShell } from "@/components/admin/admin-shell";
import { PuckDraftsClient } from "@/components/page-builder/editor/puck-drafts-client";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";

export const metadata = {
  title: "Visual Page Builder | Information | Homyz",
  description: "Manage database-backed Puck visual page drafts in Information Management.",
};

export default async function PuckDraftsIndexPage() {
  await requirePagePermission(PERMISSIONS.CMS_VIEW, "/admin/information/editor");
  return (
    <AdminShell>
      <PuckDraftsClient />
    </AdminShell>
  );
}

