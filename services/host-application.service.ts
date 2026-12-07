import path from "node:path";
import { prisma } from "@/lib/db/prisma";
import { AppError } from "@/lib/api/errors";
import { auditService } from "./audit.service";
import { notificationService } from "./notification.service";
import type { AuthUser } from "@/lib/auth/types";
import { HostingType, ListingStatus, NotificationType, Role } from "@/generated/prisma/enums";
import { sendHostApplicationSubmittedEmail } from "@/lib/services/email";
import {
  deleteManagedMediaUrl,
  readPrivateMedia,
  savePrivateMedia,
} from "@/lib/storage/media";
import { validateDocumentUpload } from "@/lib/media/document-validation";

import {
  normalizeIdentityVerificationStatus,
  type IdentityVerificationStatus,
} from "@/lib/identity/verification-lifecycle";

export const REQUIRED_HOST_DOCUMENT_TYPES = [
  "GOVERNMENT_ID",
  "PROOF_OF_ADDRESS",
  "BUSINESS_LICENSE",
  "PROPERTY_DEED",
] as const;

export type HostDocumentType =
  | (typeof REQUIRED_HOST_DOCUMENT_TYPES)[number]
  | "TAX_CERTIFICATE"
  | "OTHER";

export interface SaveHostDraftInput {
  applicantName?: string;
  applicantEmail?: string;
  applicantPhone?: string;
  registrationType?: string; // "INDIVIDUAL" | "BUSINESS" | "PROPERTY_MANAGER"
  businessName?: string;
  propertyCount?: number;
  location?: string;
  notes?: string;
}

export interface SubmitHostApplicationInput {
  applicantName: string;
  applicantEmail: string;
  applicantPhone: string;
  registrationType: string;
  businessName?: string;
  propertyCount: number;
  location: string;
  notes?: string;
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

function parsePersonalInfoSnapshot(raw: unknown): {
  legalName: string;
  identityStatus: IdentityVerificationStatus;
  residentialAddress: HostApplicationAccountContext["residentialAddress"];
} {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {
      legalName: "",
      identityStatus: normalizeIdentityVerificationStatus(undefined),
      residentialAddress: null,
    };
  }
  const info = raw as Record<string, unknown>;
  const first = typeof info.legalFirstName === "string" ? info.legalFirstName.trim() : "";
  const last = typeof info.legalLastName === "string" ? info.legalLastName.trim() : "";
  const legalName = `${first} ${last}`.trim();
  const rawAddr = info.residentialAddress;
  const residentialAddress =
    rawAddr && typeof rawAddr === "object" && !Array.isArray(rawAddr)
      ? (rawAddr as HostApplicationAccountContext["residentialAddress"])
      : null;

  return {
    legalName,
    identityStatus: normalizeIdentityVerificationStatus(
      typeof info.identityStatus === "string" ? info.identityStatus : undefined,
    ),
    residentialAddress,
  };
}

interface SafeDocumentShape {
  id: string;
  documentType: string;
  fileName: string;
  fileUrl: string;
  mimeType: string | null;
  fileSize: number | null;
  status: string;
  uploadedAt: Date | string;
  expiryDate?: Date | string | null;
  rejectionReason: string | null;
  resubmissionRequested: boolean;
  resubmissionInstructions: string | null;
  version: number;
}

interface SafeInfoRequestShape {
  id: string;
  informationRequired: string;
  reason: string;
  deadline: Date | string | null;
  status: string;
}

interface ApplicationShape {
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
  rejectionReason?: string | null;
  approvedAt?: Date | string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  documents?: SafeDocumentShape[];
  infoRequests?: SafeInfoRequestShape[];
}

