"use client";

import Link from "next/link";
import { useLanguage } from "@/lib/i18n/language-context";
import { useFooter } from "@/components/footer/footer-provider";
import { Footer } from "@/components/dashboard/footer";
import {
  DEFAULT_FOOTER_DISPLAY_SETTINGS,
  resolveEffectiveCopyrightText,
} from "@/lib/cms/footer-config";

/** A quiet workspace footer used by the host reporting dashboard, dynamically governed by CMS settings. */
export function HostDashboardFooter() {
  const { t } = useLanguage();
  const { footerConfig } = useFooter();

  const ds = footerConfig.displaySettings ?? DEFAULT_FOOTER_DISPLAY_SETTINGS;

  if (ds.footerVisible === false || ds.hostEnabled === false || ds.hostMode === "hidden") {
    return null;
  }

  if (ds.hostMode === "full_footer") {
    return <Footer surface="HOST" />;
  }

  const companyName = footerConfig.companyName?.trim() || "Homyz";
  const copyrightLabel =
    ds.showCopyright === false
      ? null
      : footerConfig.autoCopyrightYear
        ? `© ${new Date().getFullYear()} ${companyName}`
        : footerConfig.companyName && footerConfig.companyName !== "Homyz Inc."
          ? resolveEffectiveCopyrightText(footerConfig)
          : "© 2026 Homyz";

  return (
    <footer className="w-full border-t border-zinc-200 bg-white">
      <div className="mx-auto flex w-full max-w-[1600px] flex-col items-start gap-2 px-4 py-5 text-sm text-[#727272] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-5 sm:px-6 lg:px-8">
        {copyrightLabel ? <span className="text-sm">{copyrightLabel}</span> : <span />}
        <nav aria-label={t("host_dash_footer_aria", "Dashboard support links")} className="flex items-center gap-4">
          <Link href="/help" className="transition hover:text-[#1F1F1F]">
            {t("host_dash_footer_help", "Help Centre")}
          </Link>
          <Link href="/host/today" className="transition hover:text-[#1F1F1F]">
            {t("host_dash_footer_workspace", "Host workspace")}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
