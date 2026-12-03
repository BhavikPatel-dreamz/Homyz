"use client";

import { useState, useTransition } from "react";
import { ModalOverlay } from "@/components/ui/modal-overlay";
import { toast } from "@/components/ui/toast";
import type {
  AdminAddressData,
  AdminPersonalInfoData,
  PersonalIdentityStatus,
} from "@/services/admin.service";

function displayValue(value: string | null | undefined): string {
  return value?.trim() || "Not provided";
}

function formatAddress(address: AdminAddressData | null): string {
  if (!address) return "Not provided";
  const lineOne = [address.street, address.apt].filter(Boolean).join(", ");
  const lineTwo = [address.city, address.state, address.postalCode]
    .filter(Boolean)
    .join(", ");
  return [lineOne, lineTwo, address.country].filter(Boolean).join("\n") || "Not provided";
}

function statusClasses(status: PersonalIdentityStatus): string {
  if (status === "VERIFIED") {
    return "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300";
  }
  if (status === "REJECTED") {
    return "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300";
  }
  if (status === "PENDING_REVIEW") {
    return "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300";
  }
  if (status === "ACTION_REQUIRED") {
    return "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300";
  }
  return "border-[var(--border)] bg-[var(--surface-secondary)] text-[var(--muted-foreground)]";
}