function toHostSafeApplication(req: ApplicationShape): ApplicationShape {
  const safeDocuments: SafeDocumentShape[] = Array.isArray(req.documents)
    ? req.documents.map((doc) => ({
        id: doc.id,
        documentType: doc.documentType,
        fileName: doc.fileName,
        fileUrl: doc.fileUrl,
        mimeType: doc.mimeType,
        fileSize: doc.fileSize,
        status: doc.status,
        uploadedAt: doc.uploadedAt,
        expiryDate: doc.expiryDate ?? null,
        rejectionReason: doc.rejectionReason ?? null,
        resubmissionRequested: Boolean(doc.resubmissionRequested),
        resubmissionInstructions: doc.resubmissionInstructions ?? null,
        version: doc.version ?? 1,
      }))
    : [];

  const safeInfoRequests: SafeInfoRequestShape[] = Array.isArray(req.infoRequests)
    ? req.infoRequests.map((info) => ({
        id: info.id,
        informationRequired: info.informationRequired,
        reason: info.reason,
        deadline: info.deadline ?? null,
        status: info.status,
      }))
    : [];

  return {
    id: req.id,
    applicationId: req.applicationId,
    applicantName: req.applicantName,
    applicantEmail: req.applicantEmail,
    applicantPhone: req.applicantPhone,
    registrationType: req.registrationType,
    businessName: req.businessName,
    propertyCount: req.propertyCount,
    location: req.location,
    notes: req.notes,
    status: req.status,
    onboardingStage: req.onboardingStage,
    complianceStatus: req.complianceStatus,
    rejectionReason: req.rejectionReason ?? null,
    approvedAt: req.approvedAt ?? null,
    createdAt: req.createdAt,
    updatedAt: req.updatedAt,
    documents: safeDocuments,
    infoRequests: safeInfoRequests,
  };
}

export class HostApplicationService {
  /**
   * Fetch authenticated account profile/verification status and referral presence
   * without leaking internal admin fields or marking unverified contacts as verified.
   */
  private async getAccountContext(user: AuthUser): Promise<HostApplicationAccountContext> {
    const [dbUser, referral] = await Promise.all([
      prisma.user.findUnique({
        where: { id: user.id },
        select: {
          name: true,
          email: true,
          emailVerified: true,
          phone: true,
          phoneVerified: true,
          role: true,
          personalInfo: true,
        },
      }),
      prisma.hostReferral.findUnique({
        where: { referredUserId: user.id },
        select: { id: true },
      }),
    ]);

    const parsed = parsePersonalInfoSnapshot(dbUser?.personalInfo);
    const email = dbUser?.email || user.email || "";
    const phone = dbUser?.phone || (user as { phone?: string | null }).phone || "";
    const name = dbUser?.name || user.name || "";

    return {
      name,
      legalName: parsed.legalName || name,
      email,
      emailVerified: Boolean(dbUser?.emailVerified) && Boolean(email),
      phone,
      phoneVerified: Boolean(dbUser?.phoneVerified) && Boolean(phone),
      identityStatus: parsed.identityStatus,
      residentialAddress: parsed.residentialAddress,
      hasReferral: Boolean(referral),
      isHostRole:
        (dbUser?.role ?? user.role) === Role.HOST ||
        (dbUser?.role ?? user.role) === Role.ADMIN,
    };
  }

  /**
   * Helper: Calculates actual completed required sections out of 6 total sections.
   */
  private calculateProgress(req: ApplicationShape) {
    let completedSections = 0;
    const totalSections = 6;

    const hasValidName = Boolean(req.applicantName && req.applicantName.trim().length > 0);
    const hasValidEmail = Boolean(req.applicantEmail && req.applicantEmail.trim().includes("@"));
    const hasValidPhone = Boolean(req.applicantPhone && req.applicantPhone.trim().length >= 6);
    if (hasValidName && hasValidEmail && hasValidPhone) {
      completedSections++;
    }

    const regType = req.registrationType || "";
    const needsBusinessName = regType === "BUSINESS" || regType === "PROPERTY_MANAGER";
    const hasBusinessName = Boolean(req.businessName && req.businessName.trim().length > 0);
    if (
      ["INDIVIDUAL", "BUSINESS", "PROPERTY_MANAGER"].includes(regType) &&
      (!needsBusinessName || hasBusinessName) &&
      Boolean(req.location?.trim() || (req.documents || []).length > 0 || req.onboardingStage !== "DRAFT")
    ) {
      completedSections++;
    }

    if (req.location && req.location.trim().length > 0 && req.propertyCount > 0) {
      completedSections++;
    }

    const docs = req.documents || [];
    const hasGovId = docs.some((d) => d.documentType === "GOVERNMENT_ID" && d.status !== "REJECTED");
    const hasAddress = docs.some(
      (d) => d.documentType === "PROOF_OF_ADDRESS" && d.status !== "REJECTED",
    );
    if (hasGovId && hasAddress) completedSections++;

    if (req.notes && req.notes.trim().length > 0) {
      completedSections++;
    }

    if (req.status !== "PENDING" || req.onboardingStage !== "DRAFT") {
      completedSections = 6;
    }

    return {
      completedSections,
      totalSections,
      percent: Math.round((completedSections / totalSections) * 100),
    };
  }

