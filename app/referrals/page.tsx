import { notFound } from "next/navigation";
import { CompanyProgramPage } from "@/components/information/company-program-pages";
import { informationPublicService } from "@/services/information-public.service";
import { getReferralPresentation } from "@/services/company-program-page.service";
import { PublishedInformationPage } from "@/components/page-builder/renderer/published-information-page";
import type { Metadata } from "next";
import { resolvePublishedPuckPage } from "@/services/information-puck-public.service";
import { puckPageMetadata } from "@/components/page-builder/renderer/puck-metadata";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const document = await informationPublicService.getPublishedLanding("referrals");
  if (!document) return { title: "Referrals | Homyz" };
  const puck = await resolvePublishedPuckPage(document.id);
  return puck ? puckPageMetadata(puck, "/referrals") : { title: document.title, description: document.description ?? undefined };
}

export default async function ReferralsPage() {
  const document = await informationPublicService.getPublishedLanding("referrals");
  if (!document) notFound();
  const puckPage = await PublishedInformationPage({ documentId: document.id });
  if (puckPage) return puckPage;
  return <CompanyProgramPage document={document} variant="referrals" referralRule={await getReferralPresentation()} />;
}
