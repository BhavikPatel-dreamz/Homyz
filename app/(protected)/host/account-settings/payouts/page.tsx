import React from "react";
import { Role } from "@/generated/prisma/enums";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { payoutService, type HostPayoutMethod } from "@/services/payout.service";
import { PayoutSettingsClient } from "./payout-settings-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function PayoutSettingsPage() {
  const actor = await requirePageRole([Role.HOST, Role.ADMIN]);

  let methods: HostPayoutMethod[] = [];
  try {
    methods = await payoutService.getHostPayoutMethods(actor.id);
  } catch (error) {
    console.error("Failed to load payout methods:", error);
    methods = [];
  }

  return <PayoutSettingsClient methods={methods} />;
}