  /**
   * Check existing account & get/create Host Application for authenticated user.
   */
  async getApplicationForUser(user: AuthUser) {
    const userEmail = (user.email || "").trim();
    const accountContext = await this.getAccountContext(user);

    const activeDraftListingRecord = await prisma.listing.findFirst({
      where: {
        hostId: user.id,
        hostingType: HostingType.HOME,
        status: ListingStatus.DRAFT,
        published: false,
        deletedAt: null,
      },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        hostingType: true,
        propertyType: true,
        listingType: true,
        currentStep: true,
        locationSearch: true,
        shortAddress: true,
        address: true,
        apartment: true,
        city: true,
        district: true,
        postalCode: true,
        country: true,
        latitude: true,
        longitude: true,
        showExactLocation: true,
        updatedAt: true,
      },
    });

    const activeDraftListing = activeDraftListingRecord
      ? {
          id: activeDraftListingRecord.id,
          hostingType: activeDraftListingRecord.hostingType,
          propertyType: activeDraftListingRecord.propertyType,
          listingType: activeDraftListingRecord.listingType,
          currentStep: activeDraftListingRecord.currentStep,
          locationSearch: activeDraftListingRecord.locationSearch,
          shortAddress: activeDraftListingRecord.shortAddress,
          address: activeDraftListingRecord.address,
          apartment: activeDraftListingRecord.apartment,
          city: activeDraftListingRecord.city,
          district: activeDraftListingRecord.district,
          postalCode: activeDraftListingRecord.postalCode,
          country: activeDraftListingRecord.country,
          latitude: activeDraftListingRecord.latitude,
          longitude: activeDraftListingRecord.longitude,
          showExactLocation: activeDraftListingRecord.showExactLocation,
          updatedAt: activeDraftListingRecord.updatedAt.toISOString(),
        }
      : null;

    // 1. Check if user is already an active APPROVED host (unless currently completing an unapproved onboarding draft)
    if (user.role === Role.HOST) {
      const [activeHostReq, publishedListingCount] = await Promise.all([
        prisma.hostRegistrationRequest.findFirst({
          where: {
            OR: [
              { hostId: user.id },
              ...(userEmail ? [{ applicantEmail: { equals: userEmail, mode: "insensitive" as const } }] : []),
            ],
          },
          include: {
            documents: { orderBy: { uploadedAt: "desc" } },
            infoRequests: { orderBy: { createdAt: "desc" } },
          },
          orderBy: { createdAt: "desc" },
        }),
        prisma.listing.count({
          where: {
            hostId: user.id,
            published: true,
            deletedAt: null,
          },
        }),
      ]);

      const isDraftOnlyOnboarding =
        activeHostReq &&
        activeHostReq.status === "PENDING" &&
        activeHostReq.onboardingStage === "DRAFT" &&
        publishedListingCount === 0;

      if (activeHostReq && !isDraftOnlyOnboarding) {
        const safeReq = toHostSafeApplication(activeHostReq);
        const progress = this.calculateProgress(safeReq);
        return {
          application: safeReq,
          progress,
          accountContext,
          activeDraftListing,
          accountState: "APPROVED_HOST" as const,
          message: "Your host account is approved and active.",
        };
      }
    }

    // 2. Look for existing host registration request for this user by hostId or case-insensitive email
    let req = await prisma.hostRegistrationRequest.findFirst({
      where: {
        OR: [
          { hostId: user.id },
          ...(userEmail ? [{ applicantEmail: { equals: userEmail, mode: "insensitive" as const } }] : []),
        ],
      },
      include: {
        documents: { orderBy: { uploadedAt: "desc" } },
        infoRequests: { orderBy: { createdAt: "desc" } },
      },
      orderBy: { createdAt: "desc" },
    });

