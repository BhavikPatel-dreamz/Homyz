import path from "node:path";
import sharp, { type Metadata } from "sharp";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db/prisma";
import { AppError, ErrorCode } from "@/lib/api/errors";
import { hasExpectedImageSignature } from "@/lib/media/public-image-validation";
import {
  deleteManagedMediaUrl,
  parseManagedMediaUrl,
  savePublicMedia,
} from "@/lib/storage/media";
import { invalidateUserCache } from "@/lib/redis/invalidation";
import { auditService } from "@/services/audit.service";
import {
  ADMIN_AVATAR_ALLOWED_MIME_TYPES,
  ADMIN_AVATAR_EXTENSIONS_BY_MIME,
  ADMIN_AVATAR_MAX_BYTES,
  ADMIN_AVATAR_OUTPUT_EXT,
  type UpdateAdminProfileInput,
} from "@/lib/validation/admin-profile";

const MAX_AVATAR_DIMENSION_PX = 8192;
const MAX_AVATAR_INPUT_PIXELS = 40_000_000;
const ALLOWED_MIME_SET = new Set<string>(ADMIN_AVATAR_ALLOWED_MIME_TYPES);

export interface AuditRequestMeta {
  ip?: string | null;
  userAgent?: string | null;
}

export interface AdminSelfProfileDTO {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  phone: string | null;
  jobTitle: string | null;
  image: string | null;
  role: string;
  assignedRoleName: string;
  adminRoleSlug: string | null;
  status: string;
  emailVerified: boolean;
  emailVerifiedAt: string | null;
  createdAt: string;
  lastLoginAt: string | null;
  lastProfileUpdateAt: string;
}

type StoredPersonalInfoShape = Record<string, unknown> & {
  legalFirstName?: unknown;
  legalLastName?: unknown;
  jobTitle?: unknown;
  profileUpdatedAt?: unknown;
};

const ADMIN_PROFILE_SELECT = {
  id: true,
  name: true,
  email: true,
  emailVerified: true,
  image: true,
  phone: true,
  role: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  lastLoginAt: true,
  personalInfo: true,
  adminRole: {
    select: {
      name: true,
      slug: true,
    },
  },
} satisfies Prisma.UserSelect;

type AdminProfileRecord = Prisma.UserGetPayload<{ select: typeof ADMIN_PROFILE_SELECT }>;

function readPersonalInfo(raw: Prisma.JsonValue | null): StoredPersonalInfoShape {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return { ...(raw as Record<string, unknown>) };
}

function splitFullName(fullName: string | null): { firstName: string; lastName: string } {
  const cleaned = (fullName ?? "").trim();
  if (!cleaned) return { firstName: "", lastName: "" };
  const idx = cleaned.indexOf(" ");
  if (idx === -1) return { firstName: cleaned, lastName: "" };
  return {
    firstName: cleaned.slice(0, idx).trim(),
    lastName: cleaned.slice(idx + 1).trim(),
  };
}

function toSafeAdminRoleLabel(record: AdminProfileRecord): string {
  if (record.adminRole?.name) return record.adminRole.name;
  return record.role === "ADMIN" ? "Administrator" : record.role;
}

