"use client";

import type { ComponentProps } from "react";

import { HostOperationsClient } from "@/app/(protected)/host/operations/host-operations-client";
import { OperationalTaskStatus } from "@/generated/prisma/enums";

type OperationsData = ComponentProps<typeof HostOperationsClient>["initialData"];

const fixture: OperationsData = {
  listings: [
    { id: "listing-palm", title: "The Palm House — Riyadh", city: "Riyadh", country: "Saudi Arabia", coverPhotoUrl: null },
    { id: "listing-old-town", title: "Old Town Studio with an exceptionally long descriptive property name", city: "Jeddah", country: "Saudi Arabia", coverPhotoUrl: null },
  ],
  selectedListingId: null,
  currency: "SAR",
  reportingPeriodLabel: "All recorded periods",
  financialSummary: {
    recordedCleaningExpensesCents: 20_000,
    recordedMaintenanceExpensesCents: 39_900,
    totalOperationsExpenseCents: 59_900,
    recordedOtherExpensesCents: 0,
    totalAllRecordedExpensesCents: 59_900,
    unrecordedTaskCostsCents: 0,
    currency: "SAR",
  },
  cleaning: {
    total: 2,
    completed: 0,
    pending: 1,
    inProgress: 1,
    delayed: 1,
    averageCompletionHours: null,
    recordedExpensesCents: 20_000,
    tasks: [
      {
        id: "cleaning-overdue",
        listingId: "listing-palm",
        listingTitle: "The Palm House — Riyadh",
        listingPhoto: null,
        bookingId: "booking-amil",
        status: OperationalTaskStatus.IN_PROGRESS,
        title: "Turnover clean: Amil",
        scheduledFor: "2026-12-03T11:00:00.000Z",
        completedAt: null,
        actualExpenseCents: 20_000,
        currency: "SAR",
        notes: "Replace towels and verify the airport crib is set up.",
        createdAt: "2026-12-01T08:00:00.000Z",
        updatedAt: "2026-12-04T08:00:00.000Z",
        guestName: "Amil Rahman",
        bookingDates: "2026-11-30 to 2026-12-03",
        isOverdue: true,
      },
      {
        id: "cleaning-upcoming",
        listingId: "listing-old-town",
        listingTitle: "Old Town Studio with an exceptionally long descriptive property name",
        listingPhoto: null,
        bookingId: null,
        status: OperationalTaskStatus.SCHEDULED,
        title: "Prepare linen and welcome guide",
        scheduledFor: "2026-12-06T10:00:00.000Z",
        completedAt: null,
        actualExpenseCents: null,
        currency: "SAR",
        notes: null,
        createdAt: "2026-12-02T08:00:00.000Z",
        updatedAt: "2026-12-02T08:00:00.000Z",
        guestName: null,
        bookingDates: null,
        isOverdue: false,
      },
    ],
  },
  maintenance: {
    total: 2,
    completed: 0,
    pending: 1,
    inProgress: 1,
    delayed: 1,
    recordedExpensesCents: 39_900,
    equipmentUsageStatus: "AVAILABLE",
    message: "Equipment readings are logged from manual meter and runtime records.",
    records: [
      {
        id: "maintenance-ac",
        listingId: "listing-palm",
        listingTitle: "The Palm House — Riyadh",
        listingPhoto: null,
        status: OperationalTaskStatus.IN_PROGRESS,
        title: "Air conditioning service",
        equipmentReference: "Daikin inverter #1",
        serviceDate: "2026-12-03T13:00:00.000Z",
        completedAt: null,
        nextServiceDate: "2027-03-03T13:00:00.000Z",
        usageReading: 1_850,
        usageUnit: "hours",
        actualExpenseCents: 10_000,
        currency: "SAR",
        notes: "Filter replacement and pressure check.",
        createdAt: "2026-12-01T08:00:00.000Z",
        updatedAt: "2026-12-03T08:00:00.000Z",
        isOverdue: true,
      },
      {
        id: "maintenance-water",
        listingId: "listing-old-town",
        listingTitle: "The Palm House — Riyadh".replace("The Palm House — Riyadh", "Old Town Studio with an exceptionally long descriptive property name"),
        listingPhoto: null,
        status: OperationalTaskStatus.SCHEDULED,
        title: "Water-heater safety inspection",
        equipmentReference: "Heater closet B",
        serviceDate: "2026-12-07T09:00:00.000Z",
        completedAt: null,
        nextServiceDate: "2027-06-07T09:00:00.000Z",
        usageReading: null,
        usageUnit: null,
        actualExpenseCents: 29_900,
        currency: "SAR",
        notes: null,
        createdAt: "2026-12-02T08:00:00.000Z",
        updatedAt: "2026-12-02T08:00:00.000Z",
        isOverdue: false,
      },
    ],
  },
  recentCheckouts: [
    {
      bookingId: "booking-amil",
      listingId: "listing-palm",
      listingTitle: "The Palm House — Riyadh",
      guestName: "Amil Rahman",
      checkoutDate: "2026-12-03",
    },
    {
      bookingId: "booking-lina",
      listingId: "listing-old-town",
      listingTitle: "Old Town Studio with an exceptionally long descriptive property name",
      guestName: "Lina Haddad",
      checkoutDate: "2026-12-06",
    },
  ],
};

export function OperationsVisualAuditHarness() {
  return (
    <main className="min-h-screen bg-[#f7f7f6] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-7xl">
        <p className="mb-3 text-xs font-medium text-zinc-500">
          Development fixture · Property operations
        </p>
        <HostOperationsClient initialData={fixture} initialListingId="" initialCurrency="SAR" />
      </div>
    </main>
  );
}
