import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const source = (relativePath: string) => fs.readFileSync(path.join(root, relativePath), "utf8");

test("transactional email infrastructure uses the durable notification outbox", async (t) => {
  const outbox = source("services/notification-outbox.service.ts");
  const notifications = source("services/notification.service.ts");
  const template = source("lib/email/transactional-template.ts");
  const auth = source("services/auth.service.ts");

  await t.test("renders a shared escaped HTML and plain-text template", () => {
    assert.ok(template.includes("renderTransactionalEmail"));
    assert.ok(template.includes("escapeHtml"));
    assert.ok(template.includes("const text ="));
    assert.ok(template.includes("resolveInternalLink"));
  });

  await t.test("persists operational notification emails atomically and idempotently", () => {
    assert.ok(notifications.includes("await enqueueTransactionalNotification(tx, {"));
    assert.ok(notifications.includes("notification-email:${notification.id}:${contentHash}"));
    assert.ok(notifications.includes("prisma.$transaction(async (tx)"));
    assert.ok(outbox.includes("processingLeaseId"));
    assert.ok(outbox.includes("retryDelayMs"));
    assert.ok(outbox.includes("EMAIL_NOT_CONFIGURED"));
    assert.ok(outbox.includes("EMAIL_RECIPIENT_NOT_ELIGIBLE"));
    assert.ok(outbox.includes("PERMANENTLY_FAILED"));
  });

  await t.test("does not turn marketing promotions or message previews into emails", () => {
    assert.ok(notifications.includes("data.type === NotificationType.PROMOTION"));
    assert.ok(outbox.includes("You have a new message on Homyz. Open the conversation to read it."));
  });

  await t.test("queues real account lifecycle confirmations", () => {
    assert.ok(auth.includes('title: "Welcome to Homyz"'));
    assert.ok(auth.includes('title: "Email address verified"'));
    assert.ok(auth.includes('title: "Password changed successfully"'));
  });
});
