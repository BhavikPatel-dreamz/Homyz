"use client";

import React from "react";
import { useSearchParams } from "next/navigation";
import { HostApplicationWorkspace } from "@/components/host/host-application-workspace";
import type {
  DraftStepNumber,
  HostApplicationWorkspaceInitialData,
} from "@/components/host/application/types";

const BASE_ACCOUNT = {
  name: "Adam Smith",
  legalName: "Adam Smith",
  email: "adam.smith@example.test",
  emailVerified: true,
  phone: "+966 501234567",
  phoneVerified: false,
  identityStatus: "NOT_SUBMITTED" as const,
  residentialAddress: {
    street: "2410 King Fahd Road",
    city: "Riyadh",
    country: "Saudi Arabia",
  },
  hasReferral: true,
  isHostRole: false,
};

const BASE_DOCS = [
  {
    id: "doc-gov-1",
    documentType: "GOVERNMENT_ID",
    fileName: "passport-adam-smith.pdf",
    fileUrl: "/api/v1/host/application/documents/file/passport-adam-smith.pdf",
    mimeType: "application/pdf",
    fileSize: 1245120,
    status: "PENDING" as const,
    uploadedAt: "2026-12-06T10:30:00.000Z",
    rejectionReason: null,
    resubmissionRequested: false,
    resubmissionInstructions: null,
    version: 1,
  },
  {
    id: "doc-addr-1",
    documentType: "PROOF_OF_ADDRESS",
    fileName: "utility-bill-riyadh.png",
    fileUrl: "/images/listing/listing-img-01.png",
    mimeType: "image/png",
    fileSize: 842310,
    status: "VERIFIED" as const,
    uploadedAt: "2026-12-06T10:32:00.000Z",
    rejectionReason: null,
    resubmissionRequested: false,
    resubmissionInstructions: null,
    version: 1,
  },
];