function toDTO(record: AdminProfileRecord): AdminSelfProfileDTO {
  const info = readPersonalInfo(record.personalInfo);
  const nameFallback = splitFullName(record.name);
  const storedFirst = typeof info.legalFirstName === "string" ? info.legalFirstName.trim() : "";
  const storedLast = typeof info.legalLastName === "string" ? info.legalLastName.trim() : "";

  const firstName = storedFirst || nameFallback.firstName;
  const lastName = storedLast || nameFallback.lastName;
  const combined = `${firstName} ${lastName}`.trim();
  const fullName = record.name?.trim() || combined || record.email || "Administrator";
  const jobTitle = typeof info.jobTitle === "string" && info.jobTitle.trim() ? info.jobTitle.trim() : null;
  const profileUpdatedAtRaw =
    typeof info.profileUpdatedAt === "string" ? info.profileUpdatedAt : null;
  const parsedProfileUpdate = profileUpdatedAtRaw ? new Date(profileUpdatedAtRaw) : null;
  const lastProfileUpdateAt =
    parsedProfileUpdate && !Number.isNaN(parsedProfileUpdate.getTime())
      ? parsedProfileUpdate.toISOString()
      : record.updatedAt.toISOString();

  return {
    id: record.id,
    firstName,
    lastName,
    fullName,
    email: record.email ?? "",
    phone: record.phone ?? null,
    jobTitle,
    image: record.image ?? null,
    role: record.role,
    assignedRoleName: toSafeAdminRoleLabel(record),
    adminRoleSlug: record.adminRole?.slug ?? null,
    status: record.status,
    emailVerified: Boolean(record.emailVerified),
    emailVerifiedAt: record.emailVerified ? record.emailVerified.toISOString() : null,
    createdAt: record.createdAt.toISOString(),
    lastLoginAt: record.lastLoginAt ? record.lastLoginAt.toISOString() : null,
    lastProfileUpdateAt,
  };
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: string }).code === "P2002"
  );
}

/**
 * Only remove managed avatar files that are not referenced by any other user
 * record, so shared or external URLs are never deleted.
 */
async function deleteAvatarIfUnshared(userId: string, imageUrl: string | null | undefined): Promise<void> {
  if (!imageUrl) return;
  const parsed = parseManagedMediaUrl(imageUrl);
  if (!parsed || parsed.kind !== "avatars") return;

  const sharedCount = await prisma.user.count({
    where: {
      image: imageUrl,
      id: { not: userId },
    },
  });
  if (sharedCount > 0) return;

  await deleteManagedMediaUrl(imageUrl);
}

async function getSelfProfile(actorId: string): Promise<AdminSelfProfileDTO> {
  const user = await prisma.user.findUnique({
    where: { id: actorId },
    select: ADMIN_PROFILE_SELECT,
  });
  if (!user) throw AppError.notFound("Administrator account not found");
  return toDTO(user);
}

async function updateSelfProfile(
  actorId: string,
  input: UpdateAdminProfileInput,
  meta: AuditRequestMeta = {},
): Promise<AdminSelfProfileDTO> {
  const current = await prisma.user.findUnique({
    where: { id: actorId },
    select: ADMIN_PROFILE_SELECT,
  });
  if (!current) throw AppError.notFound("Administrator account not found");

  const currentInfo = readPersonalInfo(current.personalInfo);
  const fullName = `${input.firstName} ${input.lastName}`.trim();
  const changedFields: string[] = [];

  if (current.name !== fullName) changedFields.push("name");
  if (currentInfo.legalFirstName !== input.firstName) changedFields.push("firstName");
  if (currentInfo.legalLastName !== input.lastName) changedFields.push("lastName");

  const nextInfo: StoredPersonalInfoShape = {
    ...currentInfo,
    legalFirstName: input.firstName,
    legalLastName: input.lastName,
  };

  const data: Prisma.UserUpdateInput = {
    name: fullName,
  };

  if (input.phone !== undefined) {
    const normalizedNextPhone = input.phone;
    if (normalizedNextPhone !== current.phone) {
      data.phone = normalizedNextPhone;
      data.phoneVerified = null;
      changedFields.push("phone");
    }
  }

  if (input.jobTitle !== undefined) {
    const previousJobTitle =
      typeof currentInfo.jobTitle === "string" && currentInfo.jobTitle.trim()
        ? currentInfo.jobTitle.trim()
        : null;
    if (input.jobTitle !== previousJobTitle) {
      changedFields.push("jobTitle");
    }
    if (input.jobTitle === null) {
      delete nextInfo.jobTitle;
    } else {
      nextInfo.jobTitle = input.jobTitle;
    }
  }

  if (changedFields.length === 0) {
    return toDTO(current);
  }

  nextInfo.profileUpdatedAt = new Date().toISOString();
  data.personalInfo = nextInfo as Prisma.InputJsonValue;

  try {
    const updated = await prisma.user.update({
      where: { id: actorId },
      data,
      select: ADMIN_PROFILE_SELECT,
    });

    await invalidateUserCache(actorId);
    await auditService.record({
      actorId: updated.id,
      actorEmail: updated.email,
      action: "ADMIN_PROFILE_UPDATED",
      resourceType: "AdminProfile",
      resourceId: updated.id,
      description: `Administrator updated own profile (${Array.from(new Set(changedFields)).join(", ")})`,
      ip: meta.ip ?? null,
      userAgent: meta.userAgent ?? null,
      metadata: {
        changedFields: Array.from(new Set(changedFields)),
      },
    });

    return toDTO(updated);
  } catch (err) {
    if (isUniqueViolation(err)) {
      throw AppError.conflict("That phone number is already associated with another account");
    }
    throw err;
  }
}

