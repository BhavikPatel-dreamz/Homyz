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
  if (view === "document-choices") return ok(await informationAdminService.listDocumentChoices(locale));
  if (view === "documents") {
    const result = await informationAdminService.listDocuments({
      query: query.get("query") || undefined,
      status: query.get("status") || undefined,
      kind: query.get("kind") || undefined,
      audience: query.get("audience") || undefined,
      source: query.get("source") || undefined,
      approvalStatus: query.get("approvalStatus") || undefined,
      translation: query.get("translation") || undefined,
      categoryId: query.get("categoryId") || undefined,
      sort: query.get("sort") === "createdAt" || query.get("sort") === "updatedAt" ? query.get("sort") as "createdAt" | "updatedAt" : undefined,
      locale,
      limit: query.has("page") ? Number(query.get("limit") || 25) : 250,
      page: query.has("page") ? Number(query.get("page") || 1) : 1,
    });
    return ok(query.has("page") ? result : result.items);
  }
  if (view === "categories") return ok(await informationAdminService.listCategories(locale));
  if (view === "faqs") return ok(await informationAdminService.listFaqs(locale, query.has("page") ? {
    page: Number(query.get("page") || 1), limit: Number(query.get("limit") || 25),
    query: query.get("query") || undefined, categoryId: query.get("categoryId") || undefined,
    documentId: query.get("documentId") || undefined, audience: query.get("audience") || undefined,
    status: query.get("status") || undefined, language: query.get("language") || undefined,
    contentAreaId: query.get("contentAreaId") || undefined,
  } : undefined));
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
