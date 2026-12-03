import React from "react";
import { Role } from "@/generated/prisma/enums";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { HostAccountSettingsClient } from "./host-account-settings-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HostAccountSettingsPage() {
  const actor = await requirePageRole([Role.HOST, Role.ADMIN]);

  return <HostAccountSettingsClient isAdmin={actor.role === Role.ADMIN} />;
}
