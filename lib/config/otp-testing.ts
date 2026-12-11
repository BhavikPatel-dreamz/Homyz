/**
 * Centralized OTP testing mode configuration.
 *
 * This controls whether the generated OTP code is returned in API responses
 * and displayed on the frontend for testing purposes.
 *
 * IMPORTANT: This should be disabled once SMS and email services are fully
 * configured and operational in production.
 *
 * To disable: Set ENABLE_OTP_TESTING_MODE=false in environment variables
 * or change the default below to false.
 */

const DEFAULT_OTP_TESTING_ENABLED = true;

function getEnvFlag(): boolean | null {
  const raw = process.env.ENABLE_OTP_TESTING_MODE?.trim().toLowerCase();
  if (raw === "true") return true;
  if (raw === "false") return false;
  return null;
}

export function isOtpTestingModeEnabled(): boolean {
  const envFlag = getEnvFlag();
  if (envFlag !== null) return envFlag;
  return DEFAULT_OTP_TESTING_ENABLED;
}

export function getOtpTestingConfig() {
  const enabled = isOtpTestingModeEnabled();
  return {
    enabled,
    masterCode: enabled ? "123456" : null,
    shouldReturnDevCode: enabled,
    shouldLogEmails: enabled,
    shouldLogSms: enabled,
    pendingAuthSecret: enabled ? "homyz-dev-pending-auth-secret-change-in-prod" : "",
  };
}

export const OTP_TESTING_MODE = {
  get enabled() {
    return isOtpTestingModeEnabled();
  },
  get masterCode() {
    return isOtpTestingModeEnabled() ? "123456" : null;
  },
  get shouldReturnDevCode() {
    return isOtpTestingModeEnabled();
  },
  get shouldLogEmails() {
    return isOtpTestingModeEnabled();
  },
  get shouldLogSms() {
    return isOtpTestingModeEnabled();
  },
  get pendingAuthSecret() {
    return isOtpTestingModeEnabled() ? "homyz-dev-pending-auth-secret-change-in-prod" : "";
  },
} as const;
