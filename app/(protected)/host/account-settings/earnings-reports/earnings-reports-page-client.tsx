"use client";

import React from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/i18n/language-context";
import { Container } from "@/components/ui/container";
import type { HostEarningsReportsLandingData } from "@/services/host-reporting.service";
import {
  SettingsPageHeader,
  HostSettingsNavigation,
  SettingsHelpCard,
  EarningsReportsManager,
  ExternalLinkIcon,
} from "@/components/host/account-settings";

export function EarningsReportsPageClient({
  initialData,
  hostId,
}: {
  initialData: HostEarningsReportsLandingData;
  hostId: string;
}) {
  const { t } = useLanguage();

  return (
    <Container className="max-w-6xl px-4 sm:px-6 py-6 sm:py-10">
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-4 lg:gap-8">
        {/* Left Navigation Sidebar */}
        <aside className="lg:col-span-1">
          <HostSettingsNavigation className="sticky top-24" />
        </aside>

        {/* Main Content Area */}
        <section className="min-w-0 lg:col-span-3">
          <SettingsPageHeader
            title={t("host_settings_card_reports_title", "Earnings Reports & Documents")}
            subtitle={t(
              "host_settings_reports_page_subtitle",
              "Access authoritative monthly statements, yearly accounting summaries, and downloadable PDF/CSV reports.",
            )}
            breadcrumbs={[{ label: t("host_settings_nav_reports", "Earnings Reports") }]}
            badge={t("host_settings_reports_page_badge", "Authoritative Engine")}
            badgeVariant="success"
            actions={
              <Link
                href="/host/earnings/reports"
                className="inline-flex items-center gap-1.5 rounded-full bg-zinc-950 px-4 py-2 text-xs sm:text-sm font-medium text-white hover:bg-zinc-800 transition-colors shadow-xs"
              >
                <span>{t("host_settings_reports_full_hub_btn", "Full Reports Hub")}</span>
                <ExternalLinkIcon size={14} />
              </Link>
            }
          />

          {/* Interactive Reports & Statements Manager */}
          <EarningsReportsManager initialData={initialData} hostId={hostId} />

          {/* Help & Compliance Card */}
          <div className="mt-8">
            <SettingsHelpCard
              title={t("host_settings_reports_help_title", "Report Format & Accounting Retention Policy")}
              description={t(
                "host_settings_reports_help_desc",
                "Financial statements are computed directly from finalized booking settlement ledgers. Figures reconcile down to the halala/cent. Reports remain available indefinitely in your host archive and are suitable for ZATCA VAT auditing and personal tax filings.",
              )}
              links={[
                { label: t("host_settings_reports_help_tx", "Inspect Full Transaction Ledger"), href: "/host/earnings/transactions" },
                { label: t("host_settings_reports_help_tax", "Review Tax Information & Invoices"), href: "/host/account-settings/taxes" },
                { label: t("host_settings_reports_help_payouts", "Manage Payout Methods & Routing"), href: "/host/account-settings/payouts" },
              ]}
            />
          </div>
        </section>
      </div>
    </Container>
  );
}
