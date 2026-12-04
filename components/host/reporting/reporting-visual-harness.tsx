"use client";

import { HostKpiOverview } from "@/components/host/dashboard/host-kpi-overview";
import { HostEarningsClient } from "@/app/(protected)/host/earnings/host-earnings-client";
import { HostInsightsClient } from "@/app/(protected)/host/insights/host-insights-client";
import type { HostDashboardData } from "@/services/host-dashboard.service";
import type { HostEarningsDetails } from "@/services/payout.service";
import type { HostInsightsData } from "@/services/host-insights.service";
import type { HostDashboardEntitlements, HostDashboardFeature } from "@/lib/entitlements/host-dashboard";
import { useSearchParams } from "next/navigation";

const enabledFeatures = Object.fromEntries([
  "DASHBOARD_OVERVIEW", "BASIC_EARNINGS", "RESERVATIONS_AND_CALENDAR", "BASIC_INSIGHTS", "REVIEWS_AND_RATINGS",
  "BASIC_LISTING_PERFORMANCE", "LISTING_HEALTH_AND_OPPORTUNITIES", "HOST_MANAGEMENT", "ADVANCED_EARNINGS",
  "REVPAN", "BOOKING_BEHAVIOR", "ADVANCED_PROPERTY_COMPARISON", "OPERATIONS_AND_PROFITABILITY",
].map((feature) => [feature, true])) as Record<HostDashboardFeature, boolean>;

const entitlements: HostDashboardEntitlements = {
  plan: "DASHBOARD_PLUS", tier: "PLUS", status: "ACTIVE", accessStatus: "Plus — Paid", expiresAt: null,
  source: "PROFILE", hasDashboardPlus: true, features: enabledFeatures,
};

const period = {
  preset: "this_month" as const, label: "December 2026", startDateKey: "2026-12-01", endDateKey: "2026-12-31",
  comparisonStartDateKey: "2026-11-01", comparisonEndDateKey: "2026-11-30", comparisonLabel: "vs November 2026",
};

