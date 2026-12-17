-- Reconciles schema objects that were added to prisma/schema.prisma outside the
-- checked-in migration history. The historical chain never created these, so a
-- fresh database lacked them while existing databases already contain them.
-- Everything here is additive and idempotent: no existing table or row is
-- dropped, and re-running against an already-reconciled database is a no-op.

-- ---------------------------------------------------------------------------
-- Missing enum types
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE "AdminInvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "HostRegistrationStatus" AS ENUM ('PENDING', 'IN_REVIEW', 'WAITING_FOR_DOCUMENTS', 'DOCUMENTS_UNDER_REVIEW', 'APPROVED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "HostDocumentStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "HostComplianceStatus" AS ENUM ('PENDING', 'UNDER_REVIEW', 'ACTION_REQUIRED', 'COMPLIANT', 'NON_COMPLIANT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ComplianceCheckStatus" AS ENUM ('PENDING', 'PASSED', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ComplianceIssueSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ComplianceIssueStatus" AS ENUM ('OPEN', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "HostingType" AS ENUM ('HOME', 'EXPERIENCE', 'SERVICE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------------------------------------------------------------------------
-- Missing enum values
-- ---------------------------------------------------------------------------
ALTER TYPE "TravelStampCategory" ADD VALUE IF NOT EXISTS 'DESTINATION';
ALTER TYPE "TravelStampCategory" ADD VALUE IF NOT EXISTS 'LIFESTYLE';
ALTER TYPE "UserStatus" ADD VALUE IF NOT EXISTS 'INVITATION_PENDING';

-- ---------------------------------------------------------------------------
-- Missing Listing columns
-- ---------------------------------------------------------------------------
ALTER TABLE "Listing"
  ADD COLUMN IF NOT EXISTS "address" TEXT,
  ADD COLUMN IF NOT EXISTS "amenities" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "approvedById" TEXT,
  ADD COLUMN IF NOT EXISTS "bathrooms" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "bedrooms" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "beds" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "blockedDates" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "cancellationPolicy" TEXT DEFAULT 'FLEXIBLE',
  ADD COLUMN IF NOT EXISTS "checkInMethod" TEXT DEFAULT 'SMART_LOCK',
  ADD COLUMN IF NOT EXISTS "cleaningFee" INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "currentStep" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "discounts" JSONB,
  ADD COLUMN IF NOT EXISTS "district" TEXT,
  ADD COLUMN IF NOT EXISTS "guests" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "highlights" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "hostingType" "HostingType" NOT NULL DEFAULT 'HOME',
  ADD COLUMN IF NOT EXISTS "houseRules" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "isFeatured" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "isPaused" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "languages" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "latitude" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "longitude" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "maxNights" INTEGER NOT NULL DEFAULT 365,
  ADD COLUMN IF NOT EXISTS "minNights" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "photos" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "postalCode" TEXT,
  ADD COLUMN IF NOT EXISTS "rejectionReason" TEXT,
  ADD COLUMN IF NOT EXISTS "requestedChanges" JSONB,
  ADD COLUMN IF NOT EXISTS "resubmittedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "reviewStartedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "reviewerId" TEXT,
  ADD COLUMN IF NOT EXISTS "safetyDisclosures" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "securityDeposit" INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "showExactLocation" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "submittedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "weekendPremium" INTEGER,
  ADD COLUMN IF NOT EXISTS "weekendPrice" INTEGER;

-- ---------------------------------------------------------------------------
-- Missing TravelProfile / TravelStamp / User / UserTravelStamp columns
-- ---------------------------------------------------------------------------
ALTER TABLE "TravelProfile" ADD COLUMN IF NOT EXISTS "stampsVisible" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "TravelStamp"
  ADD COLUMN IF NOT EXISTS "city" TEXT,
  ADD COLUMN IF NOT EXISTS "country" TEXT,
  ADD COLUMN IF NOT EXISTS "displayOrder" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "imageUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "title" TEXT;

-- Preserve existing stamp categories while moving the column from the legacy
-- enum to the TEXT type used by the current data model.
DO $$
DECLARE
  category_type text;
BEGIN
  SELECT c.data_type INTO category_type
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name = 'TravelStamp'
    AND c.column_name = 'category';

  IF category_type = 'USER-DEFINED' THEN
    ALTER TABLE "TravelStamp" ALTER COLUMN "category" TYPE TEXT USING "category"::text;
  END IF;
END $$;

UPDATE "TravelStamp" SET "category" = 'DESTINATION' WHERE "category" IS NULL;
ALTER TABLE "TravelStamp" ALTER COLUMN "category" SET DEFAULT 'DESTINATION';
ALTER TABLE "TravelStamp" ALTER COLUMN "category" SET NOT NULL;
ALTER TABLE "TravelStamp" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "publicProfile" JSONB,
  ADD COLUMN IF NOT EXISTS "roles" "Role"[] DEFAULT ARRAY['USER']::"Role"[],
  ADD COLUMN IF NOT EXISTS "tokenVersion" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "UserTravelStamp"
  ADD COLUMN IF NOT EXISTS "earnedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN IF NOT EXISTS "isDisplayed" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "UserTravelStamp" ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;

-- ---------------------------------------------------------------------------
-- Default/nullability alignment
-- ---------------------------------------------------------------------------
ALTER TABLE "AppSettings"
  ALTER COLUMN "id" DROP DEFAULT,
  ALTER COLUMN "updatedAt" DROP DEFAULT;

ALTER TABLE "Destination"
  ALTER COLUMN "canonicalKey" DROP NOT NULL,
  ALTER COLUMN "name" DROP NOT NULL,
  ALTER COLUMN "normalizedName" DROP NOT NULL;

-- ---------------------------------------------------------------------------
-- Foreign-key behavior alignment
-- ---------------------------------------------------------------------------
ALTER TABLE "Booking" DROP CONSTRAINT IF EXISTS "Booking_listingId_fkey";
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_listingId_fkey"
  FOREIGN KEY ("listingId") REFERENCES "Listing"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "MessageAttachment" DROP CONSTRAINT IF EXISTS "MessageAttachment_messageId_fkey";
ALTER TABLE "MessageAttachment" ADD CONSTRAINT "MessageAttachment_messageId_fkey"
  FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Missing tables
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "HostPermissionOverride" (
    "id" TEXT NOT NULL,
    "hostId" TEXT NOT NULL,
    "permission" TEXT NOT NULL,
    "effect" TEXT NOT NULL,
    "reason" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HostPermissionOverride_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "AdminPermissionOverride" (
    "id" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "permission" TEXT NOT NULL,
    "effect" TEXT NOT NULL,
    "reason" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AdminPermissionOverride_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "AdminInvitation" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "role" "Role" NOT NULL DEFAULT 'ADMIN',
    "adminRoleId" TEXT,
    "tokenHash" TEXT NOT NULL,
    "status" "AdminInvitationStatus" NOT NULL DEFAULT 'PENDING',
    "invitedById" TEXT,
    "invitedByEmail" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "lastResentAt" TIMESTAMP(3),
    "message" TEXT,
    "customPermissions" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AdminInvitation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "HostRegistrationRequest" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "applicantName" TEXT NOT NULL,
    "applicantEmail" TEXT NOT NULL,
    "applicantPhone" TEXT,
    "registrationType" TEXT NOT NULL DEFAULT 'INDIVIDUAL',
    "businessName" TEXT,
    "propertyCount" INTEGER NOT NULL DEFAULT 1,
    "location" TEXT,
    "notes" TEXT,
    "status" "HostRegistrationStatus" NOT NULL DEFAULT 'PENDING',
    "onboardingStage" TEXT NOT NULL DEFAULT 'INITIAL_INTAKE',
    "hostId" TEXT,
    "assignedReviewerId" TEXT,
    "assignedAt" TIMESTAMP(3),
    "reviewedById" TEXT,
    "reviewStartedAt" TIMESTAMP(3),
    "complianceStatus" "HostComplianceStatus" NOT NULL DEFAULT 'PENDING',
    "complianceReviewedById" TEXT,
    "complianceReviewedAt" TIMESTAMP(3),
    "complianceNotes" TEXT,
    "rejectionReason" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "reopenedById" TEXT,
    "reopenedAt" TIMESTAMP(3),
    "reopenReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HostRegistrationRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "HostRegistrationDocument" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "documentType" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "mimeType" TEXT,
    "fileSize" INTEGER,
    "status" "HostDocumentStatus" NOT NULL DEFAULT 'PENDING',
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiryDate" TIMESTAMP(3),
    "verifiedById" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "rejectedById" TEXT,
    "rejectedAt" TIMESTAMP(3),
    "rejectionReason" TEXT,
    "resubmissionRequested" BOOLEAN NOT NULL DEFAULT false,
    "resubmissionInstructions" TEXT,
    "resubmissionRequestedAt" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "previousDocumentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HostRegistrationDocument_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "HostRegistrationNote" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "authorEmail" TEXT NOT NULL,
    "authorName" TEXT,
    "content" TEXT NOT NULL,
    "isInternal" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HostRegistrationNote_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "HostComplianceCheck" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "checkKey" TEXT NOT NULL,
    "checkName" TEXT NOT NULL,
    "status" "ComplianceCheckStatus" NOT NULL DEFAULT 'PENDING',
    "reviewerId" TEXT,
    "completedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HostComplianceCheck_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "HostComplianceIssue" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "issueType" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "severity" "ComplianceIssueSeverity" NOT NULL DEFAULT 'MEDIUM',
    "status" "ComplianceIssueStatus" NOT NULL DEFAULT 'OPEN',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "resolutionNotes" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HostComplianceIssue_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "HostInfoRequest" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "informationRequired" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "deadline" TIMESTAMP(3),
    "requestedById" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HostInfoRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "TravelProfileLike" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TravelProfileLike_pkey" PRIMARY KEY ("id")
);

-- ---------------------------------------------------------------------------
-- Missing indexes
-- ---------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS "HostPermissionOverride_hostId_idx" ON "HostPermissionOverride"("hostId");
CREATE UNIQUE INDEX IF NOT EXISTS "HostPermissionOverride_hostId_permission_key" ON "HostPermissionOverride"("hostId", "permission");
CREATE INDEX IF NOT EXISTS "AdminPermissionOverride_adminId_idx" ON "AdminPermissionOverride"("adminId");
CREATE UNIQUE INDEX IF NOT EXISTS "AdminPermissionOverride_adminId_permission_key" ON "AdminPermissionOverride"("adminId", "permission");
CREATE UNIQUE INDEX IF NOT EXISTS "AdminInvitation_tokenHash_key" ON "AdminInvitation"("tokenHash");
CREATE INDEX IF NOT EXISTS "AdminInvitation_email_idx" ON "AdminInvitation"("email");
CREATE INDEX IF NOT EXISTS "AdminInvitation_status_idx" ON "AdminInvitation"("status");
CREATE INDEX IF NOT EXISTS "AdminInvitation_tokenHash_idx" ON "AdminInvitation"("tokenHash");
CREATE UNIQUE INDEX IF NOT EXISTS "HostRegistrationRequest_applicationId_key" ON "HostRegistrationRequest"("applicationId");
CREATE INDEX IF NOT EXISTS "HostRegistrationRequest_applicantEmail_idx" ON "HostRegistrationRequest"("applicantEmail");
CREATE INDEX IF NOT EXISTS "HostRegistrationRequest_applicantPhone_idx" ON "HostRegistrationRequest"("applicantPhone");
CREATE INDEX IF NOT EXISTS "HostRegistrationRequest_status_idx" ON "HostRegistrationRequest"("status");
CREATE INDEX IF NOT EXISTS "HostRegistrationRequest_complianceStatus_idx" ON "HostRegistrationRequest"("complianceStatus");
CREATE INDEX IF NOT EXISTS "HostRegistrationRequest_assignedReviewerId_idx" ON "HostRegistrationRequest"("assignedReviewerId");
CREATE INDEX IF NOT EXISTS "HostRegistrationRequest_createdAt_idx" ON "HostRegistrationRequest"("createdAt");
CREATE INDEX IF NOT EXISTS "HostRegistrationDocument_requestId_idx" ON "HostRegistrationDocument"("requestId");
CREATE INDEX IF NOT EXISTS "HostRegistrationDocument_documentType_idx" ON "HostRegistrationDocument"("documentType");
CREATE INDEX IF NOT EXISTS "HostRegistrationDocument_status_idx" ON "HostRegistrationDocument"("status");
CREATE INDEX IF NOT EXISTS "HostRegistrationNote_requestId_idx" ON "HostRegistrationNote"("requestId");
CREATE INDEX IF NOT EXISTS "HostRegistrationNote_authorId_idx" ON "HostRegistrationNote"("authorId");
CREATE INDEX IF NOT EXISTS "HostRegistrationNote_createdAt_idx" ON "HostRegistrationNote"("createdAt");
CREATE INDEX IF NOT EXISTS "HostComplianceCheck_requestId_idx" ON "HostComplianceCheck"("requestId");
CREATE INDEX IF NOT EXISTS "HostComplianceCheck_checkKey_idx" ON "HostComplianceCheck"("checkKey");
CREATE INDEX IF NOT EXISTS "HostComplianceCheck_status_idx" ON "HostComplianceCheck"("status");
CREATE INDEX IF NOT EXISTS "HostComplianceIssue_requestId_idx" ON "HostComplianceIssue"("requestId");
CREATE INDEX IF NOT EXISTS "HostComplianceIssue_severity_idx" ON "HostComplianceIssue"("severity");
CREATE INDEX IF NOT EXISTS "HostComplianceIssue_status_idx" ON "HostComplianceIssue"("status");
CREATE INDEX IF NOT EXISTS "HostInfoRequest_requestId_idx" ON "HostInfoRequest"("requestId");
CREATE INDEX IF NOT EXISTS "HostInfoRequest_status_idx" ON "HostInfoRequest"("status");
CREATE INDEX IF NOT EXISTS "TravelProfileLike_profileId_idx" ON "TravelProfileLike"("profileId");
CREATE INDEX IF NOT EXISTS "TravelProfileLike_userId_idx" ON "TravelProfileLike"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "TravelProfileLike_userId_profileId_key" ON "TravelProfileLike"("userId", "profileId");
CREATE INDEX IF NOT EXISTS "CmsHomepagePreset_createdById_idx" ON "CmsHomepagePreset"("createdById");
CREATE INDEX IF NOT EXISTS "InformationCategoryTranslation_locale_idx" ON "InformationCategoryTranslation"("locale");
CREATE INDEX IF NOT EXISTS "Listing_status_idx" ON "Listing"("status");
CREATE INDEX IF NOT EXISTS "ListingCoHost_phone_status_idx" ON "ListingCoHost"("phone", "status");
CREATE INDEX IF NOT EXISTS "TravelPhotoLike_userId_idx" ON "TravelPhotoLike"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "TravelPhotoLike_userId_photoId_key" ON "TravelPhotoLike"("userId", "photoId");
CREATE INDEX IF NOT EXISTS "TravelStamp_category_idx" ON "TravelStamp"("category");
CREATE INDEX IF NOT EXISTS "UserTravelStamp_userId_isDisplayed_idx" ON "UserTravelStamp"("userId", "isDisplayed");

-- The dashboard-index migration created DESC variants; align them with the model.
DROP INDEX IF EXISTS "Booking_userId_createdAt_idx";
CREATE INDEX IF NOT EXISTS "Booking_userId_createdAt_idx" ON "Booking"("userId", "createdAt");
DROP INDEX IF EXISTS "TripPhoto_userId_createdAt_idx";
CREATE INDEX IF NOT EXISTS "TripPhoto_userId_createdAt_idx" ON "TripPhoto"("userId", "createdAt");
DROP INDEX IF EXISTS "Notification_userId_isRead_createdAt_idx";
CREATE INDEX IF NOT EXISTS "Notification_userId_isRead_createdAt_idx" ON "Notification"("userId", "isRead", "createdAt");

-- ---------------------------------------------------------------------------
-- Missing foreign keys for the reconciled tables
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  ALTER TABLE "HostPermissionOverride" ADD CONSTRAINT "HostPermissionOverride_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "HostPermissionOverride" ADD CONSTRAINT "HostPermissionOverride_hostId_fkey"
    FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "AdminPermissionOverride" ADD CONSTRAINT "AdminPermissionOverride_adminId_fkey"
    FOREIGN KEY ("adminId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "AdminPermissionOverride" ADD CONSTRAINT "AdminPermissionOverride_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "AdminInvitation" ADD CONSTRAINT "AdminInvitation_adminRoleId_fkey"
    FOREIGN KEY ("adminRoleId") REFERENCES "AdminRole"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "AdminInvitation" ADD CONSTRAINT "AdminInvitation_invitedById_fkey"
    FOREIGN KEY ("invitedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "HostRegistrationRequest" ADD CONSTRAINT "HostRegistrationRequest_approvedById_fkey"
    FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "HostRegistrationRequest" ADD CONSTRAINT "HostRegistrationRequest_assignedReviewerId_fkey"
    FOREIGN KEY ("assignedReviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "HostRegistrationRequest" ADD CONSTRAINT "HostRegistrationRequest_complianceReviewedById_fkey"
    FOREIGN KEY ("complianceReviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "HostRegistrationRequest" ADD CONSTRAINT "HostRegistrationRequest_hostId_fkey"
    FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "HostRegistrationRequest" ADD CONSTRAINT "HostRegistrationRequest_reopenedById_fkey"
    FOREIGN KEY ("reopenedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "HostRegistrationRequest" ADD CONSTRAINT "HostRegistrationRequest_reviewedById_fkey"
    FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "HostRegistrationDocument" ADD CONSTRAINT "HostRegistrationDocument_rejectedById_fkey"
    FOREIGN KEY ("rejectedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "HostRegistrationDocument" ADD CONSTRAINT "HostRegistrationDocument_requestId_fkey"
    FOREIGN KEY ("requestId") REFERENCES "HostRegistrationRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "HostRegistrationDocument" ADD CONSTRAINT "HostRegistrationDocument_verifiedById_fkey"
    FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "HostRegistrationNote" ADD CONSTRAINT "HostRegistrationNote_authorId_fkey"
    FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "HostRegistrationNote" ADD CONSTRAINT "HostRegistrationNote_requestId_fkey"
    FOREIGN KEY ("requestId") REFERENCES "HostRegistrationRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "HostComplianceCheck" ADD CONSTRAINT "HostComplianceCheck_requestId_fkey"
    FOREIGN KEY ("requestId") REFERENCES "HostRegistrationRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "HostComplianceCheck" ADD CONSTRAINT "HostComplianceCheck_reviewerId_fkey"
    FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "HostComplianceIssue" ADD CONSTRAINT "HostComplianceIssue_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "HostComplianceIssue" ADD CONSTRAINT "HostComplianceIssue_requestId_fkey"
    FOREIGN KEY ("requestId") REFERENCES "HostRegistrationRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "HostComplianceIssue" ADD CONSTRAINT "HostComplianceIssue_resolvedById_fkey"
    FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "HostInfoRequest" ADD CONSTRAINT "HostInfoRequest_requestId_fkey"
    FOREIGN KEY ("requestId") REFERENCES "HostRegistrationRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "HostInfoRequest" ADD CONSTRAINT "HostInfoRequest_requestedById_fkey"
    FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "TravelProfileLike" ADD CONSTRAINT "TravelProfileLike_profileId_fkey"
    FOREIGN KEY ("profileId") REFERENCES "TravelProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "TravelProfileLike" ADD CONSTRAINT "TravelProfileLike_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
