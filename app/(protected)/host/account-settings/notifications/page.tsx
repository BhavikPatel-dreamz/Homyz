import React from "react";
import { Role } from "@/generated/prisma/enums";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { NotificationsHelpClient } from "./notifications-help-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function NotificationsHelpPage() {
  await requirePageRole([Role.HOST, Role.ADMIN]);

  return <NotificationsHelpClient />;
}
