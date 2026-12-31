import { Role } from "@/generated/prisma/enums";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { adminSecurityService } from "@/services/admin-security.service";
import { AdminSecurityAccessClient } from "@/components/admin/security-access/admin-security-access-client";

export const dynamic = "force-dynamic";

export default async function AdminSecurityAccessPage() {
  const actor = await requirePageRole([Role.ADMIN], "/admin/security-access");

  const [initialOverview, initialSessions, initialLoginHistory] = await Promise.all([
    adminSecurityService.getSecurityOverview(actor.id, actor.email),
    adminSecurityService.listActiveSessions(actor.id, actor.sessionId),
    adminSecurityService.listLoginHistory(actor.id, actor.email, {
      page: 1,
      limit: 15,
      status: "all",
    }),
  ]);

  return (
    <AdminSecurityAccessClient
      initialOverview={initialOverview}
      initialSessions={initialSessions}
      initialLoginHistory={initialLoginHistory}
    />
  );
}

