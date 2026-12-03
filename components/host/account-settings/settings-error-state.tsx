"use client";

import React from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/i18n/language-context";
import { AlertTriangleIcon } from "./icons";

export interface SettingsErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  backHref?: string;
  className?: string;
}

export function SettingsErrorState({
  title,
  message,
  onRetry,
  backHref = "/host/account-settings",
  className = "",
}: SettingsErrorStateProps) {
  const { t } = useLanguage();
  const resolvedTitle = title || t("host_settings_err_default_title", "Unable to load settings");
  const resolvedMessage =
    message ||
    t(
      "host_settings_err_default_message",
      "An error occurred while loading this section. Please try again or return to settings.",
    );

  return (
    <div
      role="alert"
      className={`rounded-3xl border border-rose-200 bg-rose-50/70 p-6 sm:p-8 text-center ${className}`}
    >
      <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
        <AlertTriangleIcon size={24} />
      </div>
      <h3 className="mt-4 text-base font-medium text-rose-950 sm:text-lg">
        {resolvedTitle}
      </h3>
      <p className="mx-auto mt-1.5 max-w-md text-xs sm:text-sm text-rose-800 leading-relaxed">
        {resolvedMessage}
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-full bg-rose-900 px-5 py-2.5 text-xs sm:text-sm font-medium text-white hover:bg-rose-950 transition-colors"
          >
            {t("host_today_error_try_again", "Try again")}
          </button>
        )}
        {backHref && (
          <Link
            href={backHref}
            className="rounded-full border border-rose-300 bg-white px-5 py-2.5 text-xs sm:text-sm font-medium text-rose-900 hover:bg-rose-50 transition-colors"
          >
            {t("host_settings_err_return_btn", "Return to settings")}
          </Link>
        )}
      </div>
    </div>
  );
}