const dashboardData = {
  hostId: "fixture-host", hostName: "Avery Host", hostEmail: "avery@example.test", accountStatus: "ACTIVE", isAccountInGoodStanding: true,
  filterListingId: null, listings: [{ id: "listing-a", title: "The Palm House — Riyadh" }, { id: "listing-b", title: "Old Town Studio with an exceptionally long descriptive title" }],
  filterCurrency: "SAR", availableCurrencies: ["SAR"], reportingPeriod: period,
  thisMonthSnapshot: { periodLabel: period.label, bookingsCount: 14, previousMonthBookingsCount: 11, bookingsChangePercentage: 27, cancellationsCount: 1, cancellationRatePercentage: 7.1, averageStayNights: 3.4, previousMonthAverageStayNights: 3.1 },
  reservationSummary: { totalBookings: 34, upcomingCount: 4, todayCount: 1, currentStayCount: 2, completedCount: 28, pendingApprovalCount: 0, guestCancelledCount: 1, hostCancelledCount: 0, excludedHostCancelledCount: 0 },
  reportingActivity: { confirmedBookingsCount: 14, completedStaysCount: 9, completedNightsCount: 31, cancelledBookingsCount: 1 },
  kpis: {
    periodLabel: period.label,
    monthlyEarnings: { amountCents: 428400, currency: "SAR", periodLabel: period.label, previousMonthAmountCents: 361100, changePercentage: 18.6 },
    ytdEarnings: { amountCents: 3921800, currency: "SAR", periodLabel: "2026" },
    upcomingPayout: { totalUpcomingAmountCents: 98600, currency: "SAR", nextPayoutAmountCents: 24650, nextEligibleStayStartDate: "2026-12-18", nextPayoutListingTitle: "The Palm House — Riyadh", nextPayoutGuestName: "Maya", nextPayoutStatus: "SCHEDULED", nextPayoutExpectedArrival: "Dec 18, 2026", nextPayoutMethodMasked: "•••• 2048", count: 4, excludedForPaymentStatusCount: 0, periodLabel: "Upcoming stays" },
    occupancy: { ratePercentage: 74, bookedNights: 46, availableNights: 13, totalBookableNights: 62, blockedNights: 3, periodLabel: period.label },
    averageBookingValue: { hostPayoutCents: 47500, guestTotalCents: 56200, currency: "SAR", completedBookingsCount: 9, periodLabel: period.label },
    averageStayLength: { nights: 3.4, completedStaysCount: 9, periodLabel: period.label },
    cancellationRate: { overallPercentage: 2.9, hostPercentage: 0, totalCancelledCount: 1, hostCancelledCount: 0, guestCancelledCount: 1, excludedHostCancelledCount: 0, periodLabel: "All-time" },
    averageRating: { overallRating: 4.91, totalReviewsCount: 28, periodLabel: "All-time" },
    nextUpcomingReservation: { id: "booking-1", guestName: "Maya R.", guestImage: null, listingTitle: "The Palm House — Riyadh", startDate: "2026-12-18", endDate: "2026-12-22", checkInTime: "15:00", nights: 4, guests: 2, hostPayoutCents: 24650, isPayoutEligible: true, currency: "SAR", status: "CONFIRMED" },
    upcomingReservations: [{ id: "booking-1", guestName: "Maya R.", guestImage: null, listingTitle: "The Palm House — Riyadh", startDate: "2026-12-18", endDate: "2026-12-22", checkInTime: "15:00", nights: 4, guests: 2, hostPayoutCents: 24650, isPayoutEligible: true, currency: "SAR", status: "CONFIRMED" }],
  },
  earnings: { monthlyEarningsCents: 428400, ytdEarningsCents: 3921800, upcomingPayoutsCents: 98600, completedPayoutsCents: 428400, grossEarningsCents: 514000, deductionsCents: 73600, netEarningsCents: 428400, currency: "SAR", hasMixedCurrencies: false, currencyBreakdown: [], refunds: { amountCents: 12000, count: 1, periodLabel: "All recorded cancellations", source: "BOOKING_CANCELLATION_SNAPSHOT" }, adjustments: { status: "DATA_UNAVAILABLE", message: "No recorded adjustments." }, bookingsWithoutPayoutSnapshotCount: 0, bookingsExcludedForPaymentStatusCount: 0, itemizedBreakdown: { accommodationSubtotalCents: 474000, extraGuestFeeCents: 0, petFeeCents: 0, cleaningFeeCents: 40000, hostServiceFeeCents: 73600, taxesCollectedForHostCents: 0, netHostPayoutCents: 428400 } },
  reviews: { overallRating: 4.91, totalReviewsCount: 28, ratingDistribution: { 1: 0, 2: 0, 3: 1, 4: 4, 5: 23 }, categoryRatings: { cleanliness: 4.9, accuracy: 4.9, checkIn: 5, communication: 4.8, location: 4.9, value: 4.8 }, trend: [], recentReviews: [] },
  messaging: { responseRatePercentage: 100, averageResponseTimeMinutes: 18, totalGuestInquiries: 12, respondedCount: 12, respondedWithin24hCount: 12 },
  guestAnalytics: { uniqueGuestsCount: 24, completedGuestStaysCount: 28, returningGuestsCount: 4, returningGuestsPercentage: 16.7, guestOriginCountries: [{ country: "Saudi Arabia", guestCount: 12, sharePercentage: 50 }, { country: "UAE", guestCount: 7, sharePercentage: 29 }], guestOrigins: [], staysWithoutRecordedOriginCount: 0, checkInInstructionsViewed: { status: "ACTIVE", message: "", viewedCount: 8, notViewedCount: 1, eligibleReservationsCount: 9, trackingStartedAt: "2026-01-01" } },
  listingPerformance: { totalListings: 2, activeListings: 2, draftListings: 0, pausedListings: 0, pageViews: { status: "ACTIVE", message: "", count: 1240, trackingStartedAt: "2026-01-01" }, conversionRate: { status: "ACTIVE", message: "", percentage: 3.4, attributedConfirmedBookings: 14, searchImpressions: 9100, trackingStartedAt: "2026-01-01" } },
  listingHealth: { responseRatePercentage: 100, averageResponseTimeMinutes: 18, totalGuestInquiries: 12, listings: [{ listingId: "listing-a", title: "The Palm House — Riyadh", status: "ACTIVE", published: true, isPaused: false, photoCount: 12, amenityCount: 18, completedChecks: 10, totalChecks: 10, missingFields: [] }, { listingId: "listing-b", title: "Old Town Studio with an exceptionally long descriptive title", status: "ACTIVE", published: true, isPaused: false, photoCount: 8, amenityCount: 11, completedChecks: 9, totalChecks: 10, missingFields: ["check-in instructions"] }] },
  superhostEvaluation: { officialStatus: false, lastEvaluatedAt: null, nextEvaluationAt: "2027-01-01T00:00:00.000Z", currentProgress: { completedReservationsCount: 28, completedNightsCount: 92, reservationPathMet: true, longStayPathMet: false, hostingVolumeMet: true, overallRating: 4.91, publishedReviewCount: 28, ratingMet: true, responseRatePercentage: 100, responseRateMet: true, hostCancellationRatePercentage: 0, hostCancellationCount: 0, cancellationDenominator: 28, cancellationMet: true, accountGoodStanding: true, accountStandingMet: true, qualification: { eligibilityStatus: "ELIGIBLE", criteria: [], missingInformation: [], unresolvedPolicyDependencies: [] }, eligibleNow: true }, isQualified: true, evaluatedWindowMonths: 12, windowStart: "2026-01-01T00:00:00.000Z", windowEnd: "2026-12-31T00:00:00.000Z", metrics: { completedReservationsCount: 28, requiredReservationsCount: 10, completedNightsCount: 92, meetsReservationOrNightsThreshold: true, overallRating: 4.91, requiredRating: 4.8, meetsRatingThreshold: true, responseRatePercentage: 100, requiredResponseRatePercentage: 90, meetsResponseRateThreshold: true, hostCancellationRatePercentage: 0, maxPermittedCancellationRatePercentage: 1, meetsCancellationThreshold: true, accountGoodStanding: true, activeListingCount: 2 }, gaps: [] },
  guestFavoriteSummary: [], recommendations: [], entitlements,
  performanceTrend: [
    { key: "2026-12-01", label: "Dec 1", earningsCents: 84200, previousEarningsCents: 71000, occupancyPercentage: 68, previousOccupancyPercentage: 62 },
    { key: "2026-12-08", label: "Dec 8", earningsCents: 116400, previousEarningsCents: 98000, occupancyPercentage: 76, previousOccupancyPercentage: 69 },
    { key: "2026-12-15", label: "Dec 15", earningsCents: 90200, previousEarningsCents: 84000, occupancyPercentage: 72, previousOccupancyPercentage: 66 },
    { key: "2026-12-22", label: "Dec 22", earningsCents: 137600, previousEarningsCents: 108100, occupancyPercentage: 80, previousOccupancyPercentage: 74 },
  ],
  propertyPerformance: [
    { listingId: "listing-a", title: "The Palm House — Riyadh", coverPhotoUrl: null, status: "ACTIVE", published: true, isPaused: false, earningsCents: 284000, currency: "SAR", occupancyRatePercentage: 79, bookedNights: 29, bookableNights: 37, reservationsCount: 8, overallRating: 4.94, reviewsCount: 18 },
    { listingId: "listing-b", title: "Old Town Studio with an exceptionally long descriptive title", coverPhotoUrl: null, status: "ACTIVE", published: true, isPaused: false, earningsCents: 144400, currency: "SAR", occupancyRatePercentage: 68, bookedNights: 17, bookableNights: 25, reservationsCount: 6, overallRating: 4.86, reviewsCount: 10 },
  ],
  operationalAttention: { cleaningTasksPendingCount: 1, overdueCleaningCount: 0, maintenanceOpenCount: 1, overdueMaintenanceCount: 0 },
  upcomingCheckOuts: [{ id: "booking-co-1", guestName: "Omar S.", listingTitle: "The Palm House — Riyadh", endDate: "2026-12-12", checkOutTime: "11:00", nights: 3 }],
} as unknown as HostDashboardData;

