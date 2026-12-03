import React from "react";
import { Role } from "@/generated/prisma/enums";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { HostingPreferencesClient } from "./hosting-preferences-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HostingPreferencesPage() {
  await requirePageRole([Role.HOST, Role.ADMIN]);

  return <HostingPreferencesClient />;
}

