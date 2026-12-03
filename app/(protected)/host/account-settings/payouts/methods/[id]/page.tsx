import React from "react";
import { notFound } from "next/navigation";
import { Role } from "@/generated/prisma/enums";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { payoutService, type HostPayoutMethod } from "@/services/payout.service";
import { PayoutMethodDetailPageClient } from "./payout-method-detail-page-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function PayoutMethodDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requirePageRole([Role.HOST, Role.ADMIN]);
  const { id } = await params;

  let method: HostPayoutMethod;
  try {
    method = await payoutService.getHostPayoutMethodById(actor.id, id);
  } catch (error) {
    console.error("Failed to load payout method:", error);
    notFound();
  }

  return <PayoutMethodDetailPageClient method={method} />;
}
