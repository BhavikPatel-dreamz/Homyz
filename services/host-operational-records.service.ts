import "server-only";

import { OperatingExpenseCategory, OperatingExpenseStatus, OperationalTaskStatus, Role, BookingStatus } from "@/generated/prisma/enums";
import { AppError } from "@/lib/api/errors";
import type { AuthUser } from "@/lib/auth/types";
import { normalizeCurrencyCode } from "@/lib/currency";
import { prisma } from "@/lib/db/prisma";
import {
  isAllowedOperationalTaskTransition,
  summarizeRecordedOperationsExpenses,
} from "@/lib/operations/operational-records";
import { accessibleHostListingWhere } from "@/lib/permissions/host-listing-access";
import { resolveReportingPeriod, type DateRangePreset } from "@/lib/dashboard/reporting-filter";

export { isAllowedOperationalTaskTransition, summarizeRecordedOperationsExpenses } from "@/lib/operations/operational-records";

export type TaskInput = {
  listingId: string;
  bookingId?: string | null;
  title: string;
  status?: OperationalTaskStatus;
  scheduledFor?: Date | null;
  notes?: string | null;
  actualExpenseCents?: number | null;
  currency?: string;
  idempotencyKey?: string | null;
};

export type TaskUpdateInput = {
  title?: string;
  status?: OperationalTaskStatus;
  scheduledFor?: Date | null;
  actualExpenseCents?: number | null;
  notes?: string | null;
};

export type MaintenanceInput = {
  listingId: string;
  title: string;
  status?: OperationalTaskStatus;
  serviceDate?: Date | null;
  nextServiceDate?: Date | null;
  equipmentReference?: string | null;
  usageReading?: number | null;
  usageUnit?: string | null;
  actualExpenseCents?: number | null;
  currency?: string;
  notes?: string | null;
};

export type MaintenanceUpdateInput = {
  title?: string;
  status?: OperationalTaskStatus;
  serviceDate?: Date | null;
  nextServiceDate?: Date | null;
  equipmentReference?: string | null;
  usageReading?: number | null;
  usageUnit?: string | null;
  actualExpenseCents?: number | null;
  notes?: string | null;
};

async function assertListing(actor: AuthUser, listingId: string) {
  const listing = await prisma.listing.findFirst({
    where: accessibleHostListingWhere(actor, { id: listingId }),
    select: { id: true, title: true, hostId: true },
  });
  if (!listing) throw AppError.forbidden("Listing not found or access denied.");
  return listing;
}

function positiveOrNull(value: number | null | undefined, field: string) {
  if (value !== undefined && value !== null && (!Number.isInteger(value) || value < 0)) {
    throw AppError.badRequest(`${field} must be a non-negative whole number in minor units.`);
  }
}

function assertValidStatusTransition(
  current: OperationalTaskStatus,
  next: OperationalTaskStatus,
  recordType: "Cleaning task" | "Maintenance record",
) {
  if (!isAllowedOperationalTaskTransition(current, next)) {
    throw AppError.conflict(`${recordType} cannot transition from ${current} to ${next}.`);
  }
}

