import { notFound } from "next/navigation";
import { CompanyProgramPage } from "@/components/information/company-program-pages";
import { informationPublicService } from "@/services/information-public.service";

export const dynamic = "force-dynamic";

export default async function HowItWorksPage() {
  const document = await informationPublicService.getPublishedLanding("how-it-works");
  if (!document) notFound();
  return <CompanyProgramPage document={document} variant="works" />;
}
