import React from "react";
import { Role } from "@/generated/prisma/enums";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { FinancialPermissionsClient } from "./financial-permissions-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function FinancialPermissionsPage() {
  const actor = await requirePageRole([Role.HOST, Role.ADMIN]);

  return <FinancialPermissionsClient actorRole={actor.role} />;
}

