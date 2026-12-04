import { Role } from "@/generated/prisma/enums";
import { HostHeader } from "@/components/host/host-header";
import { Container } from "@/components/ui";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { payoutService } from "@/services/payout.service";
import { HOST_REPORTING_CONTAINER_CLASS, HOST_REPORTING_MAIN_CLASS, HOST_REPORTING_PAGE_SHELL_CLASS } from "@/components/host/dashboard/host-reporting-layout";
import { TransactionDetailClient } from "./transaction-detail-client";

export const dynamic = "force-dynamic";

export default async function HostTransactionDetailsPage({
  params,
  searchParams,
}: {
  params: Promise<{ transactionId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requirePageRole([Role.HOST, Role.ADMIN]);
  const [{ transactionId }, values] = await Promise.all([params, searchParams]);
  const details = await payoutService.getHostEarningsTransactionDetails(actor.id, transactionId);
  const rawReturn = Array.isArray(values.returnTo) ? values.returnTo[0] : values.returnTo;
  const returnTo = rawReturn?.startsWith("/host/earnings") ? rawReturn : "/host/earnings";

  return (
    <div className={HOST_REPORTING_PAGE_SHELL_CLASS}>
      <HostHeader />
      <main className={HOST_REPORTING_MAIN_CLASS}>
        <Container className={HOST_REPORTING_CONTAINER_CLASS}>
          <TransactionDetailClient details={details} returnTo={returnTo} />
        </Container>
      </main>
    </div>
  );
}
