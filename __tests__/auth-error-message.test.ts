import assert from "node:assert/strict";
import test from "node:test";

import { getAuthErrorMessage } from "@/lib/auth/error-message";

test("social authentication callback errors have safe, actionable messages", () => {
  assert.match(getAuthErrorMessage("AccessDenied") ?? "", /cancelled|not granted/i);
  assert.match(getAuthErrorMessage("OAuthCallback") ?? "", /social sign-in/i);
  assert.match(getAuthErrorMessage("OAuthAccountNotLinked") ?? "", /different Homyz account/i);
  assert.equal(getAuthErrorMessage("provider internal error: secret=value"), undefined);
});
