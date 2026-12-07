import { z } from "zod";
import { isValidE164Phone, normalizePhone } from "@/lib/auth/normalization";

// Shared password policy — reused by register / reset / change-password.
export const passwordSchema = z
  .string()
  .min(8, { message: "Password must be at least 8 characters" })
  .max(100, { message: "Password must be at most 100 characters" });

// Signup. SECURITY: `role` is whitelisted to USER | HOST only — ADMIN is never
// accepted from client input (it mirrors the Prisma `Role` enum minus ADMIN).
// ADMIN is assigned exclusively by trusted server-side code (seed / admin API).
export const registerSchema = z.object({
  name: z.string().trim().min(1, { message: "Full name is required" }).max(100).optional(),
  email: z.string().trim().email({ message: "Please enter a valid email address" }),
  password: passwordSchema,
  role: z.enum(["USER", "HOST"]).default("USER"),
  phone: z.string().trim().optional(),
  referralCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^HMY-[A-Z0-9]{10}$/, { message: "This referral link is invalid." })
    .optional(),
  hostReferralCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^HST-[A-Z0-9]{10}$/, { message: "This host referral link is invalid." })
    .optional(),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email({ message: "Please enter a valid email address" }),
  password: z.string().min(1, { message: "Password is required" }),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email({ message: "Please enter a valid email address" }),
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  password: passwordSchema,
});
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const verifyEmailSchema = z.object({ token: z.string().min(1) });
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;

// OTP — literals mirror the Prisma OtpChannel / OtpPurpose enums.
export const otpChannelSchema = z.enum(["SMS", "EMAIL"]);
export const otpPurposeSchema = z.enum([
  "PHONE_VERIFICATION",
  "LOGIN",
  "PASSWORD_RESET",
]);

export const sendOtpSchema = z.object({
  identifier: z.string().trim().min(3).max(190),
  channel: otpChannelSchema.default("SMS"),
  purpose: otpPurposeSchema.default("PHONE_VERIFICATION"),
  unified: z.boolean().optional().default(false),
});
export type SendOtpInput = Omit<z.infer<typeof sendOtpSchema>, "unified"> & {
  unified?: boolean;
};

export const verifyOtpSchema = z.object({
  identifier: z.string().trim().min(3).max(190),
  code: z.string().trim().min(4).max(10),
  purpose: otpPurposeSchema.default("PHONE_VERIFICATION"),
  unified: z.boolean().optional().default(false),
});
export type VerifyOtpInput = Omit<z.infer<typeof verifyOtpSchema>, "unified"> & {
  unified?: boolean;
};

export const unifiedVerifyOtpSchema = z.object({
  identifier: z.string().trim().min(3).max(190),
  code: z.string().trim().min(4).max(10),
  channel: otpChannelSchema.default("SMS"),
  callbackUrl: z.string().trim().max(500).optional(),
  referralCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^HMY-[A-Z0-9]{10}$/, { message: "This referral link is invalid." })
    .optional(),
  hostReferralCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^HST-[A-Z0-9]{10}$/, { message: "This host referral link is invalid." })
    .optional(),
});
export type UnifiedVerifyOtpInput = z.infer<typeof unifiedVerifyOtpSchema>;

function isAtLeastAge18(isoDate: string): boolean {
  const birth = new Date(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(birth.getTime()) || birth.toISOString().slice(0, 10) !== isoDate) {
    return false;
  }
  const now = new Date();
  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const monthDiff = now.getUTCMonth() - birth.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < birth.getUTCDate())) {
    age -= 1;
  }
  return age >= 18;
}

export const finishSignupSchema = z.object({
  token: z.string().trim().optional(),
  firstName: z.string().trim().min(1, "First name is required").max(50, "First name is too long"),
  lastName: z.string().trim().min(1, "Last name is required").max(50, "Last name is too long"),
  birthDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid birth date")
    .refine((value) => value >= "1900-01-01", "Enter a valid birth date")
    .refine(
      (value) => value <= new Date().toISOString().slice(0, 10),
      "Birth date cannot be in the future",
    )
    .refine(isAtLeastAge18, "You must be at least 18 years old to sign up"),
  email: z.string().trim().email("Enter a valid email address").optional(),
  phone: z
    .string()
    .trim()
    .optional()
    .refine((value) => !value || isValidE164Phone(normalizePhone(value)), {
      message: "Enter a valid mobile number including country code",
    }),
  password: passwordSchema.optional(),
  role: z.enum(["USER", "HOST"]).optional().default("USER"),
  acceptedTerms: z.literal(true, {
    error: "You must agree to the Terms of Service and Privacy Policy to continue",
  }),
  marketingOptIn: z.boolean().optional().default(false),
});
export type FinishSignupInput = z.infer<typeof finishSignupSchema>;

export const verifyAccountLinkSchema = z.object({
  token: z.string().trim().min(1),
  method: z.enum(["PASSWORD", "EMAIL_OTP"]),
  password: z.string().min(1).optional(),
  code: z.string().trim().min(4).max(10).optional(),
});
export type VerifyAccountLinkInput = z.infer<typeof verifyAccountLinkSchema>;

// Mobile token endpoints.
export const mobileLoginSchema = loginSchema;
export type MobileLoginInput = z.infer<typeof mobileLoginSchema>;

export const refreshSchema = z.object({ refreshToken: z.string().min(1) });
export type RefreshInput = z.infer<typeof refreshSchema>;