async function validateAndSanitizeAvatar(input: {
  fileName: string;
  mimeType: string;
  size: number;
  buffer: Buffer;
}): Promise<{ body: Buffer; mimeType: (typeof ADMIN_AVATAR_ALLOWED_MIME_TYPES)[number]; extension: string }> {
  const { fileName, mimeType, size, buffer } = input;

  if (!ALLOWED_MIME_SET.has(mimeType)) {
    throw new AppError(ErrorCode.VALIDATION, "Only JPG, PNG, and WebP images are allowed.", 415);
  }

  const typedMime = mimeType as (typeof ADMIN_AVATAR_ALLOWED_MIME_TYPES)[number];
  const ext = path.extname(fileName).toLowerCase();
  if (!ADMIN_AVATAR_EXTENSIONS_BY_MIME[typedMime].includes(ext)) {
    throw new AppError(ErrorCode.VALIDATION, "The file extension does not match its image type.", 415);
  }

  if (size <= 0 || size > ADMIN_AVATAR_MAX_BYTES || buffer.length > ADMIN_AVATAR_MAX_BYTES) {
    throw new AppError(ErrorCode.VALIDATION, "Profile photo must be between 1 byte and 5 MB.", 413);
  }

  if (!hasExpectedImageSignature(typedMime, buffer)) {
    throw new AppError(ErrorCode.VALIDATION, "The file content does not match a valid JPG, PNG, or WebP image.", 415);
  }

  const expectedSharpFormat = typedMime === "image/jpeg" ? "jpeg" : typedMime === "image/png" ? "png" : "webp";

  let decodedMeta: Metadata;
  try {
    decodedMeta = await sharp(buffer, { limitInputPixels: MAX_AVATAR_INPUT_PIXELS }).metadata();
  } catch {
    throw new AppError(ErrorCode.VALIDATION, "Unable to read image. Please upload a valid JPG, PNG, or WebP file.", 415);
  }

  if (
    decodedMeta.format !== expectedSharpFormat ||
    !decodedMeta.width ||
    !decodedMeta.height ||
    decodedMeta.width > MAX_AVATAR_DIMENSION_PX ||
    decodedMeta.height > MAX_AVATAR_DIMENSION_PX
  ) {
    throw new AppError(ErrorCode.VALIDATION, "Invalid image format or dimensions.", 415);
  }

  // Re-encode to strip EXIF/metadata and neutralise any trailing polyglot bytes.
  const pipeline = sharp(buffer, { limitInputPixels: MAX_AVATAR_INPUT_PIXELS })
    .rotate()
    .resize(512, 512, { fit: "cover", withoutEnlargement: false });

  let sanitizedBuffer: Buffer;
  if (typedMime === "image/jpeg") {
    sanitizedBuffer = await pipeline.jpeg({ quality: 90, mozjpeg: true }).toBuffer();
  } else if (typedMime === "image/png") {
    sanitizedBuffer = await pipeline.png({ compressionLevel: 9 }).toBuffer();
  } else {
    sanitizedBuffer = await pipeline.webp({ quality: 88 }).toBuffer();
  }

  return {
    body: sanitizedBuffer,
    mimeType: typedMime,
    extension: ADMIN_AVATAR_OUTPUT_EXT[typedMime],
  };
}

