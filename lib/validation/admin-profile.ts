import { z } from "zod";
import { isValidE164Phone, normalizePhone } from "@/lib/auth/normalization";

export const ADMIN_AVATAR_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
export const ADMIN_AVATAR_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const ADMIN_AVATAR_EXTENSIONS_BY_MIME: Record<
  (typeof ADMIN_AVATAR_ALLOWED_MIME_TYPES)[number],
  readonly string[]
> = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
};

export const ADMIN_AVATAR_OUTPUT_EXT: Record<
  (typeof ADMIN_AVATAR_ALLOWED_MIME_TYPES)[number],
  string
> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

/**
 * Strict allowlist of self-editable admin profile fields.
 * `.strict()` guarantees restricted/unknown fields (id, role, adminRoleId,
 * status, permissions, email, emailVerified, passwordHash, tokenVersion, image)
 * are rejected with HTTP 422 rather than silently ignored or applied.
 */
export const updateAdminProfileSchema = z
  .object({
    firstName: z
      .string()
      .trim()
      .min(1, "First name is required")
      .max(60, "First name must be 60 characters or fewer"),
    lastName: z
      .string()
      .trim()
      .min(1, "Last name is required")
      .max(60, "Last name must be 60 characters or fewer"),
    phone: z
      .union([z.string(), z.null(), z.undefined()])
      .transform((val) => {
        if (val === undefined) return undefined;
        if (val === null) return null;
        const trimmed = val.trim();
        return trimmed === "" ? null : normalizePhone(trimmed);
      })
      .refine((val) => val === undefined || val === null || isValidE164Phone(val), {
        message: "Enter a valid phone number with country code",
      }),
    jobTitle: z
      .union([z.string(), z.null(), z.undefined()])
      .transform((val) => {
        if (val === undefined) return undefined;
        if (val === null) return null;
        const trimmed = val.trim();
        return trimmed === "" ? null : trimmed;
      })
      .refine((val) => val === undefined || val === null || val.length <= 100, {
        message: "Job title must be 100 characters or fewer",
      }),
  })
  .strict();

export type UpdateAdminProfileInput = z.infer<typeof updateAdminProfileSchema>;

