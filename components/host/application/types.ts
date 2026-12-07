import { COUNTRY_CODES, getCountryByCallingCode } from "@/lib/auth/country-codes";
import type { IdentityVerificationStatus } from "@/lib/identity/verification-lifecycle";

export type HostApplicationAccountState =
  | "DRAFT"
  | "SUBMITTED"
  | "IN_REVIEW"
  | "ACTION_REQUIRED"
  | "APPROVED"
  | "APPROVED_HOST"
  | "REJECTED";

export type DraftStepNumber = 1 | 2 | 3 | 4 | 5 | 6;

export interface HostDocItem {
  id: string;
  documentType: string;
  fileName: string;
  fileUrl: string;
  mimeType: string | null;
  fileSize: number | null;
  status: "PENDING" | "VERIFIED" | "REJECTED" | "EXPIRED";
  uploadedAt: string;
  expiryDate?: string | null;
  rejectionReason: string | null;
  resubmissionRequested: boolean;
  resubmissionInstructions: string | null;
  version: number;
}

export interface HostInfoRequestItem {
  id: string;
  informationRequired: string;
  reason: string;
  deadline: string | null;
  status: string;
}

export interface HostApplicationAccountContext {
  name: string;
  legalName: string;
  email: string;
  emailVerified: boolean;
  phone: string;
  phoneVerified: boolean;
  identityStatus: IdentityVerificationStatus;
  residentialAddress: {
    street?: string;
    apt?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
    formatted?: string;
  } | null;
  hasReferral: boolean;
  isHostRole: boolean;
}

export interface HostApplicationData {
  id: string;
  applicationId: string;
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string | null;
  registrationType: string;
  businessName: string | null;
  propertyCount: number;
  location: string | null;
  notes: string | null;
  status: string;
  onboardingStage: string;
  complianceStatus?: string | null;
  createdAt: string;
  updatedAt: string;
  approvedAt?: string | null;
  rejectionReason: string | null;
  documents: HostDocItem[];
  infoRequests: HostInfoRequestItem[];
}

export interface ActiveDraftListingSummary {
  id: string;
  hostingType: string;
  propertyType: string | null;
  listingType: string | null;
  currentStep: number;
  locationSearch: string | null;
  shortAddress: string | null;
  address: string | null;
  apartment: string | null;
  city: string | null;
  district: string | null;
  postalCode: string | null;
  country: string | null;
  latitude: number | null;
  longitude: number | null;
  showExactLocation: boolean;
  updatedAt: string;
}

export interface OnboardingAddressSelection {
  country: string;
  shortAddress: string;
  aptFloorBldg: string;
  streetAddress: string;
  district: string;
  postalCode: string;
  city: string;
  latitude: number;
  longitude: number;
  locationSearch: string;
  showExactLocation: boolean;
}

export interface HostApplicationWorkspaceInitialData {
  application: HostApplicationData;
  progress: {
    completedSections: number;
    totalSections: number;
    percent: number;
  };
  accountContext?: HostApplicationAccountContext;
  activeDraftListing?: ActiveDraftListingSummary | null;
  accountState: HostApplicationAccountState;
  message: string;
}

export type HostingRegistrationType = "INDIVIDUAL" | "BUSINESS" | "PROPERTY_MANAGER";

export type OwnershipRelationship = "OWNER" | "CO_OWNER" | "MANAGER_OR_LEASE";

export interface OnboardingPropertyDetails {
  propertyType: string;
  propertyName: string;
  ownershipType: OwnershipRelationship;
  country: string;
  city: string;
  streetAddress: string;
}

export interface OnboardingFormState {
  applicantName: string;
  applicantEmail: string;
  phoneCountryCode: string;
  phoneLocalNumber: string;
  registrationType: HostingRegistrationType;
  businessName: string;
  registrationReference: string;
  propertyCount: number;
  location: string;
  notes: string;
  propertyDetails: OnboardingPropertyDetails;
  declarationAccepted: boolean;
}

export interface StepDefinition {
  num: DraftStepNumber;
  key: string;
  shortTitle: string;
  title: string;
}

export const ONBOARDING_DRAFT_STEPS: StepDefinition[] = [
  { num: 1, key: "personal", shortTitle: "Personal info", title: "Let's get to know you" },
  { num: 2, key: "registration", shortTitle: "Hosting type", title: "How will you be hosting?" },
  { num: 3, key: "property", shortTitle: "Property", title: "Tell us about your property" },
  { num: 4, key: "documents", shortTitle: "Verification", title: "Verify your information" },
  { num: 5, key: "notes", shortTitle: "Notes", title: "Is there anything else we should know?" },
  { num: 6, key: "review", shortTitle: "Review", title: "Review your application" },
];

export const HOST_ONBOARDING_PROPERTY_TYPES = [
  { id: "House", label: "House", description: "Standalone residential home or villa" },
  { id: "Apartment", label: "Apartment", description: "Flat, condo, or serviced apartment unit" },
  { id: "Guest house", label: "Guest house", description: "Private annex or secondary residence" },
  { id: "Cabin", label: "Cabin", description: "Chalet, desert lodge, or getaway stay" },
  { id: "Farm", label: "Farm stay", description: "Rural retreat or countryside compound" },
  { id: "Hotel", label: "Boutique / Hotel", description: "Hospitality suites or serviced rooms" },
] as const;

