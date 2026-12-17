import { notFound } from "next/navigation";
import { ContactSupportPage } from "@/components/information/support-pages";
import { informationPublicService } from "@/services/information-public.service";

export const dynamic = "force-dynamic";

export default async function ContactSupportRoute() {
  const document = await informationPublicService.getPublishedLanding("contact-support");
  if (!document) notFound();
  return <ContactSupportPage document={document} />;
}
