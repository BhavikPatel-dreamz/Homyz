import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { AppError } from "@/lib/api/errors";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import {
  informationAdminService,
  informationCategoryMutationSchema,
  informationDocumentMutationSchema,
  informationFaqMutationSchema,
  informationNavigationMutationSchema,
} from "@/services/information-admin.service";

const entitySchema = z.enum(["document", "category", "faq", "navigation"]);

export const GET = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const { id } = await params;
  const entity = entitySchema.parse(req.nextUrl.searchParams.get("entity"));
  if (entity !== "document") throw AppError.badRequest("Detail loading is currently available for documents only");
  return ok(await informationAdminService.getDocument(id));
});

export const PUT = apiHandler(async (req, { params }: { params: Promise<{ id: string }> }) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_EDIT);
  const { id } = await params;
  const body = await req.json();
  const entity = entitySchema.parse(body.entity);
  if (entity === "document") return ok(await informationAdminService.updateDocument(actor, id, informationDocumentMutationSchema.parse(body.data)));
  if (entity === "category") return ok(await informationAdminService.updateCategory(actor, id, informationCategoryMutationSchema.parse(body.data)));
  if (entity === "faq") return ok(await informationAdminService.updateFaq(actor, id, informationFaqMutationSchema.parse(body.data)));
  return ok(await informationAdminService.updateNavigation(actor, id, informationNavigationMutationSchema.parse(body.data)));
});
