import { z } from "zod";
import { passwordSchema } from "@/lib/validation/auth";

export const strongAdminPasswordSchema = passwordSchema
  .refine((val) => /[A-Z]/.test(val), {
    message: "Password must include at least one uppercase letter",
  })
  .refine((val) => /[a-z]/.test(val), {
    message: "Password must include at least one lowercase letter",
  })
  .refine((val) => /\d/.test(val), {
    message: "Password must include at least one number",
  })
  .refine((val) => /[^A-Za-z0-9]/.test(val), {
    message: "Password must include at least one special character",
  });

export const totpCodeSchema = z
  .string()
  .trim()
  .transform((val) => val.replace(/\s+/g, ""))
  .refine((val) => /^\d{6}$/.test(val), {
    message: "Enter a valid 6-digit verification code",
  });

export const adminChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: strongAdminPasswordSchema,
    confirmPassword: z.string().min(1, "Please confirm your new password"),
    totpCode: z.string().trim().optional(),
    recoveryCode: z.string().trim().optional(),
  })
  .strict()
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "New passwords do not match",
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    path: ["newPassword"],
    message: "New password must be different from your current password",
  });

export const adminTwoFactorSetupSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
  })
  .strict();

export const adminTwoFactorVerifySchema = z
  .object({
    code: totpCodeSchema,
  })
  .strict();

export const adminTwoFactorDisableSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    totpCode: z.string().trim().optional(),
    recoveryCode: z.string().trim().optional(),
  })
  .strict()
  .refine((data) => Boolean(data.totpCode?.trim() || data.recoveryCode?.trim()), {
    path: ["totpCode"],
    message: "Enter your authenticator code or a recovery code to disable 2FA",
  });

export const adminRegenerateRecoveryCodesSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required"),
    totpCode: z.string().trim().optional(),
    recoveryCode: z.string().trim().optional(),
  })
  .strict()
  .refine((data) => Boolean(data.totpCode?.trim() || data.recoveryCode?.trim()), {
    path: ["totpCode"],
    message: "Enter your authenticator code or a recovery code",
  });

export const loginHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(15),
  status: z.enum(["all", "success", "failed"]).default("all"),
  startDate: z
    .string()
    .optional()
    .refine((v) => !v || !Number.isNaN(Date.parse(v)), {
      message: "Invalid start date",
    }),
  endDate: z
    .string()
    .optional()
    .refine((v) => !v || !Number.isNaN(Date.parse(v)), {
      message: "Invalid end date",
    }),
});

export type AdminChangePasswordInput = z.infer<typeof adminChangePasswordSchema>;
export type AdminTwoFactorSetupInput = z.infer<typeof adminTwoFactorSetupSchema>;
export type AdminTwoFactorVerifyInput = z.infer<typeof adminTwoFactorVerifySchema>;
export type AdminTwoFactorDisableInput = z.infer<typeof adminTwoFactorDisableSchema>;
export type AdminRegenerateRecoveryCodesInput = z.infer<typeof adminRegenerateRecoveryCodesSchema>;
export type LoginHistoryQuery = z.infer<typeof loginHistoryQuerySchema>;

