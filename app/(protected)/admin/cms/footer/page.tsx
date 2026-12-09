import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { cmsFooterService } from "@/services/cms-footer.service";
import { FooterManagementClient } from "@/components/admin/cms/footer-management-client";
import type { FooterAdminResponse } from "@/components/admin/cms/footer/types";

export const metadata = {
  title: "Footer Management | Admin CMS | Homyz",
  description:
    "Configure dynamic footer columns, links, social channels, legal info, and display settings.",
};

export default async function AdminFooterManagementPage() {
  await requirePagePermission(PERMISSIONS.CMS_VIEW);
  const rawState = await cmsFooterService.getDraftFooter("en");
  const initialState: FooterAdminResponse = {
    ...rawState,
    updatedAt: rawState.updatedAt ? rawState.updatedAt.toISOString() : null,
    publishedAt: rawState.publishedAt ? rawState.publishedAt.toISOString() : null,
    versions: rawState.versions.map((v) => ({
      ...v,
      createdAt: v.createdAt.toISOString(),
    })),
  };

  return <FooterManagementClient initialState={initialState} />;
}
