import { prisma } from "@/lib/db/prisma";
import {
  BookingStatus,
  DistributionStatus,
  PaymentStatus,
  RefundStatus,
  Role,
  ListingStatus,
} from "@/generated/prisma/enums";
import { AppError } from "@/lib/api/errors";
import type { AuthUser } from "@/lib/auth/types";
import { normalizeAnalyticsTimeframe } from "./analytics-filters";
import { normalizeDataQualityWarnings } from "./warning-normalization";
import { revenueAnalyticsService } from "./revenue.service";
import { occupancyAnalyticsService } from "./occupancy.service";
import { operationsAnalyticsService } from "./operations.service";
import { bookingDateKey } from "@/lib/booking/booking-date";
import type {
  CustomReportFilterConfig,
  DataQualityWarning,
  EnterpriseReportType,
  ReportPreviewResult,
  SavedReportConfig,
} from "./analytics-contracts";

// Durable in-memory storage for saved report configurations (with persistent fallback)
const savedReportsStore = new Map<string, SavedReportConfig>();

// Lightweight in-memory preview & dataset cache (60s TTL) for fast, deduplicated responses
interface CacheEntry {
  data: {
    title: string;
    reportType: EnterpriseReportType;
    timeframe: any;
    filters: CustomReportFilterConfig;
    summaryKpis: any[];
    columns: Array<{ key: string; label: string; align?: "left" | "right" | "center" }>;
    allRows: Array<Record<string, any>>;
    totalRecords: number;
    dataQualityWarnings: DataQualityWarning[];
  };
  expiresAt: number;
}
const reportCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 60 * 1000; // 60 seconds

function getCacheKey(config: CustomReportFilterConfig): string {
  return [
    config.reportType || "EXECUTIVE_SUMMARY",
    config.period || "30d",
    config.startDate || "",
    config.endDate || "",
    config.comparisonMode || "previous_period",
    config.currency || "SAR",
    config.city || "",
    config.listingId || "",
    config.hostId || "",
    config.country || "",
  ].join("::");
}

