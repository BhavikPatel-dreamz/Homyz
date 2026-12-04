import { HostHeader } from "@/components/host/host-header";
import { Container } from "@/components/ui";
import { HOST_REPORTING_CONTAINER_CLASS, HOST_REPORTING_MAIN_CLASS } from "@/components/host/dashboard/host-reporting-layout";
import { ReportingSkeleton } from "@/components/host/reporting/reporting-ui";

export default function HostEarningsLoading() {
  return (
    <div className="flex min-h-screen flex-col bg-[#f7f7f6] pb-[calc(110px+env(safe-area-inset-bottom))] font-sans text-[#1F1F1F] selection:bg-[#FCDF9C] sm:pb-0">
      <HostHeader />
      <main className={HOST_REPORTING_MAIN_CLASS}>
        <Container className={HOST_REPORTING_CONTAINER_CLASS}>
          <div className="space-y-6">
            <div className="rounded-3xl border border-zinc-200/80 bg-[#fbfbfa] p-6 sm:p-7">
              <ReportingSkeleton className="h-3 w-28" />
              <ReportingSkeleton className="mt-3 h-9 w-44" />
              <ReportingSkeleton className="mt-3 h-4 w-full max-w-xl" />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <ReportingSkeleton className="h-32 rounded-2xl" />
              <ReportingSkeleton className="h-32 rounded-2xl" />
              <ReportingSkeleton className="h-32 rounded-2xl" />
              <ReportingSkeleton className="h-32 rounded-2xl" />
            </div>
            <ReportingSkeleton className="h-[340px] rounded-3xl" />
            <ReportingSkeleton className="h-64 rounded-3xl" />
          </div>
        </Container>
      </main>
    </div>
  );
}
