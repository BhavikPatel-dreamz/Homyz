import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  combinePhoneNumber,
  composeLocationString,
  computeStepCompletion,
  parseLocationParts,
  splitPhoneNumber,
  type OnboardingFormState,
} from "../components/host/application/types";

function read(relPath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relPath), "utf8");
}

function makeBaseForm(overrides: Partial<OnboardingFormState> = {}): OnboardingFormState {
  return {
    applicantName: "",
    applicantEmail: "",
    phoneCountryCode: "+966",
    phoneLocalNumber: "",
    registrationType: "INDIVIDUAL",
    businessName: "",
    registrationReference: "",
    propertyCount: 1,
    location: "",
    notes: "",
    propertyDetails: {
      propertyType: "House",
      propertyName: "",
      ownershipType: "OWNER",
      country: "",
      city: "",
      streetAddress: "",
    },
    declarationAccepted: false,
    ...overrides,
  };
}

test("Phone splitting and location formatting preserve round-trip values cleanly", () => {
  assert.deepEqual(splitPhoneNumber("+966 501234567"), {
    countryCode: "+966",
    localNumber: "501234567",
  });
  assert.equal(combinePhoneNumber("+966", "501234567"), "+966 501234567");

  const loc = composeLocationString({
    propertyType: "House",
    propertyName: "Oasis Villa",
    ownershipType: "OWNER",
    country: "Saudi Arabia",
    city: "Riyadh",
    streetAddress: "2410 King Fahd Rd",
  });
  assert.equal(loc, "2410 King Fahd Rd, Riyadh, Saudi Arabia");

  assert.deepEqual(parseLocationParts(loc), {
    streetAddress: "2410 King Fahd Rd",
    city: "Riyadh",
    country: "Saudi Arabia",
  });
});

test("Application progress computes dynamically from actual completed sections without hardcoding", () => {
  const emptyCompletion = computeStepCompletion(
    makeBaseForm(),
    [],
    false,
    false,
    false,
  );
  assert.deepEqual(emptyCompletion, {
    1: false,
    2: false,
    3: false,
    4: false,
    5: false,
    6: false,
  });

  const completeDraftForm = makeBaseForm({
    applicantName: "Adam Smith",
    applicantEmail: "adam@example.test",
    phoneCountryCode: "+966",
    phoneLocalNumber: "501234567",
    registrationType: "BUSINESS",
    businessName: "Oasis Stays LLC",
    propertyCount: 2,
    location: "Riyadh, Saudi Arabia",
    notes: "Ready for hosting",
  });

  const partialDocsCompletion = computeStepCompletion(
    completeDraftForm,
    [
      {
        id: "d1",
        documentType: "GOVERNMENT_ID",
        fileName: "id.pdf",
        fileUrl: "/api/v1/host/application/documents/file/id.pdf",
        mimeType: "application/pdf",
        fileSize: 1000,
        status: "REJECTED",
        uploadedAt: "2026-12-01T00:00:00.000Z",
        rejectionReason: "Blurry",
        resubmissionRequested: true,
        resubmissionInstructions: null,
        version: 1,
      },
    ],
    true,
    true,
    false,
  );

  // Rejected ID must not mark document verification step as complete
  assert.equal(partialDocsCompletion[1], true);
  assert.equal(partialDocsCompletion[2], true);
  assert.equal(partialDocsCompletion[3], true);
  assert.equal(partialDocsCompletion[4], false);
  assert.equal(partialDocsCompletion[5], true);
  assert.equal(partialDocsCompletion[6], false);
});

test("Dedicated /host/onboarding layout omits host workspace nav and bypass button", () => {
  const hostHeader = read("components/host/host-header.tsx");
  assert.match(hostHeader, /isApplicationOnboardingFlow/);
  assert.match(hostHeader, /pathname === "\/host\/onboarding"/);

  const workspace = read("components/host/host-application-workspace.tsx");
  assert.doesNotMatch(workspace, /Become a Host Now/);
  assert.doesNotMatch(workspace, /handleConvertToHost/);
  // Account activation only wired for already approved status view
  assert.match(workspace, /if \(!isApprovedHost\) return/);
});

