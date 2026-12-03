"use client";

import React from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/i18n/language-context";
import { Container } from "@/components/ui/container";
import type {
  HostTaxpayerProfileDTO,
  HostVatRegistrationDTO,
  HostTaxDocumentDTO,
} from "@/services/host-tax.service";
import {
  SettingsPageHeader,
  HostSettingsNavigation,
  SettingsHelpCard,
  TaxpayerManager,
  TaxDocumentsManager,
  ReceiptTaxIcon,
  FileTextIcon,
} from "@/components/host/account-settings";

export function TaxesPageClient({
  hostId,
  currentTab,
  profile,
  vatRegistrations,
  documents,
  isVerified,
}: {
  hostId: string;
  currentTab: "taxpayers" | "documents";
  profile: HostTaxpayerProfileDTO | null;
  vatRegistrations: HostVatRegistrationDTO[];
  documents: HostTaxDocumentDTO[];
  isVerified: boolean;
}) {
  const { t } = useLanguage();

  const badgeText = isVerified
    ? t("host_settings_taxes_badge_verified", "Tax Status Verified")
    : profile
    ? t("host_settings_taxes_badge_submitted", "Profile Submitted")
    : t("host_settings_taxes_badge_setup", "Setup Required");

  return (
    <Container className="max-w-6xl px-4 sm:px-6 py-6 sm:py-10">
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-4 lg:gap-8">
        <aside className="lg:col-span-1">
          <HostSettingsNavigation className="sticky top-24" />
        </aside>

        <section className="min-w-0 lg:col-span-3">
          <SettingsPageHeader
            title={t("host_settings_nav_taxes", "Tax Information")}
            subtitle={t(
              "host_settings_taxes_page_subtitle",
              "Manage your legal taxpayer entity, Saudi ZATCA VAT registration, and download annual tax reporting documents.",
            )}
            breadcrumbs={[{ label: t("host_settings_nav_taxes", "Tax Information") }]}
            badge={badgeText}
            badgeVariant={isVerified ? "success" : profile ? "warning" : "info"}
          />

          {/* Airbnb-style Tab Controls */}
          <div className="mb-8 flex items-center border-b border-zinc-200">
            <Link
              href="/host/account-settings/taxes?tab=taxpayers"
              className={`inline-flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-medium transition-colors ${
                currentTab === "taxpayers"
                  ? "border-zinc-950 text-zinc-950 font-medium"
                  : "border-transparent text-zinc-500 hover:border-zinc-300 hover:text-zinc-800"
              }`}
            >
              <ReceiptTaxIcon size={18} />
              <span>{t("host_settings_taxes_tab_taxpayers", "Taxpayers")}</span>
              {profile && (
                <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600">
                  1
                </span>
              )}
            </Link>

            <Link
              href="/host/account-settings/taxes?tab=documents"
              className={`inline-flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-medium transition-colors ${
                currentTab === "documents"
                  ? "border-zinc-950 text-zinc-950 font-medium"
                  : "border-transparent text-zinc-500 hover:border-zinc-300 hover:text-zinc-800"
              }`}
            >
              <FileTextIcon size={18} />
              <span>{t("host_settings_taxes_tab_documents", "Tax Documents")}</span>
              {documents.length > 0 && (
                <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600">
                  {documents.length}
                </span>
              )}
            </Link>
          </div>

          {/* Tab Content */}
          {currentTab === "taxpayers" ? (
            <TaxpayerManager
              hostId={hostId}
              initialProfile={profile}
              initialVatRegistrations={vatRegistrations}
            />
          ) : (
            <TaxDocumentsManager
              hostId={hostId}
              initialDocuments={documents}
            />
          )}

          {/* Help Card */}
          <div className="mt-10">
            <SettingsHelpCard
              title={t("host_settings_taxes_help_title", "Understanding Host Tax Requirements in Saudi Arabia")}
              description={t(
                "host_settings_taxes_help_desc",
                "Hosts operating as commercial businesses or exceeding the ZATCA mandatory VAT threshold (375,000 SAR annual revenue) are required to collect and remit 15% VAT. Platform-managed tourist occupancy taxes are remitted automatically by Homyz on behalf of eligible properties.",
              )}
              links={[
                { label: t("host_settings_taxes_help_guidelines", "Taxpayer Guidelines"), href: "/host/account-settings/taxes?tab=taxpayers" },
                { label: t("host_settings_taxes_help_annual", "Annual Documents"), href: "/host/account-settings/taxes?tab=documents" },
                { label: t("host_settings_taxes_help_reports", "Earnings Reports Hub"), href: "/host/earnings/reports" },
              ]}
            />
          </div>
        </section>
      </div>
    </Container>
  );
}
