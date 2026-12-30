import { notFound } from "next/navigation";

import { PuckEditorWorkspace } from "@/components/page-builder/editor/puck-editor-workspace";
import { prisma } from "@/lib/db/prisma";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";

export default async function UnifiedPageEditorRoute({ params }: { params: Promise<{ id: string }> }) {
  await requirePagePermission(PERMISSIONS.CMS_EDIT, "/admin/information");
  const { id } = await params;
  if (!/^[a-z0-9-]{6,64}$/i.test(id)) notFound();

  const doc = await prisma.informationDocument.findUnique({
    where: { id },
    select: {
      id: true,
      slug: true,
      kind: true,
      audience: true,
      status: true,
      sourceDocumentNumber: true,
      translations: { select: { locale: true, title: true }, orderBy: { locale: "asc" } },
      categories: { take: 1, select: { category: { select: { slug: true } } } },
    },
  });

  // Allow legacy local/test drafts if no canonical document row exists.
  if (!doc) {
    return <PuckEditorWorkspace key={id} draftId={id} />;
  }

  return <PuckEditorWorkspace key={id} draftId={id} />;
}
