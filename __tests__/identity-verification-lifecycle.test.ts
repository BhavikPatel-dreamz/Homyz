import assert from "node:assert/strict";
import test from "node:test";

import { normalizeIdentityVerificationStatus } from "@/lib/identity/verification-lifecycle";

test("identity verification normalizes legacy records to the explicit lifecycle", () => {
  assert.equal(normalizeIdentityVerificationStatus(undefined), "NOT_SUBMITTED");
  assert.equal(normalizeIdentityVerificationStatus("NOT_STARTED"), "NOT_SUBMITTED");
  assert.equal(normalizeIdentityVerificationStatus("PENDING"), "PENDING_REVIEW");
  assert.equal(normalizeIdentityVerificationStatus("PENDING_REVIEW"), "PENDING_REVIEW");
  assert.equal(normalizeIdentityVerificationStatus("ACTION_REQUIRED"), "ACTION_REQUIRED");
  assert.equal(normalizeIdentityVerificationStatus("REJECTED"), "REJECTED");
  assert.equal(normalizeIdentityVerificationStatus("VERIFIED"), "VERIFIED");
  assert.equal(normalizeIdentityVerificationStatus("UNTRUSTED_VALUE"), "NOT_SUBMITTED");
});