export function AdminPersonalInformationPanel({
  userId,
  initialData,
  canViewDocument = true,
  canReviewDocument = false,
}: {
  userId: string;
  initialData: AdminPersonalInfoData;
  canViewDocument?: boolean;
  canReviewDocument?: boolean;
}) {
  const [data, setData] = useState(initialData);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewStatus, setReviewStatus] = useState<"REJECTED" | "ACTION_REQUIRED">("REJECTED");
  const [statusReason, setStatusReason] = useState("");
  const [pending, startTransition] = useTransition();

  function reviewDocument(status: "VERIFIED" | "REJECTED" | "ACTION_REQUIRED", reason?: string) {
    startTransition(async () => {
      try {
        const response = await fetch(
          `/api/v1/admin/users/${userId}/identity-document`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              status,
              statusReason: reason,
              submissionId: data.identityDocument?.submissionId,
            }),
          },
        );
        const result = (await response.json().catch(() => null)) as
          | { success: true; data: AdminPersonalInfoData }
          | { success: false; error?: { message?: string } }
          | null;
        if (!response.ok || !result?.success) {
          const message =
            result && !result.success && result.error?.message
              ? result.error.message
              : "Unable to review the identity document.";
          throw new Error(message);
        }

        setData(result.data);
        setReviewOpen(false);
        setStatusReason("");
        toast.success(
          status === "VERIFIED"
            ? "Identity document verified."
            : status === "ACTION_REQUIRED"
              ? "Additional information requested."
              : "Identity document rejected.",
        );
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Unable to review the identity document.",
        );
      }
    });
  }

  const emergency = data.emergencyContact;

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h2 className="text-sm font-medium text-muted-foreground">Personal information</h2>
          <p className="mt-1 text-xs text-[var(--muted-foreground)]">Account settings record</p>
        </div>
        <span
          className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${statusClasses(data.identityStatus)}`}
        >
          Identity: {data.identityStatus.replace(/_/g, " ").toLowerCase()}
        </span>
      </div>

      <dl className="grid grid-cols-1 gap-x-6 gap-y-4 py-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <dt className="text-xs text-[var(--muted-foreground)]">Legal name</dt>
          <dd className="mt-1 font-medium">{displayValue(data.legalName)}</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--muted-foreground)]">Preferred first name</dt>
          <dd className="mt-1 font-medium">{displayValue(data.preferredFirstName)}</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--muted-foreground)]">Email address</dt>
          <dd className="mt-1 break-all font-medium">{displayValue(data.email)}</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--muted-foreground)]">Phone number</dt>
          <dd className="mt-1 font-medium">{displayValue(data.phone)}</dd>
        </div>
      </dl>

      <div className="grid grid-cols-1 gap-5 border-t border-[var(--border-subtle)] py-5 text-sm md:grid-cols-3">
        <div>
          <h3 className="text-xs font-medium text-[var(--muted-foreground)]">Residential address</h3>
          <p className="mt-2 whitespace-pre-line leading-6">{formatAddress(data.residentialAddress)}</p>
        </div>
        <div>
          <h3 className="text-xs font-medium text-[var(--muted-foreground)]">Postal address</h3>
          <p className="mt-2 whitespace-pre-line leading-6">
            {data.sameAsResidential
              ? formatAddress(data.residentialAddress)
              : formatAddress(data.postalAddress)}
          </p>
          {data.sameAsResidential && (
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">Same as residential</p>
          )}
        </div>
        <div>
          <h3 className="text-xs font-medium text-[var(--muted-foreground)]">Emergency contact</h3>
          {emergency ? (
            <div className="mt-2 space-y-1 leading-6">
              <p className="font-medium">{displayValue(emergency.name)}</p>
              <p>{displayValue(emergency.relationship)}</p>
              <p>{displayValue(`${emergency.countryCode} ${emergency.phoneNumber}`)}</p>
              <p className="break-all">{displayValue(emergency.email)}</p>
              <p>{displayValue(emergency.preferredLanguage)}</p>
            </div>
          ) : (
            <p className="mt-2">Not provided</p>
          )}
        </div>
      </div>

      <div className="border-t border-[var(--border-subtle)] pt-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="min-w-0">
            <h3 className="text-xs font-medium text-[var(--muted-foreground)]">Identity document</h3>
            {data.identityDocument ? (
              <div className="mt-2 text-sm">
                <p className="truncate font-medium">{data.identityDocument.fileName}</p>
                <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                  {data.identityDocument.documentType.replace(/_/g, " ")} · Uploaded{" "}
                  <span suppressHydrationWarning>
                    {new Date(data.identityDocument.uploadedAt).toLocaleDateString("en-US")}
                  </span>
                </p>
                {data.identityDocument.statusReason && (
                  <p className="mt-2 text-xs text-rose-600 dark:text-rose-300">
                    {data.identityDocument.statusReason}
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-2 text-sm">Not uploaded</p>
            )}
          </div>

          {data.identityDocument && canViewDocument && (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <a
                href={data.identityDocument.previewUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded-full border border-[var(--border)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-secondary)]"
              >
                View document
              </a>
              {data.identityStatus === "PENDING_REVIEW" && canReviewDocument && (
                <>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => reviewDocument("VERIFIED")}
                    className="rounded-full bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    Verify
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      setReviewStatus("ACTION_REQUIRED");
                      setStatusReason("");
                      setReviewOpen(true);
                    }}
                    className="rounded-full border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                  >
                    Request information
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      setReviewStatus("REJECTED");
                      setStatusReason("");
                      setReviewOpen(true);
                    }}
                    className="rounded-full border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                  >
                    Reject
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {reviewOpen && (
        <ModalOverlay
          className="fixed inset-0 z-999 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs animate-in fade-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="identity-review-title"
          onMouseDown={() => !pending && setReviewOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-xl"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <h2 id="identity-review-title" className="text-lg font-medium">
              {reviewStatus === "ACTION_REQUIRED" ? "Request additional information" : "Reject identity document"}
            </h2>
            <label className="mt-4 block text-xs font-medium text-[var(--muted-foreground)]">
              {reviewStatus === "ACTION_REQUIRED" ? "What information is needed?" : "Rejection reason"}
              <textarea
                value={statusReason}
                onChange={(event) => setStatusReason(event.target.value)}
                rows={4}
                maxLength={500}
                className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-secondary)] p-3 text-sm font-normal text-muted-foreground outline-none focus:border-rose-400"
              />
            </label>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={() => setReviewOpen(false)}
                className="rounded-full border border-[var(--border)] px-4 py-2 text-xs font-medium disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={pending || !statusReason.trim()}
                onClick={() => reviewDocument(reviewStatus, statusReason)}
                className="rounded-full bg-rose-600 px-4 py-2 text-xs font-medium text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {pending ? "Saving..." : reviewStatus === "ACTION_REQUIRED" ? "Request information" : "Reject document"}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}
    </section>
  );
}
