import { Suspense } from "react";
import { Role } from "@/generated/prisma/enums";
import { HostHeader } from "@/components/host/host-header";
import { Container } from "@/components/ui";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { HostPromotionsWorkspace } from "@/components/host/promotions/host-promotions-workspace";
import { HOST_REPORTING_CONTAINER_CLASS, HOST_REPORTING_MAIN_CLASS } from "@/components/host/dashboard/host-reporting-layout";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HostPromotionsPage() {
  await requirePageRole([Role.HOST]);

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-white pb-[calc(96px+env(safe-area-inset-bottom))] font-sans text-[#1F1F1F] sm:pb-0">
      <HostHeader />
      <main className={HOST_REPORTING_MAIN_CLASS}>
        <Container className={HOST_REPORTING_CONTAINER_CLASS}>
          <Suspense
            fallback={
              <div className="space-y-4">
                <div className="h-10 w-64 animate-pulse rounded-xl bg-zinc-100" />
                <div className="h-48 w-full animate-pulse rounded-2xl bg-zinc-100" />
              </div>
            }
          >
            <HostPromotionsWorkspace />
          </Suspense>
        </Container>
      </main>
    </div>
  );
}
