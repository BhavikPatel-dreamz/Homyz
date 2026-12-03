"use client";

import React from "react";
import { useLanguage } from "@/lib/i18n/language-context";
import { Container } from "@/components/ui/container";
import type { HostTaxDocumentDTO } from "@/services/host-tax.service";
import {
  SettingsPageHeader,
  HostSettingsNavigation,
  SettingsHelpCard,
  TaxDocumentsManager,
} from "@/components/host/account-settings";

export function TaxDocumentsPageClient({
  hostId,
  documents,
}: {
  hostId: string;
  documents: HostTaxDocumentDTO[];
}) {
  const { t } = useLanguage();

  return (
    <Container className="max-w-6xl px-4 sm:px-6 py-6 sm:py-10">
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-4 lg:gap-8">
        <aside className="lg:col-span-1">
          <HostSettingsNavigation className="sticky top-24" />
        </aside>

        <section className="min-w-0 lg:col-span-3">
          <SettingsPageHeader
            title={t("host_settings_taxes_tab_documents", "Tax Documents")}
            subtitle={t(
              "host_settings_tax_docs_page_subtitle",
              "Download annual earnings summaries, VAT reports, and reservation tax invoices for accounting.",
            )}
            backHref="/host/account-settings/taxes"
            backLabel={t("host_settings_back_to_taxes", "Back to Tax Information")}
            breadcrumbs={[
              { label: t("host_settings_nav_taxes", "Tax Information"), href: "/host/account-settings/taxes" },
              { label: t("host_settings_taxes_tab_documents", "Tax Documents") },
            ]}
            badge={
              documents.length > 0
                ? t("host_settings_tax_docs_badge_available", { count: documents.length }, "{count} Available")
                : t("host_settings_tax_docs_badge_none", "No Documents")
            }
            badgeVariant={documents.length > 0 ? "info" : "neutral"}
          />

          <TaxDocumentsManager hostId={hostId} initialDocuments={documents} />

          <div className="mt-8">
            <SettingsHelpCard
              title={t("host_settings_tax_docs_help_title", "Official Tax Reporting")}
              description={t(
                "host_settings_tax_docs_help_desc",
                "Homyz provides annual gross summary reports and booking tax breakdown invoices. For detailed transaction spreadsheets and monthly reports, visit the Earnings Reports Hub.",
              )}
              links={[
                { label: t("host_settings_taxes_help_reports", "Earnings Reports Hub"), href: "/host/earnings/reports" },
                { label: t("host_settings_tax_docs_help_taxpayer", "Taxpayer Information"), href: "/host/account-settings/taxes?tab=taxpayers" },
              ]}
            />
          </div>
        </section>
      </div>
    </Container>
  );
}
