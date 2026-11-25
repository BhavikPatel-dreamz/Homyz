import { NextResponse } from "next/server";
import { apiHandler } from "@/lib/api/handler";
import { requireApiPermission } from "@/lib/permissions/guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { campaignAnalyticsService } from "@/services/campaign-analytics.service";

function csv(value: unknown) {
  const text = value == null ? "Not tracked" : String(value);
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export const GET = apiHandler(async (req) => {
  await requireApiPermission(req, [PERMISSIONS.CMS_VIEW, PERMISSIONS.ANALYTICS_EXPORT]);
  const query = req.nextUrl.searchParams;
  const dashboard = await campaignAnalyticsService.getDashboard({
    campaignId: query.get("campaignId"),
    campaignType: query.get("campaignType") as "MARKETING" | "AUTOMATIC_DISCOUNT" | "COUPON" | "ALL" | null,
    from: query.get("from"),
    to: query.get("to"),
  });
  const headers = ["Campaign", "Type", "Impressions", "Clicks", "CTR", "Attributed bookings", "Confirmed redemptions", "Coupon redemptions", "Booking conversion", "Booking value (minor)", "Campaign discounts (minor)", "Homyz funded (minor)", "Host funded (minor)", "Budget (minor)", "Reserved budget (minor)", "Consumed budget (minor)", "Remaining budget (minor)", "Refund adjustments (minor)"];
  const rows = dashboard.rows.map((row) => [row.campaignName, row.campaignType, row.impressions, row.clicks, row.clickThroughRate == null ? null : `${(row.clickThroughRate * 100).toFixed(2)}%`, row.campaignAttributedBookings, row.confirmedRedemptions, row.couponRedemptions, row.bookingConversionRate == null ? null : `${(row.bookingConversionRate * 100).toFixed(2)}%`, row.campaignAttributedBookingValue, row.totalCampaignDiscounts, row.homyzFundedContributions, row.hostFundedContributions, row.totalCampaignBudget, row.reservedBudget, row.consumedBudget, row.remainingBudget, row.refundAdjustments]);
  const body = "\uFEFF" + [headers, ...rows].map((row) => row.map(csv).join(",")).join("\r\n");
  return new NextResponse(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=homyz-campaign-analytics.csv", "Cache-Control": "no-store" } });
});
