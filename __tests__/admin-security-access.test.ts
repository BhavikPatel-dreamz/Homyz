import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import {
  currentTotpStep,
  decryptTotpSecret,
  encryptTotpSecret,
  generateRecoveryCodes,
  generateTotpSetup,
  generateTotpTokenForSecret,
  hashRecoveryCode,
  verifyRecoveryCodeHash,
  verifyTotpCode,
} from "../lib/auth/totp";
import {
  extractApproxLocation,
  parseUserAgent,
} from "../lib/auth/device-info";
import { assertSameOrigin } from "../lib/auth/csrf";
import {
  adminChangePasswordSchema,
  adminTwoFactorDisableSchema,
  loginHistoryQuerySchema,
} from "../lib/validation/admin-security";

process.env.TWO_FACTOR_ENCRYPTION_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

test("encryptTotpSecret / decryptTotpSecret round-trip and tamper detection", () => {
  const raw = "JBSWY3DPEHPK3PXP";
  const encrypted = encryptTotpSecret(raw);
  assert.notEqual(encrypted, raw);
  assert.ok(encrypted.startsWith("v1:"));
  assert.equal(decryptTotpSecret(encrypted), raw);

  // Flip last character to simulate tampering
  const tampered = encrypted.slice(0, -1) + (encrypted.endsWith("0") ? "1" : "0");
  assert.throws(() => decryptTotpSecret(tampered));
});

test("TOTP setup, valid verification, invalid rejection, and replay prevention", async () => {
  const setup = await generateTotpSetup("admin@homyz.local");
  assert.ok(setup.qrCodeDataUrl.startsWith("data:image/png;base64,"));
  assert.ok(setup.otpauthUri.startsWith("otpauth://totp/"));
  assert.ok(setup.manualKey.replace(/\s+/g, "").length >= 16);

  const now = Date.now();
  const validCode = generateTotpTokenForSecret(setup.secretBase32, "admin@homyz.local", now);
  const okRes = verifyTotpCode(setup.encryptedSecret, validCode, "admin@homyz.local", null, now);
  assert.equal(okRes.valid, true);
  assert.equal(okRes.replayed, false);
  assert.equal(okRes.matchedStep, currentTotpStep(now));

  // Replay same step must be rejected
  const replayRes = verifyTotpCode(
    setup.encryptedSecret,
    validCode,
    "admin@homyz.local",
    okRes.matchedStep,
    now,
  );
  assert.equal(replayRes.valid, false);
  assert.equal(replayRes.replayed, true);

  // Invalid code must fail
  const badRes = verifyTotpCode(setup.encryptedSecret, "000000", "admin@homyz.local", null, now);
  if (validCode !== "000000") {
    assert.equal(badRes.valid, false);
    assert.equal(badRes.replayed, false);
  }
});

