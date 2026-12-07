import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  isEmailDeliveryConfigured,
  sendListingCoHostInvitationEmail,
  sendOperationalNotificationEmail,
  sendOtpEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "../lib/services/email";

function withEnv(overrides: Record<string, string | undefined>, fn: () => Promise<void> | void) {
  const previous: Record<string, string | undefined> = {};
  for (const key of Object.keys(overrides)) {
    previous[key] = process.env[key];
    const value = overrides[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      for (const [key, val] of Object.entries(previous)) {
        if (val === undefined) delete process.env[key];
        else process.env[key] = val;
      }
    });
}

async function startLocalSmtpRecorder(): Promise<{
  port: number;
  received: Array<{ from: string; to: string[]; rawData: string }>;
  close: () => Promise<void>;
}> {
  const received: Array<{ from: string; to: string[]; rawData: string }> = [];

  const server = net.createServer((socket) => {
    let buffer = "";
    let inData = false;
    let current = { from: "", to: [] as string[], rawData: "" };

    socket.write("220 localhost ESMTP MockSMTP\r\n");

    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");

      while (true) {
        if (inData) {
          const endIdx = buffer.indexOf("\r\n.\r\n");
          if (endIdx === -1) break;
          current.rawData += buffer.slice(0, endIdx);
          buffer = buffer.slice(endIdx + 5);
          inData = false;
          received.push(current);
          current = { from: "", to: [], rawData: "" };
          socket.write("250 2.0.0 Ok: queued\r\n");
          continue;
        }

        const lineEnd = buffer.indexOf("\r\n");
        if (lineEnd === -1) break;
        const line = buffer.slice(0, lineEnd);
        buffer = buffer.slice(lineEnd + 2);
        const upper = line.toUpperCase();

        if (upper.startsWith("EHLO") || upper.startsWith("HELO")) {
          socket.write("250-localhost\r\n250 SIZE 10485760\r\n");
        } else if (upper.startsWith("MAIL FROM:")) {
          current.from = line.slice(10).trim();
          socket.write("250 2.1.0 Ok\r\n");
        } else if (upper.startsWith("RCPT TO:")) {
          current.to.push(line.slice(8).trim());
          socket.write("250 2.1.5 Ok\r\n");
        } else if (upper === "DATA") {
          inData = true;
          socket.write("354 End data with <CR><LF>.<CR><LF>\r\n");
        } else if (upper === "QUIT") {
          socket.write("221 2.0.0 Bye\r\n");
          socket.end();
          break;
        } else if (upper === "NOOP" || upper === "RSET") {
          socket.write("250 2.0.0 Ok\r\n");
        } else {
          socket.write("250 Ok\r\n");
        }
      }
    });
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });

  const addr = server.address();
  if (!addr || typeof addr === "string") {
    throw new Error("Failed to bind mock SMTP server.");
  }

  return {
    port: addr.port,
    received,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

test("isEmailDeliveryConfigured respects SMTP, Resend, and explicit EMAIL_PROVIDER", async () => {
  await withEnv(
    {
      EMAIL_PROVIDER: undefined,
      SMTP_HOST: undefined,
      SMTP_URL: undefined,
      EMAIL_SERVER: undefined,
      EMAIL_SERVER_HOST: undefined,
      RESEND_API_KEY: undefined,
    },
    async () => {
      assert.equal(isEmailDeliveryConfigured(), false);
      await assert.rejects(
        () =>
          sendOperationalNotificationEmail({
            to: "guest@example.test",
            subject: "Test",
            text: "Hello",
          }),
        /EMAIL_PROVIDER_NOT_CONFIGURED/,
      );
    },
  );

  await withEnv(
    {
      EMAIL_PROVIDER: undefined,
      SMTP_HOST: "smtp.example.test",
      RESEND_API_KEY: undefined,
    },
    () => {
      assert.equal(isEmailDeliveryConfigured(), true);
    },
  );

  await withEnv(
    {
      EMAIL_PROVIDER: "smtp",
      SMTP_HOST: undefined,
      SMTP_URL: undefined,
      RESEND_API_KEY: "re_test_dummy",
    },
    () => {
      assert.equal(isEmailDeliveryConfigured(), false);
    },
  );
});

function decodeMimePayload(raw: string): string {
  const unfolded = raw
    .replace(/\r?\n[ \t]+/g, "")
    .replace(/=\r?\n/g, "")
    .replace(/=\?UTF-8\?Q\?([^?]+)\?=/gi, (_, encoded: string) => encoded.replace(/_/g, " "));
  return unfolded.replace(/=([0-9A-F]{2})/gi, (_, hex: string) =>
    String.fromCharCode(Number.parseInt(hex, 16)),
  );
}

test("Co-host invitation, auth emails, and operational outbox emails deliver via SMTP transport", async () => {
  const smtp = await startLocalSmtpRecorder();
  try {
    await withEnv(
      {
        HOMYZ_TEST_EMAIL_OUTBOX_FILE: undefined,
        EMAIL_PROVIDER: "smtp",
        SMTP_HOST: "127.0.0.1",
        SMTP_PORT: String(smtp.port),
        SMTP_SECURE: "false",
        SMTP_USER: undefined,
        SMTP_PASS: undefined,
        SMTP_FROM: "Homyz Host Desk <cohost@homyz.example>",
        EMAIL_FROM: undefined,
      },
      async () => {
        await sendListingCoHostInvitationEmail({
          to: "cohost@example.test",
          hostName: "Adam <Host>",
          listingTitle: "Sunny Villa & Patio",
          invitationUrl: "http://localhost:3000/co-host-invitations/accept?token=abc123",
        });

        await sendOtpEmail("user@example.test", "654321");
        await sendVerificationEmail("verify@example.test", "tok-verify");
        await sendPasswordResetEmail("reset@example.test", "tok-reset");

        const opResult = await sendOperationalNotificationEmail({
          to: "ops@example.test",
          subject: "Booking Confirmed",
          text: "Your reservation is confirmed.",
          html: "<p>Your reservation is confirmed.</p>",
        });

        assert.ok(opResult.providerMessageId);
        assert.equal(smtp.received.length, 5);

        const cohostMsg = smtp.received[0];
        const decodedCohost = decodeMimePayload(cohostMsg.rawData);
        assert.match(cohostMsg.from, /cohost@homyz\.example/);
        assert.match(cohostMsg.to[0], /cohost@example\.test/);
        assert.match(decodedCohost, /You're invited to co-host/);
        assert.match(decodedCohost, /Adam &lt;Host&gt;/);
        assert.match(decodedCohost, /Sunny Villa &amp; Patio/);
        assert.match(decodedCohost, /token=abc123/);

        assert.match(decodeMimePayload(smtp.received[1].rawData), /654321/);
        assert.match(decodeMimePayload(smtp.received[2].rawData), /tok-verify/);
        assert.match(decodeMimePayload(smtp.received[3].rawData), /tok-reset/);
        assert.match(decodeMimePayload(smtp.received[4].rawData), /Booking Confirmed/);
      },
    );
  } finally {
    await smtp.close();
  }
});

test("Co-host invitation preserves test outbox capture for test suites", async () => {
  const outboxPath = path.join(os.tmpdir(), `homyz-email-outbox-${Date.now()}.jsonl`);
  await withEnv(
    { HOMYZ_TEST_EMAIL_OUTBOX_FILE: outboxPath },
    async () => {
      await sendListingCoHostInvitationEmail({
        to: "cohost-outbox@example.test",
        hostName: "Adam",
        listingTitle: "Desert Oasis",
        invitationUrl: "http://localhost:3000/co-host-invitations/accept?token=xyz",
      });
    },
  );
  const content = fs.readFileSync(outboxPath, "utf8");
  fs.unlinkSync(outboxPath);
  const parsed = JSON.parse(content.trim());
  assert.equal(parsed.to, "cohost-outbox@example.test");
  assert.match(parsed.html, /Accept co-host invitation/);
});
