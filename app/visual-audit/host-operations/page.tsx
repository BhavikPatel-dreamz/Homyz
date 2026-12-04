import { notFound } from "next/navigation";

import { OperationsVisualAuditHarness } from "@/components/host/operations/operations-visual-audit-harness";

export const dynamic = "force-dynamic";

export default function HostOperationsVisualAuditPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <OperationsVisualAuditHarness />;
}
