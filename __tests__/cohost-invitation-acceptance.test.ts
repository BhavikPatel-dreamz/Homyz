import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { splitPhoneForInputs } from "../lib/auth/country-codes";

function read(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), "utf8");
}

test("splitPhoneForInputs splits E.164 numbers accurately including unlisted international codes", () => {
  assert.deepEqual(splitPhoneForInputs("+966501234567"), {
    code: "+966",
    local: "501234567",
  });
  assert.deepEqual(splitPhoneForInputs("+97450123456"), {
    code: "+974",
    local: "50123456",
  });
  assert.deepEqual(splitPhoneForInputs("+393401234567"), {
    code: "+39",
    local: "3401234567",
  });
});

test("Co-host invitation acceptance promotes USER to HOST automatically and redirects to /host/listings", () => {
  const service = read("services/listing-cohost.service.ts");
  assert.match(service, /currentUser\?\.role === Role\.USER/);
  assert.match(service, /data:\s*\{\s*role:\s*Role\.HOST\s*\}/);
  assert.match(service, /action:\s*"ACCEPTED"/);
  assert.match(service, /getInvitationAuthContext/);
  assert.match(service, /resolveCoHostInvitationFromCallbackUrl/);

  const action = read("actions/host/cohosts.ts");
  assert.match(action, /revalidatePath\("\/host\/listings"\)/);

  const client = read("app/co-host-invitations/accept/co-host-invitation-acceptance.tsx");
  assert.match(client, /useSession\(\)/);
  assert.match(client, /await update\?\.\(\)/);
  assert.match(client, /router\.replace\("\/host\/listings"\)/);
  assert.match(client, /href="\/host\/listings"/);
  assert.doesNotMatch(client, /href="\/dashboard"/);
});

test("Login and registration lock and prefill the admin-entered co-host email or mobile number", () => {
  const acceptPage = read("app/co-host-invitations/accept/page.tsx");
  assert.match(acceptPage, /getInvitationAuthContext/);

  const loginPage = read("app/(auth)/login/page.tsx");
  assert.match(loginPage, /resolveCoHostInvitationFromCallbackUrl/);
  assert.match(loginPage, /lockedInvitationContact=\{lockedInvitationContact\}/);

  const registerPage = read("app/(auth)/register/page.tsx");
  assert.match(registerPage, /resolveCoHostInvitationFromCallbackUrl/);
  assert.match(registerPage, /lockedInvitationContact=\{lockedInvitationContact\}/);

  const authForm = read("components/forms/homyz-auth-form.tsx");
  assert.match(authForm, /const isLockedEmail = lockedInvitationContact\?\.channel === "email"/);
  assert.match(authForm, /const isLockedPhone = lockedInvitationContact\?\.channel === "phone"/);
  assert.match(authForm, /disabled=\{isLockedPhone\}/);
  assert.match(authForm, /readOnly=\{isLockedPhone\}/);
  assert.match(authForm, /readOnly=\{isLockedEmail \|\| \(emailOtpSent && !usePasswordLogin\)\}/);
  assert.match(authForm, /\{!isContactLocked && \(/);
});