const reporting = {
  timeframe: "monthly" as const, timeframeLabel: period.label, startDateKey: period.startDateKey, endDateKey: period.endDateKey, selectedMonth: 12, selectedYear: 2026, monthLabel: period.label, selectedListingId: null, selectedCurrency: "SAR", listings: dashboardData.listings, currencies: ["SAR"],
  totalsByCurrency: [{ currency: "SAR", monthlyRecognized: 428400, upcomingPayout: 98600, ytdGross: 4600000, ytdAdjustments: -12000, ytdPlatformFee: 678200, ytdNet: 3921800 }],
  chart: { currency: "SAR", timeframe: "monthly" as const, points: [
    { key: "2026-12-01", label: "Dec 1", fullLabel: "December 1", amount: 84200, netEarnings: 84200, grossEarnings: 98000, platformFee: 13800, refunds: 0, adjustments: 0, completedStaysCount: 2, propertyBreakdown: [] },
    { key: "2026-12-08", label: "Dec 8", fullLabel: "December 8", amount: 116400, netEarnings: 116400, grossEarnings: 135000, platformFee: 18600, refunds: 0, adjustments: 0, completedStaysCount: 3, propertyBreakdown: [] },
    { key: "2026-12-15", label: "Dec 15", fullLabel: "December 15", amount: 90200, netEarnings: 90200, grossEarnings: 104000, platformFee: 13800, refunds: 0, adjustments: 0, completedStaysCount: 2, propertyBreakdown: [] },
    { key: "2026-12-22", label: "Dec 22", fullLabel: "December 22", amount: 137600, netEarnings: 137600, grossEarnings: 177000, platformFee: 27400, refunds: 12000, adjustments: 0, completedStaysCount: 2, propertyBreakdown: [] },
  ], daily: [], monthly: [] },
  comparison: { enabled: true, periodLabel: "November 2026", timeframe: "monthly", startDateKey: "2026-11-01", endDateKey: "2026-11-30", netEarnings: 361100, grossEarnings: 425000, platformFee: 63900, completedStaysCount: 8, deltaEarnings: 67300, deltaPercentage: 18.6, deltaDirection: "increase" as const, chartPoints: [] },
  reports: [{ year: 2026, month: 11, label: "November 2026", currency: "SAR", amount: 361100 }], sourceBreakdown: { bookings: 388400, cleaningFees: 40000, serviceFees: 0, other: 0, total: 428400, bookingsPercentage: 91, cleaningPercentage: 9, servicePercentage: 0, otherPercentage: 0 }, listingTypeBreakdown: [], payoutStatusBreakdown: [], performanceMetrics: { totalEarnings: 428400, totalEarningsDelta: 18.6, bookingsCount: 9, bookingsDelta: 12.5, averagePerBooking: 47600, averagePerBookingDelta: 5.4, hostCommission: 73600, hostCommissionDelta: 2.1, totalGuests: 21, totalGuestsDelta: 16.7 }, dataBasis: "COMPLETED_STAY_NET_HOST_PAYOUT" as const, unavailableSnapshotCount: 0,
};

