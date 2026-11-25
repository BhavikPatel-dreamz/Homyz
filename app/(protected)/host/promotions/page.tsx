import { Role } from "@/generated/prisma/enums";
import { HostHeader } from "@/components/host/host-header";
import { Container } from "@/components/ui";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { HostPromotionsWorkspace } from "@/components/host/promotions/host-promotions-workspace";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function HostPromotionsPage() {
  await requirePageRole([Role.HOST]);

  return (
    <div className="flex min-h-screen flex-col bg-white pb-0 font-sans text-[#1F1F1F]">
      <HostHeader />
      <main className="flex-1 py-8">
        <Container className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <HostPromotionsWorkspace />
        </Container>
      </main>
    </div>
  );
}
