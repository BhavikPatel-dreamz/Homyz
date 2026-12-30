import assert from "node:assert/strict";
import test from "node:test";
import {
  formatSeoTitle,
  isPrivateOrSensitiveRoute,
  PUBLIC_SEO_ROUTES,
  sanitizeGoogleVerificationValue,
  toAbsoluteSeoUrl,
} from "./seo-config";

test("public routes include core discovery, help, and policy center while keeping private routes blocked", () => {
  const paths = PUBLIC_SEO_ROUTES.map((r) => r.path);
  assert.ok(paths.includes("/"));
  assert.ok(paths.includes("/listings"));
  assert.ok(paths.includes("/help"));
  assert.ok(paths.includes("/policies"));

  // /become-a-host is a public marketing/tutorial landing page; /host remains private.
  assert.equal(isPrivateOrSensitiveRoute("/become-a-host"), false);
  assert.equal(isPrivateOrSensitiveRoute("/host"), true);
  assert.equal(isPrivateOrSensitiveRoute("/host/dashboard"), true);
  assert.equal(isPrivateOrSensitiveRoute("/admin/cms/seo"), true);
  assert.equal(isPrivateOrSensitiveRoute("/bookings"), true);
  assert.equal(isPrivateOrSensitiveRoute("/listings/abc/book"), true);
});

test("formatSeoTitle prevents duplicate site suffix and applies template cleanly", () => {
  assert.equal(formatSeoTitle("About Homyz", "%s | Homyz", "Homyz"), "About Homyz | Homyz");
  assert.equal(formatSeoTitle("About Us | Homyz", "%s | Homyz", "Homyz"), "About Us | Homyz");
  assert.equal(formatSeoTitle("Homyz", "%s | Homyz", "Homyz"), "Homyz");
  assert.equal(formatSeoTitle("", "%s | Homyz", "Homyz"), "Homyz");
});

test("google verification parser accepts raw token or full meta tag and rejects malformed input", () => {
  assert.equal(sanitizeGoogleVerificationValue("abc123_DEF.45-6"), "abc123_DEF.45-6");
  assert.equal(
    sanitizeGoogleVerificationValue('<meta name="google-site-verification" content="verifyToken-123" />'),
    "verifyToken-123",
  );
  assert.throws(() => sanitizeGoogleVerificationValue("bad token with spaces!"));
});

test("toAbsoluteSeoUrl resolves relative paths and rejects unsafe schemes", () => {
  assert.equal(toAbsoluteSeoUrl("/images/home/hero.png", "https://homyz.co"), "https://homyz.co/images/home/hero.png");
  assert.equal(toAbsoluteSeoUrl("https://cdn.homyz.co/og.png", "https://homyz.co"), "https://cdn.homyz.co/og.png");
  assert.equal(toAbsoluteSeoUrl("javascript:alert(1)", "https://homyz.co"), undefined);
});

