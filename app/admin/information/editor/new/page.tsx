import { SAMPLE_TEMPLATE_IDS, type SampleTemplateId } from "@/components/page-builder/config/sample-templates";
import { PuckEditorWorkspace } from "@/components/page-builder/editor/puck-editor-workspace";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";

export const metadata = {
  title: "Visual Page Builder | New Draft | Homyz",
  description: "Create a database-backed visual page draft in the native Puck editor.",
};

export default async function NewPuckTestDraftPage({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_CREATE, "/admin/information/editor/new");
  const { template } = await searchParams;
  const resolvedTemplate = (SAMPLE_TEMPLATE_IDS as readonly string[]).includes(template ?? "")
    ? (template as SampleTemplateId)
    : "blank";
  return <PuckEditorWorkspace draftId={null} templateId={resolvedTemplate} />;
}
