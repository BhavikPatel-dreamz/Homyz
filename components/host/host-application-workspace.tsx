"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "@/components/ui/toast";
import {
  OnboardingApplicationFooter,
  OnboardingApplicationHeader,
} from "@/components/host/application/onboarding-shell";
import { WelcomeScreen } from "@/components/host/application/welcome-screen";
import { StepPersonalInfo } from "@/components/host/application/step-personal-info";
import { StepRegistrationType } from "@/components/host/application/step-registration-type";
import { StepPropertyDetails } from "@/components/host/application/step-property-details";
import { StepVerificationDocuments } from "@/components/host/application/step-verification-documents";
import { StepAdditionalNotes } from "@/components/host/application/step-additional-notes";
import { StepReviewSubmit } from "@/components/host/application/step-review-submit";
import { ApplicationStatusView } from "@/components/host/application/application-status-view";
import { AddressSelectionModal } from "@/components/host/application/address-selection-modal";
import { WIZARD_STEPS } from "@/components/host/onboarding/wizard-steps";
import {
  combinePhoneNumber,
  composeLocationString,
  computeStepCompletion,
  inferDefaultCountryFromAccount,
  parseLocationParts,
  splitPhoneNumber,
  type ActiveDraftListingSummary,
  type DraftStepNumber,
  type HostApplicationAccountContext,
  type HostApplicationData,
  type HostApplicationWorkspaceInitialData,
  type HostDocItem,
  type HostInfoRequestItem,
  type HostingRegistrationType,
  type OnboardingAddressSelection,
  type OnboardingFormState,
  type OnboardingPropertyDetails,
} from "@/components/host/application/types";

export type { HostDocItem, HostInfoRequestItem, HostApplicationData };

export interface HostApplicationWorkspaceProps {
  initialData: HostApplicationWorkspaceInitialData;
  initialViewOverride?: {
    showWelcome?: boolean;
    step?: DraftStepNumber;
    showSubmittedConfirmation?: boolean;
    showAddressModal?: boolean;
  };
}

interface LocalOnboardingSnapshot {
  step?: DraftStepNumber;
  welcomeSeen?: boolean;
  step2Confirmed?: boolean;
  notesReviewed?: boolean;
  registrationReference?: string;
  propertyDetails?: OnboardingPropertyDetails;
}

