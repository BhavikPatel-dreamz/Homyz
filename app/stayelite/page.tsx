import { notFound } from "next/navigation";
import { CompanyProgramPage } from "@/components/information/company-program-pages";
import { informationPublicService } from "@/services/information-public.service";
import { getStayElitePresentation } from "@/services/company-program-page.service";

export const dynamic = "force-dynamic";

export default async function StayElitePage() {
  const document = await informationPublicService.getPublishedLanding("stayelite");
  if (!document) notFound();
  return <CompanyProgramPage document={document} variant="stayelite" tiers={await getStayElitePresentation()} />;
}
