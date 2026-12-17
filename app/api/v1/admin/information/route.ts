import { z } from "zod";
import { apiHandler } from "@/lib/api/handler";
import { created, ok } from "@/lib/api/response";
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

// GET /api/v1/admin/information?view=summary|documents|categories|faqs|navigation|review
export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, PERMISSIONS.CMS_VIEW);
  const query = req.nextUrl.searchParams;
  const view = query.get("view") || "summary";
  const locale = query.get("locale") || "en";

  if (view === "summary") return ok(await informationAdminService.getSummary());
  if (view === "documents") return ok(await informationAdminService.listDocuments({
    query: query.get("query") || undefined,
    status: query.get("status") || undefined,
    kind: query.get("kind") || undefined,
    audience: query.get("audience") || undefined,
    source: query.get("source") || undefined,
    approvalStatus: query.get("approvalStatus") || undefined,
    translation: query.get("translation") || undefined,
    locale,
  }));
  if (view === "categories") return ok(await informationAdminService.listCategories(locale));
  if (view === "faqs") return ok(await informationAdminService.listFaqs(locale));
  if (view === "navigation") return ok(await informationAdminService.listNavigation(locale));
  if (view === "review") return ok(await informationAdminService.reviewAudit());
  return ok({});
});

// POST /api/v1/admin/information — create a draft information record.
export const POST = apiHandler(async (req) => {
  const actor = await requireApiPermission(req, PERMISSIONS.CMS_CREATE);
  const body = await req.json();
  const entity = entitySchema.parse(body.entity);
  if (entity === "document") return created(await informationAdminService.createDocument(actor, informationDocumentMutationSchema.parse(body.data)));
  if (entity === "category") return created(await informationAdminService.createCategory(actor, informationCategoryMutationSchema.parse(body.data)));
  if (entity === "faq") return created(await informationAdminService.createFaq(actor, informationFaqMutationSchema.parse(body.data)));
  return created(await informationAdminService.createNavigation(actor, informationNavigationMutationSchema.parse(body.data)));
});