test("HostApplicationService strips confidential admin fields, validates rejected docs, and handles resubmission", () => {
  const service = read("services/host-application.service.ts");
  assert.match(service, /function toHostSafeApplication/);
  assert.doesNotMatch(service, /complianceNotes:\s*req\.complianceNotes/);
  assert.match(service, /mode:\s*"insensitive"/);
  assert.match(service, /d\.documentType === "GOVERNMENT_ID" && d\.status !== "REJECTED"/);
  assert.match(service, /prisma\.hostInfoRequest\.updateMany/);
  assert.match(service, /status:\s*"RESPONDED"/);
});

test("Simplified /host/onboarding flow hands off personal info and address modal into existing /host/listings/new wizard", () => {
  const onboardingPage = read("app/(protected)/host/onboarding/page.tsx");
  assert.match(onboardingPage, /hostReferralService\.attributeAndStartOnboarding/);

  const service = read("services/host-application.service.ts");
  assert.match(service, /activeDraftListing/);
  assert.match(service, /isDraftOnlyOnboarding/);
  assert.match(service, /published:\s*false/);

  const addressModal = read("components/host/application/address-selection-modal.tsx");
  assert.match(addressModal, /Where is your place located\?/);
  assert.match(addressModal, /@\/components\/ui\/real-map/);
  assert.match(addressModal, /@\/lib\/location\/geocoding/);
  assert.match(addressModal, /@\/lib\/location\/address-countries/);
  assert.match(addressModal, /Save & continue/);
  assert.doesNotMatch(addressModal, /GOVERNMENT_ID|passport|driver.?s license/i);

  const workspace = read("components/host/host-application-workspace.tsx");
  assert.match(workspace, /if \(isDraft\)/);
  assert.match(workspace, /AddressSelectionModal/);
  assert.match(workspace, /\/api\/v1\/listings/);
  assert.match(workspace, /\/host\/listings\/new\?type=HOME&draftId=/);
  const handoffStart = workspace.indexOf("const handleAddressSaveAndContinue");
  const handoffEnd = workspace.indexOf("const completionMap", handoffStart);
  const handoffFn = workspace.slice(handoffStart, handoffEnd);
  assert.doesNotMatch(handoffFn, /action:\s*"convert"/);
  assert.doesNotMatch(handoffFn, /\/host\/dashboard/);

  const wizard = read("components/host/new-listing-get-started.tsx");
  assert.match(wizard, /setStreetAddress\(listing\.address \?\? ""\)/);
  assert.match(wizard, /onNext=\{\(\) => saveDraftAndGoToStep\(4\)\}/);
  assert.match(wizard, /onBack=\{\(\) => goToStep\(5, "pin"\)\}/);
});

test("Host onboarding UI adheres strictly to GEMINI typography rules (no font-bold or font-semibold)", () => {
  const files = [
    "components/host/host-application-workspace.tsx",
    "components/host/application/address-selection-modal.tsx",
    "components/host/application/onboarding-shell.tsx",
    "components/host/application/welcome-screen.tsx",
    "components/host/application/step-personal-info.tsx",
    "components/host/application/step-registration-type.tsx",
    "components/host/application/step-property-details.tsx",
    "components/host/application/step-verification-documents.tsx",
    "components/host/application/step-additional-notes.tsx",
    "components/host/application/step-review-submit.tsx",
    "components/host/application/application-status-view.tsx",
    "components/host/application/onboarding-visual-harness.tsx",
    "app/(protected)/host/onboarding/page.tsx",
    "app/(protected)/host/onboarding/loading.tsx",
  ];

  for (const file of files) {
    const content = read(file);
    assert.doesNotMatch(
      content,
      /font-(bold|semibold)|<(strong|b)\b/,
      `${file} violates typography font-weight rule`,
    );
  }
});