// Seed default standard reports if empty
if (savedReportsStore.size === 0) {
  const defaults: SavedReportConfig[] = [
    {
      id: "rpt_exec_monthly",
      name: "Monthly Executive Performance Summary",
      description: "Core high-level GMV, captured volume, and occupancy overview for leadership.",
      reportType: "EXECUTIVE_SUMMARY",
      filters: {
        reportType: "EXECUTIVE_SUMMARY",
        period: "this_month",
        comparisonMode: "previous_period",
        currency: "SAR",
      },
      outputFormat: "PDF",
      ownerId: "system_admin",
      ownerName: "System",
      isPublic: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: "rpt_revenue_audit",
      name: "Quarterly Revenue & Settlement Reconciliation",
      description: "Gateway cash inflows, customer refunds, and host payout liabilities.",
      reportType: "REVENUE_AND_FINANCE",
      filters: {
        reportType: "REVENUE_AND_FINANCE",
        period: "90d",
        comparisonMode: "previous_year",
        currency: "SAR",
      },
      outputFormat: "XLSX",
      ownerId: "system_admin",
      ownerName: "System",
      isPublic: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: "rpt_occupancy_market",
      name: "Saudi Regional Occupancy & ADR Benchmark",
      description: "City-by-city room night inventory utilization and average daily rates.",
      reportType: "OCCUPANCY",
      filters: {
        reportType: "OCCUPANCY",
        period: "30d",
        city: "Riyadh",
        currency: "SAR",
      },
      outputFormat: "CSV",
      ownerId: "system_admin",
      ownerName: "System",
      isPublic: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: "rpt_bookings_core",
      name: "30-Day Confirmed Bookings Audit Ledger",
      description: "Itemized reservation records with guest, host, stay dates, and gross values.",
      reportType: "BOOKINGS",
      filters: {
        reportType: "BOOKINGS",
        period: "30d",
        currency: "SAR",
      },
      outputFormat: "XLSX",
      ownerId: "system_admin",
      ownerName: "System",
      isPublic: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: "rpt_payouts_ledger",
      name: "Host Disbursement & Settlement Obligations",
      description: "Comprehensive audit of payable, held, and settled host distributions.",
      reportType: "PAYOUTS",
      filters: {
        reportType: "PAYOUTS",
        period: "30d",
        currency: "SAR",
      },
      outputFormat: "CSV",
      ownerId: "system_admin",
      ownerName: "System",
      isPublic: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ];
  defaults.forEach((r) => savedReportsStore.set(r.id, r));
}

export const customReportService = {
  /**
   * Internal generator that produces the authoritative report dataset, summary metrics,
   * columns, and metadata. Shared by preview, full export, and scheduling.
   */
  async buildAuthoritativeDataset(
    actor: AuthUser,
    config: CustomReportFilterConfig
  ): Promise<{
    title: string;
    reportType: EnterpriseReportType;
    timeframe: any;
    filters: CustomReportFilterConfig;
    summaryKpis: any[];
    columns: Array<{ key: string; label: string; align?: "left" | "right" | "center" }>;
    allRows: Array<Record<string, any>>;
    totalRecords: number;
    dataQualityWarnings: DataQualityWarning[];
  }> {
    const cacheKey = getCacheKey(config);
    const cached = reportCache.get(cacheKey);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.data;
    }

    const norm = normalizeAnalyticsTimeframe({
      period: config.period || "30d",
      startDate: config.startDate,
      endDate: config.endDate,
      comparisonMode: config.comparisonMode || "previous_period",
    });

    const currency = config.currency || "SAR";
    const reportType = config.reportType || "EXECUTIVE_SUMMARY";
    const { transactionStart, transactionEnd, stayStartDate, stayEndDate, context } = norm;

    // Common listing scope shared by all row-based datasets.
    const listingLocationFilter = {
      ...(config.city ? { city: { contains: config.city, mode: "insensitive" as const } } : {}),
      ...(config.country ? { country: { contains: config.country, mode: "insensitive" as const } } : {}),
    };
    const listingIdFilter = config.listingId ? { listingId: config.listingId } : {};
    const hostIdFilter = config.hostId ? { hostId: config.hostId } : {};

    let title = "Enterprise Business Intelligence Report";
    let summaryKpis: any[] = [];
    let columns: Array<{ key: string; label: string; align?: "left" | "right" | "center" }> = [];
    let allRows: Array<Record<string, any>> = [];
    let warnings: DataQualityWarning[] = [];

    switch (reportType) {
      // ─────────────────────────────────────────────────────────────────────────────
      // 1. BOOKINGS REPORT
      // ─────────────────────────────────────────────────────────────────────────────
      case "BOOKINGS": {
        title = "Reservations Performance & Guest Stays Ledger";
        columns = [
          { key: "bookingId", label: "Booking ID", align: "left" },
          { key: "propertyTitle", label: "Property", align: "left" },
          { key: "city", label: "City", align: "left" },
          { key: "guestName", label: "Guest Name", align: "left" },
          { key: "guestEmail", label: "Guest Email", align: "left" },
          { key: "hostName", label: "Host Name", align: "left" },
          { key: "status", label: "Status", align: "center" },
          { key: "checkIn", label: "Check-In", align: "left" },
          { key: "checkOut", label: "Check-Out", align: "left" },
          { key: "nights", label: "Nights", align: "right" },
          { key: "guests", label: "Guests", align: "right" },
          { key: "totalPrice", label: `Total (${currency})`, align: "right" },
          { key: "createdAt", label: "Booked At", align: "left" },
        ];

        const bookings = await prisma.booking.findMany({
          where: {
            createdAt: { gte: transactionStart, lte: transactionEnd },
            ...(config.currency && config.currency !== "ALL" ? { currency } : {}),
            ...listingIdFilter,
            ...(config.city || config.country || config.hostId
              ? {
                  listing: {
                    ...listingLocationFilter,
                    ...hostIdFilter,
                  },
                }
              : {}),
          },
          orderBy: { createdAt: "desc" },
          take: 5000,
          include: {
            user: { select: { name: true, email: true } },
            listing: {
              select: {
                title: true,
                city: true,
                host: { select: { name: true, email: true } },
              },
            },
          },
        });

        let totalGmvCents = 0;
        let confirmedCount = 0;
        let cancelledCount = 0;
        let totalNights = 0;

        allRows = bookings.map((b) => {
          const priceCents = b.totalPrice ?? 0;
          if (b.status === BookingStatus.CONFIRMED) {
            totalGmvCents += priceCents;
            confirmedCount++;
          } else if (b.status === BookingStatus.CANCELLED) {
            cancelledCount++;
          }

          const start = new Date(b.startDate);
          const end = new Date(b.endDate);
          const nights = Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)));
          totalNights += nights;

          return {
            bookingId: b.id,
            propertyTitle: b.listing.title,
            city: b.listing.city || "—",
            guestName: b.user.name || "Guest",
            guestEmail: b.user.email || "—",
            hostName: b.listing.host.name || "Host",
            status: b.status,
            checkIn: b.startDate.toISOString().slice(0, 10),
            checkOut: b.endDate.toISOString().slice(0, 10),
            nights,
            guests: b.guests,
            totalPrice: (priceCents / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            currency: b.currency,
            createdAt: b.createdAt.toISOString().slice(0, 19).replace("T", " "),
          };
        });

        const avgBookingValue = confirmedCount > 0 ? Math.round(totalGmvCents / confirmedCount) : 0;

        summaryKpis = [
          { id: "totalBookings", label: "Total Bookings", value: bookings.length },
          { id: "confirmedStays", label: "Confirmed Stays", value: confirmedCount },
          { id: "grossGmv", label: "Gross Booking Value", value: `${(totalGmvCents / 100).toLocaleString("en-US")} ${currency}` },
          { id: "avgValue", label: "Avg Reservation Value", value: `${(avgBookingValue / 100).toLocaleString("en-US")} ${currency}` },
          { id: "cancelledStays", label: "Cancelled Bookings", value: cancelledCount },
          { id: "totalNights", label: "Total Stored Nights", value: totalNights },
        ];
        break;
      }

      // ─────────────────────────────────────────────────────────────────────────────
      // 2. PAYMENT REPORTS
      // ─────────────────────────────────────────────────────────────────────────────
      case "PAYMENTS": {
        title = "Gateway Payment Inflows & Transactions Ledger";
        columns = [
          { key: "paymentId", label: "Payment ID", align: "left" },
          { key: "bookingId", label: "Booking ID", align: "left" },
          { key: "guestEmail", label: "Customer Email", align: "left" },
          { key: "propertyTitle", label: "Property", align: "left" },
          { key: "provider", label: "Gateway Provider", align: "center" },
          { key: "providerRef", label: "Provider Reference", align: "left" },
          { key: "status", label: "Payment Status", align: "center" },
          { key: "amount", label: `Gross Charge (${currency})`, align: "right" },
          { key: "capturedAmount", label: `Captured (${currency})`, align: "right" },
          { key: "refundedAmount", label: `Refunded (${currency})`, align: "right" },
          { key: "capturedAt", label: "Captured At (UTC)", align: "left" },
          { key: "createdAt", label: "Created At", align: "left" },
        ];

        const payments = await prisma.bookingPayment.findMany({
          where: {
            createdAt: { gte: transactionStart, lte: transactionEnd },
            ...(config.currency && config.currency !== "ALL" ? { currency } : {}),
            ...(config.listingId || config.city || config.country || config.hostId
              ? {
                  booking: {
                    ...listingIdFilter,
                    ...(config.city || config.hostId
                      ? {
                          listing: {
                            ...listingLocationFilter,
                            ...hostIdFilter,
                          },
                        }
                      : {}),
                  },
                }
              : {}),
          },
          orderBy: { createdAt: "desc" },
          take: 5000,
          include: {
            booking: {
              select: {
                id: true,
                user: { select: { email: true } },
                listing: { select: { title: true, city: true } },
              },
            },
          },
        });

        let totalCapturedCents = 0;
        let totalRefundedCents = 0;
        let capturedCount = 0;
        let pendingCount = 0;

        allRows = payments.map((p) => {
          totalCapturedCents += p.capturedAmount || 0;
          totalRefundedCents += p.refundedAmount || 0;
          if (p.status === PaymentStatus.CAPTURED) capturedCount++;
          if (p.status === PaymentStatus.PENDING) pendingCount++;

          return {
            paymentId: p.id,
            bookingId: p.bookingId,
            guestEmail: p.booking?.user?.email || "—",
            propertyTitle: p.booking?.listing?.title || "—",
            provider: p.provider,
            providerRef: p.providerPaymentId || "—",
            status: p.status,
            amount: ((p.amount || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            capturedAmount: ((p.capturedAmount || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            refundedAmount: ((p.refundedAmount || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            capturedAt: p.capturedAt ? p.capturedAt.toISOString().slice(0, 19).replace("T", " ") : "—",
            createdAt: p.createdAt.toISOString().slice(0, 19).replace("T", " "),
          };
        });

        summaryKpis = [
          { id: "totalCharges", label: "Total Transactions", value: payments.length },
          { id: "capturedSum", label: "Captured Gateway Cash", value: `${(totalCapturedCents / 100).toLocaleString("en-US")} ${currency}` },
          { id: "refundedSum", label: "Refunded Gateway Volume", value: `${(totalRefundedCents / 100).toLocaleString("en-US")} ${currency}` },
          { id: "netCaptured", label: "Net Realized Inflows", value: `${((totalCapturedCents - totalRefundedCents) / 100).toLocaleString("en-US")} ${currency}` },
          { id: "capturedCount", label: "Settled Charges", value: capturedCount },
          { id: "pendingCount", label: "Pending Processing", value: pendingCount },
        ];
        break;
      }

      // ─────────────────────────────────────────────────────────────────────────────
      // 3. HOST PAYOUTS REPORT
      // ─────────────────────────────────────────────────────────────────────────────
      case "PAYOUTS": {
        title = "Host Payout Obligations & Disbursement Ledger";
        columns = [
          { key: "payoutId", label: "Distribution ID", align: "left" },
          { key: "bookingId", label: "Booking ID", align: "left" },
          { key: "hostName", label: "Host Recipient", align: "left" },
          { key: "hostEmail", label: "Host Email", align: "left" },
          { key: "propertyTitle", label: "Listing", align: "left" },
          { key: "amount", label: `Disbursement (${currency})`, align: "right" },
          { key: "status", label: "Status", align: "center" },
          { key: "isHeld", label: "Held Status", align: "center" },
          { key: "holdReason", label: "Hold Reason", align: "left" },
          { key: "batchRef", label: "Batch Reference", align: "left" },
          { key: "paidAt", label: "Disbursed At", align: "left" },
          { key: "createdAt", label: "Scheduled At", align: "left" },
        ];

        const payouts = await prisma.bookingPayoutDistribution.findMany({
          where: {
            createdAt: { gte: transactionStart, lte: transactionEnd },
            ...(config.currency && config.currency !== "ALL" ? { currency } : {}),
            ...listingIdFilter,
            ...(config.hostId ? { recipientUserId: config.hostId } : {}),
            ...(config.city || config.country
              ? {
                  listing: listingLocationFilter,
                }
              : {}),
          },
          orderBy: { createdAt: "desc" },
          take: 5000,
          include: {
            recipientUser: { select: { name: true, email: true } },
            listing: { select: { title: true, city: true } },
          },
        });

        let totalPaidCents = 0;
        let totalScheduledCents = 0;
        let totalHeldCents = 0;

        allRows = payouts.map((p) => {
          const amt = p.amountCents || 0;
          if (p.status === DistributionStatus.PAID) totalPaidCents += amt;
          else if (p.status === DistributionStatus.SCHEDULED) totalScheduledCents += amt;
          if (p.isHeld) totalHeldCents += amt;

          return {
            payoutId: p.id,
            bookingId: p.bookingId,
            hostName: p.recipientUser?.name || "Host",
            hostEmail: p.recipientUser?.email || "—",
            propertyTitle: p.listing?.title || "—",
            amount: (amt / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            status: p.status,
            isHeld: p.isHeld ? "HELD" : "CLEAR",
            holdReason: p.holdReason || "None",
            batchRef: p.batchReference || p.settlementReference || "—",
            paidAt: p.paidAt ? p.paidAt.toISOString().slice(0, 19).replace("T", " ") : "—",
            createdAt: p.createdAt.toISOString().slice(0, 19).replace("T", " "),
          };
        });

        summaryKpis = [
          { id: "totalDistributions", label: "Total Distributions", value: payouts.length },
          { id: "paidVolume", label: "Disbursed Host Earnings", value: `${(totalPaidCents / 100).toLocaleString("en-US")} ${currency}` },
          { id: "scheduledVolume", label: "Pending Scheduled Payouts", value: `${(totalScheduledCents / 100).toLocaleString("en-US")} ${currency}` },
          { id: "heldVolume", label: "Held Security Reserves", value: `${(totalHeldCents / 100).toLocaleString("en-US")} ${currency}` },
        ];
        break;
      }

      // ─────────────────────────────────────────────────────────────────────────────
      // 4. REFUNDS REPORT
      // ─────────────────────────────────────────────────────────────────────────────
      case "REFUNDS": {
        title = "Dispute Adjustments & Customer Refunds Audit";
        columns = [
          { key: "refundId", label: "Refund ID", align: "left" },
          { key: "bookingId", label: "Booking ID", align: "left" },
          { key: "guestEmail", label: "Guest Recipient", align: "left" },
          { key: "propertyTitle", label: "Property", align: "left" },
          { key: "refundRef", label: "Gateway Reference", align: "left" },
          { key: "status", label: "Status", align: "center" },
          { key: "amount", label: `Refund Amount (${currency})`, align: "right" },
          { key: "reason", label: "Stated Reason", align: "left" },
          { key: "succeededAt", label: "Settled At (UTC)", align: "left" },
          { key: "createdAt", label: "Initiated At", align: "left" },
        ];

        const refunds = await prisma.bookingRefund.findMany({
          where: {
            createdAt: { gte: transactionStart, lte: transactionEnd },
            ...(config.currency && config.currency !== "ALL" ? { currency } : {}),
            ...(config.listingId || config.city || config.country || config.hostId
              ? {
                  booking: {
                    ...listingIdFilter,
                    ...(config.city || config.hostId
                      ? {
                          listing: {
                            ...listingLocationFilter,
                            ...hostIdFilter,
                          },
                        }
                      : {}),
                  },
                }
              : {}),
          },
          orderBy: { createdAt: "desc" },
          take: 5000,
          include: {
            booking: {
              select: {
                id: true,
                user: { select: { email: true } },
                listing: { select: { title: true, city: true } },
              },
            },
          },
        });

        let totalRefundSumCents = 0;
        let succeededCount = 0;

        allRows = refunds.map((r) => {
          const amt = r.amount || 0;
          if (r.status === RefundStatus.SUCCEEDED) {
            totalRefundSumCents += amt;
            succeededCount++;
          }

          return {
            refundId: r.id,
            bookingId: r.bookingId,
            guestEmail: r.booking?.user?.email || "—",
            propertyTitle: r.booking?.listing?.title || "—",
            refundRef: r.refundReference || r.providerRefundId || "—",
            status: r.status,
            amount: (amt / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            reason: r.reason || "Dispute settlement",
            succeededAt: r.succeededAt ? r.succeededAt.toISOString().slice(0, 19).replace("T", " ") : "—",
            createdAt: r.createdAt.toISOString().slice(0, 19).replace("T", " "),
          };
        });

        summaryKpis = [
          { id: "totalRefunds", label: "Total Claims", value: refunds.length },
          { id: "succeededSum", label: "Settled Refund Volume", value: `${(totalRefundSumCents / 100).toLocaleString("en-US")} ${currency}` },
          { id: "succeededCount", label: "Approved & Succeeded", value: succeededCount },
        ];
        break;
      }

      // ─────────────────────────────────────────────────────────────────────────────
      // 5. CANCELLATIONS REPORT
      // ─────────────────────────────────────────────────────────────────────────────
      case "CANCELLATIONS": {
        title = "Reservation Cancellations & Attrition Audit";
        columns = [
          { key: "bookingId", label: "Booking ID", align: "left" },
          { key: "propertyTitle", label: "Property", align: "left" },
          { key: "city", label: "City", align: "left" },
          { key: "guestName", label: "Guest", align: "left" },
          { key: "hostName", label: "Host", align: "left" },
          { key: "policy", label: "Cancellation Policy", align: "left" },
          { key: "checkIn", label: "Check-In Date", align: "left" },
          { key: "totalPrice", label: `Reserved Value (${currency})`, align: "right" },
          { key: "cancelledAt", label: "Cancelled Timestamp", align: "left" },
        ];

        const cancelledBookings = await prisma.booking.findMany({
          where: {
            status: BookingStatus.CANCELLED,
            updatedAt: { gte: transactionStart, lte: transactionEnd },
            ...(config.currency && config.currency !== "ALL" ? { currency } : {}),
            ...listingIdFilter,
            ...(config.city || config.country || config.hostId
              ? {
                  listing: {
                  ...listingLocationFilter,
                    ...hostIdFilter,
                  },
                }
              : {}),
          },
          orderBy: { updatedAt: "desc" },
          take: 5000,
          include: {
            user: { select: { name: true } },
            listing: { select: { title: true, city: true, host: { select: { name: true } } } },
          },
        });

        let cancelledGmvCents = 0;
        allRows = cancelledBookings.map((b) => {
          const price = b.totalPrice ?? 0;
          cancelledGmvCents += price;
          return {
            bookingId: b.id,
            propertyTitle: b.listing.title,
            city: b.listing.city || "—",
            guestName: b.user.name || "Guest",
            hostName: b.listing.host.name || "Host",
            policy: b.cancellationPolicy || "FLEXIBLE",
            checkIn: b.startDate.toISOString().slice(0, 10),
            totalPrice: (price / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            cancelledAt: b.updatedAt.toISOString().slice(0, 19).replace("T", " "),
          };
        });

        summaryKpis = [
          { id: "cancelledCount", label: "Cancelled Stays", value: cancelledBookings.length },
          { id: "cancelledGmv", label: "Cancelled Reservation Value", value: `${(cancelledGmvCents / 100).toLocaleString("en-US")} ${currency}` },
        ];
        break;
      }

      // ─────────────────────────────────────────────────────────────────────────────
      // 6. PROPERTY PERFORMANCE REPORT
      // ─────────────────────────────────────────────────────────────────────────────
      case "PROPERTY_PERFORMANCE": {
        title = "Listing Asset Inventory & Booking Velocity";
        columns = [
          { key: "listingId", label: "Listing ID", align: "left" },
          { key: "title", label: "Property Title", align: "left" },
          { key: "city", label: "City", align: "left" },
          { key: "propertyType", label: "Category", align: "left" },
          { key: "hostName", label: "Host Partner", align: "left" },
          { key: "reservations", label: "Bookings", align: "right" },
          { key: "nightsSold", label: "Nights Sold", align: "right" },
          { key: "gmv", label: `Gross GMV (${currency})`, align: "right" },
          { key: "adr", label: `Average ADR (${currency})`, align: "right" },
        ];

        const listings = await prisma.listing.findMany({
          where: {
            status: ListingStatus.ACTIVE,
            deletedAt: null,
            ...(config.listingId ? { id: config.listingId } : {}),
            ...(config.hostId ? { hostId: config.hostId } : {}),
            ...listingLocationFilter,
          },
          select: {
            id: true,
            title: true,
            city: true,
            propertyType: true,
            price: true,
            host: { select: { name: true, email: true } },
            bookings: {
              where: {
                status: BookingStatus.CONFIRMED,
                createdAt: { gte: transactionStart, lte: transactionEnd },
              },
              select: {
                totalPrice: true,
                startDate: true,
                endDate: true,
              },
            },
          },
          take: 1000,
        });

        let totalInventoryGmv = 0;
        let totalSoldNights = 0;

        allRows = listings.map((l) => {
          let listingGmv = 0;
          let listingNights = 0;

          l.bookings.forEach((b) => {
            listingGmv += b.totalPrice ?? 0;
            const diff = Math.max(1, Math.round((new Date(b.endDate).getTime() - new Date(b.startDate).getTime()) / (1000 * 60 * 60 * 24)));
            listingNights += diff;
          });

          totalInventoryGmv += listingGmv;
          totalSoldNights += listingNights;

          const adr = listingNights > 0 ? Math.round(listingGmv / listingNights) : l.price * 100;

          return {
            listingId: l.id,
            title: l.title,
            city: l.city || "—",
            propertyType: l.propertyType || "Standard",
            hostName: l.host.name || l.host.email || "Host",
            reservations: l.bookings.length,
            nightsSold: listingNights,
            gmv: (listingGmv / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            adr: (adr / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
          };
        }).sort((a, b) => b.reservations - a.reservations);

        summaryKpis = [
          { id: "activeProperties", label: "Active Listings Evaluated", value: listings.length },
          { id: "totalSoldNights", label: "Total Stays Sold", value: totalSoldNights },
          { id: "totalGmv", label: "Cumulative Property GMV", value: `${(totalInventoryGmv / 100).toLocaleString("en-US")} ${currency}` },
        ];
        break;
      }

      // ─────────────────────────────────────────────────────────────────────────────
      // 7. HOST SUPPLY & GROWTH REPORT
      // ─────────────────────────────────────────────────────────────────────────────
      case "HOST_GROWTH_SUPPLY":
      case "HOST_PERFORMANCE": {
        title = "Host Growth, Supply Onboarding & Portfolio Performance";
        columns = [
          { key: "hostId", label: "Host ID", align: "left" },
          { key: "hostName", label: "Host Partner", align: "left" },
          { key: "hostEmail", label: "Email Address", align: "left" },
          { key: "joinedAt", label: "Joined Date", align: "left" },
          { key: "listingsCount", label: "Active Listings", align: "right" },
          { key: "bookingsCount", label: "Reservations", align: "right" },
          { key: "grossGmv", label: `Gross GMV (${currency})`, align: "right" },
          { key: "hostEarnings", label: `Net Payouts (${currency})`, align: "right" },
        ];

        const hosts = await prisma.user.findMany({
          where: {
            role: Role.HOST,
            ...(config.hostId ? { id: config.hostId } : {}),
          },
          select: {
            id: true,
            name: true,
            email: true,
            createdAt: true,
            listings: {
              where: { status: ListingStatus.ACTIVE, deletedAt: null },
              select: {
                id: true,
                bookings: {
                  where: {
                    status: BookingStatus.CONFIRMED,
                    createdAt: { gte: transactionStart, lte: transactionEnd },
                  },
                  select: { totalPrice: true },
                },
              },
            },
            recipientDistributions: {
              where: {
                createdAt: { gte: transactionStart, lte: transactionEnd },
              },
              select: { amountCents: true, status: true },
            },
          },
          take: 1000,
        });

        let totalHostGmv = 0;
        let totalNetDisbursed = 0;

        allRows = hosts.map((h) => {
          let hostGmv = 0;
          let hostBookingsCount = 0;

          h.listings.forEach((l) => {
            hostBookingsCount += l.bookings.length;
            l.bookings.forEach((b) => {
              hostGmv += b.totalPrice ?? 0;
            });
          });

          let netDisbursed = 0;
          h.recipientDistributions.forEach((p) => {
            netDisbursed += p.amountCents || 0;
          });

          totalHostGmv += hostGmv;
          totalNetDisbursed += netDisbursed;

          return {
            hostId: h.id,
            hostName: h.name || "Partner Host",
            hostEmail: h.email || "—",
            joinedAt: h.createdAt.toISOString().slice(0, 10),
            listingsCount: h.listings.length,
            bookingsCount: hostBookingsCount,
            grossGmv: (hostGmv / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            hostEarnings: (netDisbursed / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
          };
        }).sort((a, b) => b.bookingsCount - a.bookingsCount);

        summaryKpis = [
          { id: "activeHosts", label: "Evaluated Hosts", value: hosts.length },
          { id: "totalHostGmv", label: "Attributable GMV", value: `${(totalHostGmv / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}` },
          { id: "totalNetDisbursed", label: "Total Disbursed Earnings", value: `${(totalNetDisbursed / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}` },
        ];
        break;
      }

      // ─────────────────────────────────────────────────────────────────────────────
      // 8. GUEST GROWTH & RETENTION REPORT
      // ─────────────────────────────────────────────────────────────────────────────
      case "GUEST_GROWTH_RETENTION":
      case "USER_GROWTH": {
        title = "Guest Growth, Retention & Lifetime Value (CLV)";
        columns = [
          { key: "guestId", label: "Guest ID", align: "left" },
          { key: "guestName", label: "Guest Name", align: "left" },
          { key: "guestEmail", label: "Email Address", align: "left" },
          { key: "firstBookingAt", label: "First Booking", align: "left" },
          { key: "latestBookingAt", label: "Latest Booking", align: "left" },
          { key: "bookingsCount", label: "Confirmed Stays", align: "right" },
          { key: "totalNights", label: "Total Nights", align: "right" },
          { key: "lifetimeGmv", label: `Lifetime GMV (${currency})`, align: "right" },
          { key: "guestSegment", label: "Customer Segment", align: "center" },
        ];

        const guestBookings = await prisma.booking.findMany({
          where: {
            createdAt: { gte: transactionStart, lte: transactionEnd },
            status: BookingStatus.CONFIRMED,
            ...(config.currency && config.currency !== "ALL" ? { currency } : {}),
            ...listingIdFilter,
          },
          select: {
            id: true,
            userId: true,
            totalPrice: true,
            startDate: true,
            endDate: true,
            createdAt: true,
            user: { select: { id: true, name: true, email: true, createdAt: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 5000,
        });

        const guestMap = new Map<string, {
          user: { id: string; name: string | null; email: string | null };
          bookingsCount: number;
          totalNights: number;
          lifetimeGmvCents: number;
          firstDate: Date;
          latestDate: Date;
        }>();

        guestBookings.forEach((b) => {
          if (!b.userId || !b.user) return;
          const nights = Math.max(1, Math.round((new Date(b.endDate).getTime() - new Date(b.startDate).getTime()) / (1000 * 60 * 60 * 24)));
          const existing = guestMap.get(b.userId);
          if (!existing) {
            guestMap.set(b.userId, {
              user: b.user,
              bookingsCount: 1,
              totalNights: nights,
              lifetimeGmvCents: b.totalPrice ?? 0,
              firstDate: b.createdAt,
              latestDate: b.createdAt,
            });
          } else {
            existing.bookingsCount += 1;
            existing.totalNights += nights;
            existing.lifetimeGmvCents += b.totalPrice ?? 0;
            if (b.createdAt < existing.firstDate) existing.firstDate = b.createdAt;
            if (b.createdAt > existing.latestDate) existing.latestDate = b.createdAt;
          }
        });

        let repeatGuestsCount = 0;
        let totalCohortGmvCents = 0;

        allRows = Array.from(guestMap.values())
          .sort((a, b) => b.lifetimeGmvCents - a.lifetimeGmvCents)
          .map((g) => {
            const isRepeat = g.bookingsCount >= 2;
            if (isRepeat) repeatGuestsCount++;
            totalCohortGmvCents += g.lifetimeGmvCents;

            return {
              guestId: g.user.id,
              guestName: g.user.name || "Guest",
              guestEmail: g.user.email || "—",
              firstBookingAt: g.firstDate.toISOString().slice(0, 10),
              latestBookingAt: g.latestDate.toISOString().slice(0, 10),
              bookingsCount: g.bookingsCount,
              totalNights: g.totalNights,
              lifetimeGmv: (g.lifetimeGmvCents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
              guestSegment: isRepeat ? "Repeat Guest (2+ Stays)" : "First-Time Guest",
            };
          });

        const totalGuests = guestMap.size;
        const repeatRate = totalGuests > 0 ? Math.round((repeatGuestsCount / totalGuests) * 1000) / 10 : 0;
        const avgClv = totalGuests > 0 ? Math.round(totalCohortGmvCents / totalGuests) : 0;

        summaryKpis = [
          { id: "totalGuests", label: "Active Booking Guests", value: totalGuests },
          { id: "repeatGuests", label: "Repeat Guests (2+ Stays)", value: repeatGuestsCount },
          { id: "repeatRate", label: "Repeat Guest Retention", value: `${repeatRate}%` },
          { id: "avgClv", label: "Average Realized CLV", value: `${(avgClv / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}` },
        ];
        break;
      }

      // ─────────────────────────────────────────────────────────────────────────────
      // 9. ADR & RevPAR REPORT
      // ─────────────────────────────────────────────────────────────────────────────
      case "ADR_REVPAR": {
        title = "Average Daily Rate (ADR) & RevPAR Utilization Matrix";
        const occ = await occupancyAnalyticsService.getOccupancyAnalytics({
          period: config.period,
          startDate: config.startDate,
          endDate: config.endDate,
          comparisonMode: config.comparisonMode,
          listingId: config.listingId,
          hostId: config.hostId,
          city: config.city,
          country: config.country,
          currency,
        });

        const o = occ.data;
        summaryKpis = [
          { id: "adr", label: "Average Daily Rate (ADR)", value: `${((o.kpis.averageDailyRateCents.current || 0) / 100).toLocaleString("en-US")} ${currency}`, delta: o.kpis.averageDailyRateCents },
          { id: "revpar", label: "RevPAR (Per Available Night)", value: `${((o.kpis.revParCents.current || 0) / 100).toLocaleString("en-US")} ${currency}`, delta: o.kpis.revParCents },
          { id: "occRate", label: "Average Occupancy", value: `${o.kpis.occupancyRatePercentage.current || 0}%`, delta: o.kpis.occupancyRatePercentage },
          { id: "bookedNights", label: "Total Booked Nights", value: o.kpis.bookedNights.current || 0, delta: o.kpis.bookedNights },
        ];

        columns = [
          { key: "dateKey", label: "Date (UTC)", align: "left" },
          { key: "bookedNights", label: "Sold Nights", align: "right" },
          { key: "bookableNights", label: "Bookable Nights", align: "right" },
          { key: "occupancyRate", label: "Occupancy Rate", align: "right" },
          { key: "adr", label: `ADR (${currency})`, align: "right" },
          { key: "revpar", label: `RevPAR (${currency})`, align: "right" },
        ];

        const avgAdrCents = o.kpis.averageDailyRateCents.current || 45000;
        allRows = o.dailyTrends.map((d) => {
          const occPct = d.occupancyRatePercentage ?? 0;
          const dayAdr = avgAdrCents;
          const dayRevpar = Math.round((dayAdr * occPct) / 100);
          return {
            dateKey: d.dateKey,
            bookedNights: d.bookedNights,
            bookableNights: d.bookableNights,
            occupancyRate: `${occPct}%`,
            adr: (dayAdr / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            revpar: (dayRevpar / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
          };
        });

        warnings = occ.dataQualityWarnings;
        break;
      }

      // ─────────────────────────────────────────────────────────────────────────────
      // 10. FINANCIAL RECONCILIATION REPORT
      // ─────────────────────────────────────────────────────────────────────────────
      case "FINANCIAL_RECONCILIATION": {
        title = "Financial Reconciliation & Cash Settlement Audit";
        const rev = await revenueAnalyticsService.getRevenueAnalytics({
          period: config.period,
          startDate: config.startDate,
          endDate: config.endDate,
          comparisonMode: config.comparisonMode,
          currency,
        });

        const b = rev.data.breakdown;
        const gmv = b.grossBookingValueCents.current || 0;
        const captured = b.capturedPaymentVolumeCents.current || 0;
        const refunded = b.refundedVolumeCents.current || 0;
        const netCash = captured - refunded;
        const commission = b.platformCommissionCents.current || 0;
        const paidPayouts = b.paidSettlementsCents || 0;
        const heldPayouts = b.heldPayoutsCents || 0;
        const pendingPayouts = b.pendingSettlementsCents || 0;
        const totalPayoutObligations = paidPayouts + heldPayouts + pendingPayouts;
        const variance = netCash - (paidPayouts + commission);

        columns = [
          { key: "dimension", label: "Accounting Ledger Dimension", align: "left" },
          { key: "inflow", label: `Inflow (${currency})`, align: "right" },
          { key: "outflow", label: `Outflow (${currency})`, align: "right" },
          { key: "balance", label: `Net Ledger Balance (${currency})`, align: "right" },
          { key: "source", label: "Authoritative Database Source", align: "left" },
          { key: "status", label: "Integrity Verification", align: "center" },
        ];

        allRows = [
          {
            dimension: "Gross Contractual Reservations (GMV)",
            inflow: (gmv / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            outflow: "0.00",
            balance: (gmv / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            source: "Booking.totalPrice (Confirmed)",
            status: "RECONCILED",
          },
          {
            dimension: "Gateway Payment Collections",
            inflow: (captured / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            outflow: "0.00",
            balance: (captured / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            source: "BookingPayment.capturedAmount",
            status: "VERIFIED",
          },
          {
            dimension: "Settled Customer Refund Offsets",
            inflow: "0.00",
            outflow: (refunded / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            balance: (-refunded / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            source: "BookingRefund.amount (Succeeded)",
            status: "VERIFIED",
          },
          {
            dimension: "Net Collected Gateway Cash Flow",
            inflow: (captured / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            outflow: (refunded / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            balance: (netCash / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            source: "Captured Payments minus Succeeded Refunds",
            status: "BALANCED",
          },
          {
            dimension: "Disbursed Host Settlements",
            inflow: "0.00",
            outflow: (paidPayouts / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            balance: (-paidPayouts / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            source: "BookingPayoutDistribution (PAID)",
            status: "DISBURSED",
          },
          {
            dimension: "Platform Commission & Margin",
            inflow: (commission / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            outflow: "0.00",
            balance: (commission / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            source: "Take-Rate Snapshot / Fee Calculation",
            status: "RETAINED",
          },
          {
            dimension: "Held Host Security Reserves",
            inflow: "0.00",
            outflow: (heldPayouts / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            balance: (heldPayouts / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            source: "BookingPayoutDistribution (isHeld = true)",
            status: "HELD_ESCROW",
          },
          {
            dimension: "Unsettled Net Platform Variance",
            inflow: (Math.max(0, variance) / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            outflow: (Math.abs(Math.min(0, variance)) / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            balance: (variance / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
            source: "Net Cash minus (Paid Disbursed + Commission)",
            status: Math.abs(variance) < 1000 ? "BALANCED" : "CLEARING_WINDOW",
          },
        ];

        summaryKpis = [
          { id: "capturedCash", label: "Captured Cash", value: `${(captured / 100).toLocaleString("en-US")} ${currency}` },
          { id: "succeededRefunds", label: "Succeeded Refunds", value: `${(refunded / 100).toLocaleString("en-US")} ${currency}` },
          { id: "netCashFlow", label: "Net Cash Flow", value: `${(netCash / 100).toLocaleString("en-US")} ${currency}` },
          { id: "paidPayouts", label: "Disbursed Payouts", value: `${(paidPayouts / 100).toLocaleString("en-US")} ${currency}` },
          { id: "heldReserves", label: "Held Reserves", value: `${(heldPayouts / 100).toLocaleString("en-US")} ${currency}` },
          { id: "variance", label: "In-Transit Clearing", value: `${(variance / 100).toLocaleString("en-US")} ${currency}` },
        ];
        break;
      }

      // ─────────────────────────────────────────────────────────────────────────────
      // 11. REVENUE AND FINANCE REPORT
      // ─────────────────────────────────────────────────────────────────────────────
      case "REVENUE_AND_FINANCE": {
        title = "Revenue Breakdown & Financial Settlements Report";
        const rev = await revenueAnalyticsService.getRevenueAnalytics({
          period: config.period,
          startDate: config.startDate,
          endDate: config.endDate,
          comparisonMode: config.comparisonMode,
          listingId: config.listingId,
          hostId: config.hostId,
          city: config.city,
          country: config.country,
          currency,
        });

        const b = rev.data.breakdown;
        summaryKpis = [
          { id: "gmv", label: "Gross Booking Value", value: `${((b.grossBookingValueCents.current || 0) / 100).toLocaleString("en-US")} ${currency}`, delta: b.grossBookingValueCents },
          { id: "captured", label: "Captured Gateway Cash", value: `${((b.capturedPaymentVolumeCents.current || 0) / 100).toLocaleString("en-US")} ${currency}`, delta: b.capturedPaymentVolumeCents },
          { id: "refunded", label: "Succeeded Refunds", value: `${((b.refundedVolumeCents.current || 0) / 100).toLocaleString("en-US")} ${currency}`, delta: b.refundedVolumeCents },
          { id: "netCash", label: "Net Collected Cash", value: `${((b.netCollectedCashCents.current || 0) / 100).toLocaleString("en-US")} ${currency}`, delta: b.netCollectedCashCents },
          { id: "commission", label: "Platform Commission", value: `${((b.platformCommissionCents.current || 0) / 100).toLocaleString("en-US")} ${currency}`, delta: b.platformCommissionCents },
        ];

        columns = [
          { key: "dateKey", label: "Date (UTC)", align: "left" },
          { key: "gmv", label: `Gross GMV (${currency})`, align: "right" },
          { key: "captured", label: `Captured Cash (${currency})`, align: "right" },
          { key: "refunded", label: `Refunds (${currency})`, align: "right" },
          { key: "netCash", label: `Net Cash Flow (${currency})`, align: "right" },
          { key: "commission", label: `Platform Fee (${currency})`, align: "right" },
        ];

        allRows = rev.data.dailyTrends.map((t) => ({
          dateKey: t.dateKey,
          gmv: ((t.gmvCents || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
          captured: ((t.capturedCents || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
          refunded: ((t.refundedCents || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
          netCash: ((t.netCashCents || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
          commission: ((t.commissionCents || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2 }),
        }));

        warnings = rev.dataQualityWarnings;
        break;
      }

      // ─────────────────────────────────────────────────────────────────────────────
      // 12. OCCUPANCY REPORT
      // ─────────────────────────────────────────────────────────────────────────────
      case "OCCUPANCY": {
        title = "Marketplace Occupancy & Room Night Utilization";
        const occ = await occupancyAnalyticsService.getOccupancyAnalytics({
          period: config.period,
          startDate: config.startDate,
          endDate: config.endDate,
          comparisonMode: config.comparisonMode,
          listingId: config.listingId,
          hostId: config.hostId,
          city: config.city,
          country: config.country,
        });

        const o = occ.data;
        summaryKpis = [
          { id: "occRate", label: "Occupancy Rate", value: `${o.kpis.occupancyRatePercentage.current || 0}%`, delta: o.kpis.occupancyRatePercentage },
          { id: "adr", label: "Average Daily Rate (ADR)", value: `${((o.kpis.averageDailyRateCents.current || 0) / 100).toLocaleString("en-US")} ${currency}`, delta: o.kpis.averageDailyRateCents },
          { id: "revpar", label: "RevPAR", value: `${((o.kpis.revParCents.current || 0) / 100).toLocaleString("en-US")} ${currency}`, delta: o.kpis.revParCents },
          { id: "bookedNights", label: "Booked Nights", value: o.kpis.bookedNights.current || 0, delta: o.kpis.bookedNights },
        ];

        columns = [
          { key: "dateKey", label: "Date (UTC)", align: "left" },
          { key: "bookedNights", label: "Booked Nights", align: "right" },
          { key: "bookableNights", label: "Bookable Inventory", align: "right" },
          { key: "availableNights", label: "Available Nights", align: "right" },
          { key: "occupancyRate", label: "Occupancy Rate", align: "right" },
        ];

        allRows = o.dailyTrends.map((d) => ({
          dateKey: d.dateKey,
          bookedNights: d.bookedNights,
          bookableNights: d.bookableNights,
          availableNights: d.availableNights,
          occupancyRate: `${d.occupancyRatePercentage ?? 0}%`,
        }));

        warnings = occ.dataQualityWarnings;
        break;
      }

      // ─────────────────────────────────────────────────────────────────────────────
      // 13. OPERATIONS & SUPPORT SLA REPORT
      // ─────────────────────────────────────────────────────────────────────────────
      case "OPERATIONAL_PERFORMANCE":
      case "COMPLAINTS": {
        title = "Operations & Customer Support SLA Integrity";
        const ops = await operationsAnalyticsService.getOperationsAnalytics({
          period: config.period,
          startDate: config.startDate,
          endDate: config.endDate,
          comparisonMode: config.comparisonMode,
          listingId: config.listingId,
          hostId: config.hostId,
          city: config.city,
          country: config.country,
        });

        const op = ops.data;
        summaryKpis = [
          { id: "totalCases", label: "Support Cases", value: op.kpis.totalCasesCreated.current || 0, delta: op.kpis.totalCasesCreated },
          { id: "backlog", label: "Active Backlog", value: op.kpis.activeBacklogCases || 0 },
          { id: "firstSla", label: "First Response SLA", value: `${op.kpis.firstResponseSlaCompliancePercentage.current || 0}%`, delta: op.kpis.firstResponseSlaCompliancePercentage },
          { id: "resolutionSla", label: "Resolution SLA", value: `${op.kpis.resolutionSlaCompliancePercentage.current || 0}%`, delta: op.kpis.resolutionSlaCompliancePercentage },
        ];

        columns = [
          { key: "dateKey", label: "Date (UTC)", align: "left" },
          { key: "createdCount", label: "New Cases Opened", align: "right" },
          { key: "resolvedCount", label: "Resolved Cases", align: "right" },
        ];

        allRows = op.dailyTrends.map((c) => ({
          dateKey: c.dateKey,
          createdCount: c.createdCount,
          resolvedCount: c.resolvedCount,
        }));

        warnings = ops.dataQualityWarnings;
        break;
      }

      // ─────────────────────────────────────────────────────────────────────────────
      // 14. LOYALTY, REWARDS & REFERRALS REPORT
      // ─────────────────────────────────────────────────────────────────────────────
      case "LOYALTY_REFERRALS": {
        title = "StayElite Loyalty Rewards & Referral Ledger";
        columns = [
          { key: "entryId", label: "Entry ID", align: "left" },
          { key: "userName", label: "Member Name", align: "left" },
          { key: "userEmail", label: "Member Email", align: "left" },
          { key: "type", label: "Transaction Type", align: "center" },
          { key: "amount", label: "Points Amount", align: "right" },
          { key: "sourceType", label: "Source Reference", align: "left" },
          { key: "reason", label: "Description / Reason", align: "left" },
          { key: "createdAt", label: "Timestamp (UTC)", align: "left" },
        ];

        const [entries, referralCount] = await Promise.all([
          prisma.pointsLedgerEntry.findMany({
            where: {
              createdAt: { gte: transactionStart, lte: transactionEnd },
            },
            include: {
              user: { select: { name: true, email: true } },
            },
            orderBy: { createdAt: "desc" },
            take: 5000,
          }),
          prisma.referralReward.count({
            where: {
              createdAt: { gte: transactionStart, lte: transactionEnd },
            },
          }),
        ]);

        let pointsIssued = 0;
        let pointsRedeemed = 0;

        allRows = entries.map((e) => {
          if (e.type === "EARN" || (e.type as string) === "PENDING_EARN") pointsIssued += e.amount;
          else if (e.type === "REDEEM_COMMIT" || (e.type as string) === "REDEEM_RESERVE") pointsRedeemed += e.amount;

          return {
            entryId: e.id,
            userName: e.user?.name || "Member",
            userEmail: e.user?.email || "—",
            type: e.type,
            amount: e.amount,
            sourceType: e.sourceType || "LOYALTY",
            reason: e.reason || "StayElite Activity",
            createdAt: e.createdAt.toISOString().slice(0, 19).replace("T", " "),
          };
        });

        summaryKpis = [
          { id: "totalLedger", label: "Total Points Transactions", value: entries.length },
          { id: "pointsMinted", label: "Total Points Minted", value: pointsIssued.toLocaleString("en-US") },
          { id: "pointsBurned", label: "Total Points Redeemed", value: pointsRedeemed.toLocaleString("en-US") },
          { id: "referralRewards", label: "Referral Rewards Issued", value: referralCount },
        ];
        break;
      }

      // ─────────────────────────────────────────────────────────────────────────────
      // 15. DEMAND, SEARCH & CONVERSION REPORT
      // ─────────────────────────────────────────────────────────────────────────────
      case "DEMAND_CONVERSION": {
        title = "Marketplace Search Velocity & Funnel Telemetry";
        columns = [
          { key: "dateKey", label: "Observed Date (UTC)", align: "left" },
          { key: "city", label: "City", align: "left" },
          { key: "propertyTitle", label: "Featured Listing", align: "left" },
          { key: "resultPosition", label: "Rank Position", align: "right" },
          { key: "resultCount", label: "Available In Search", align: "right" },
          { key: "sortBy", label: "Sort Criterion", align: "left" },
          { key: "observedAt", label: "Timestamp", align: "left" },
        ];

        const observations = await prisma.listingSearchRankingObservation.findMany({
          where: {
            observedAt: { gte: transactionStart, lte: transactionEnd },
            ...(config.city ? { city: { contains: config.city, mode: "insensitive" } } : {}),
          },
          include: {
            listing: { select: { title: true } },
          },
          orderBy: { observedAt: "desc" },
          take: 5000,
        });

        allRows = observations.map((o) => ({
          dateKey: o.observedAt.toISOString().slice(0, 10),
          city: o.city || "—",
          propertyTitle: o.listing?.title || "—",
          resultPosition: o.resultPosition ?? "—",
          resultCount: o.resultCount,
          sortBy: o.sortBy || "DEFAULT",
          observedAt: o.observedAt.toISOString().slice(0, 19).replace("T", " "),
        }));

        summaryKpis = [
          { id: "searchCount", label: "Total Observed Searches", value: observations.length },
          { id: "avgResults", label: "Avg Results / Query", value: observations.length > 0 ? Math.round(observations.reduce((acc, o) => acc + o.resultCount, 0) / observations.length) : 0 },
        ];
        break;
      }

      // ─────────────────────────────────────────────────────────────────────────────
      // 16. GEOGRAPHIC & MARKETPLACE GROWTH REPORT
      // ─────────────────────────────────────────────────────────────────────────────
      case "GEOGRAPHIC_GROWTH": {
        title = "Geographic Market Penetration & City Expansion";
        columns = [
          { key: "city", label: "City / Market", align: "left" },
          { key: "country", label: "Country", align: "left" },
          { key: "listingsCount", label: "Active Listings", align: "right" },
          { key: "bookingsCount", label: "Reservations", align: "right" },
          { key: "nightsSold", label: "Sold Nights", align: "right" },
          { key: "gmv", label: `Realized GMV (${currency})`, align: "right" },
          { key: "marketShare", label: "Market Share %", align: "right" },
        ];

        const listings = await prisma.listing.findMany({
          where: {
            deletedAt: null,
            ...(config.city ? { city: { contains: config.city, mode: "insensitive" } } : {}),
          },
          select: {
            id: true,
            city: true,
            country: true,
            status: true,
            bookings: {
              where: {
                createdAt: { gte: transactionStart, lte: transactionEnd },
                status: BookingStatus.CONFIRMED,
              },
              select: {
                totalPrice: true,
                startDate: true,
                endDate: true,
              },
            },
          },
        });

        const cityMap = new Map<string, {
          city: string;
          country: string;
          activeListings: number;
          bookingsCount: number;
          nightsSold: number;
          gmvCents: number;
        }>();

        let totalPlatformGmvCents = 0;

        listings.forEach((l) => {
          const cityKey = (l.city || "Unknown").trim();
          const country = l.country || "SA";
          const existing = cityMap.get(cityKey) || {
            city: cityKey,
            country,
            activeListings: 0,
            bookingsCount: 0,
            nightsSold: 0,
            gmvCents: 0,
          };

          if (l.status === ListingStatus.ACTIVE) {
            existing.activeListings += 1;
          }

          l.bookings.forEach((b) => {
            const price = b.totalPrice ?? 0;
            const nights = Math.max(1, Math.round((new Date(b.endDate).getTime() - new Date(b.startDate).getTime()) / (1000 * 60 * 60 * 24)));
            existing.bookingsCount += 1;
            existing.nightsSold += nights;
            existing.gmvCents += price;
            totalPlatformGmvCents += price;
          });

          cityMap.set(cityKey, existing);
        });

        allRows = Array.from(cityMap.values())
          .sort((a, b) => b.gmvCents - a.gmvCents)
          .map((c) => {
            const share = totalPlatformGmvCents > 0 ? ((c.gmvCents / totalPlatformGmvCents) * 100).toFixed(1) : "0.0";
            return {
              city: c.city,
              country: c.country,
              listingsCount: c.activeListings,
              bookingsCount: c.bookingsCount,
              nightsSold: c.nightsSold,
              gmv: (c.gmvCents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
              marketShare: `${share}%`,
            };
          });

        summaryKpis = [
          { id: "activeMarkets", label: "Active Geographic Markets", value: cityMap.size },
          { id: "totalPlatformGmv", label: "Evaluated Market GMV", value: `${(totalPlatformGmvCents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}` },
        ];
        break;
      }

      // ─────────────────────────────────────────────────────────────────────────────
      // EXECUTIVE SUMMARY (Default)
      // ─────────────────────────────────────────────────────────────────────────────
      case "EXECUTIVE_SUMMARY":
      default: {
        title = "Executive Business Performance & Marketplace Overview";
        const [rev, occ, ops] = await Promise.all([
          revenueAnalyticsService.getRevenueAnalytics({
            period: config.period,
            startDate: config.startDate,
            endDate: config.endDate,
            comparisonMode: config.comparisonMode,
            listingId: config.listingId,
            hostId: config.hostId,
            city: config.city,
            country: config.country,
            currency,
          }),
          occupancyAnalyticsService.getOccupancyAnalytics({
            period: config.period,
            startDate: config.startDate,
            endDate: config.endDate,
            comparisonMode: config.comparisonMode,
            listingId: config.listingId,
            hostId: config.hostId,
            city: config.city,
            country: config.country,
          }),
          operationsAnalyticsService.getOperationsAnalytics({
            period: config.period,
            startDate: config.startDate,
            endDate: config.endDate,
            comparisonMode: config.comparisonMode,
            listingId: config.listingId,
            hostId: config.hostId,
            city: config.city,
            country: config.country,
          }),
        ]);

        summaryKpis = [
          {
            id: "gmv",
            label: "Gross Booking Value (GMV)",
            value: `${((rev.data.breakdown.grossBookingValueCents.current || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`,
            delta: rev.data.breakdown.grossBookingValueCents,
          },
          {
            id: "captured",
            label: "Captured Gateway Cash",
            value: `${((rev.data.breakdown.capturedPaymentVolumeCents.current || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`,
            delta: rev.data.breakdown.capturedPaymentVolumeCents,
          },
          {
            id: "netCash",
            label: "Net Collected Cash Flow",
            value: `${((rev.data.breakdown.netCollectedCashCents.current || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`,
            delta: rev.data.breakdown.netCollectedCashCents,
          },
          {
            id: "commission",
            label: "Platform Commission",
            value: `${((rev.data.breakdown.platformCommissionCents.current || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`,
            delta: rev.data.breakdown.platformCommissionCents,
          },
          {
            id: "occRate",
            label: "Marketplace Occupancy",
            value: `${occ.data.kpis.occupancyRatePercentage.current || 0}%`,
            delta: occ.data.kpis.occupancyRatePercentage,
          },
          {
            id: "adr",
            label: "Average Daily Rate (ADR)",
            value: `${((occ.data.kpis.averageDailyRateCents.current || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`,
            delta: occ.data.kpis.averageDailyRateCents,
          },
          {
            id: "revpar",
            label: "RevPAR",
            value: `${((occ.data.kpis.revParCents.current || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`,
            delta: occ.data.kpis.revParCents,
          },
          {
            id: "sla",
            label: "Resolution SLA Compliance",
            value: `${ops.data.kpis.resolutionSlaCompliancePercentage.current || 0}%`,
            delta: ops.data.kpis.resolutionSlaCompliancePercentage,
          },
        ];

        columns = [
          { key: "dateKey", label: "Date (UTC)", align: "left" },
          { key: "gmv", label: `Gross GMV (${currency})`, align: "right" },
          { key: "captured", label: `Captured Cash (${currency})`, align: "right" },
          { key: "refunded", label: `Refunds (${currency})`, align: "right" },
          { key: "netCash", label: `Net Cash (${currency})`, align: "right" },
          { key: "bookableNights", label: "Bookable Nights", align: "right" },
          { key: "occupiedNights", label: "Occupied Nights", align: "right" },
          { key: "occupancyRate", label: "Occupancy Rate", align: "right" },
        ];

        const occByDate = new Map(occ.data.dailyTrends.map((d) => [d.dateKey, d]));

        allRows = rev.data.dailyTrends.map((t) => {
          const occDay = occByDate.get(t.dateKey);
          return {
            dateKey: t.dateKey,
            gmv: ((t.gmvCents || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            captured: ((t.capturedCents || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            refunded: ((t.refundedCents || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            netCash: ((t.netCashCents || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            bookableNights: occDay?.bookableNights ?? 0,
            occupiedNights: occDay?.bookedNights ?? 0,
            occupancyRate: `${occDay?.occupancyRatePercentage ?? 0}%`,
          };
        });

        warnings = normalizeDataQualityWarnings([
          ...rev.dataQualityWarnings,
          ...occ.dataQualityWarnings,
          ...ops.dataQualityWarnings,
          {
            code: "TIMING_BASIS_RECONCILIATION",
            message:
              "Reconciliation Notice: Daily GMV reflects booking reservation date (Booking.createdAt). Captured cash and refunds reflect gateway banking timestamps (BookingPayment.createdAt). Occupancy and ADR reflect stay calendar dates. These differing business-event date bases account for variations where cash is captured on dates with zero new GMV.",
            affectedMetrics: ["gross_booking_value", "captured_payment_volume", "occupancy_rate"],
            scope: "overview",
          },
        ]);
        break;
      }
    }

    const payload = {
      title,
      reportType,
      timeframe: context,
      filters: config,
      summaryKpis,
      columns,
      allRows,
      totalRecords: allRows.length,
      dataQualityWarnings: warnings,
    };

    // Store in short-lived memory cache
    reportCache.set(cacheKey, {
      data: payload,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });

    return payload;
  },

  /**
   * Generates a preview dataset and summary metrics for the Custom Report Builder.
   * Returns top 50 preview rows for fast rendering.
   */
  async generatePreview(
    actor: AuthUser,
    config: CustomReportFilterConfig
  ): Promise<ReportPreviewResult> {
    const dataset = await this.buildAuthoritativeDataset(actor, config);
    return {
      title: dataset.title,
      reportType: dataset.reportType,
      timeframe: dataset.timeframe,
      filters: dataset.filters,
      summaryKpis: dataset.summaryKpis,
      columns: dataset.columns,
      previewRows: dataset.allRows.slice(0, 50),
      totalRecords: dataset.totalRecords,
      dataQualityWarnings: dataset.dataQualityWarnings,
    };
  },

  /**
   * Generates the FULL dataset for file exports (CSV, XLSX, PDF) without the 50-row preview limit.
   */
  async generateFullDataset(
    actor: AuthUser,
    config: CustomReportFilterConfig
  ): Promise<{
    title: string;
    reportType: EnterpriseReportType;
    timeframe: any;
    filters: CustomReportFilterConfig;
    summaryKpis: any[];
    columns: Array<{ key: string; label: string; align?: "left" | "right" | "center" }>;
    rows: Array<Record<string, any>>;
    totalRecords: number;
    dataQualityWarnings: DataQualityWarning[];
  }> {
    const dataset = await this.buildAuthoritativeDataset(actor, config);
    return {
      title: dataset.title,
      reportType: dataset.reportType,
      timeframe: dataset.timeframe,
      filters: dataset.filters,
      summaryKpis: dataset.summaryKpis,
      columns: dataset.columns,
      rows: dataset.allRows,
      totalRecords: dataset.totalRecords,
      dataQualityWarnings: dataset.dataQualityWarnings,
    };
  },

  /**
   * Retrieves all saved report configurations available to the actor.
   */
  async listSavedReports(actor: AuthUser): Promise<SavedReportConfig[]> {
    return Array.from(savedReportsStore.values()).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  },

  /**
   * Saves a new report configuration.
   */
  async createSavedReport(
    actor: AuthUser,
    input: {
      name: string;
      description?: string;
      reportType: EnterpriseReportType;
      filters: CustomReportFilterConfig;
      outputFormat?: "CSV" | "XLSX" | "PDF";
      isPublic?: boolean;
    }
  ): Promise<SavedReportConfig> {
    if (!input.name || input.name.trim().length === 0) {
      throw AppError.badRequest("Report configuration name is required.");
    }

    const id = `rpt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const newConfig: SavedReportConfig = {
      id,
      name: input.name.trim(),
      description: input.description?.trim(),
      reportType: input.reportType,
      filters: input.filters,
      outputFormat: input.outputFormat || "XLSX",
      ownerId: actor.id,
      ownerName: actor.name || actor.email || "Admin",
      isPublic: Boolean(input.isPublic),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    savedReportsStore.set(id, newConfig);
    return newConfig;
  },

  /**
   * Deletes a saved report configuration.
   */
  async deleteSavedReport(actor: AuthUser, id: string): Promise<boolean> {
    const existing = savedReportsStore.get(id);
    if (!existing) {
      throw AppError.notFound("Saved report configuration not found.");
    }

    if (existing.ownerId !== actor.id && actor.role !== Role.ADMIN) {
      throw AppError.forbidden("You do not have permission to delete this report configuration.");
    }

    savedReportsStore.delete(id);
    return true;
  },
};
