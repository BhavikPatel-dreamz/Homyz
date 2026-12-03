import React from "react";
import { Role } from "@/generated/prisma/enums";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { prisma } from "@/lib/db/prisma";
import { payoutService } from "@/services/payout.service";
import { payoutRoutingService } from "@/services/payout-routing.service";
import { RoutingRulesPageClient } from "./routing-rules-page-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function PayoutRoutingRulesPage() {
  const actor = await requirePageRole([Role.HOST, Role.ADMIN]);

  // Fetch host's payout methods
  const methods = await payoutService.getHostPayoutMethods(actor.id);
  const defaultMethod =
    methods.find((m) => m.isDefault && m.status === "VERIFIED") ||
    methods.find((m) => m.status === "VERIFIED") ||
    null;

  // Fetch host's listings
  const listings = await prisma.listing.findMany({
    where: {
      hostId: actor.id,
    },
    select: {
      id: true,
      title: true,
      city: true,
    },
    orderBy: { createdAt: "desc" },
  });

  // Fetch existing active routing rules
  const initialRules = await payoutRoutingService.getListingRoutingRules(actor.id);

  return (
    <RoutingRulesPageClient
      hostId={actor.id}
      defaultPayoutMethod={defaultMethod}
      listings={listings}
      initialRules={initialRules}
    />
  );
}
