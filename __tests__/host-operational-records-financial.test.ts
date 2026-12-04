import assert from "node:assert/strict";
import test from "node:test";

import {
  OperatingExpenseCategory,
  OperationalTaskStatus,
} from "@/generated/prisma/enums";
import {
  isAllowedOperationalTaskTransition,
  summarizeRecordedOperationsExpenses,
} from "@/lib/operations/operational-records";

test("operations summary uses the canonical active expense categories", () => {
  const summary = summarizeRecordedOperationsExpenses([
    { category: OperatingExpenseCategory.CLEANING, amountCents: 20_000 },
    { category: OperatingExpenseCategory.MAINTENANCE, amountCents: 10_000 },
    { category: OperatingExpenseCategory.MAINTENANCE, amountCents: 29_900 },
  ]);

  assert.deepEqual(summary, {
    recordedCleaningExpensesCents: 20_000,
    recordedMaintenanceExpensesCents: 39_900,
    totalOperationsExpenseCents: 59_900,
  });
});

test("operational task lifecycle cannot silently reopen terminal work", () => {
  assert.equal(
    isAllowedOperationalTaskTransition(OperationalTaskStatus.SCHEDULED, OperationalTaskStatus.IN_PROGRESS),
    true,
  );
  assert.equal(
    isAllowedOperationalTaskTransition(OperationalTaskStatus.IN_PROGRESS, OperationalTaskStatus.COMPLETED),
    true,
  );
  assert.equal(
    isAllowedOperationalTaskTransition(OperationalTaskStatus.COMPLETED, OperationalTaskStatus.PENDING),
    false,
  );
  assert.equal(
    isAllowedOperationalTaskTransition(OperationalTaskStatus.CANCELLED, OperationalTaskStatus.SCHEDULED),
    false,
  );
});
