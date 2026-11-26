import { SeoManagementClient } from "@/components/admin/cms/seo-management-client";

export const metadata = {
  title: "SEO Management | Admin CMS | Homyz",
  description:
    "Manage global SEO defaults, per-page search metadata, indexing preferences, and social sharing cards.",
};

export default function AdminCmsSeoPage() {
  return <SeoManagementClient />;
}

