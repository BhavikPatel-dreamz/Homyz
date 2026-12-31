import "server-only";

import type { AuthUser } from "@/lib/auth/types";
import { formatPercentage } from "@/lib/dashboard/formatters";
import {
  getHostDashboardData,
  type HostDashboardData,
  type HostDashboardFilterOptions,
} from "@/services/host-dashboard.service";
import { prisma } from "@/lib/db/prisma";
import { accessibleHostListingWhere } from "@/lib/permissions/host-listing-access";
import {
  hostReviewsInsightsService,
  type HostReviewItemDTO,
  type HostReviewsFilterOptions,
  type HostReviewsOverviewData,
} from "@/services/host-reviews-insights.service";
import { resolveReportingPeriod, type DateRangePreset } from "@/lib/dashboard/reporting-filter";
import {
  getHostDashboardEntitlements,
  type HostDashboardEntitlements,
} from "@/lib/entitlements/host-dashboard";
import { AppError } from "@/lib/api/errors";

export type InsightsTab = "reviews" | "stats" | "opportunities" | "superhost";

export interface HostInsightsQuery {
  tab?: InsightsTab;
  listingId?: string;
  period?: DateRangePreset;
  startDate?: string;
  endDate?: string;
  currency?: string;
}

export interface HostInsightsOpportunityItem {
  id: string;
  priority: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  category: "PHOTOS" | "AMENITIES" | "DETAILS" | "POLICIES" | "MESSAGING" | "REVIEWS";
  title: string;
  description: string;
  listingId?: string;
  listingTitle?: string;
  actionLabel: string;
  actionHref: string;
  impact: string;
}

export interface HostInsightsSuperhostCriterion {
  id: string;
  title: string;
  description: string;
  currentValue: string;
  targetValue: string;
  progressPercentage: number | null;
  isMet: boolean;
  status: "PASS" | "FAIL" | "BLOCKED";
}

export interface HostInsightsData {
  activeTab: InsightsTab;
  entitlements: HostDashboardEntitlements;
  reportingPeriod: HostDashboardData["reportingPeriod"];
  selectedListingId: string | null;
  listings: HostDashboardData["listings"];
  reviews: {
    overallRating: number | null;
    totalReviewsCount: number;
    ratingDistribution: Record<1 | 2 | 3 | 4 | 5, number>;
    categoryRatings: {
      cleanliness: number | null;
      accuracy: number | null;
      checkIn: number | null;
      communication: number | null;
      location: number | null;
      value: number | null;
    };
    recentReviews: HostDashboardData["reviews"]["recentReviews"];
    trend: HostDashboardData["reviews"]["trend"];
    qualitySummary?: HostReviewsOverviewData["qualitySummary"];
    trends?: HostReviewsOverviewData["trends"];
    lifetimeSummary?: {
      overallRating: number | null;
      totalReviewsCount: number;
      unansweredCount: number;
    };
  };
  stats: {
    earnings: HostDashboardData["earnings"];
    kpis: HostDashboardData["kpis"];
    performance: {
      confirmedBookingsCount: number;
      completedStaysCount: number;
      occupancyRatePercentage: number;
      bookedNights: number;
      availableNights: number;
      totalBookableNights: number;
      averageDailyRateCents: number;
      averageBookingValueCents: number | null;
      averageStayNights: number;
      currency: string;
    };
    quality: {
      responseRatePercentage: number | null;
      averageResponseTimeMinutes: number | null;
      hostCancellationRatePercentage: number;
      hostCancelledCount?: number;
      excludedHostCancelledCount?: number;
      totalCancelledCount: number;
    };
    listingInventory: {
      totalListings: number;
      activeListings: number;
      draftListings: number;
      pausedListings: number;
    };
    analyticsLimitations: {
      pageViews: HostDashboardData["listingPerformance"]["pageViews"];
      conversionRate: HostDashboardData["listingPerformance"]["conversionRate"];
    };
    quickStats: {
      overallRating: number | null;
      totalReviewsCount: number;
      responseRatePercentage: number | null;
      responseInquiryCount: number;
      netEarningsCents: number;
      confirmedBookingsCount: number;
      listingViews: number | null;
    };
    chartComparison: {
      label: string;
      comparisonLabel: string;
      occupancy: { current: number; previous: number; bookedNights: number; availableNights: number };
      bookings: { current: number; previous: number; completedStays: number; cancelledBookings: number };
      earnings: { current: number; previous: number; currency: string };
    };
  };
  opportunities: {
    items: HostInsightsOpportunityItem[];
    totalCount: number;
    completedChecksCount: number;
    totalChecksCount: number;
  };
  superhost: {
    officialStatus: boolean;
    isQualified: boolean;
    windowStart: string;
    windowEnd: string;
    nextEvaluationAt: string;
    eligibilityStatus: "ELIGIBLE" | "NOT_ELIGIBLE" | "CANNOT_DETERMINE";
    criteria: HostInsightsSuperhostCriterion[];
    gaps: string[];
    benefits: Array<{ title: string; description: string; icon: string }>;
  };
}

