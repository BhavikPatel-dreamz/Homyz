import { notFound } from "next/navigation";
import { CompanyProgramPage } from "@/components/information/company-program-pages";
import { informationPublicService } from "@/services/information-public.service";
import { getReferralPresentation } from "@/services/company-program-page.service";

export const dynamic = "force-dynamic";

export default async function ReferralsPage() {
  const document = await informationPublicService.getPublishedLanding("referrals");
  if (!document) notFound();
  return <CompanyProgramPage document={document} variant="referrals" referralRule={await getReferralPresentation()} />;
}
