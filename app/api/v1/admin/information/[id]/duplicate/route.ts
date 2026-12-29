import { apiHandler } from "@/lib/api/handler";
import { created } from "@/lib/api/response";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { AppError } from "@/lib/api/errors";
import { informationAdminService } from "@/services/information-admin.service";
import { informationPageLayoutService } from "@/services/information-page-layout.service";
import { prisma } from "@/lib/db/prisma";
import { convertInformationDocumentToPuck } from "@/lib/page-builder/information-migration";
import { loadLegacyDocument } from "@/services/information-puck-migration.service";

export const POST = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_CREATE);
  await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const { id } = await params;
  const existingDocument = await prisma.informationDocument.findUnique({ where: { id }, select: { id: true } });

  if (!existingDocument) {
    const source = await loadLegacyDocument(id);
    if (!source || !("legacyCmsSourceRows" in source)) {
      return created(await informationAdminService.duplicateDocument(actor, id));
    }
    const converted = convertInformationDocumentToPuck(source);
    if (converted.unsupportedBlocks.length) {
      throw AppError.validation(`This legacy page cannot be duplicated safely because it contains unsupported content: ${converted.unsupportedBlocks.join(", ")}`);
    }
    const title = `${String(converted.data.root.props?.title || "Untitled page").slice(0, 185)} copy`;
    converted.data.root.props = {
      ...converted.data.root.props,
      title,
      description: converted.data.root.props?.description ?? "",
      background: converted.data.root.props?.background ?? "white",
    };
    return created(await informationPageLayoutService.create(actor.id, {
      title,
      templateId: converted.templateId,
      data: converted.data,
      checkpoint: true,
    }));
  }

  const duplicate = await informationAdminService.duplicateDocument(actor, id);
  const workspace = await informationPageLayoutService.get(duplicate.id);
  if ("isVirtualSource" in workspace && workspace.isVirtualSource) {
    await informationPageLayoutService.save(actor.id, duplicate.id, {
      version: 0,
      data: workspace.data,
      checkpoint: true,
      action: "SAVE",
    });
  }
  return created({ ...duplicate, hasPuckLayout: true });
});