export interface HostInsightsReviewsListPayload {
  items: HostReviewItemDTO[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface HostInsightsReviewsPageData {
  activeTab: "reviews";
  entitlements: HostDashboardEntitlements;
  reportingPeriod: HostDashboardData["reportingPeriod"];
  selectedListingId: string | null;
  listings: HostDashboardData["listings"];
  reviews: HostInsightsData["reviews"];
  initialReviews: HostInsightsReviewsListPayload;
  opportunities: { totalCount: number };
}

export const hostInsightsService = {
  /**
   * Fast path for the Reviews tab: skips the full dashboard/financial/superhost
   * aggregation and reuses a single listing query across overview, lifetime
   * aggregate, and the initial paginated review list.
   */
  async getReviewsTabData(
    actor: AuthUser,
    query: HostInsightsQuery = {},
    listOptions: Pick<
      HostReviewsFilterOptions,
      "rating" | "repliedStatus" | "category" | "search" | "sort" | "page" | "limit"
    > = {},
  ): Promise<HostInsightsReviewsPageData> {
    const period = resolveReportingPeriod({
      period: query.period ?? "this_month",
      startDate: query.startDate,
      endDate: query.endDate,
    });

    const [listings, entitlements] = await Promise.all([
      prisma.listing.findMany({
        where: accessibleHostListingWhere(actor),
        select: { id: true, title: true, city: true, country: true, status: true },
        orderBy: { createdAt: "desc" },
      }),
      getHostDashboardEntitlements(actor),
    ]);

    if (query.listingId && !listings.some((l) => l.id === query.listingId)) {
      throw AppError.forbidden("Listing not found or access denied for this host.");
    }

    const [overview, lifetimeSummary, reviewsResult] = await Promise.all([
      hostReviewsInsightsService.getReviewsOverview(actor, {
        listingId: query.listingId,
        period: period.preset,
        startDate: period.startDateKey,
        endDate: period.endDateKey,
        preloadedListings: listings,
      }),
      hostReviewsInsightsService.getLifetimeSummary(actor, {
        listingId: query.listingId,
        preloadedListings: listings,
      }),
      hostReviewsInsightsService.listHostReviews(actor, {
        listingId: query.listingId,
        period: period.preset,
        startDate: period.startDateKey,
        endDate: period.endDateKey,
        rating: listOptions.rating,
        repliedStatus: listOptions.repliedStatus,
        category: listOptions.category,
        search: listOptions.search,
        sort: listOptions.sort,
        page: listOptions.page ?? 1,
        limit: listOptions.limit ?? 10,
        preloadedListings: listings,
      }),
    ]);

    return {
      activeTab: "reviews",
      entitlements,
      reportingPeriod: {
        preset: period.preset,
        label: period.label,
        startDateKey: period.startDateKey,
        endDateKey: period.endDateKey,
        comparisonStartDateKey: period.comparisonStartDateKey,
        comparisonEndDateKey: period.comparisonEndDateKey,
        comparisonLabel: period.comparisonLabel,
      },
      selectedListingId: query.listingId ?? null,
      listings: listings.map((l) => ({
        id: l.id,
        title: l.title,
        city: l.city,
        country: l.country,
        status: l.status,
      })),
      reviews: {
        overallRating: overview.overallRating,
        totalReviewsCount: overview.totalReviewsCount,
        ratingDistribution: overview.ratingDistribution,
        categoryRatings: {
          cleanliness: overview.categoryRatings.cleanliness.average,
          accuracy: overview.categoryRatings.accuracy.average,
          checkIn: overview.categoryRatings.checkIn.average,
          communication: overview.categoryRatings.communication.average,
          location: overview.categoryRatings.location.average,
          value: overview.categoryRatings.value.average,
        },
        recentReviews: [],
        trend: [],
        qualitySummary: overview.qualitySummary,
        trends: overview.trends,
        lifetimeSummary,
      },
      initialReviews: {
        items: reviewsResult.reviews,
        pagination: reviewsResult.pagination,
      },
      opportunities: { totalCount: 0 },
    };
  },

  /**
   * Assembles the authoritative Host Insights dataset.
   * Directly reuses getHostDashboardData to ensure 100% financial and metric reconciliation.
   */
  async getInsights(
    actor: AuthUser,
    query: HostInsightsQuery = {},
  ): Promise<HostInsightsData> {
    const validTabs: InsightsTab[] = ["reviews", "stats", "opportunities", "superhost"];
    const activeTab = validTabs.includes(query.tab as InsightsTab) ? (query.tab as InsightsTab) : "reviews";

    const filterOptions: HostDashboardFilterOptions = {
      listingId: query.listingId,
      period: query.period,
      startDate: query.startDate,
      endDate: query.endDate,
      currency: query.currency,
      actorRole: actor.role,
    };

    // Dashboard review aggregates are deliberately lifetime values for the host dashboard.
    // Insights, however, promises that its shared property and reporting-period filters
    // apply to its review cards as well as the paginated review list. Keep the Insights
    // review aggregate authoritative and scoped, rather than mixing the two definitions.
    const [dashboardData, reviewsOverview, entitlements] = await Promise.all([
      getHostDashboardData(actor, filterOptions),
      hostReviewsInsightsService.getReviewsOverview(actor, {
        listingId: query.listingId,
        period: query.period ?? "this_month",
        startDate: query.startDate,
        endDate: query.endDate,
      }),
      getHostDashboardEntitlements(actor),
    ]);

    // A comparison dashboard is needed only for the Stats charts. Other tabs should
    // not pay for a second complete dashboard aggregation they never render.
    const comparisonDashboard = activeTab === "stats"
      ? await getHostDashboardData(actor, {
          ...filterOptions,
          period: "custom",
          startDate: dashboardData.reportingPeriod.comparisonStartDateKey,
          endDate: dashboardData.reportingPeriod.comparisonEndDateKey,
        })
      : null;

    // Build Opportunities from real listing health and completeness data
    const opportunities: HostInsightsOpportunityItem[] = [];
    let completedChecks = 0;
    let totalChecks = 0;

    for (const listing of dashboardData.listingHealth.listings) {
      completedChecks += listing.completedChecks;
      totalChecks += listing.totalChecks;

      // Filter by property if one is selected
      if (query.listingId && listing.listingId !== query.listingId) continue;

      if (listing.photoCount < 5) {
        opportunities.push({
          id: `photos-${listing.listingId}`,
          priority: listing.photoCount === 0 ? "CRITICAL" : "HIGH",
          category: "PHOTOS",
          title: "Improve listing photo gallery",
          description: `Your property "${listing.title}" currently has ${listing.photoCount} photo${
            listing.photoCount === 1 ? "" : "s"
          }. Properties with at least 5 high-resolution photos receive significantly more guest interest.`,
          listingId: listing.listingId,
          listingTitle: listing.title,
          actionLabel: "Manage photos",
          actionHref: `/host/listings/${listing.listingId}`,
          impact: "High",
        });
      }

      if (listing.missingFields.length > 0) {
        opportunities.push({
          id: `details-${listing.listingId}`,
          priority: "MEDIUM",
          category: "DETAILS",
          title: "Complete property details",
          description: `Complete the missing details (${listing.missingFields.slice(0, 3).join(", ")}) on "${listing.title}" to improve search ranking.`,
          listingId: listing.listingId,
          listingTitle: listing.title,
          actionLabel: "Edit listing",
          actionHref: `/host/listings/${listing.listingId}`,
          impact: "Medium",
        });
      }

      if (listing.amenityCount < 5) {
        opportunities.push({
          id: `amenities-${listing.listingId}`,
          priority: "MEDIUM",
          category: "AMENITIES",
          title: "Add popular amenities",
          description: `"${listing.title}" has ${listing.amenityCount} amenities listed. Adding amenities like Wi-Fi, air conditioning, and dedicated workspace helps guests find your place.`,
          listingId: listing.listingId,
          listingTitle: listing.title,
          actionLabel: "Add amenities",
          actionHref: `/host/listings/${listing.listingId}`,
          impact: "Medium",
        });
      }
    }

    // Host-level reliability and messaging opportunities
    if (dashboardData.kpis.cancellationRate.hostPercentage > 1) {
      opportunities.push({
        id: "opp-cancellations",
        priority: "CRITICAL",
        category: "POLICIES",
        title: "Reduce host cancellation rate",
        description: `Your host cancellation rate is ${dashboardData.kpis.cancellationRate.hostPercentage}%, above the 1.0% Superhost maximum threshold.`,
        actionLabel: "Review calendar",
        actionHref: "/host/calendar",
        impact: "High",
      });
    }

    if (
      dashboardData.kpis.averageRating.overallRating !== null &&
      dashboardData.kpis.averageRating.totalReviewsCount > 0 &&
      dashboardData.kpis.averageRating.overallRating < 4.8
    ) {
      opportunities.push({
        id: "opp-rating",
        priority: "HIGH",
        category: "REVIEWS",
        title: "Maintain a 4.80+ guest rating",
        description: `Your average rating is ${dashboardData.kpis.averageRating.overallRating.toFixed(
          2,
        )}. Address review feedback on cleanliness and check-in to reach Superhost standards.`,
        actionLabel: "View reviews",
        actionHref: "/host/insights?tab=reviews",
        impact: "High",
      });
    }

    if (
      dashboardData.listingHealth.responseRatePercentage !== null &&
      dashboardData.listingHealth.responseRatePercentage < 90
    ) {
      opportunities.push({
        id: "opp-response-rate",
        priority: "HIGH",
        category: "MESSAGING",
        title: "Reply to guest inquiries faster",
        description: `Your 24-hour response rate is ${dashboardData.listingHealth.responseRatePercentage}%. Superhosts maintain a 90% response rate.`,
        actionLabel: "Open messages",
        actionHref: "/host/messages",
        impact: "High",
      });
    }

    // The qualification service is authoritative. Map its six structured
    // criteria for display rather than recreating thresholds in the UI layer.
    const superhostProg = dashboardData.superhostEvaluation.currentProgress;
    const criterionTitles: Record<string, string> = {
      LISTING_OWNERSHIP: "Eligible owned home listing",
      HOSTING_VOLUME: "Hosting activity",
      RATING: "Published guest rating",
      RESPONSE_RATE: "Response rate",
      CANCELLATION_RATE: "Host cancellation rate",
      GOOD_STANDING: "Account standing",
    };
    const formatActualValue = (criterion: typeof superhostProg.qualification.criteria[number]) => {
      const value = criterion.actualValue;
      if (value === null) return "Not available yet";
      if (typeof value === "boolean") return value ? "Yes" : "No";
      if (typeof value === "number") {
        if (criterion.id === "RESPONSE_RATE" || criterion.id === "CANCELLATION_RATE") {
          return formatPercentage(value);
        }
        if (criterion.id === "RATING") {
          return value.toFixed(2);
        }
        return String(value);
      }
      if (typeof value === "string") {
        if (value === "ACTIVE") return "Active standing";
        if (value === "SUSPENDED") return "Restricted standing";
        return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase().replaceAll("_", " ");
      }
      if (typeof value === "object") {
        if ("completedReservationsCount" in value && "completedNightsCount" in value) {
          return `${value.completedReservationsCount} stays · ${value.completedNightsCount} nights`;
        }
        return Object.entries(value)
          .map(([key, item]) => {
            const label = key.replace(/([A-Z])/g, " $1").trim();
            return `${label.charAt(0).toUpperCase() + label.slice(1).toLowerCase()}: ${item}`;
          })
          .join(" · ");
      }
      return String(value);
    };
    const superhostCriteria: HostInsightsSuperhostCriterion[] = superhostProg.qualification.criteria.map((criterion) => ({
      id: criterion.id,
      title: criterionTitles[criterion.id] ?? criterion.id,
      description: criterion.explanation,
      currentValue: formatActualValue(criterion),
      targetValue: criterion.requiredThreshold,
      progressPercentage: criterion.status === "PASS" ? 100 : criterion.status === "FAIL" ? 0 : null,
      isMet: criterion.status === "PASS",
      status: criterion.status,
    }));

    const superhostBenefits = [
      {
        title: "Superhost Badge",
        description: "A verified badge displayed on eligible public host and listing surfaces after an official assessment.",
        icon: "badge",
      },
    ];

    return {
      activeTab,
      entitlements,
      reportingPeriod: dashboardData.reportingPeriod,
      selectedListingId: dashboardData.filterListingId ?? null,
      listings: dashboardData.listings,
      reviews: {
        overallRating: reviewsOverview.overallRating,
        totalReviewsCount: reviewsOverview.totalReviewsCount,
        ratingDistribution: reviewsOverview.ratingDistribution,
        categoryRatings: {
          cleanliness: reviewsOverview.categoryRatings.cleanliness.average,
          accuracy: reviewsOverview.categoryRatings.accuracy.average,
          checkIn: reviewsOverview.categoryRatings.checkIn.average,
          communication: reviewsOverview.categoryRatings.communication.average,
          location: reviewsOverview.categoryRatings.location.average,
          value: reviewsOverview.categoryRatings.value.average,
        },
        recentReviews: dashboardData.reviews.recentReviews,
        trend: dashboardData.reviews.trend,
        qualitySummary: reviewsOverview.qualitySummary,
        trends: reviewsOverview.trends,
        lifetimeSummary: {
          overallRating: dashboardData.reviews.overallRating,
          totalReviewsCount: dashboardData.reviews.totalReviewsCount,
          unansweredCount: reviewsOverview.qualitySummary.unansweredCount,
        },
      },
      stats: {
        earnings: dashboardData.earnings,
        kpis: dashboardData.kpis,
        performance: {
          // Replaces the former all-time dashboardData.reservationSummary.totalBookings
          // value so Stats always honors the selected reporting period.
          confirmedBookingsCount: dashboardData.reportingActivity.confirmedBookingsCount,
          completedStaysCount: dashboardData.kpis.averageStayLength.completedStaysCount,
          occupancyRatePercentage: dashboardData.kpis.occupancy.ratePercentage,
          bookedNights: dashboardData.kpis.occupancy.bookedNights,
          availableNights: dashboardData.kpis.occupancy.availableNights,
          totalBookableNights: dashboardData.kpis.occupancy.totalBookableNights,
          averageDailyRateCents:
            dashboardData.reportingActivity.completedNightsCount > 0
              ? Math.round(dashboardData.kpis.monthlyEarnings.amountCents / dashboardData.reportingActivity.completedNightsCount)
              : 0,
          averageBookingValueCents: dashboardData.kpis.averageBookingValue.hostPayoutCents,
          averageStayNights: dashboardData.kpis.averageStayLength.nights,
          currency: dashboardData.kpis.monthlyEarnings.currency,
        },
        quality: {
          responseRatePercentage: dashboardData.listingHealth.responseRatePercentage,
          averageResponseTimeMinutes: dashboardData.listingHealth.averageResponseTimeMinutes,
          hostCancellationRatePercentage: dashboardData.kpis.cancellationRate.hostPercentage,
          hostCancelledCount: dashboardData.kpis.cancellationRate.hostCancelledCount,
          excludedHostCancelledCount: dashboardData.kpis.cancellationRate.excludedHostCancelledCount,
          totalCancelledCount: dashboardData.kpis.cancellationRate.totalCancelledCount,
        },
        listingInventory: {
          totalListings: dashboardData.listingPerformance.totalListings,
          activeListings: dashboardData.listingPerformance.activeListings,
          draftListings: dashboardData.listingPerformance.draftListings,
          pausedListings: dashboardData.listingPerformance.pausedListings,
        },
        analyticsLimitations: {
          pageViews: dashboardData.listingPerformance.pageViews,
          conversionRate: dashboardData.listingPerformance.conversionRate,
        },
        quickStats: {
          overallRating: reviewsOverview.overallRating,
          totalReviewsCount: reviewsOverview.totalReviewsCount,
          responseRatePercentage: dashboardData.listingHealth.responseRatePercentage,
          responseInquiryCount: dashboardData.listingHealth.totalGuestInquiries,
          netEarningsCents: dashboardData.kpis.monthlyEarnings.amountCents,
          confirmedBookingsCount: dashboardData.reportingActivity.confirmedBookingsCount,
          listingViews: dashboardData.listingPerformance.pageViews.status === "ACTIVE"
            ? dashboardData.listingPerformance.pageViews.count
            : null,
        },
        chartComparison: {
          label: dashboardData.reportingPeriod.label,
          comparisonLabel: dashboardData.reportingPeriod.comparisonLabel,
          occupancy: {
            current: dashboardData.kpis.occupancy.ratePercentage,
            previous: comparisonDashboard?.kpis.occupancy.ratePercentage ?? 0,
            bookedNights: dashboardData.kpis.occupancy.bookedNights,
            availableNights: dashboardData.kpis.occupancy.availableNights,
          },
          bookings: {
            current: dashboardData.reportingActivity.confirmedBookingsCount,
            previous: comparisonDashboard?.reportingActivity.confirmedBookingsCount ?? 0,
            completedStays: dashboardData.reportingActivity.completedStaysCount,
            cancelledBookings: dashboardData.reportingActivity.cancelledBookingsCount,
          },
          earnings: {
            current: dashboardData.kpis.monthlyEarnings.amountCents,
            previous: comparisonDashboard?.kpis.monthlyEarnings.amountCents ?? 0,
            currency: dashboardData.kpis.monthlyEarnings.currency,
          },
        },
      },
      opportunities: {
        items: opportunities,
        totalCount: opportunities.length,
        completedChecksCount: completedChecks,
        totalChecksCount: totalChecks,
      },
      superhost: {
        officialStatus: dashboardData.superhostEvaluation.officialStatus,
        isQualified: dashboardData.superhostEvaluation.isQualified,
        windowStart: dashboardData.superhostEvaluation.windowStart,
        windowEnd: dashboardData.superhostEvaluation.windowEnd,
        nextEvaluationAt: dashboardData.superhostEvaluation.nextEvaluationAt,
        eligibilityStatus: superhostProg.qualification.eligibilityStatus,
        criteria: superhostCriteria,
        gaps: dashboardData.superhostEvaluation.gaps,
        benefits: superhostBenefits,
      },
    };
  },
};
