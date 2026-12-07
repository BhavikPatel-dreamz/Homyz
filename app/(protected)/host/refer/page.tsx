import { ReferClient } from "./refer-client";
import { Role } from "@/generated/prisma/enums";
import { requirePageRole } from "@/lib/permissions/page-guards";

export const metadata = {
  title: "Refer a Host - Homyz",
  description: "Share a dedicated host referral link and follow host reward eligibility.",
};

export default async function ReferAHostPage() {
  await requirePageRole([Role.HOST, Role.ADMIN], "/host/refer");
  return <ReferClient />;
}