const earningsData = {
  summary: {
    currency: "SAR",
    totalPaidVolume: 329800,
    totalPaidCount: 7,
    totalUpcomingVolume: 98600,
    totalUpcomingCount: 4,
    totalOutstandingUpcomingVolume: 98600,
    totalOutstandingUpcomingCount: 4,
    totalOutstandingEligibleVolume: 24650,
    totalOutstandingEligibleCount: 1,
    totalOutstandingScheduledVolume: 73950,
    totalOutstandingScheduledCount: 3,
    eligibleSettlementVolume: 24650,
    eligibleSettlementCount: 1,
    scheduledPendingVolume: 73950,
    scheduledPendingCount: 3,
    totalTaxesCollectedVolume: 0,
  },
  payoutMethods: [],
  upcomingPayouts: [],
  completedPayouts: [],
  adjustments: [],
  reporting,
} as unknown as HostEarningsDetails;
const insightsData = { activeTab: "stats", entitlements, reportingPeriod: period, selectedListingId: null, listings: dashboardData.listings, reviews: dashboardData.reviews, stats: { earnings: dashboardData.earnings, kpis: dashboardData.kpis, performance: { confirmedBookingsCount: 14, completedStaysCount: 9, occupancyRatePercentage: 74, bookedNights: 46, availableNights: 13, totalBookableNights: 62, averageDailyRateCents: 9300, averageBookingValueCents: 47500, averageStayNights: 3.4, currency: "SAR" }, quality: { responseRatePercentage: 100, averageResponseTimeMinutes: 18, hostCancellationRatePercentage: 0, totalCancelledCount: 1 }, listingInventory: { totalListings: 2, activeListings: 2, draftListings: 0, pausedListings: 0 }, analyticsLimitations: { pageViews: dashboardData.listingPerformance.pageViews, conversionRate: dashboardData.listingPerformance.conversionRate }, quickStats: { overallRating: 4.91, totalReviewsCount: 28, responseRatePercentage: 100, responseInquiryCount: 12, netEarningsCents: 428400, confirmedBookingsCount: 14, listingViews: 1240 }, chartComparison: { label: period.label, comparisonLabel: "vs November 2026", occupancy: { current: 74, previous: 68, bookedNights: 46, availableNights: 13 }, bookings: { current: 14, previous: 11, completedStays: 9, cancelledBookings: 1 }, earnings: { current: 428400, previous: 361100, currency: "SAR" } } }, opportunities: { items: [], totalCount: 0, completedChecksCount: 8, totalChecksCount: 10 }, superhost: { officialStatus: false, isQualified: true, windowStart: "2026-01-01", windowEnd: "2026-12-31", nextEvaluationAt: "2027-01-01", eligibilityStatus: "ELIGIBLE" as const, criteria: [], gaps: [], benefits: [] } } as unknown as HostInsightsData;

export function ReportingVisualHarness() {
  const view = useSearchParams().get("view") || "dashboard";
  const section = view === "earnings"
    ? <section><p className="mb-3 text-xs font-medium text-zinc-500">Development fixture · Earnings</p><HostEarningsClient initialData={earningsData} entitlements={entitlements} /></section>
    : view === "insights"
      ? <section><p className="mb-3 text-xs font-medium text-zinc-500">Development fixture · Insights</p><HostInsightsClient initialData={insightsData} /></section>
      : <section><p className="mb-3 text-xs font-medium text-zinc-500">Development fixture · Dashboard</p><HostKpiOverview initialData={dashboardData} disableRemoteRefresh /></section>;
  return <main className="min-h-screen bg-[#f7f7f6] px-4 py-8 sm:px-6"><div className="mx-auto max-w-7xl">{section}</div></main>;
}