export const DOCUMENT_TYPE_METADATA: Array<{
  value: string;
  title: string;
  description: string;
  requiredForAll: boolean;
  recommendedForBusiness?: boolean;
}> = [
  {
    value: "GOVERNMENT_ID",
    title: "Government-issued ID",
    description: "Valid national ID card, passport, or driver's license showing your full legal name and photo.",
    requiredForAll: true,
  },
  {
    value: "PROOF_OF_ADDRESS",
    title: "Proof of address",
    description: "Recent utility bill, bank statement, or official lease showing your residential or business address.",
    requiredForAll: true,
  },
  {
    value: "BUSINESS_LICENSE",
    title: "Business registration / license",
    description: "Commercial registration, LLC certificate, or hospitality operating license (for businesses or agencies).",
    requiredForAll: false,
    recommendedForBusiness: true,
  },
  {
    value: "PROPERTY_DEED",
    title: "Property deed or management agreement",
    description: "Ownership deed, title record, or signed authorization from the property owner.",
    requiredForAll: false,
  },
  {
    value: "TAX_CERTIFICATE",
    title: "Tax registration certificate",
    description: "Applicable VAT or tax compliance certificate if registered for tax collection.",
    requiredForAll: false,
  },
];

const SORTED_DIAL_CODES = Array.from(
  new Set(COUNTRY_CODES.map((c) => c.code)),
).sort((a, b) => b.length - a.length);

export function splitPhoneNumber(
  rawPhone?: string | null,
  fallbackCountryCode = "+966",
): { countryCode: string; localNumber: string } {
  const cleaned = (rawPhone || "").trim();
  if (!cleaned) {
    return { countryCode: fallbackCountryCode, localNumber: "" };
  }
  if (cleaned.startsWith("+")) {
    const matchedCode = SORTED_DIAL_CODES.find((code) => cleaned.startsWith(code));
    if (matchedCode) {
      return {
        countryCode: matchedCode,
        localNumber: cleaned.slice(matchedCode.length).trim(),
      };
    }
  }
  return { countryCode: fallbackCountryCode, localNumber: cleaned };
}

export function combinePhoneNumber(countryCode: string, localNumber: string): string {
  const local = localNumber.trim().replace(/^0+/, (zeros) => (zeros.length > 0 && localNumber.trim().startsWith("+") ? "" : zeros));
  if (!local) return "";
  if (local.startsWith("+")) return local;
  const code = countryCode.startsWith("+") ? countryCode : `+${countryCode}`;
  return `${code} ${local}`.trim();
}

export function normalizePhoneComparable(phone?: string | null): string {
  return (phone || "").replace(/[^\d+]/g, "").trim();
}

export function composeLocationString(
  details: OnboardingPropertyDetails,
  fallbackLocation = "",
): string {
  const parts = [
    details.streetAddress.trim(),
    details.city.trim(),
    details.country.trim(),
  ].filter(Boolean);
  if (parts.length > 0) return parts.join(", ");
  return fallbackLocation.trim();
}

export function parseLocationParts(
  location?: string | null,
  accountAddress?: HostApplicationAccountContext["residentialAddress"],
): { country: string; city: string; streetAddress: string } {
  const trimmed = (location || "").trim();
  if (trimmed) {
    const segments = trimmed.split(",").map((s) => s.trim()).filter(Boolean);
    if (segments.length >= 3) {
      return {
        streetAddress: segments.slice(0, segments.length - 2).join(", "),
        city: segments[segments.length - 2] || "",
        country: segments[segments.length - 1] || "",
      };
    }
    if (segments.length === 2) {
      return {
        streetAddress: "",
        city: segments[0] || "",
        country: segments[1] || "",
      };
    }
    return {
      streetAddress: segments[0] || "",
      city: "",
      country: "",
    };
  }

  return {
    streetAddress: accountAddress?.street || "",
    city: accountAddress?.city || "",
    country: accountAddress?.country || "",
  };
}

export function inferDefaultCountryFromAccount(
  accountContext?: HostApplicationAccountContext,
): string {
  if (accountContext?.residentialAddress?.country) {
    return accountContext.residentialAddress.country;
  }
  const split = splitPhoneNumber(accountContext?.phone);
  const country = getCountryByCallingCode(split.countryCode);
  return country?.name || "";
}

export function computeStepCompletion(
  form: OnboardingFormState,
  documents: HostDocItem[],
  step2Confirmed: boolean,
  notesReviewed: boolean,
  isSubmittedOrBeyond: boolean,
): Record<DraftStepNumber, boolean> {
  const fullPhone = combinePhoneNumber(form.phoneCountryCode, form.phoneLocalNumber);
  const step1Done =
    form.applicantName.trim().length >= 2 &&
    form.applicantEmail.trim().includes("@") &&
    fullPhone.replace(/\D/g, "").length >= 6;

  const needsBusinessName =
    form.registrationType === "BUSINESS" ||
    form.registrationType === "PROPERTY_MANAGER";
  const step2Done =
    step2Confirmed &&
    Boolean(form.registrationType) &&
    (!needsBusinessName || form.businessName.trim().length > 0);

  const effectiveLocation = composeLocationString(form.propertyDetails, form.location);
  const step3Done = effectiveLocation.trim().length >= 2 && Number(form.propertyCount) >= 1;

  const hasGovId = documents.some(
    (d) => d.documentType === "GOVERNMENT_ID" && d.status !== "REJECTED",
  );
  const hasAddress = documents.some(
    (d) => d.documentType === "PROOF_OF_ADDRESS" && d.status !== "REJECTED",
  );
  const step4Done = hasGovId && hasAddress;

  const step5Done = Boolean(form.notes.trim()) || notesReviewed || isSubmittedOrBeyond;
  const step6Done = isSubmittedOrBeyond;

  return {
    1: step1Done,
    2: step2Done,
    3: step3Done,
    4: step4Done,
    5: step5Done,
    6: step6Done,
  };
}

export function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