    // 3. If no application exists, create an initial DRAFT application
    if (!req) {
      const yearStr = new Date().getFullYear();
      const randomSuffix = Math.floor(1000 + Math.random() * 9000);
      const applicationId = `HOST-${yearStr}-${randomSuffix}`;

      req = await prisma.hostRegistrationRequest.create({
        data: {
          applicationId,
          applicantName: accountContext.legalName || user.name || "",
          applicantEmail: accountContext.email || userEmail,
          applicantPhone: accountContext.phone || "",
          registrationType: "INDIVIDUAL",
          propertyCount: 1,
          location: "",
          status: "PENDING",
          onboardingStage: "DRAFT",
          hostId: user.id,
        },
        include: {
          documents: true,
          infoRequests: true,
        },
      });

      await auditService.record({
        actorId: user.id,
        actorEmail: userEmail,
        action: "HOST_REGISTRATION_CREATED",
        resourceType: "HostRegistrationRequest",
        resourceId: req.id,
        description: `Created initial host application draft (${req.applicationId})`,
      });
    } else {
      // Sync hostId, name, or phone if missing in existing draft request
      const updateData: {
        hostId?: string;
        applicantName?: string;
        applicantPhone?: string;
      } = {};
      if (!req.hostId) updateData.hostId = user.id;
      if (!req.applicantName && (accountContext.legalName || user.name)) {
        updateData.applicantName = accountContext.legalName || user.name || undefined;
      }
      if (!req.applicantPhone && accountContext.phone) {
        updateData.applicantPhone = accountContext.phone;
      }

      if (Object.keys(updateData).length > 0) {
        req = await prisma.hostRegistrationRequest.update({
          where: { id: req.id },
          data: updateData,
          include: {
            documents: { orderBy: { uploadedAt: "desc" } },
            infoRequests: { orderBy: { createdAt: "desc" } },
          },
        });
      }
    }

    const safeReq = toHostSafeApplication(req);
    const progress = this.calculateProgress(safeReq);

    // Determine account/application state for host UI
    let accountState:
      | "DRAFT"
      | "SUBMITTED"
      | "IN_REVIEW"
      | "ACTION_REQUIRED"
      | "APPROVED"
      | "REJECTED" = "DRAFT";

    const docs = safeReq.documents || [];
    const reqInfo = safeReq.infoRequests || [];

    if (safeReq.status === "APPROVED") {
      accountState = "APPROVED";
    } else if (safeReq.status === "REJECTED") {
      accountState = "REJECTED";
    } else if (
      safeReq.status === "WAITING_FOR_DOCUMENTS" ||
      safeReq.onboardingStage === "ACTION_REQUIRED" ||
      docs.some(
        (d) => d.status === "REJECTED" || d.resubmissionRequested,
      ) ||
      reqInfo.some((i) => i.status === "PENDING")
    ) {
      accountState = "ACTION_REQUIRED";
    } else if (
      safeReq.status === "IN_REVIEW" ||
      safeReq.status === "DOCUMENTS_UNDER_REVIEW"
    ) {
      accountState = "IN_REVIEW";
    } else if (safeReq.status === "PENDING" && safeReq.onboardingStage !== "DRAFT") {
      accountState = "SUBMITTED";
    }

