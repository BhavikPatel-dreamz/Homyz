import React from "react";
import { notFound } from "next/navigation";
import { Role } from "@/generated/prisma/enums";
import { HostHeader } from "@/components/host/host-header";
import { Container } from "@/components/ui";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { hostReviewsInsightsService } from "@/services/host-reviews-insights.service";
import { HostReviewDetailsClient } from "./host-review-details-client";
import {
  HOST_REPORTING_CONTAINER_CLASS,
  HOST_REPORTING_MAIN_CLASS,
  HOST_REPORTING_PAGE_SHELL_CLASS,
} from "@/components/host/dashboard/host-reporting-layout";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HostReviewDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ reviewId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePageRole([Role.HOST, Role.ADMIN]);
  const { reviewId } = await params;
  const rawSearchParams = await searchParams;
  const rawReturnTo = Array.isArray(rawSearchParams.returnTo) ? rawSearchParams.returnTo[0] : rawSearchParams.returnTo;
  const returnTo = rawReturnTo?.startsWith("/host/insights") ? rawReturnTo : "/host/insights?tab=reviews";

  let review;
  try {
    review = await hostReviewsInsightsService.getHostReviewDetails(actor, reviewId);
  } catch {
    notFound();
  }

  return (
    <div className={HOST_REPORTING_PAGE_SHELL_CLASS}>
      <HostHeader />
      <main className={HOST_REPORTING_MAIN_CLASS}>
        <Container className={HOST_REPORTING_CONTAINER_CLASS}>
          <HostReviewDetailsClient review={review} returnTo={returnTo} />
        </Container>
      </main>
    </div>
  );
}
