import React from "react";
import { Role } from "@/generated/prisma/enums";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { hostTaxService } from "@/services/host-tax.service";
import { TaxDocumentsPageClient } from "./tax-documents-page-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function TaxDocumentsPage() {
  const actor = await requirePageRole([Role.HOST, Role.ADMIN]);

  const documents = await hostTaxService.getHostTaxDocuments(actor);

  return <TaxDocumentsPageClient hostId={actor.id} documents={documents} />;
}
