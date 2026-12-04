import { notFound } from "next/navigation";
import { ReportingVisualHarness } from "@/components/host/reporting/visual-audit-harness";

export const dynamic = "force-dynamic";

export default function HostReportingVisualAuditPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <ReportingVisualHarness />;
}
