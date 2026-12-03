import React from "react";
import { Role } from "@/generated/prisma/enums";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { hostTaxService } from "@/services/host-tax.service";
import { TaxpayersPageClient } from "./taxpayers-page-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function TaxpayersPage() {
  const actor = await requirePageRole([Role.HOST, Role.ADMIN]);

  const [profile, vatRegistrations] = await Promise.all([
    hostTaxService.getHostTaxpayerProfile(actor),
    hostTaxService.getHostVatRegistrations(actor),
  ]);

  const activeVat = vatRegistrations.find((r) => r.taxType === "VAT_ID" || r.taxType === "VAT");
  const isVerified = profile?.status === "VERIFIED" || activeVat?.status === "VERIFIED";

  return (
    <TaxpayersPageClient
      hostId={actor.id}
      profile={profile}
      vatRegistrations={vatRegistrations}
      isVerified={isVerified}
    />
  );
}
