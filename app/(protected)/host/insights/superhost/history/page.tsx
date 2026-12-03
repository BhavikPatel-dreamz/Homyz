import React from "react";
import { Role } from "@/generated/prisma/enums";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { getSuperhostAssessmentHistory } from "@/services/superhost.service";
import { HostHeader } from "@/components/host/host-header";
import { Container } from "@/components/ui";
import {
  HOST_REPORTING_CONTAINER_CLASS,
  HOST_REPORTING_MAIN_CLASS,
} from "@/components/host/dashboard/host-reporting-layout";
import {
  SuperhostHistoryClient,
  type SuperhostHistoryRowDTO,
  type SuperhostOutcomeKey,
} from "./superhost-history-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function SuperhostAssessmentHistoryPage() {
  const actor = await requirePageRole([Role.HOST, Role.ADMIN]);
  const evaluations = await getSuperhostAssessmentHistory(actor.id);
  const chronological = [...evaluations].reverse();
  const rows: SuperhostHistoryRowDTO[] = chronological
    .map((evaluation, index) => {
      const blocked = evaluation.failureReasons.some((reason) =>
        /cannot be verified|cannot be determined/i.test(reason),
      );
      const previous = chronological[index - 1];
      const outcomeKey: SuperhostOutcomeKey = blocked
        ? "review_required"
        : evaluation.qualified
          ? previous?.qualified
            ? "renewed"
            : "awarded"
          : previous?.qualified
            ? "status_lost"
            : "not_qualified";

      return {
        id: evaluation.id,
        evaluationDate: evaluation.evaluationDate.toISOString(),
        windowStart: evaluation.windowStart.toISOString(),
        windowEnd: evaluation.windowEnd.toISOString(),
        qualified: evaluation.qualified,
        blocked,
        outcomeKey,
        completedReservations: evaluation.completedReservations,
        completedNights: evaluation.completedNights,
        overallRating: evaluation.overallRating,
        publishedReviewCount: evaluation.publishedReviewCount,
        responseRatePercentage: evaluation.responseRatePercentage,
        totalGuestInquiries: evaluation.totalGuestInquiries,
        hostCancellationRatePercentage: evaluation.hostCancellationRatePercentage,
        accountGoodStanding: evaluation.accountGoodStanding,
        failureReasons: evaluation.failureReasons,
      };
    })
    .reverse();

  return (
    <div className="flex min-h-screen flex-col bg-white pb-[calc(110px+env(safe-area-inset-bottom))] font-sans text-[#1F1F1F] selection:bg-[#FCDF9C] sm:pb-0">
      <HostHeader />
      <main className={HOST_REPORTING_MAIN_CLASS}>
        <Container className={HOST_REPORTING_CONTAINER_CLASS}>
          <SuperhostHistoryClient rows={rows} />
        </Container>
      </main>
    </div>
  );
}
