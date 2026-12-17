import { notFound } from "next/navigation";
import { ContactSupportPage } from "@/components/information/support-pages";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { informationReviewService } from "@/services/information-public.service";

export default async function ContactSupportPreviewPage() {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW);
  const document = await informationReviewService.getDocument("contact-support");
  if (!document) notFound();
  return <ContactSupportPage document={document} articleBasePath="/admin/information-preview/help" reviewMode />;
}
