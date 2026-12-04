"use client";

import { useLanguage } from "@/lib/i18n/language-context";
import { HostHeader } from "@/components/host/host-header";
import { Container } from "@/components/ui";
import { HOST_REPORTING_CONTAINER_CLASS, HOST_REPORTING_MAIN_CLASS } from "@/components/host/dashboard/host-reporting-layout";
import { InsightsReviewsSkeleton } from "@/components/host/insights/insights-page-skeleton";

export default function HostInsightsLoading() {
  const { t } = useLanguage();

  return (
    <div className="flex min-h-screen flex-col bg-[#f7f7f6] pb-[calc(110px+env(safe-area-inset-bottom))] font-sans text-[#1F1F1F] selection:bg-[#FCDF9C] sm:pb-0">
      <HostHeader />
      <main aria-busy="true" aria-label={t("host_insights_loading_aria", "Loading insights")} className={HOST_REPORTING_MAIN_CLASS}>
        <Container className={HOST_REPORTING_CONTAINER_CLASS}>
          <InsightsReviewsSkeleton includeHeader />
        </Container>
      </main>
    </div>
  );
}
