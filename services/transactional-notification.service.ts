import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { NotificationType } from "@/generated/prisma/enums";

const DEFAULT_MAX_ATTEMPTS = 5;

export type TransactionalNotificationRecipient = {
  userId: string;
  title: string;
  message: string;
  link?: string | null;
  type?: NotificationType;
};

export type TransactionalNotificationInput = {
  eventType: string;
  entityType: string;
  entityId: string;
  idempotencyKey: string;
  recipients: TransactionalNotificationRecipient[];
  eventVersion?: number;
};

function cleanRecipients(recipients: TransactionalNotificationRecipient[]) {
  const deduplicated = new Map<string, TransactionalNotificationRecipient>();
  for (const item of recipients) {
    if (!item.userId || !item.title?.trim() || !item.message?.trim()) continue;
    deduplicated.set(item.userId, {
      ...item,
      title: item.title.trim().slice(0, 240),
      message: item.message.trim().slice(0, 2_000),
      link: item.link?.startsWith("/") ? item.link : null,
    });
  }
  return [...deduplicated.values()];
}

/**
 * Persists a fan-out notification before delivery.  Call this from the same
 * transaction that commits the business event whenever a transaction client is
 * available; the unique idempotency key safely handles API and webhook retries.
 */
export async function enqueueTransactionalNotification(
  tx: Prisma.TransactionClient,
  input: TransactionalNotificationInput,
) {
  const recipients = cleanRecipients(input.recipients);
  if (!recipients.length) return null;
  return tx.notificationOutbox.upsert({
    where: { idempotencyKey: input.idempotencyKey },
    create: {
      eventType: input.eventType,
      entityType: input.entityType,
      entityId: input.entityId,
      eventVersion: input.eventVersion ?? 1,
      payload: { recipients } as Prisma.InputJsonValue,
      idempotencyKey: input.idempotencyKey,
      maxAttempts: DEFAULT_MAX_ATTEMPTS,
    },
    update: {},
  });
}
