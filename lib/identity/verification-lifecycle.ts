export type IdentityVerificationStatus =
  | "NOT_SUBMITTED"
  | "PENDING_REVIEW"
  | "VERIFIED"
  | "ACTION_REQUIRED"
  | "REJECTED";

/** Normalizes records created before the explicit verification lifecycle. */
export function normalizeIdentityVerificationStatus(
  status: string | null | undefined,
): IdentityVerificationStatus {
  if (status === "NOT_STARTED" || !status) return "NOT_SUBMITTED";
  if (status === "PENDING") return "PENDING_REVIEW";
  if (
    status === "PENDING_REVIEW" ||
    status === "VERIFIED" ||
    status === "ACTION_REQUIRED" ||
    status === "REJECTED"
  ) {
    return status;
  }
  return "NOT_SUBMITTED";
}