function parseLocalSnapshot(applicationId: string): LocalOnboardingSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`homyz_host_onboarding_${applicationId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as LocalOnboardingSnapshot) : null;
  } catch {
    return null;
  }
}

function writeLocalSnapshot(applicationId: string, snapshot: LocalOnboardingSnapshot) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `homyz_host_onboarding_${applicationId}`,
      JSON.stringify(snapshot),
    );
  } catch {
    // Ignore storage quota issues safely
  }
}

function buildInitialFormState(
  application: HostApplicationData,
  accountContext?: HostApplicationAccountContext,
  snapshot?: LocalOnboardingSnapshot | null,
): OnboardingFormState {
  const split = splitPhoneNumber(
    application.applicantPhone || accountContext?.phone || "",
  );
  const parsedLoc = parseLocationParts(
    application.location,
    accountContext?.residentialAddress,
  );
  const defaultCountry = parsedLoc.country || inferDefaultCountryFromAccount(accountContext);

  const regType: HostingRegistrationType =
    application.registrationType === "BUSINESS" ||
    application.registrationType === "PROPERTY_MANAGER"
      ? application.registrationType
      : "INDIVIDUAL";

  return {
    applicantName:
      application.applicantName || accountContext?.legalName || accountContext?.name || "",
    applicantEmail: application.applicantEmail || accountContext?.email || "",
    phoneCountryCode: split.countryCode,
    phoneLocalNumber: split.localNumber,
    registrationType: regType,
    businessName: application.businessName || "",
    registrationReference: snapshot?.registrationReference || "",
    propertyCount: Math.max(1, Number(application.propertyCount) || 1),
    location: application.location || "",
    notes: application.notes || "",
    propertyDetails: snapshot?.propertyDetails ?? {
      propertyType: "House",
      propertyName: "",
      ownershipType: "OWNER",
      country: defaultCountry,
      city: parsedLoc.city,
      streetAddress: parsedLoc.streetAddress,
    },
    declarationAccepted: false,
  };
}

function inferInitialStep(
  application: HostApplicationData,
  form: OnboardingFormState,
): DraftStepNumber {
  const fullPhone = combinePhoneNumber(form.phoneCountryCode, form.phoneLocalNumber);
  if (!form.applicantName.trim() || !form.applicantEmail.includes("@") || fullPhone.replace(/\D/g, "").length < 6) {
    return 1;
  }
  const hasLocation = composeLocationString(form.propertyDetails, form.location).trim().length > 0;
  if (!hasLocation) {
    return 3;
  }
  const docs = application.documents || [];
  const hasGovId = docs.some((d) => d.documentType === "GOVERNMENT_ID" && d.status !== "REJECTED");
  const hasAddress = docs.some((d) => d.documentType === "PROOF_OF_ADDRESS" && d.status !== "REJECTED");
  if (!hasGovId || !hasAddress) {
    return 4;
  }
  return 6;
}

export function HostApplicationWorkspace({
  initialData,
  initialViewOverride,
}: HostApplicationWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [appState, setAppState] = useState<HostApplicationWorkspaceInitialData>(initialData);
  const { application, accountContext, accountState } = appState;

  const isDraft = accountState === "DRAFT";
  const isApprovedHost = accountState === "APPROVED" || accountState === "APPROVED_HOST";
  const homeHref = isApprovedHost ? "/host/dashboard" : "/";

  const localSnap = useMemo(
    () => parseLocalSnapshot(application.id),
    [application.id],
  );

  const [formData, setFormData] = useState<OnboardingFormState>(() =>
    buildInitialFormState(application, accountContext, localSnap),
  );

  const hasSavedDraftActivity = Boolean(
    application.location?.trim() ||
      application.businessName?.trim() ||
      application.notes?.trim() ||
      (application.documents && application.documents.length > 0),
  );

  const urlStepParam = searchParams?.get("step");
  const parsedUrlStep = urlStepParam ? Number(urlStepParam) : NaN;
  const hasValidUrlStep =
    Number.isInteger(parsedUrlStep) && parsedUrlStep >= 1 && parsedUrlStep <= 6;

  const [showWelcome, setShowWelcome] = useState<boolean>(() => {
    if (initialViewOverride?.showWelcome !== undefined) {
      return initialViewOverride.showWelcome;
    }
    if (!isDraft || hasValidUrlStep || initialViewOverride?.step) return false;
    if (localSnap?.welcomeSeen) return false;
    return true;
  });

  const [activeStep, setActiveStep] = useState<DraftStepNumber>(() => {
    if (initialViewOverride?.step) return initialViewOverride.step;
    if (hasValidUrlStep) return parsedUrlStep as DraftStepNumber;
    if (localSnap?.step && localSnap.step >= 1 && localSnap.step <= 6) return localSnap.step;
    return inferInitialStep(application, buildInitialFormState(application, accountContext, localSnap));
  });

  const [step2Confirmed, setStep2Confirmed] = useState<boolean>(
    () => Boolean(localSnap?.step2Confirmed || hasSavedDraftActivity || !isDraft),
  );
  const [notesReviewed, setNotesReviewed] = useState<boolean>(
    () => Boolean(localSnap?.notesReviewed || !isDraft),
  );

  const [isEditingCorrections, setIsEditingCorrections] = useState<boolean>(false);
  const [showSubmittedConfirmation, setShowSubmittedConfirmation] = useState<boolean>(
    () =>
      initialViewOverride?.showSubmittedConfirmation ??
      accountState === "SUBMITTED",
  );

  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [isExiting, setIsExiting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResubmitting, setIsResubmitting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isActivating, setIsActivating] = useState(false);
  const [isAddressModalOpen, setIsAddressModalOpen] = useState<boolean>(() =>
    Boolean(initialViewOverride?.showAddressModal),
  );
  const [isStartingListing, setIsStartingListing] = useState(false);
  const [apiErrorBanner, setApiErrorBanner] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const skipAutosaveRef = useRef(true);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const submitLockRef = useRef(false);
  const listingStartLockRef = useRef(false);

  // Persist local UI snapshot (step + structured property fields) whenever updated
  useEffect(() => {
    if (initialViewOverride) return;
    writeLocalSnapshot(application.id, {
      step: activeStep,
      welcomeSeen: !showWelcome,
      step2Confirmed,
      notesReviewed,
      registrationReference: formData.registrationReference,
      propertyDetails: formData.propertyDetails,
    });
  }, [
    activeStep,
    application.id,
    formData.propertyDetails,
    formData.registrationReference,
    initialViewOverride,
    notesReviewed,
    showWelcome,
    step2Confirmed,
  ]);

  // Sync step query parameter cleanly in URL during draft editing (browser back/forward support)
  useEffect(() => {
    if (initialViewOverride || !isDraft || showWelcome) return;
    if (typeof window === "undefined") return;
    const current = new URLSearchParams(window.location.search);
    if (current.get("step") !== String(activeStep)) {
      current.set("step", String(activeStep));
      router.replace(`${pathname}?${current.toString()}`, { scroll: false });
    }
  }, [activeStep, initialViewOverride, isDraft, pathname, router, showWelcome]);

  const handleAuthOrApiError = useCallback(
    async (res: Response, fallbackMessage: string) => {
      if (res.status === 401) {
        router.push("/login?callbackUrl=%2Fhost%2Fonboarding");
        throw new Error("Your session has expired. Redirecting to login...");
      }
      const payload = await res.json().catch(() => null);
      const message = payload?.error?.message || fallbackMessage;
      throw new Error(message);
    },
    [router],
  );

  const buildApiPayload = useCallback(
    (data: OnboardingFormState) => ({
      applicantName: data.applicantName.trim(),
      applicantEmail: data.applicantEmail.trim(),
      applicantPhone: combinePhoneNumber(data.phoneCountryCode, data.phoneLocalNumber),
      registrationType: data.registrationType,
      businessName:
        data.registrationType === "BUSINESS" || data.registrationType === "PROPERTY_MANAGER"
          ? data.businessName.trim()
          : "",
      propertyCount: Math.max(1, Number(data.propertyCount) || 1),
      location: composeLocationString(data.propertyDetails, data.location),
      notes: data.notes,
    }),
    [],
  );

  const refreshApplication = useCallback(async () => {
    setIsRefreshing(true);
    setApiErrorBanner(null);
    try {
      const res = await fetch("/api/v1/host/application", { cache: "no-store" });
      if (!res.ok) {
        await handleAuthOrApiError(res, "Unable to refresh your application.");
      }
      const payload = await res.json();
      if (payload?.data) {
        const nextData = payload.data as HostApplicationWorkspaceInitialData;
        setAppState(nextData);
        setFormData((prev) => ({
          ...buildInitialFormState(nextData.application, nextData.accountContext, {
            propertyDetails: prev.propertyDetails,
            registrationReference: prev.registrationReference,
          }),
          declarationAccepted: prev.declarationAccepted,
        }));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to load application data.";
      setApiErrorBanner(msg);
    } finally {
      setIsRefreshing(false);
    }
  }, [handleAuthOrApiError]);

  const persistDraftNow = useCallback(
    async (overrideData?: OnboardingFormState): Promise<boolean> => {
      if (initialViewOverride) return true;
      const source = overrideData ?? formData;
      setSaveStatus("saving");
      setApiErrorBanner(null);
      try {
        const res = await fetch("/api/v1/host/application", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "draft",
            ...buildApiPayload(source),
          }),
        });
        if (!res.ok) {
          await handleAuthOrApiError(res, "Unable to save your draft.");
        }
        const payload = await res.json();
        if (payload?.data?.application) {
          setAppState((prev) => ({
            ...prev,
            application: payload.data.application,
            progress: payload.data.progress ?? prev.progress,
            accountContext: payload.data.accountContext ?? prev.accountContext,
          }));
        }
        setSaveStatus("saved");
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to save draft.";
        setSaveStatus("error");
        setApiErrorBanner(msg);
        return false;
      }
    },
    [buildApiPayload, formData, handleAuthOrApiError, initialViewOverride],
  );

  // Controlled debounced autosave during Draft / Action-required editing
  useEffect(() => {
    if (initialViewOverride) return;
    if (!isDraft && !isEditingCorrections) return;
    if (skipAutosaveRef.current) {
      skipAutosaveRef.current = false;
      return;
    }
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(() => {
      void persistDraftNow();
    }, 1500);

    return () => {
      if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    };
  }, [
    formData.applicantName,
    formData.applicantEmail,
    formData.phoneCountryCode,
    formData.phoneLocalNumber,
    formData.registrationType,
    formData.businessName,
    formData.propertyCount,
    formData.location,
    formData.propertyDetails,
    formData.notes,
    initialViewOverride,
    isDraft,
    isEditingCorrections,
    persistDraftNow,
  ]);

  const handleFormPatch = (patch: Partial<OnboardingFormState>) => {
    setFormData((prev) => ({ ...prev, ...patch }));
    setFieldErrors((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(patch)) {
        delete next[key];
      }
      if ("phoneCountryCode" in patch || "phoneLocalNumber" in patch) {
        delete next.applicantPhone;
      }
      return next;
    });
  };

  const handlePropertyDetailsPatch = (patch: Partial<OnboardingPropertyDetails>) => {
    setFormData((prev) => {
      const nextDetails = { ...prev.propertyDetails, ...patch };
      return {
        ...prev,
        propertyDetails: nextDetails,
        location: composeLocationString(nextDetails, prev.location),
      };
    });
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.location;
      return next;
    });
  };

  const handleSyncAccountDefaults = () => {
    if (!accountContext) return;
    const split = splitPhoneNumber(accountContext.phone);
    setFormData((prev) => ({
      ...prev,
      applicantName: accountContext.legalName || accountContext.name || prev.applicantName,
      applicantEmail: accountContext.email || prev.applicantEmail,
      phoneCountryCode: split.countryCode,
      phoneLocalNumber: split.localNumber,
    }));
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.applicantName;
      delete next.applicantEmail;
      delete next.applicantPhone;
      return next;
    });
    toast.success("Account contact details restored.");
  };

  const validateStep = (step: DraftStepNumber): Record<string, string> => {
    const errs: Record<string, string> = {};
    const fullPhone = combinePhoneNumber(formData.phoneCountryCode, formData.phoneLocalNumber);
    const fullLocation = composeLocationString(formData.propertyDetails, formData.location);

    if (step === 1 || step === 6) {
      if (!formData.applicantName.trim()) {
        errs.applicantName = "Full legal name is required.";
      }
      if (!formData.applicantEmail.trim() || !formData.applicantEmail.includes("@")) {
        errs.applicantEmail = "Enter a valid email address.";
      }
      if (!fullPhone || fullPhone.replace(/\D/g, "").length < 6) {
        errs.applicantPhone = "Enter a valid phone number including country code.";
      }
    }

    if (step === 2 || step === 6) {
      const needsBusiness =
        formData.registrationType === "BUSINESS" ||
        formData.registrationType === "PROPERTY_MANAGER";
      if (needsBusiness && !formData.businessName.trim()) {
        errs.businessName = "Registered business or agency name is required.";
      }
    }

    if (step === 3 || step === 6) {
      if (!fullLocation.trim()) {
        errs.location = "Enter your primary property address or operating city and country.";
      }
      if (!formData.propertyCount || formData.propertyCount < 1) {
        errs.propertyCount = "Number of properties must be at least 1.";
      }
    }

    if (step === 4 || step === 6) {
      const docs = application.documents || [];
      const hasGovId = docs.some(
        (d) => d.documentType === "GOVERNMENT_ID" && d.status !== "REJECTED",
      );
      const hasAddress = docs.some(
        (d) => d.documentType === "PROOF_OF_ADDRESS" && d.status !== "REJECTED",
      );
      if (!hasGovId) {
        errs.governmentId = "Please upload a valid Government-issued ID before continuing.";
      }
      if (!hasAddress) {
        errs.proofOfAddress = "Please upload a Proof of address document before continuing.";
      }
    }

    if (step === 6 && !formData.declarationAccepted) {
      errs.declaration = "Please confirm the host declaration before submitting.";
    }

    return errs;
  };

  const handleSaveAndExit = async () => {
    setIsExiting(true);
    if (autosaveTimerRef.current) clearTimeout(autosaveTimerRef.current);
    const saved = await persistDraftNow();
    setIsExiting(false);
    if (saved) {
      toast.success("Application progress saved.");
      router.push(homeHref);
    } else {
      toast.error("Unable to save draft. Please review and try again.");
    }
  };

  const handleUploadFile = async (
    documentType: string,
    file: File,
    onProgress: (percent: number) => void,
  ): Promise<void> => {
    if (initialViewOverride) return;
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const body = new FormData();
      body.append("file", file);
      body.append("documentType", documentType);

      xhr.open("POST", "/api/v1/host/application/documents");

      xhr.upload.onprogress = (evt) => {
        if (evt.lengthComputable) {
          const pct = Math.min(95, Math.max(15, Math.round((evt.loaded / evt.total) * 100)));
          onProgress(pct);
        }
      };

      xhr.onload = async () => {
        if (xhr.status === 401) {
          router.push("/login?callbackUrl=%2Fhost%2Fonboarding");
          reject(new Error("Session expired. Please sign in again."));
          return;
        }
        let payload: { error?: { message?: string } } | null = null;
        try {
          payload = JSON.parse(xhr.responseText);
        } catch {
          payload = null;
        }
        if (xhr.status < 200 || xhr.status >= 300) {
          reject(new Error(payload?.error?.message || "Document upload failed."));
          return;
        }
        onProgress(100);
        setFieldErrors((prev) => {
          const next = { ...prev };
          delete next.governmentId;
          delete next.proofOfAddress;
          return next;
        });
        toast.success("Document uploaded.");
        await refreshApplication();
        resolve();
      };

      xhr.onerror = () => {
        reject(new Error("Network error while uploading document."));
      };

      xhr.send(body);
    });
  };

  const handleRemoveDocument = async (documentId: string) => {
    if (initialViewOverride) return;
    const res = await fetch(
      `/api/v1/host/application/documents?documentId=${encodeURIComponent(documentId)}`,
      { method: "DELETE" },
    );
    if (!res.ok) {
      await handleAuthOrApiError(res, "Failed to remove document.");
    }
    toast.info("Document removed.");
    await refreshApplication();
  };

  const handleSubmitApplication = async () => {
    if (submitLockRef.current || isSubmitting) return;
    const errs = validateStep(6);
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      toast.error("Please complete all required sections before submitting.");
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    setApiErrorBanner(null);

    try {
      if (initialViewOverride) {
        setShowSubmittedConfirmation(true);
        return;
      }
      const res = await fetch("/api/v1/host/application", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit",
          ...buildApiPayload(formData),
        }),
      });
      if (!res.ok) {
        await handleAuthOrApiError(res, "Submission failed. Please review your application.");
      }
      toast.success("Application submitted for review.");
      setShowSubmittedConfirmation(true);
      await refreshApplication();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to submit application.";
      setApiErrorBanner(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
      submitLockRef.current = false;
    }
  };

  const handleResubmit = async () => {
    if (isResubmitting) return;
    setIsResubmitting(true);
    setApiErrorBanner(null);
    try {
      const saved = await persistDraftNow();
      if (!saved) return;
      const res = await fetch("/api/v1/host/application/resubmit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildApiPayload(formData)),
      });
      if (!res.ok) {
        await handleAuthOrApiError(res, "Unable to resubmit application.");
      }
      toast.success("Application resubmitted for review.");
      setIsEditingCorrections(false);
      await refreshApplication();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unable to resubmit application.";
      setApiErrorBanner(msg);
      toast.error(msg);
    } finally {
      setIsResubmitting(false);
    }
  };

  const handleActivateApprovedHost = async () => {
    if (!isApprovedHost) return;
    setIsActivating(true);
    try {
      const res = await fetch("/api/v1/host/application", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "convert" }),
      });
      if (!res.ok) {
        await handleAuthOrApiError(res, "Unable to open host workspace.");
      }
      router.push("/host/dashboard");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to activate host session.");
    } finally {
      setIsActivating(false);
    }
  };

  const handleFooterNext = async () => {
    const errs = validateStep(activeStep);
    if (Object.keys(errs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errs }));
      toast.error("Please fix the highlighted fields before continuing.");
      return;
    }

    if (activeStep === 2) setStep2Confirmed(true);
    if (activeStep === 5) setNotesReviewed(true);

    if (activeStep < 6) {
      await persistDraftNow();
      setActiveStep((activeStep + 1) as DraftStepNumber);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    await handleSubmitApplication();
  };

  const handleFooterBack = () => {
    if (activeStep > 1) {
      setActiveStep((activeStep - 1) as DraftStepNumber);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (isDraft) {
      setShowWelcome(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleSelectStepFromBar = (target: DraftStepNumber) => {
    if (target < activeStep) {
      setActiveStep(target);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const currentErrs = validateStep(activeStep);
    if (Object.keys(currentErrs).length > 0 && target > activeStep) {
      setFieldErrors((prev) => ({ ...prev, ...currentErrs }));
      toast.error("Complete the current step before skipping ahead.");
      return;
    }
    if (activeStep === 2) setStep2Confirmed(true);
    if (activeStep === 5) setNotesReviewed(true);
    setActiveStep(target);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleQuickContinue = () => {
    const errs = validateStep(1);
    if (Object.keys(errs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errs }));
      toast.error("Please complete your personal information before continuing.");
      return;
    }
    setIsAddressModalOpen(true);
  };

  const handleAddressSaveAndContinue = async (selectedAddress: OnboardingAddressSelection) => {
    if (listingStartLockRef.current) return;
    listingStartLockRef.current = true;
    setIsStartingListing(true);
    setApiErrorBanner(null);

    try {
      const cleanCountryName = selectedAddress.country.replace(/\s-\s[A-Za-z]{2}$/, "").trim();
      const composedLocation = [
        selectedAddress.streetAddress,
        selectedAddress.city,
        cleanCountryName,
      ]
        .filter(Boolean)
        .join(", ");

      const nextForm: OnboardingFormState = {
        ...formData,
        location: composedLocation,
        propertyDetails: {
          ...formData.propertyDetails,
          streetAddress: selectedAddress.streetAddress,
          city: selectedAddress.city,
          country: selectedAddress.country,
        },
      };

      // Persist personal details + location on the HostRegistrationRequest draft
      // without bypassing host approval, identity, or compliance requirements.
      const applicationSaved = await persistDraftNow(nextForm);
      if (!applicationSaved) {
        throw new Error("We couldn't save your host details. Please try again.");
      }
      setFormData(nextForm);

      const storageKey = `homyz_host_onboarding_listing_${application.id}`;
      let existingListing: Partial<ActiveDraftListingSummary> | null =
        appState.activeDraftListing ?? null;
      let draftId = existingListing?.id ?? null;

      if (!draftId && typeof window !== "undefined") {
        const storedId = window.localStorage.getItem(storageKey);
        if (storedId) {
          const existingRes = await fetch(`/api/v1/listings/${encodeURIComponent(storedId)}`, {
            cache: "no-store",
          });
          if (existingRes.ok) {
            const existingPayload = await existingRes.json().catch(() => null);
            const listingRecord = existingPayload?.data ?? existingPayload;
            if (listingRecord?.id && listingRecord?.published === false) {
              draftId = listingRecord.id;
              existingListing = listingRecord;
            }
          }
        }
      }

      // Compute the appropriate destination step in the existing /host/listings/new wizard.
      // Because the address & coordinates are complete, never send users to step 4 (location)
      // or step 5 (address) unnecessarily.
      let targetStepSlug = "category";
      let targetCurrentStep = 3; // 1-based index of "category" (WIZARD_STEPS[2])

      if (existingListing?.propertyType && !existingListing?.listingType) {
        targetStepSlug = "place-type";
        targetCurrentStep = 4; // WIZARD_STEPS[3]
      } else if (existingListing?.propertyType && existingListing?.listingType) {
        const savedZeroIdx = Math.max(0, (existingListing.currentStep || 5) - 1);
        const resumeIdx = Math.max(4, Math.min(WIZARD_STEPS.length - 1, savedZeroIdx));
        targetStepSlug = WIZARD_STEPS[resumeIdx]?.slug || "location";
        targetCurrentStep = resumeIdx + 1;
      }

      const addressPayload = {
        locationSearch: selectedAddress.locationSearch,
        shortAddress: selectedAddress.shortAddress || null,
        address: selectedAddress.streetAddress,
        apartment: selectedAddress.aptFloorBldg || null,
        district: selectedAddress.district || null,
        city: selectedAddress.city,
        postalCode: selectedAddress.postalCode || null,
        country: selectedAddress.country,
        latitude: selectedAddress.latitude,
        longitude: selectedAddress.longitude,
        showExactLocation: selectedAddress.showExactLocation,
        currentStep: targetCurrentStep,
      };

      if (draftId) {
        const updateRes = await fetch(`/api/v1/listings/${encodeURIComponent(draftId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(addressPayload),
        });
        if (!updateRes.ok) {
          await handleAuthOrApiError(updateRes, "We couldn't update your property draft.");
        }
      } else {
        const createRes = await fetch("/api/v1/listings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: "Draft Listing",
            hostingType: "HOME",
            ...addressPayload,
          }),
        });
        if (!createRes.ok) {
          await handleAuthOrApiError(createRes, "We couldn't create your property draft.");
        }
        const payload = await createRes.json();
        draftId = payload?.data?.id ?? payload?.id ?? null;
        if (!draftId) {
          throw new Error("Your property draft was saved without a draft ID.");
        }
      }

      if (typeof window !== "undefined") {
        window.localStorage.setItem(storageKey, draftId);
      }
      setAppState((prev) => ({
        ...prev,
        activeDraftListing: {
          id: draftId!,
          hostingType: existingListing?.hostingType || "HOME",
          propertyType: existingListing?.propertyType ?? null,
          listingType: existingListing?.listingType ?? null,
          currentStep: targetCurrentStep,
          locationSearch: addressPayload.locationSearch,
          shortAddress: addressPayload.shortAddress,
          address: addressPayload.address,
          apartment: addressPayload.apartment,
          city: addressPayload.city,
          district: addressPayload.district,
          postalCode: addressPayload.postalCode,
          country: addressPayload.country,
          latitude: addressPayload.latitude,
          longitude: addressPayload.longitude,
          showExactLocation: addressPayload.showExactLocation,
          updatedAt: new Date().toISOString(),
        },
      }));

      setIsAddressModalOpen(false);
      router.replace(
        `/host/listings/new?type=HOME&draftId=${encodeURIComponent(draftId)}&step=${encodeURIComponent(targetStepSlug)}`,
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "We couldn't start your property listing.";
      setApiErrorBanner(message);
      toast.error(message);
    } finally {
      setIsStartingListing(false);
      listingStartLockRef.current = false;
    }
  };

  const completionMap = useMemo(
    () =>
      computeStepCompletion(
        formData,
        application.documents || [],
        step2Confirmed,
        notesReviewed,
        !isDraft,
      ),
    [application.documents, formData, isDraft, notesReviewed, step2Confirmed],
  );

  const completedCount = Object.values(completionMap).filter(Boolean).length;

  const showDraftWizard = (isDraft && !showWelcome) || (accountState === "ACTION_REQUIRED" && isEditingCorrections);

  if (isDraft) {
    const draftLocationSource = appState.activeDraftListing;
    const modalInitialAddress: Partial<OnboardingAddressSelection> = {
      country:
        draftLocationSource?.country ||
        formData.propertyDetails.country ||
        accountContext?.residentialAddress?.country ||
        "",
      shortAddress: draftLocationSource?.shortAddress || "",
      aptFloorBldg:
        draftLocationSource?.apartment ||
        accountContext?.residentialAddress?.apt ||
        "",
      streetAddress:
        draftLocationSource?.address ||
        formData.propertyDetails.streetAddress ||
        accountContext?.residentialAddress?.street ||
        "",
      district:
        draftLocationSource?.district ||
        accountContext?.residentialAddress?.state ||
        "",
      postalCode:
        draftLocationSource?.postalCode ||
        accountContext?.residentialAddress?.postalCode ||
        "",
      city:
        draftLocationSource?.city ||
        formData.propertyDetails.city ||
        accountContext?.residentialAddress?.city ||
        "",
      latitude: draftLocationSource?.latitude ?? undefined,
      longitude: draftLocationSource?.longitude ?? undefined,
      locationSearch:
        draftLocationSource?.locationSearch ||
        formData.location ||
        accountContext?.residentialAddress?.formatted ||
        "",
      showExactLocation: draftLocationSource?.showExactLocation ?? true,
    };

    return (
      <div className="min-h-dvh bg-white text-[#1F1F1F]">
        <OnboardingApplicationHeader
          homeHref="/"
          showSaveAndExit
          saveStatus={saveStatus}
          isExiting={isExiting}
          onSaveAndExit={handleSaveAndExit}
          applicationId={application.applicationId}
        />
        {apiErrorBanner && (
          <div className="mx-auto mt-4 max-w-[680px] px-4 sm:px-6">
            <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-normal text-rose-800">
              {apiErrorBanner}
            </div>
          </div>
        )}
        <main className="px-4 py-8 pb-36 sm:px-6 sm:py-12 sm:pb-36">
          {draftLocationSource && (
            <div className="mx-auto mb-6 flex max-w-[680px] flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EBEBEB] bg-[#FAFAFA] px-4 py-3 text-xs">
              <div className="min-w-0">
                <p className="font-medium text-[#1F1F1F]">
                  Existing property draft found
                </p>
                <p className="mt-0.5 truncate font-normal text-[#717171]">
                  {[draftLocationSource.address, draftLocationSource.city, draftLocationSource.country?.replace(/\s-\s[A-Za-z]{2}$/, "")]
                    .filter(Boolean)
                    .join(", ") || "Draft ready to continue in the listing wizard."}
                </p>
              </div>
              <span className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-800">
                Resuming draft
              </span>
            </div>
          )}

          <StepPersonalInfo
            formData={formData}
            accountContext={accountContext}
            fieldErrors={fieldErrors}
            stepLabel="Step 1 of 2 · Personal information"
            onChange={handleFormPatch}
            onSyncAccountDefaults={handleSyncAccountDefaults}
          />
        </main>
        <footer className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 backdrop-blur-sm">
          {/* Two-step onboarding progress bar */}
          <div className="grid h-1 w-full grid-cols-2 bg-zinc-100">
            <div className="h-full bg-[#1F1F1F] transition-all" />
            <div className={`h-full transition-all ${isAddressModalOpen ? "bg-[#1F1F1F]" : "bg-transparent"}`} />
          </div>
          <div className="mx-auto flex max-w-[680px] items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
            <div className="text-xs font-normal text-[#717171]">
              Next: <span className="font-medium text-[#1F1F1F]">Select your property location</span>
            </div>
            <button
              type="button"
              onClick={handleQuickContinue}
              disabled={isStartingListing}
              className="inline-flex h-11 items-center justify-center rounded-full bg-[#1F1F1F] px-7 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Continue
            </button>
          </div>
        </footer>
        <AddressSelectionModal
          isOpen={isAddressModalOpen}
          isSubmitting={isStartingListing}
          errorMessage={apiErrorBanner}
          initialAddress={modalInitialAddress}
          onClose={() => setIsAddressModalOpen(false)}
          onSaveAndContinue={handleAddressSaveAndContinue}
        />
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-white text-[#1F1F1F]">
      <OnboardingApplicationHeader
        homeHref={homeHref}
        showSaveAndExit={isDraft || isEditingCorrections}
        saveStatus={saveStatus}
        isExiting={isExiting}
        onSaveAndExit={handleSaveAndExit}
        applicationId={application.applicationId}
      />

      {apiErrorBanner && (
        <div className="mx-auto mt-4 max-w-3xl px-4 sm:px-6">
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
          >
            <span>{apiErrorBanner}</span>
            <button
              type="button"
              onClick={() => void refreshApplication()}
              className="rounded-full border border-rose-300 bg-white px-3 py-1 text-xs font-medium text-rose-800 hover:border-rose-500 cursor-pointer"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Welcome Intro Screen for Draft Users */}
      {isDraft && showWelcome && (
        <main>
          <WelcomeScreen
            applicationId={application.applicationId}
            isReturningDraft={hasSavedDraftActivity || completedCount >= 1}
            resumeStep={activeStep}
            completedSections={completedCount}
            hasReferral={Boolean(accountContext?.hasReferral)}
            onStart={() => {
              setShowWelcome(false);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
        </main>
      )}

      {/* Guided 6-Step Application Flow */}
      {showDraftWizard && (
        <>
          <main className="px-4 py-8 pb-32 sm:px-6 sm:py-12 sm:pb-36">
            {accountState === "ACTION_REQUIRED" && isEditingCorrections && (
              <div className="mx-auto mb-6 flex max-w-[780px] flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-[#FEF9EE] px-4 py-3 text-xs">
                <p className="font-normal text-[#1F1F1F]">
                  <span className="font-medium">Updating application for review:</span> Make your updates below, then save or resubmit your application.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditingCorrections(false)}
                    className="rounded-full border border-zinc-300 bg-white px-3 py-1 font-medium text-[#1F1F1F] cursor-pointer"
                  >
                    Back to status
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResubmit()}
                    disabled={isResubmitting}
                    className="rounded-full bg-[#1F1F1F] px-3.5 py-1 font-medium text-white disabled:opacity-50 cursor-pointer"
                  >
                    {isResubmitting ? "Resubmitting…" : "Resubmit application"}
                  </button>
                </div>
              </div>
            )}

            {activeStep === 1 && (
              <StepPersonalInfo
                formData={formData}
                accountContext={accountContext}
                fieldErrors={fieldErrors}
                stepLabel={
                  accountState === "ACTION_REQUIRED"
                    ? "Step 1 of 6 · Personal information"
                    : "Step 1 of 2 · Personal information"
                }
                onChange={handleFormPatch}
                onSyncAccountDefaults={handleSyncAccountDefaults}
              />
            )}

            {activeStep === 2 && (
              <StepRegistrationType
                formData={formData}
                fieldErrors={fieldErrors}
                onChange={handleFormPatch}
                onConfirmTypeSelected={() => setStep2Confirmed(true)}
              />
            )}

            {activeStep === 3 && (
              <StepPropertyDetails
                formData={formData}
                fieldErrors={fieldErrors}
                onChange={handleFormPatch}
                onPropertyDetailsChange={handlePropertyDetailsPatch}
              />
            )}

            {activeStep === 4 && (
              <StepVerificationDocuments
                documents={application.documents || []}
                registrationType={formData.registrationType}
                fieldErrors={fieldErrors}
                onUploadFile={handleUploadFile}
                onRemoveDocument={handleRemoveDocument}
              />
            )}

            {activeStep === 5 && (
              <StepAdditionalNotes
                formData={formData}
                onChange={handleFormPatch}
              />
            )}

            {activeStep === 6 && (
              <StepReviewSubmit
                formData={formData}
                documents={application.documents || []}
                fieldErrors={fieldErrors}
                onEditStep={(step) => {
                  setActiveStep(step);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                onToggleDeclaration={(checked) => {
                  setFormData((prev) => ({ ...prev, declarationAccepted: checked }));
                  setFieldErrors((prev) => {
                    const next = { ...prev };
                    delete next.declaration;
                    return next;
                  });
                }}
              />
            )}
          </main>

          <OnboardingApplicationFooter
            currentStep={activeStep}
            completionMap={completionMap}
            onSelectStep={handleSelectStepFromBar}
            onBack={handleFooterBack}
            onNext={() => void handleFooterNext()}
            nextLabel={
              activeStep === 6
                ? accountState === "ACTION_REQUIRED"
                  ? isResubmitting
                    ? "Resubmitting…"
                    : "Resubmit application"
                  : isSubmitting
                    ? "Submitting…"
                    : "Submit application"
                : activeStep === 5
                  ? "Review application"
                  : "Next"
            }
            isSubmitting={isSubmitting || isResubmitting}
            isBusy={saveStatus === "saving" && activeStep === 6}
            disableBack={activeStep === 1 && !isDraft}
            backLabel={activeStep === 1 && isDraft ? "Intro" : "Back"}
          />
        </>
      )}

      {/* Post-Submission Status, Corrections, Approval & Rejection Experience */}
      {!isDraft && !isEditingCorrections && (
        <main className="pb-16">
          <ApplicationStatusView
            application={application}
            accountState={accountState}
            accountContext={accountContext}
            showSubmittedConfirmation={showSubmittedConfirmation}
            onStartTrackingTimeline={() => setShowSubmittedConfirmation(false)}
            onOpenDocumentsFix={() => {
              const hasRejectedDocs = (application.documents || []).some(
                (d) => d.status === "REJECTED" || d.resubmissionRequested,
              );
              setActiveStep(hasRejectedDocs ? 4 : 5);
              setIsEditingCorrections(true);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onUpdateAndResubmit={() => void handleResubmit()}
            onRefreshStatus={refreshApplication}
            onActivateApprovedHost={handleActivateApprovedHost}
            isRefreshing={isRefreshing}
            isResubmitting={isResubmitting}
            isActivating={isActivating}
          />
        </main>
      )}
    </div>
  );
}