async function updateSelfAvatar(
  actorId: string,
  fileInput: { fileName: string; mimeType: string; size: number; buffer: Buffer },
  meta: AuditRequestMeta = {},
): Promise<AdminSelfProfileDTO> {
  const current = await prisma.user.findUnique({
    where: { id: actorId },
    select: ADMIN_PROFILE_SELECT,
  });
  if (!current) throw AppError.notFound("Administrator account not found");

  const sanitized = await validateAndSanitizeAvatar(fileInput);
  const fileName = `admin_avatar_${actorId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${sanitized.extension}`;

  const saved = await savePublicMedia({
    kind: "avatars",
    fileName,
    body: sanitized.body,
    contentType: sanitized.mimeType,
  });

  const previousImage = current.image;
  const nextInfo: StoredPersonalInfoShape = {
    ...readPersonalInfo(current.personalInfo),
    profileUpdatedAt: new Date().toISOString(),
  };

  let updated: AdminProfileRecord;
  try {
    updated = await prisma.user.update({
      where: { id: actorId },
      data: {
        image: saved.url,
        personalInfo: nextInfo as Prisma.InputJsonValue,
      },
      select: ADMIN_PROFILE_SELECT,
    });
  } catch (err) {
    // Clean up newly uploaded file if DB commit fails so we don't leak orphans.
    await deleteManagedMediaUrl(saved.url);
    throw err;
  }

  if (previousImage && previousImage !== saved.url) {
    await deleteAvatarIfUnshared(actorId, previousImage);
  }

  await invalidateUserCache(actorId);
  await auditService.record({
    actorId: updated.id,
    actorEmail: updated.email,
    action: "ADMIN_AVATAR_UPDATED",
    resourceType: "AdminProfile",
    resourceId: updated.id,
    description: previousImage
      ? "Administrator replaced their profile photo"
      : "Administrator uploaded a profile photo",
    ip: meta.ip ?? null,
    userAgent: meta.userAgent ?? null,
    metadata: {
      hadPreviousAvatar: Boolean(previousImage),
      mimeType: sanitized.mimeType,
    },
  });

  return toDTO(updated);
}

async function removeSelfAvatar(
  actorId: string,
  meta: AuditRequestMeta = {},
): Promise<AdminSelfProfileDTO> {
  const current = await prisma.user.findUnique({
    where: { id: actorId },
    select: ADMIN_PROFILE_SELECT,
  });
  if (!current) throw AppError.notFound("Administrator account not found");

  if (!current.image) {
    return toDTO(current);
  }

  const previousImage = current.image;
  const nextInfo: StoredPersonalInfoShape = {
    ...readPersonalInfo(current.personalInfo),
    profileUpdatedAt: new Date().toISOString(),
  };

  const updated = await prisma.user.update({
    where: { id: actorId },
    data: {
      image: null,
      personalInfo: nextInfo as Prisma.InputJsonValue,
    },
    select: ADMIN_PROFILE_SELECT,
  });

  await deleteAvatarIfUnshared(actorId, previousImage);
  await invalidateUserCache(actorId);
  await auditService.record({
    actorId: updated.id,
    actorEmail: updated.email,
    action: "ADMIN_AVATAR_REMOVED",
    resourceType: "AdminProfile",
    resourceId: updated.id,
    description: "Administrator removed their profile photo",
    ip: meta.ip ?? null,
    userAgent: meta.userAgent ?? null,
  });

  return toDTO(updated);
}

export const adminProfileService = {
  getSelfProfile,
  updateSelfProfile,
  updateSelfAvatar,
  removeSelfAvatar,
};