test("recovery codes are unique, unambiguously formatted, and bcrypt-verified", async () => {
  const codes = generateRecoveryCodes(10);
  assert.equal(codes.length, 10);
  assert.equal(new Set(codes).size, 10);
  for (const code of codes) {
    assert.match(code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  }

  const hash = await hashRecoveryCode(codes[0]);
  assert.notEqual(hash, codes[0]);
  assert.equal(await verifyRecoveryCodeHash(codes[0], hash), true);
  assert.equal(await verifyRecoveryCodeHash(codes[0].toLowerCase().replace("-", ""), hash), true);
  assert.equal(await verifyRecoveryCodeHash(codes[1], hash), false);
});

test("adminChangePasswordSchema enforces strong password policy and rejects reuse/mismatch/extra fields", () => {
  const strong = adminChangePasswordSchema.safeParse({
    currentPassword: "OldPassword!1",
    newPassword: "NewStrong#Password99",
    confirmPassword: "NewStrong#Password99",
  });
  assert.equal(strong.success, true);

  // Weak passwords
  for (const weak of ["Sh1!a", "nouppercase1!", "NOLOWERCASE1!", "NoDigitsHere!", "NoSpecial123"]) {
    assert.equal(
      adminChangePasswordSchema.safeParse({
        currentPassword: "OldPassword!1",
        newPassword: weak,
        confirmPassword: weak,
      }).success,
      false,
      `Expected weak password '${weak}' to be rejected`,
    );
  }

  // Reuse current password
  assert.equal(
    adminChangePasswordSchema.safeParse({
      currentPassword: "SameStrong#Password1",
      newPassword: "SameStrong#Password1",
      confirmPassword: "SameStrong#Password1",
    }).success,
    false,
  );

  // Mismatch
  assert.equal(
    adminChangePasswordSchema.safeParse({
      currentPassword: "OldPassword!1",
      newPassword: "NewStrong#Password99",
      confirmPassword: "Different#Password99",
    }).success,
    false,
  );

  // Extra restricted field rejected via strict()
  assert.equal(
    adminChangePasswordSchema.safeParse({
      currentPassword: "OldPassword!1",
      newPassword: "NewStrong#Password99",
      confirmPassword: "NewStrong#Password99",
      role: "ADMIN",
    }).success,
    false,
  );
});

test("disable 2FA schema requires second factor", () => {
  assert.equal(
    adminTwoFactorDisableSchema.safeParse({ currentPassword: "Password!1" }).success,
    false,
  );
  assert.equal(
    adminTwoFactorDisableSchema.safeParse({ currentPassword: "Password!1", totpCode: "123456" }).success,
    true,
  );
  assert.equal(
    adminTwoFactorDisableSchema.safeParse({ currentPassword: "Password!1", recoveryCode: "ABCD-EFGH" }).success,
    true,
  );
});

test("parseUserAgent and extractApproxLocation work reliably", () => {
  const macChrome = parseUserAgent(
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  );
  assert.equal(macChrome.deviceType, "desktop");
  assert.equal(macChrome.device, "Mac");
  assert.equal(macChrome.browser, "Chrome 131");
  assert.ok(macChrome.os.startsWith("macOS"));

  const iphone = parseUserAgent(
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  );
  assert.equal(iphone.deviceType, "mobile");
  assert.equal(iphone.device, "iPhone");
  assert.equal(iphone.browser, "Safari 18");
  assert.equal(iphone.os, "iOS 18.1");

  assert.equal(extractApproxLocation(new Headers()), null);
  assert.equal(extractApproxLocation(new Headers({ "cf-ipcountry": "XX" })), null);
  assert.equal(
    extractApproxLocation(new Headers({ "x-vercel-ip-city": "Riyadh", "x-vercel-ip-country": "SA" })),
    "Riyadh, SA",
  );
});

test("assertSameOrigin rejects cross-origin cookie requests and permits same-origin/Bearer", () => {
  const cross = new NextRequest("http://localhost:3000/api/v1/admin/me/security/change-password", {
    method: "POST",
    headers: { host: "localhost:3000", origin: "https://evil.example" },
  });
  assert.throws(() => assertSameOrigin(cross));

  const same = new NextRequest("http://localhost:3000/api/v1/admin/me/security/change-password", {
    method: "POST",
    headers: { host: "localhost:3000", origin: "http://localhost:3000" },
  });
  assert.doesNotThrow(() => assertSameOrigin(same));

  const bearer = new NextRequest("http://localhost:3000/api/v1/admin/me/security/change-password", {
    method: "POST",
    headers: {
      host: "localhost:3000",
      origin: "https://mobile-client.example",
      authorization: "Bearer test-token",
    },
  });
  assert.doesNotThrow(() => assertSameOrigin(bearer));
});

test("loginHistoryQuerySchema validates filters and pagination bounds", () => {
  assert.deepEqual(loginHistoryQuerySchema.parse({}), {
    page: 1,
    limit: 15,
    status: "all",
  });
  assert.equal(loginHistoryQuerySchema.safeParse({ status: "weird" }).success, false);
  assert.equal(loginHistoryQuerySchema.safeParse({ limit: 999 }).success, false);
  assert.equal(loginHistoryQuerySchema.safeParse({ startDate: "not-a-date" }).success, false);
});
