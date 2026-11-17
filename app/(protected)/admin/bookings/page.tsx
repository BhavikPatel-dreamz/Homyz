import { requirePageRole } from "@/lib/permissions/page-guards";
import { Role } from "@/generated/prisma/enums";
import { bookingService } from "@/services/booking.service";
import { redirect } from "next/navigation";
import { AdminBookingDashboardClient } from "./admin-booking-dashboard-client";

export const dynamic = "force-dynamic";

export default async function AdminBookingsDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string }>;
}) {
  const actor = await requirePageRole([Role.ADMIN]);
  const { search } = await searchParams;

  // The base route is the overview. Older links treated its `search` query as
  // a record lookup, so send them to the searchable view and open the match.
  if (search?.trim()) {
    const bookingId = search.trim();
    redirect(`/admin/bookings/all?search=${encodeURIComponent(bookingId)}&bookingId=${encodeURIComponent(bookingId)}`);
  }

  const [summary, pendingRequests, recentBookings, recentActivity] = await Promise.all([
    bookingService.getAdminBookingSummary(actor, { period: "all" }),
    bookingService.getAdminPendingRequests(actor, 5),
    bookingService.getAdminRecentBookings(actor, 8),
    bookingService.getAdminRecentActivity(actor, 8),
  ]);

  return (
    <AdminBookingDashboardClient
      initialSummary={summary}
      initialPendingRequests={pendingRequests}
      initialRecentBookings={recentBookings}
      initialRecentActivity={recentActivity}
    />
  );
}