export const hostOperationalRecordsService = {
  async overview(
    actor: AuthUser,
    options: { listingId?: string; currency?: string; period?: string; startDate?: string; endDate?: string } = {},
  ) {
    const listingId = options.listingId;
    const selectedCurrency = normalizeCurrencyCode(options.currency || "SAR");
    const listingWhere = accessibleHostListingWhere(actor, listingId ? { id: listingId } : {});
    if (listingId) await assertListing(actor, listingId);

    const periodBounds = options.period || options.startDate || options.endDate
      ? resolveReportingPeriod({
          period: (options.period || "this_month") as DateRangePreset,
          startDate: options.startDate,
          endDate: options.endDate,
        })
      : null;

    const listings = await prisma.listing.findMany({
      where: listingWhere,
      select: { id: true, title: true, city: true, country: true, photos: true },
      orderBy: { title: "asc" },
    });
    const ids = listings.map((listing) => listing.id);

    const [cleaning, maintenance, checkouts, recordedExpenses] = ids.length ? await Promise.all([
      prisma.cleaningTask.findMany({
        where: { listingId: { in: ids } },
        orderBy: [{ scheduledFor: "asc" }, { createdAt: "desc" }],
        include: {
          listing: { select: { title: true, photos: true } },
          booking: {
            select: {
              id: true,
              startDate: true,
              endDate: true,
              user: { select: { name: true } },
            },
          },
        },
      }),
      prisma.maintenanceRecord.findMany({
        where: { listingId: { in: ids } },
        orderBy: [{ serviceDate: "desc" }, { createdAt: "desc" }],
        include: { listing: { select: { title: true, photos: true } } },
      }),
      prisma.booking.findMany({
        where: {
          listingId: { in: ids },
          status: BookingStatus.CONFIRMED,
          endDate: {
            gte: new Date(Date.now() - 30 * 86_400_000),
            lte: new Date(Date.now() + 30 * 86_400_000),
          },
        },
        select: {
          id: true,
          listingId: true,
          startDate: true,
          endDate: true,
          user: { select: { name: true } },
          listing: { select: { title: true } },
        },
        orderBy: { endDate: "desc" },
        take: 20,
      }),
      // Query listing-scoped active expenses consistently with Advanced Earnings
      // analytics so cleaning, maintenance, and other operating expenses reconcile.
      prisma.operatingExpense.findMany({
        where: {
          listingId: { in: ids },
          currency: selectedCurrency,
          status: OperatingExpenseStatus.ACTIVE,
          ...(periodBounds
            ? {
                expenseDate: {
                  gte: periodBounds.startDate,
                  lte: periodBounds.endDate,
                },
              }
            : {}),
        },
        select: { category: true, amountCents: true, sourceReference: true },
      }),
    ]) : [[], [], [], []];

    const now = new Date();

    // Cleaning breakdown
    const cleaningCompleted = cleaning.filter((task) => task.status === OperationalTaskStatus.COMPLETED);
    const cleaningPending = cleaning.filter(
      (task) => task.status === OperationalTaskStatus.PENDING || task.status === OperationalTaskStatus.SCHEDULED,
    );
    const cleaningInProgress = cleaning.filter((task) => task.status === OperationalTaskStatus.IN_PROGRESS);
    const cleaningDelayed = cleaning.filter(
      (task) =>
        task.status !== OperationalTaskStatus.COMPLETED &&
        task.status !== OperationalTaskStatus.CANCELLED &&
        task.scheduledFor &&
        task.scheduledFor < now,
    );
    const isCleaningOverdue = (task: (typeof cleaning)[number]) =>
      task.status !== OperationalTaskStatus.COMPLETED &&
      task.status !== OperationalTaskStatus.CANCELLED &&
      Boolean(task.scheduledFor && task.scheduledFor < now);
    const completionHours = cleaningCompleted.flatMap((task) =>
      task.scheduledFor && task.completedAt
        ? [(task.completedAt.getTime() - task.scheduledFor.getTime()) / 3_600_000]
        : [],
    );
    const financialSummary = summarizeRecordedOperationsExpenses(recordedExpenses);
    const recordedOtherExpensesCents = recordedExpenses
      .filter(
        (expense) =>
          expense.category !== OperatingExpenseCategory.CLEANING &&
          expense.category !== OperatingExpenseCategory.MAINTENANCE,
      )
      .reduce((sum, expense) => sum + expense.amountCents, 0);
    const activeSourceRefs = new Set(
      recordedExpenses
        .map((expense) => expense.sourceReference)
        .filter((ref): ref is string => Boolean(ref)),
    );
    const unrecordedTaskCostsCents =
      cleaning
        .filter((task) => task.status !== OperationalTaskStatus.CANCELLED && (task.actualExpenseCents ?? 0) > 0 && !activeSourceRefs.has(`cleaning-task:${task.id}`))
        .reduce((sum, task) => sum + (task.actualExpenseCents ?? 0), 0) +
      maintenance
        .filter((record) => record.status !== OperationalTaskStatus.CANCELLED && (record.actualExpenseCents ?? 0) > 0 && !activeSourceRefs.has(`maintenance-record:${record.id}`))
        .reduce((sum, record) => sum + (record.actualExpenseCents ?? 0), 0);

    // Maintenance breakdown
    const maintenanceCompleted = maintenance.filter((rec) => rec.status === OperationalTaskStatus.COMPLETED);
    const maintenancePending = maintenance.filter(
      (rec) => rec.status === OperationalTaskStatus.PENDING || rec.status === OperationalTaskStatus.SCHEDULED,
    );
    const maintenanceInProgress = maintenance.filter((rec) => rec.status === OperationalTaskStatus.IN_PROGRESS);
    const maintenanceDelayed = maintenance.filter(
      (rec) =>
        rec.status !== OperationalTaskStatus.COMPLETED &&
        rec.status !== OperationalTaskStatus.CANCELLED &&
        ((rec.serviceDate && rec.serviceDate < now) || (rec.nextServiceDate && rec.nextServiceDate < now)),
    );
    const isMaintenanceOverdue = (record: (typeof maintenance)[number]) =>
      record.status !== OperationalTaskStatus.COMPLETED &&
      record.status !== OperationalTaskStatus.CANCELLED &&
      Boolean((record.serviceDate && record.serviceDate < now) || (record.nextServiceDate && record.nextServiceDate < now));

    const hasReadings = maintenance.some((rec) => rec.usageReading !== null && rec.usageReading !== undefined);
    const equipmentUsageStatus = hasReadings ? ("AVAILABLE" as const) : ("DATA_UNAVAILABLE" as const);
    const equipmentMessage = hasReadings
      ? "Equipment readings are logged from manual meter and runtime records."
      : "Equipment runtime is unavailable until a permitted meter or manual usage reading is recorded.";

    return {
      listings: listings.map((listing) => ({
        id: listing.id,
        title: listing.title,
        city: listing.city,
        country: listing.country,
        coverPhotoUrl: Array.isArray(listing.photos) && listing.photos[0] ? String(listing.photos[0]) : null,
      })),
      selectedListingId: listingId || null,
      currency: selectedCurrency,
      reportingPeriodLabel: periodBounds?.label ?? "All recorded periods",
      financialSummary: {
        ...financialSummary,
        recordedOtherExpensesCents,
        totalAllRecordedExpensesCents:
          financialSummary.totalOperationsExpenseCents + recordedOtherExpensesCents,
        unrecordedTaskCostsCents,
        currency: selectedCurrency,
      },
      cleaning: {
        total: cleaning.length,
        completed: cleaningCompleted.length,
        pending: cleaningPending.length,
        inProgress: cleaningInProgress.length,
        delayed: cleaningDelayed.length,
        averageCompletionHours: completionHours.length
          ? Math.round((completionHours.reduce((sum, value) => sum + value, 0) / completionHours.length) * 10) / 10
          : null,
        recordedExpensesCents: financialSummary.recordedCleaningExpensesCents,
        tasks: cleaning.map((task) => ({
          id: task.id,
          listingId: task.listingId,
          listingTitle: task.listing.title,
          listingPhoto: Array.isArray(task.listing.photos) && task.listing.photos[0] ? String(task.listing.photos[0]) : null,
          bookingId: task.bookingId,
          status: task.status,
          title: task.title,
          scheduledFor: task.scheduledFor?.toISOString() ?? null,
          completedAt: task.completedAt?.toISOString() ?? null,
          actualExpenseCents: task.actualExpenseCents,
          currency: task.currency,
          notes: task.notes,
          createdAt: task.createdAt.toISOString(),
          updatedAt: task.updatedAt.toISOString(),
          guestName: task.booking?.user?.name || null,
          bookingDates: task.booking
            ? `${task.booking.startDate.toISOString().slice(0, 10)} to ${task.booking.endDate.toISOString().slice(0, 10)}`
            : null,
          isOverdue: isCleaningOverdue(task),
        })),
      },
      maintenance: {
        total: maintenance.length,
        completed: maintenanceCompleted.length,
        pending: maintenancePending.length,
        inProgress: maintenanceInProgress.length,
        delayed: maintenanceDelayed.length,
        recordedExpensesCents: financialSummary.recordedMaintenanceExpensesCents,
        equipmentUsageStatus,
        message: equipmentMessage,
        records: maintenance.map((record) => ({
          id: record.id,
          listingId: record.listingId,
          listingTitle: record.listing.title,
          listingPhoto: Array.isArray(record.listing.photos) && record.listing.photos[0] ? String(record.listing.photos[0]) : null,
          status: record.status,
          title: record.title,
          equipmentReference: record.equipmentReference,
          serviceDate: record.serviceDate?.toISOString() ?? null,
          completedAt: record.completedAt?.toISOString() ?? null,
          nextServiceDate: record.nextServiceDate?.toISOString() ?? null,
          usageReading: record.usageReading,
          usageUnit: record.usageUnit,
          actualExpenseCents: record.actualExpenseCents,
          currency: record.currency,
          notes: record.notes,
          createdAt: record.createdAt.toISOString(),
          updatedAt: record.updatedAt.toISOString(),
          isOverdue: isMaintenanceOverdue(record),
        })),
      },
      recentCheckouts: checkouts.map((b) => ({
        bookingId: b.id,
        listingId: b.listingId,
        listingTitle: b.listing.title,
        guestName: b.user?.name || "Guest",
        checkoutDate: b.endDate.toISOString().slice(0, 10),
      })),
    };
  },

  async createCleaningTask(actor: AuthUser, input: TaskInput) {
    if (actor.role !== Role.HOST && actor.role !== Role.ADMIN) throw AppError.forbidden("Host access is required.");
    await assertListing(actor, input.listingId);
    positiveOrNull(input.actualExpenseCents, "Actual expense");

    if (input.bookingId) {
      const booking = await prisma.booking.findFirst({
        where: { id: input.bookingId, listingId: input.listingId },
        select: { id: true },
      });
      if (!booking) throw AppError.badRequest("The booking does not belong to this listing.");
    }

    if (input.idempotencyKey) {
      const existing = await prisma.cleaningTask.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
      if (existing) {
        if (existing.hostId !== actor.id) throw AppError.forbidden("Task request key is not available.");
        return existing;
      }
    }

    const currency = normalizeCurrencyCode(input.currency || "SAR");
    const status = input.status || (input.scheduledFor ? OperationalTaskStatus.SCHEDULED : OperationalTaskStatus.PENDING);
    const completedAt = status === OperationalTaskStatus.COMPLETED ? new Date() : null;

    // A task and its first canonical ledger entry must commit together. This
    // avoids a visible task with a missing expense if the second write fails.
    return prisma.$transaction(async (tx) => {
      const task = await tx.cleaningTask.create({
        data: {
          hostId: actor.id,
          listingId: input.listingId,
          bookingId: input.bookingId || null,
          title: input.title.trim(),
          status,
          scheduledFor: input.scheduledFor ?? null,
          completedAt,
          notes: input.notes?.trim() || null,
          actualExpenseCents: input.actualExpenseCents ?? null,
          currency,
          idempotencyKey: input.idempotencyKey || null,
        },
      });

      if (task.actualExpenseCents && task.actualExpenseCents > 0) {
        await tx.operatingExpense.create({
          data: {
            hostId: actor.id,
            listingId: task.listingId,
            bookingId: task.bookingId,
            category: OperatingExpenseCategory.CLEANING,
            amountCents: task.actualExpenseCents,
            currency: task.currency,
            expenseDate: task.scheduledFor ?? new Date(),
            sourceReference: `cleaning-task:${task.id}`,
            idempotencyKey: `cleaning-task-expense:${task.id}`,
            description: `Cleaning task: ${task.title}`,
          },
        });
      }

      return task;
    });
  },

  async updateCleaningTask(actor: AuthUser, id: string, input: TaskUpdateInput) {
    const task = await prisma.cleaningTask.findFirst({
      where: { id },
      select: {
        id: true,
        hostId: true,
        listingId: true,
        bookingId: true,
        title: true,
        status: true,
        scheduledFor: true,
        completedAt: true,
        actualExpenseCents: true,
        currency: true,
      },
    });
    if (!task) throw AppError.notFound("Cleaning task not found.");
    await assertListing(actor, task.listingId);
    positiveOrNull(input.actualExpenseCents, "Actual expense");

    const newStatus = input.status ?? task.status;
    assertValidStatusTransition(task.status, newStatus, "Cleaning task");
    const completedAt =
      newStatus === OperationalTaskStatus.COMPLETED
        ? task.completedAt || new Date()
        : newStatus === OperationalTaskStatus.PENDING || newStatus === OperationalTaskStatus.SCHEDULED || newStatus === OperationalTaskStatus.IN_PROGRESS
          ? null
          : task.completedAt;

    const actualExpenseCents =
      input.actualExpenseCents !== undefined ? input.actualExpenseCents : task.actualExpenseCents;

    const updatedTask = await prisma.cleaningTask.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        status: newStatus,
        completedAt,
        ...(input.scheduledFor !== undefined ? { scheduledFor: input.scheduledFor } : {}),
        ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
        actualExpenseCents,
      },
    });

    // Synchronize OperatingExpense scoped by listingId + sourceReference so
    // co-hosts and admins stay reconciled with host ledger entries.
    const sourceRef = `cleaning-task:${id}`;
    if (newStatus === OperationalTaskStatus.CANCELLED) {
      await prisma.operatingExpense.updateMany({
        where: { listingId: task.listingId, sourceReference: sourceRef, status: OperatingExpenseStatus.ACTIVE },
        data: { status: OperatingExpenseStatus.VOIDED, voidedAt: new Date(), voidReason: "Cleaning task cancelled" },
      });
    } else if (actualExpenseCents && actualExpenseCents > 0) {
      await prisma.operatingExpense.upsert({
        where: { idempotencyKey: `cleaning-task-expense:${id}` },
        create: {
          hostId: actor.id,
          listingId: task.listingId,
          bookingId: task.bookingId,
          category: OperatingExpenseCategory.CLEANING,
          amountCents: actualExpenseCents,
          currency: task.currency,
          expenseDate: updatedTask.completedAt ?? updatedTask.scheduledFor ?? new Date(),
          sourceReference: sourceRef,
          idempotencyKey: `cleaning-task-expense:${id}`,
          description: `Cleaning task: ${updatedTask.title}`,
        },
        update: {
          amountCents: actualExpenseCents,
          expenseDate: updatedTask.completedAt ?? updatedTask.scheduledFor ?? new Date(),
          description: `Cleaning task: ${updatedTask.title}`,
          status: OperatingExpenseStatus.ACTIVE,
          voidedAt: null,
          voidReason: null,
        },
      });
    } else if (actualExpenseCents === 0 || actualExpenseCents === null) {
      await prisma.operatingExpense.updateMany({
        where: { listingId: task.listingId, sourceReference: sourceRef, status: OperatingExpenseStatus.ACTIVE },
        data: { status: OperatingExpenseStatus.VOIDED, voidedAt: new Date(), voidReason: "Cleaning cost removed" },
      });
    }

    return updatedTask;
  },

  async deleteCleaningTask(actor: AuthUser, id: string) {
    const task = await prisma.cleaningTask.findFirst({
      where: { id },
      select: { id: true, listingId: true },
    });
    if (!task) throw AppError.notFound("Cleaning task not found.");
    await assertListing(actor, task.listingId);

    // Void associated operating expense if present
    const sourceRef = `cleaning-task:${id}`;
    await prisma.operatingExpense.updateMany({
      where: { listingId: task.listingId, sourceReference: sourceRef, status: OperatingExpenseStatus.ACTIVE },
      data: { status: OperatingExpenseStatus.VOIDED, voidedAt: new Date(), voidReason: "Cleaning task deleted" },
    });

    return prisma.cleaningTask.delete({ where: { id } });
  },

  async createMaintenanceRecord(actor: AuthUser, input: MaintenanceInput) {
    if (actor.role !== Role.HOST && actor.role !== Role.ADMIN) throw AppError.forbidden("Host access is required.");
    await assertListing(actor, input.listingId);
    positiveOrNull(input.actualExpenseCents, "Actual expense");
    positiveOrNull(input.usageReading, "Usage reading");

    const currency = normalizeCurrencyCode(input.currency || "SAR");
    const status = input.status || (input.serviceDate ? OperationalTaskStatus.SCHEDULED : OperationalTaskStatus.PENDING);
    const completedAt = status === OperationalTaskStatus.COMPLETED ? new Date() : null;

    return prisma.$transaction(async (tx) => {
      const record = await tx.maintenanceRecord.create({
        data: {
          hostId: actor.id,
          listingId: input.listingId,
          title: input.title.trim(),
          status,
          serviceDate: input.serviceDate ?? null,
          completedAt,
          nextServiceDate: input.nextServiceDate ?? null,
          equipmentReference: input.equipmentReference?.trim() || null,
          usageReading: input.usageReading ?? null,
          usageUnit: input.usageUnit?.trim() || null,
          actualExpenseCents: input.actualExpenseCents ?? null,
          currency,
          notes: input.notes?.trim() || null,
        },
      });

      if (record.actualExpenseCents && record.actualExpenseCents > 0) {
        await tx.operatingExpense.create({
          data: {
            hostId: actor.id,
            listingId: record.listingId,
            category: OperatingExpenseCategory.MAINTENANCE,
            amountCents: record.actualExpenseCents,
            currency: record.currency,
            expenseDate: record.serviceDate ?? new Date(),
            sourceReference: `maintenance-record:${record.id}`,
            idempotencyKey: `maintenance-record-expense:${record.id}`,
            description: `Maintenance: ${record.title}`,
          },
        });
      }

      return record;
    });
  },

  async updateMaintenanceRecord(actor: AuthUser, id: string, input: MaintenanceUpdateInput) {
    const record = await prisma.maintenanceRecord.findFirst({
      where: { id },
      select: {
        id: true,
        hostId: true,
        listingId: true,
        title: true,
        status: true,
        serviceDate: true,
        completedAt: true,
        actualExpenseCents: true,
        currency: true,
      },
    });
    if (!record) throw AppError.notFound("Maintenance record not found.");
    await assertListing(actor, record.listingId);
    positiveOrNull(input.actualExpenseCents, "Actual expense");
    positiveOrNull(input.usageReading, "Usage reading");

    const newStatus = input.status ?? record.status;
    assertValidStatusTransition(record.status, newStatus, "Maintenance record");
    const completedAt =
      newStatus === OperationalTaskStatus.COMPLETED
        ? record.completedAt || new Date()
        : newStatus === OperationalTaskStatus.PENDING || newStatus === OperationalTaskStatus.SCHEDULED || newStatus === OperationalTaskStatus.IN_PROGRESS
          ? null
          : record.completedAt;

    const actualExpenseCents =
      input.actualExpenseCents !== undefined ? input.actualExpenseCents : record.actualExpenseCents;

    const updatedRecord = await prisma.maintenanceRecord.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        status: newStatus,
        completedAt,
        ...(input.serviceDate !== undefined ? { serviceDate: input.serviceDate } : {}),
        ...(input.nextServiceDate !== undefined ? { nextServiceDate: input.nextServiceDate } : {}),
        ...(input.equipmentReference !== undefined ? { equipmentReference: input.equipmentReference?.trim() || null } : {}),
        ...(input.usageReading !== undefined ? { usageReading: input.usageReading } : {}),
        ...(input.usageUnit !== undefined ? { usageUnit: input.usageUnit?.trim() || null } : {}),
        ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
        actualExpenseCents,
      },
    });

    // Synchronize OperatingExpense scoped by listingId + sourceReference so
    // co-hosts and admins stay reconciled with host ledger entries.
    const sourceRef = `maintenance-record:${id}`;
    if (newStatus === OperationalTaskStatus.CANCELLED) {
      await prisma.operatingExpense.updateMany({
        where: { listingId: record.listingId, sourceReference: sourceRef, status: OperatingExpenseStatus.ACTIVE },
        data: { status: OperatingExpenseStatus.VOIDED, voidedAt: new Date(), voidReason: "Maintenance record cancelled" },
      });
    } else if (actualExpenseCents && actualExpenseCents > 0) {
      await prisma.operatingExpense.upsert({
        where: { idempotencyKey: `maintenance-record-expense:${id}` },
        create: {
          hostId: actor.id,
          listingId: record.listingId,
          category: OperatingExpenseCategory.MAINTENANCE,
          amountCents: actualExpenseCents,
          currency: record.currency,
          expenseDate: updatedRecord.serviceDate ?? updatedRecord.completedAt ?? new Date(),
          sourceReference: sourceRef,
          idempotencyKey: `maintenance-record-expense:${id}`,
          description: `Maintenance: ${updatedRecord.title}`,
        },
        update: {
          amountCents: actualExpenseCents,
          expenseDate: updatedRecord.serviceDate ?? updatedRecord.completedAt ?? new Date(),
          description: `Maintenance: ${updatedRecord.title}`,
          status: OperatingExpenseStatus.ACTIVE,
          voidedAt: null,
          voidReason: null,
        },
      });
    } else if (actualExpenseCents === 0 || actualExpenseCents === null) {
      await prisma.operatingExpense.updateMany({
        where: { listingId: record.listingId, sourceReference: sourceRef, status: OperatingExpenseStatus.ACTIVE },
        data: { status: OperatingExpenseStatus.VOIDED, voidedAt: new Date(), voidReason: "Maintenance cost removed" },
      });
    }

    return updatedRecord;
  },

  async deleteMaintenanceRecord(actor: AuthUser, id: string) {
    const record = await prisma.maintenanceRecord.findFirst({
      where: { id },
      select: { id: true, listingId: true },
    });
    if (!record) throw AppError.notFound("Maintenance record not found.");
    await assertListing(actor, record.listingId);

    // Void associated operating expense if present
    const sourceRef = `maintenance-record:${id}`;
    await prisma.operatingExpense.updateMany({
      where: { listingId: record.listingId, sourceReference: sourceRef, status: OperatingExpenseStatus.ACTIVE },
      data: { status: OperatingExpenseStatus.VOIDED, voidedAt: new Date(), voidReason: "Maintenance record deleted" },
    });

    return prisma.maintenanceRecord.delete({ where: { id } });
  },
};
