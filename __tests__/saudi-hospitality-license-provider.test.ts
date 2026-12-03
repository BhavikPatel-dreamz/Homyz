import assert from "node:assert/strict";
import test from "node:test";

import { PropertyLicenseStatus } from "@/generated/prisma/enums";
import { SaudiPortalHospitalityProvider } from "@/services/saudi-license.service";

test("uses the Ministry tourist-hospitality endpoint and maps an active official record", async () => {
  const originalFetch = globalThis.fetch;
  const previousKey = process.env.SAUDI_LICENSE_INTEGRATION_KEY;
  const previousSecret = process.env.SAUDI_LICENSE_INTEGRATION_SECRET;
  process.env.SAUDI_LICENSE_INTEGRATION_KEY = "test-key";
  process.env.SAUDI_LICENSE_INTEGRATION_SECRET = "test-secret";
  const requestedUrls: string[] = [];

  globalThis.fetch = async (input) => {
    const url = String(input);
    requestedUrls.push(url);
    if (url.endsWith("/token")) return new Response(JSON.stringify({ access_token: "test-token", expires_in: 900 }));
    return new Response(JSON.stringify({
      license: {
        licenseNumber: "50036463",
        status: "ACTIVE",
        expiryDate: "2030-12-31",
        facilityTypeEn: "Tourist hospitality facility",
        facilityNameEn: "Homyz Test Facility",
      },
    }), { headers: { "X-Request-Id": "request-123" } });
  };

  try {
    const result = await new SaudiPortalHospitalityProvider().verifyLicense("50036463");
    assert.equal(result.status, PropertyLicenseStatus.ACTIVE);
    assert.equal(result.propertyEligible, true);
    assert.equal(result.requestId, "request-123");
    assert.ok(requestedUrls.some((url) => url.endsWith("/api/developer-integration/licensing/verify/accommodation-licenses")));
    assert.ok(!requestedUrls.some((url) => url.includes("verify/travel-agency")));
  } finally {
    globalThis.fetch = originalFetch;
    process.env.SAUDI_LICENSE_INTEGRATION_KEY = previousKey;
    process.env.SAUDI_LICENSE_INTEGRATION_SECRET = previousSecret;
  }
});

test("maps an official 404 to a non-eligible correction outcome", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(null, { status: 404, headers: { "X-Request-Id": "missing-123" } });

  try {
    const result = await new SaudiPortalHospitalityProvider().verifyLicense("not-found");
    assert.equal(result.status, PropertyLicenseStatus.INVALID);
    assert.equal(result.propertyEligible, false);
    assert.match(result.error ?? "", /could not find this license/i);
    assert.equal(result.requestId, "missing-123");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