function buildFixture(view: string): {
  data: HostApplicationWorkspaceInitialData;
  override: {
    showWelcome?: boolean;
    step?: DraftStepNumber;
    showSubmittedConfirmation?: boolean;
    showAddressModal?: boolean;
  };
} {
  const baseApp = {
    id: "req-audit-1",
    applicationId: "HOST-2026-4812",
    applicantName: "Adam Smith",
    applicantEmail: "adam.smith@example.test",
    applicantPhone: "+966 501234567",
    registrationType: "BUSINESS",
    businessName: "Oasis Stays Hospitality LLC",
    propertyCount: 3,
    location: "2410 King Fahd Road, Riyadh, Saudi Arabia",
    notes: "Operating three serviced villas in Al Olaya with dedicated on-site check-in support.",
    status: "PENDING",
    onboardingStage: "DRAFT",
    complianceStatus: "PENDING",
    createdAt: "2026-12-05T09:00:00.000Z",
    updatedAt: "2026-12-06T11:00:00.000Z",
    approvedAt: null,
    rejectionReason: null,
    documents: BASE_DOCS,
    infoRequests: [],
  };

  if (view === "personal" || view === "address_modal") {
    return {
      data: {
        application: {
          ...baseApp,
          registrationType: "INDIVIDUAL",
          businessName: null,
          location: "",
          notes: "",
          documents: [],
        },
        progress: { completedSections: 1, totalSections: 6, percent: 17 },
        accountContext: BASE_ACCOUNT,
        activeDraftListing:
          view === "address_modal"
            ? {
                id: "draft-listing-audit-1",
                hostingType: "HOME",
                propertyType: null,
                listingType: null,
                currentStep: 3,
                locationSearch: "2410 King Fahd Road, Riyadh, Saudi Arabia",
                shortAddress: "RRRD2929",
                address: "2410 King Fahd Road",
                apartment: "Suite 4B",
                city: "Riyadh",
                district: "Al Olaya",
                postalCode: "12214",
                country: "Saudi Arabia - SA",
                latitude: 24.7136,
                longitude: 46.6753,
                showExactLocation: true,
                updatedAt: "2026-12-07T08:00:00.000Z",
              }
            : null,
        accountState: "DRAFT",
        message: "Complete your host application to submit for review.",
      },
      override: {
        showWelcome: false,
        step: 1,
        showAddressModal: view === "address_modal",
      },
    };
  }

  if (view === "welcome") {
    return {
      data: {
        application: {
          ...baseApp,
          registrationType: "INDIVIDUAL",
          businessName: null,
          location: "",
          notes: "",
          documents: [],
        },
        progress: { completedSections: 1, totalSections: 6, percent: 17 },
        accountContext: BASE_ACCOUNT,
        accountState: "DRAFT",
        message: "Complete your host application to submit for review.",
      },
      override: { showWelcome: true },
    };
  }

  if (view.startsWith("step")) {
    const parsed = Number(view.replace("step", ""));
    const step = (parsed >= 1 && parsed <= 6 ? parsed : 1) as DraftStepNumber;
    return {
      data: {
        application: baseApp,
        progress: { completedSections: 4, totalSections: 6, percent: 67 },
        accountContext: BASE_ACCOUNT,
        accountState: "DRAFT",
        message: "Complete your host application to submit for review.",
      },
      override: { showWelcome: false, step },
    };
  }

  if (view === "submitted") {
    return {
      data: {
        application: {
          ...baseApp,
          status: "PENDING",
          onboardingStage: "REGISTRATION_SUBMITTED",
        },
        progress: { completedSections: 6, totalSections: 6, percent: 100 },
        accountContext: BASE_ACCOUNT,
        accountState: "SUBMITTED",
        message: "Your application has been submitted and is in queue.",
      },
      override: { showSubmittedConfirmation: true },
    };
  }

  if (view === "review") {
    return {
      data: {
        application: {
          ...baseApp,
          status: "IN_REVIEW",
          onboardingStage: "COMPLIANCE_REVIEW",
          complianceStatus: "UNDER_REVIEW",
        },
        progress: { completedSections: 6, totalSections: 6, percent: 100 },
        accountContext: BASE_ACCOUNT,
        accountState: "IN_REVIEW",
        message: "Our administrative team is reviewing your application.",
      },
      override: { showSubmittedConfirmation: false },
    };
  }

  if (view === "action_required") {
    return {
      data: {
        application: {
          ...baseApp,
          status: "WAITING_FOR_DOCUMENTS",
          onboardingStage: "ACTION_REQUIRED",
          documents: [
            {
              ...BASE_DOCS[0],
              status: "REJECTED",
              rejectionReason: "Document edges were cropped and expiry date is unreadable.",
              resubmissionRequested: true,
              resubmissionInstructions: "Upload a full-frame color scan showing all four corners.",
            },
            BASE_DOCS[1],
          ],
          infoRequests: [
            {
              id: "info-1",
              informationRequired: "Confirm primary host contact number",
              reason: "Verify local mobile availability for check-in compliance.",
              deadline: "2026-12-15T00:00:00.000Z",
              status: "PENDING",
            },
          ],
        },
        progress: { completedSections: 5, totalSections: 6, percent: 83 },
        accountContext: BASE_ACCOUNT,
        accountState: "ACTION_REQUIRED",
        message: "Action required: Please update requested documents or details.",
      },
      override: { showSubmittedConfirmation: false },
    };
  }

  if (view === "approved") {
    return {
      data: {
        application: {
          ...baseApp,
          status: "APPROVED",
          onboardingStage: "COMPLETED",
          complianceStatus: "COMPLIANT",
          approvedAt: "2026-12-07T08:00:00.000Z",
        },
        progress: { completedSections: 6, totalSections: 6, percent: 100 },
        accountContext: { ...BASE_ACCOUNT, isHostRole: true },
        accountState: "APPROVED_HOST",
        message: "Your application is approved! You are an active Host.",
      },
      override: { showSubmittedConfirmation: false },
    };
  }

  if (view === "rejected") {
    return {
      data: {
        application: {
          ...baseApp,
          status: "REJECTED",
          onboardingStage: "DISQUALIFIED",
          complianceStatus: "NON_COMPLIANT",
          rejectionReason:
            "Submitted identity document could not be matched to the legal applicant profile.",
        },
        progress: { completedSections: 6, totalSections: 6, percent: 100 },
        accountContext: BASE_ACCOUNT,
        accountState: "REJECTED",
        message: "Application rejected.",
      },
      override: { showSubmittedConfirmation: false },
    };
  }

  return buildFixture("personal");
}

export function OnboardingVisualHarness() {
  const view = useSearchParams().get("view") || "personal";
  const { data, override } = buildFixture(view);

  return (
    <HostApplicationWorkspace
      key={view}
      initialData={data}
      initialViewOverride={override}
    />
  );
}

