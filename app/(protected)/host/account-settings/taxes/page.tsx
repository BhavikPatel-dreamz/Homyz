import React from "react";
import { Role } from "@/generated/prisma/enums";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { hostTaxService } from "@/services/host-tax.service";
import { TaxesPageClient } from "./taxes-page-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface TaxInformationPageProps {
  searchParams?: Promise<{ tab?: string }>;
}

export default async function TaxInformationPage({ searchParams }: TaxInformationPageProps) {
  const actor = await requirePageRole([Role.HOST, Role.ADMIN]);
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const currentTab = resolvedSearchParams.tab === "documents" ? "documents" : "taxpayers";

  const [profile, vatRegistrations, documents] = await Promise.all([
    hostTaxService.getHostTaxpayerProfile(actor),
    hostTaxService.getHostVatRegistrations(actor),
    hostTaxService.getHostTaxDocuments(actor),
  ]);

  const activeVat = vatRegistrations.find((r) => r.taxType === "VAT_ID" || r.taxType === "VAT");
  const isVerified = profile?.status === "VERIFIED" || activeVat?.status === "VERIFIED";

  return (
    <TaxesPageClient
      hostId={actor.id}
      currentTab={currentTab}
      profile={profile}
      vatRegistrations={vatRegistrations}
      documents={documents}
      isVerified={isVerified}
    />
  );
}