    return {
      application: safeReq,
      progress,
      accountContext,
      activeDraftListing,
      accountState,
      message:
        accountState === "DRAFT"
          ? "Complete your host application to submit for review."
          : accountState === "SUBMITTED"
            ? "Your application has been submitted and is in queue."
            : accountState === "IN_REVIEW"
              ? "Our administrative team is reviewing your application."
              : accountState === "ACTION_REQUIRED"
                ? "Action required: Please update requested documents or details."
                : accountState === "APPROVED"
                  ? "Your application is approved! You are an active Host."
                  : `Application rejected: ${safeReq.rejectionReason || "Criteria not met."}`,
    };
  }

  /**
   * Save draft application (Partial validation allowed; allows updates during DRAFT or ACTION_REQUIRED)
   */
  async saveDraft(user: AuthUser, input: SaveHostDraftInput) {
    const { application: req, accountState, accountContext } = await this.getApplicationForUser(user);

    if (req.status === "APPROVED" || accountState === "APPROVED" || accountState === "APPROVED_HOST") {
      throw AppError.badRequest("Application is already approved and active.");
    }
    if (accountState === "SUBMITTED" || accountState === "IN_REVIEW") {
      throw AppError.badRequest("Application is currently under review and cannot be edited.");
    }

    const updated = await prisma.hostRegistrationRequest.update({
      where: { id: req.id },
      data: {
        ...(input.applicantName !== undefined && {
          applicantName: input.applicantName.trim(),
        }),
        ...(input.applicantEmail !== undefined && {
          applicantEmail: input.applicantEmail.trim().toLowerCase(),
        }),
        ...(input.applicantPhone !== undefined && {
          applicantPhone: input.applicantPhone.trim(),
        }),
        ...(input.registrationType !== undefined && {
          registrationType: input.registrationType,
        }),
        ...(input.businessName !== undefined && {
          businessName: input.businessName.trim(),
        }),
        ...(input.propertyCount !== undefined && {
          propertyCount: Number(input.propertyCount) || 1,
        }),
        ...(input.location !== undefined && {
          location: input.location.trim(),
        }),
        ...(input.notes !== undefined && { notes: input.notes.trim() }),
        onboardingStage:
          req.status === "PENDING" && req.onboardingStage === "DRAFT"
            ? "DRAFT"
            : req.onboardingStage,
        hostId: user.id,
      },
      include: {
        documents: { orderBy: { uploadedAt: "desc" } },
        infoRequests: { orderBy: { createdAt: "desc" } },
      },
    });

    await auditService.record({
      actorId: user.id,
      actorEmail: user.email || "",
      action: "HOST_APPLICATION_DRAFT_SAVED",
      resourceType: "HostRegistrationRequest",
      resourceId: req.id,
      description: `Saved host application draft (${req.applicationId})`,
    });

    const safeUpdated = toHostSafeApplication(updated);

    return {
      application: safeUpdated,
      progress: this.calculateProgress(safeUpdated),
      accountContext,
    };
  }

  /**
   * Validate and Submit Application for Admin Review
   */
  async submitApplication(user: AuthUser, input: SubmitHostApplicationInput) {
    const { application: req } = await this.getApplicationForUser(user);

    if (req.status === "APPROVED") {
      throw AppError.badRequest("Application is already approved.");
    }
    if (
      req.status === "IN_REVIEW" ||
      (req.status === "PENDING" && req.onboardingStage !== "DRAFT")
    ) {
      throw AppError.badRequest(
        "Application has already been submitted and is currently in review.",
      );
    }

    // 1. Strict Validation of required fields
    const errors: Record<string, string> = {};

    if (!input.applicantName || !input.applicantName.trim()) {
      errors.applicantName = "Full name is required.";
    }
    if (
      !input.applicantEmail ||
      !input.applicantEmail.trim() ||
      !input.applicantEmail.includes("@")
    ) {
      errors.applicantEmail = "Valid email address is required.";
    }
    if (!input.applicantPhone || !input.applicantPhone.trim()) {
      errors.applicantPhone = "Phone number is required.";
    }
    if (
      (input.registrationType === "BUSINESS" ||
        input.registrationType === "PROPERTY_MANAGER") &&
      (!input.businessName || !input.businessName.trim())
    ) {
      errors.businessName = "Business or agency name is required for this hosting type.";
    }
    if (!input.location || !input.location.trim()) {
      errors.location = "Property/business address or location is required.";
    }
    if (!input.propertyCount || input.propertyCount < 1) {
      errors.propertyCount = "Property count must be at least 1.";
    }

    // 2. Validate required documents present and not rejected
    const docs = req.documents || [];
    const hasGovId = docs.some(
      (d) => d.documentType === "GOVERNMENT_ID" && d.status !== "REJECTED",
    );
    const hasAddress = docs.some(
      (d) => d.documentType === "PROOF_OF_ADDRESS" && d.status !== "REJECTED",
    );

    if (!hasGovId) {
      errors.governmentId =
        "Government ID document is required for submission.";
    }
    if (!hasAddress) {
      errors.proofOfAddress =
        "Proof of Address document is required for submission.";
    }

    if (Object.keys(errors).length > 0) {
      throw AppError.badRequest(
        `Application validation failed: ${Object.values(errors).join(" ")}`,
      );
    }

    // 3. Update state to Submitted (PENDING status, REGISTRATION_SUBMITTED stage)
    const updated = await prisma.hostRegistrationRequest.update({
      where: { id: req.id },
      data: {
        applicantName: input.applicantName.trim(),
        applicantEmail: input.applicantEmail.trim().toLowerCase(),
        applicantPhone: input.applicantPhone.trim(),
        registrationType: input.registrationType || "INDIVIDUAL",
        businessName: input.businessName ? input.businessName.trim() : null,
        propertyCount: Number(input.propertyCount),
        location: input.location.trim(),
        notes: input.notes ? input.notes.trim() : null,
        status: "PENDING",
        onboardingStage: "REGISTRATION_SUBMITTED",
        complianceStatus: "PENDING",
        hostId: user.id,
      },
      include: {
        documents: { orderBy: { uploadedAt: "desc" } },
        infoRequests: true,
      },
    });

    await auditService.record({
      actorId: user.id,
      actorEmail: user.email || "",
      action: "HOST_APPLICATION_SUBMITTED",
      resourceType: "HostRegistrationRequest",
      resourceId: req.id,
      description: `Host application submitted (${req.applicationId})`,
    });

    // 4. Dispatch Email Notification
    await sendHostApplicationSubmittedEmail({
      to: updated.applicantEmail,
      applicantName: updated.applicantName,
      applicationId: updated.applicationId,
    });

    await notificationService
      .notifyAdmins({
        eventKey: `host-application:${req.id}`,
        type: NotificationType.SYSTEM,
        title: `New Host Application (${updated.applicationId})`,
        message: `${updated.applicantName || updated.applicantEmail} submitted a host registration request for verification.`,
        entityId: user.id,
        entityType: "admin_host_registered",
        link: `/admin/hosts/${encodeURIComponent(user.id)}`,
        metadata: { hostId: user.id, registrationId: req.id, applicationId: updated.applicationId },
      })
      .catch(() => undefined);

    const [safeUpdated, accountContext] = await Promise.all([
      Promise.resolve(toHostSafeApplication(updated)),
      this.getAccountContext(user),
    ]);

    return {
      application: safeUpdated,
      progress: this.calculateProgress(safeUpdated),
      accountContext,
    };
  }

  /**
   * Secure document upload for host
   */
  async uploadDocument(
    user: AuthUser,
    documentType: string,
    file: {
      buffer: Buffer;
      fileName: string;
      mimeType: string;
      fileSize: number;
    },
  ) {
    const { application: req } = await this.getApplicationForUser(user);

    if (req.status === "APPROVED") {
      throw AppError.badRequest(
        "Cannot upload documents to an already approved application.",
      );
    }

    const validation = validateDocumentUpload({
      fileName: file.fileName,
      mimeType: file.mimeType,
      size: file.fileSize,
      buffer: file.buffer,
    });
    if (validation) {
      throw AppError.badRequest(validation.message);
    }

    const fileExt =
      path.extname(file.fileName) ||
      (file.mimeType === "application/pdf" ? ".pdf" : ".jpg");
    const safeBaseName = `${req.applicationId}_${documentType.toLowerCase()}_${Date.now()}${fileExt}`;
    const saved = await savePrivateMedia({
      kind: "host-documents",
      fileName: safeBaseName,
      body: file.buffer,
      contentType: file.mimeType,
    });

    const relativeUrl = `/api/v1/host/application/documents/file/${saved.storagePath}`;

    // Check if existing document of this type exists for this request
    const existingDoc = await prisma.hostRegistrationDocument.findFirst({
      where: {
        requestId: req.id,
        documentType,
      },
    });

    let doc;
    try {
      if (existingDoc) {
        doc = await prisma.hostRegistrationDocument.update({
          where: { id: existingDoc.id },
          data: {
            fileName: file.fileName,
            fileUrl: relativeUrl,
            mimeType: file.mimeType,
            fileSize: file.fileSize,
            status: "PENDING",
            uploadedAt: new Date(),
            rejectedById: null,
            rejectedAt: null,
            rejectionReason: null,
            resubmissionRequested: false,
            version: existingDoc.version + 1,
          },
        });
      } else {
        doc = await prisma.hostRegistrationDocument.create({
          data: {
            requestId: req.id,
            documentType,
            fileName: file.fileName,
            fileUrl: relativeUrl,
            mimeType: file.mimeType,
            fileSize: file.fileSize,
            status: "PENDING",
            uploadedAt: new Date(),
          },
        });
      }
    } catch (error) {
      await deleteManagedMediaUrl(relativeUrl).catch(() => {});
      throw error;
    }

    await auditService.record({
      actorId: user.id,
      actorEmail: user.email || "",
      action: existingDoc ? "HOST_DOCUMENT_REPLACED" : "HOST_DOCUMENT_UPLOADED",
      resourceType: "HostRegistrationDocument",
      resourceId: doc.id,
      description: `${existingDoc ? "Replaced" : "Uploaded"} host document ${documentType} (${file.fileName}) for application ${req.applicationId}`,
    });
    if (existingDoc?.fileUrl && existingDoc.fileUrl !== relativeUrl) {
      await deleteManagedMediaUrl(existingDoc.fileUrl).catch(() => {});
    }

    return doc;
  }

  /**
   * Remove host document before submission
   */
  async removeDocument(user: AuthUser, documentId: string) {
    const doc = await prisma.hostRegistrationDocument.findUnique({
      where: { id: documentId },
      include: { request: true },
    });

    if (!doc) {
      throw AppError.notFound("Document not found.");
    }

    // Ownership check
    if (
      doc.request.hostId !== user.id &&
      doc.request.applicantEmail !== user.email &&
      user.role !== Role.ADMIN
    ) {
      throw AppError.forbidden(
        "You do not have permission to remove this document.",
      );
    }

    if (doc.request.status === "APPROVED") {
      throw AppError.badRequest(
        "Cannot remove documents from an approved application.",
      );
    }

    await prisma.hostRegistrationDocument.delete({
      where: { id: documentId },
    });
    await deleteManagedMediaUrl(doc.fileUrl);

    await auditService.record({
      actorId: user.id,
      actorEmail: user.email || "",
      action: "HOST_DOCUMENT_REMOVED",
      resourceType: "HostRegistrationDocument",
      resourceId: documentId,
      description: `Removed host document ${doc.documentType} (${doc.fileName}) for application ${doc.request.applicationId}`,
    });

    return { success: true };
  }

  /**
   * Resubmit host application after action items / rejected document replacement
   */
  async resubmitApplication(user: AuthUser, input?: SaveHostDraftInput) {
    const { application: req, accountState } = await this.getApplicationForUser(user);

    if (req.status === "APPROVED" || accountState === "APPROVED" || accountState === "APPROVED_HOST") {
      throw AppError.badRequest("Application is already approved.");
    }

    // Check that there are no unresolved rejected documents
    const docs = req.documents || [];
    const rejectedDocs = docs.filter(
      (d) => d.status === "REJECTED" || d.resubmissionRequested,
    );
    if (rejectedDocs.length > 0) {
      throw AppError.badRequest(
        `Please replace all rejected documents (${rejectedDocs.map((d) => d.documentType).join(", ")}) before resubmitting.`,
      );
    }

    await prisma.hostInfoRequest.updateMany({
      where: { requestId: req.id, status: "PENDING" },
      data: { status: "RESPONDED" },
    });

    const updated = await prisma.hostRegistrationRequest.update({
      where: { id: req.id },
      data: {
        ...(input?.applicantName !== undefined && {
          applicantName: input.applicantName.trim(),
        }),
        ...(input?.applicantPhone !== undefined && {
          applicantPhone: input.applicantPhone.trim(),
        }),
        ...(input?.businessName !== undefined && {
          businessName: input.businessName.trim() || null,
        }),
        ...(input?.propertyCount !== undefined && {
          propertyCount: Number(input.propertyCount) || req.propertyCount,
        }),
        ...(input?.location !== undefined && {
          location: input.location.trim(),
        }),
        ...(input?.notes !== undefined && {
          notes: input.notes.trim() || null,
        }),
        status: "DOCUMENTS_UNDER_REVIEW",
        onboardingStage: "DOCUMENT_VERIFICATION",
        complianceStatus: "UNDER_REVIEW",
        updatedAt: new Date(),
      },
      include: {
        documents: { orderBy: { uploadedAt: "desc" } },
        infoRequests: { orderBy: { createdAt: "desc" } },
      },
    });

    await auditService.record({
      actorId: user.id,
      actorEmail: user.email || "",
      action: "HOST_APPLICATION_RESUBMITTED",
      resourceType: "HostRegistrationRequest",
      resourceId: req.id,
      description: `Resubmitted host application ${req.applicationId} after updates.`,
    });

    return toHostSafeApplication(updated);
  }

  /**
   * Secure document file preview / download (checks ownership)
   */
  async getSecureDocumentFile(user: AuthUser, fileName: string) {
    const safeBaseName = path.basename(fileName);

    // Ownership check via DB
    const doc = await prisma.hostRegistrationDocument.findFirst({
      where: {
        fileUrl: { contains: safeBaseName },
      },
      include: { request: true },
    });

    if (!doc) {
      throw AppError.notFound("Requested document record not found.");
    }

    const isOwner =
      doc.request.hostId === user.id ||
      doc.request.applicantEmail === user.email;
    const isAdmin = user.role === Role.ADMIN;

    if (!isOwner && !isAdmin) {
      throw AppError.forbidden(
        "Access denied: You are not authorized to view this document.",
      );
    }

    let fileBuffer: Buffer;
    try {
      fileBuffer = await readPrivateMedia("host-documents", fileName);
    } catch {
      throw AppError.notFound("Requested document file not found.");
    }

    const ext = path.extname(safeBaseName).toLowerCase();
    let mimeType = "application/octet-stream";
    if (ext === ".pdf") mimeType = "application/pdf";
    else if (ext === ".jpg" || ext === ".jpeg") mimeType = "image/jpeg";
    else if (ext === ".png") mimeType = "image/png";
    else if (ext === ".webp") mimeType = "image/webp";

    return { fileBuffer, mimeType, fileName: safeBaseName };
  }

  /**
   * Instantly convert user role to HOST and approve host application.
   */
  async convertToHost(user: AuthUser) {
    // 1. Upgrade user role in DB
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        // ADMIN membership is permanent; becoming a host adds host capability
        // without demoting the account out of administrative access.
        role: user.role === Role.ADMIN ? Role.ADMIN : Role.HOST,
        status: "ACTIVE",
      },
    });

    // 2. Find or create host registration request and mark APPROVED
    const req = await prisma.hostRegistrationRequest.findFirst({
      where: {
        OR: [
          { hostId: user.id },
          ...(user.email ? [{ applicantEmail: user.email }] : []),
        ],
      },
    });

    if (req) {
      await prisma.hostRegistrationRequest.update({
        where: { id: req.id },
        data: {
          status: "APPROVED",
          onboardingStage: "COMPLETED",
          complianceStatus: "COMPLIANT",
          hostId: user.id,
          approvedAt: new Date(),
        },
      });
    } else {
      const yearStr = new Date().getFullYear();
      const randomSuffix = Math.floor(1000 + Math.random() * 9000);
      const applicationId = `HOST-${yearStr}-${randomSuffix}`;

      await prisma.hostRegistrationRequest.create({
        data: {
          applicationId,
          applicantName: user.name || user.email || "Host User",
          applicantEmail: user.email || "",
          applicantPhone: (user as { phone?: string | null }).phone || "",
          registrationType: "INDIVIDUAL",
          propertyCount: 1,
          location: "Global",
          status: "APPROVED",
          onboardingStage: "COMPLETED",
          complianceStatus: "COMPLIANT",
          hostId: user.id,
          approvedAt: new Date(),
        },
      });
    }

    await auditService.record({
      actorId: user.id,
      actorEmail: user.email || "",
      action: "USER_CONVERTED_TO_HOST",
      resourceType: "User",
      resourceId: user.id,
      description: `User ${user.email} converted account to HOST role`,
    });

    await notificationService
      .notifyAdmins({
        eventKey: `host-converted:${user.id}`,
        type: NotificationType.SYSTEM,
        title: "New Host Registered",
        message: `${user.name || user.email} registered as a Host account.`,
        entityId: user.id,
        entityType: "admin_host_registered",
        link: `/admin/hosts/${encodeURIComponent(user.id)}`,
        metadata: { hostId: user.id },
      })
      .catch(() => undefined);

    return {
      success: true,
      user: updatedUser,
      message:
        "Congratulations! Your account has been converted to a Host account.",
    };
  }
}

export const hostApplicationService = new HostApplicationService();
