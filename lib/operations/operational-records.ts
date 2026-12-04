import { OperatingExpenseCategory, OperationalTaskStatus } from "@/generated/prisma/enums";

/**
 * Lifecycle state is persisted on the task, while "overdue" is derived from
 * its scheduled/service date. Terminal records may retain their recorded cost
 * and notes, but cannot be silently reopened into a new operational run.
 */
export function isAllowedOperationalTaskTransition(
  current: OperationalTaskStatus,
  next: OperationalTaskStatus,
) {
  if (current === next) return true;
  const allowed: Record<OperationalTaskStatus, OperationalTaskStatus[]> = {
    [OperationalTaskStatus.PENDING]: [
      OperationalTaskStatus.SCHEDULED,
      OperationalTaskStatus.IN_PROGRESS,
      OperationalTaskStatus.COMPLETED,
      OperationalTaskStatus.CANCELLED,
    ],
    [OperationalTaskStatus.SCHEDULED]: [
      OperationalTaskStatus.PENDING,
      OperationalTaskStatus.IN_PROGRESS,
      OperationalTaskStatus.COMPLETED,
      OperationalTaskStatus.CANCELLED,
    ],
    [OperationalTaskStatus.IN_PROGRESS]: [OperationalTaskStatus.COMPLETED, OperationalTaskStatus.CANCELLED],
    [OperationalTaskStatus.COMPLETED]: [],
    [OperationalTaskStatus.CANCELLED]: [],
  };
  return allowed[current].includes(next);
}

export function summarizeRecordedOperationsExpenses(
  expenses: ReadonlyArray<{ category: OperatingExpenseCategory; amountCents: number }>,
) {
  const recordedCleaningExpensesCents = expenses
    .filter((expense) => expense.category === OperatingExpenseCategory.CLEANING)
    .reduce((sum, expense) => sum + expense.amountCents, 0);
  const recordedMaintenanceExpensesCents = expenses
    .filter((expense) => expense.category === OperatingExpenseCategory.MAINTENANCE)
    .reduce((sum, expense) => sum + expense.amountCents, 0);
  return {
    recordedCleaningExpensesCents,
    recordedMaintenanceExpensesCents,
    totalOperationsExpenseCents: recordedCleaningExpensesCents + recordedMaintenanceExpensesCents,
  };
}
