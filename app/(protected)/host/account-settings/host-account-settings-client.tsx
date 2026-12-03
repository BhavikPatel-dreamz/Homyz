"use client";

import React from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/i18n/language-context";
import { Container } from "@/components/ui/container";
import {
  SettingsSectionCard,
  SettingsHelpCard,
  CreditCardIcon,
  ReceiptTaxIcon,
  BarChartReportsIcon,
  ExternalLinkIcon,
} from "@/components/host/account-settings";

export function HostAccountSettingsClient({ isAdmin }: { isAdmin: boolean }) {
  const { t } = useLanguage();

  return (
    <Container className="max-w-6xl px-4 sm:px-6 py-6 sm:py-10">
      {/* Top Banner / Welcome Row */}
      <div className="mb-8 flex flex-col gap-4 border-b border-zinc-200/80 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-medium tracking-tight text-[#1F1F1F] sm:text-3xl">
              {t("host_settings_page_title", "Host Account Settings")}
            </h1>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
              {isAdmin
                ? t("host_settings_role_admin_hosting", "Admin (Hosting Mode)")
                : t("host_settings_role_host", "Host")}
            </span>
          </div>
          <p className="mt-1.5 text-sm text-[#727272] sm:text-base max-w-2xl">
            {t(
              "host_settings_page_subtitle",
              "Manage your payout methods, taxpayer information, Saudi VAT documents, and earnings reports.",
            )}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <Link
            href="/host/earnings"
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-4 py-2 text-xs sm:text-sm font-medium text-zinc-800 shadow-2xs hover:bg-zinc-50 transition-colors"
          >
            <span>{t("host_settings_view_earnings_hub", "View Earnings Hub")}</span>
            <ExternalLinkIcon size={14} className="text-zinc-500" />
          </Link>
        </div>
      </div>

      {/* Main 3 Section Cards Grid */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {/* 1. Payout Settings */}
        <SettingsSectionCard
          title={t("host_settings_nav_payouts", "Payout Settings")}
          description={t(
            "host_settings_card_payouts_desc",
            "Manage payout methods, bank accounts, and payout routing rules.",
          )}
          href="/host/account-settings/payouts"
          icon={<CreditCardIcon size={24} className="text-zinc-900" />}
          badge={t("host_settings_card_payouts_badge", "How You Get Paid")}
          badgeVariant="success"
          footerNote={t("host_settings_nav_payouts_desc", "Bank accounts & payout routing")}
          actionLabel={t("host_settings_view_settings_action", "View settings")}
        />

        {/* 2. Tax Information */}
        <SettingsSectionCard
          title={t("host_settings_nav_taxes", "Tax Information")}
          description={t(
            "host_settings_card_taxes_desc",
            "Manage taxpayer profiles, Saudi VAT registration, and tax documents.",
          )}
          href="/host/account-settings/taxes"
          icon={<ReceiptTaxIcon size={24} className="text-zinc-900" />}
          badge={t("host_settings_card_taxes_badge", "ZATCA Taxpayers")}
          badgeVariant="info"
          footerNote={t("host_settings_card_taxes_footer", "Taxpayers & Saudi VAT documents")}
          actionLabel={t("host_settings_view_settings_action", "View settings")}
        />

        {/* 3. Earnings Reports & Documents */}
        <SettingsSectionCard
          title={t("host_settings_card_reports_title", "Earnings Reports & Documents")}
          description={t(
            "host_settings_card_reports_desc",
            "View monthly and annual earnings statements and download financial reports.",
          )}
          href="/host/account-settings/earnings-reports"
          icon={<BarChartReportsIcon size={24} className="text-zinc-900" />}
          badge={t("host_settings_card_reports_badge", "Financial Ledger")}
          badgeVariant="neutral"
          footerNote={t("host_settings_nav_reports_desc", "Monthly & annual statements")}
          actionLabel={t("host_settings_view_reports_action", "View reports")}
        />
      </div>

      {/* Helpful Guidance Footer Card */}
      <div className="mt-10">
        <SettingsHelpCard
          title={t(
            "host_settings_help_title",
            "Looking for property listing settings or guest profile settings?",
          )}
          description={t(
            "host_settings_help_desc",
            "Host Account Settings manages your account-wide financial, tax, and hosting policies. To adjust listing pricing, house rules, or property-level taxes, navigate to Your Listings. To update personal identity or guest profile details, switch to Traveling mode.",
          )}
          links={[
            { label: t("host_settings_help_link_listings", "Go to Your Listings"), href: "/host/listings" },
            { label: t("host_settings_help_link_profile", "Switch to Traveling Profile"), href: "/profile" },
            { label: t("host_settings_help_link_support", "Visit Host Help & Resolution Center"), href: "/host/support" },
          ]}
        />
      </div>
    </Container>
  );
}
