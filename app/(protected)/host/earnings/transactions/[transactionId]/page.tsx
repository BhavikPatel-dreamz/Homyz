import { Role } from "@/generated/prisma/enums";
import { HostHeader } from "@/components/host/host-header";
import { Container } from "@/components/ui";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { payoutService } from "@/services/payout.service";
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
    <div className="flex min-h-screen flex-col bg-white pb-[calc(110px+env(safe-area-inset-bottom))] sm:pb-0">
      <HostHeader />
      <main className="flex-1 py-8 sm:py-10">
        <Container className="max-w-4xl px-4 sm:px-6">
          <TransactionDetailClient details={details} returnTo={returnTo} />
        </Container>
      </main>
    </div>
  );
}
