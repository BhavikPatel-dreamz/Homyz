import React from "react";
import { requirePageRole } from "@/lib/permissions/page-guards";
import { Role } from "@/generated/prisma/enums";
import { notificationService } from "@/services/notification.service";
import { AdminNotificationsClient } from "@/components/admin/notifications/admin-notifications-client";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Notifications | Homyz Admin",
  description: "View and manage administrative notifications and alerts.",
};

export default async function AdminInboxNotificationsPage() {
  const actor = await requirePageRole([Role.ADMIN]);
  const initialData = await notificationService.listForAdminInbox(actor.id, {
    status: "all",
    category: "ALL",
    page: 1,
    limit: 20,
  });

  return (
    <AdminNotificationsClient
      initialItems={initialData.items}
      initialTotal={initialData.total}
      initialPage={initialData.page}
      initialTotalPages={initialData.totalPages}
      initialUnreadCount={initialData.unreadCount}
    />
  );
}

