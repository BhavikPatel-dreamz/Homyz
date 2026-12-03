"use client";

import React from "react";
import { useLanguage } from "@/lib/i18n/language-context";
import { Container } from "@/components/ui/container";
import type {
  HostTaxpayerProfileDTO,
  HostVatRegistrationDTO,
} from "@/services/host-tax.service";
import {
  SettingsPageHeader,
  HostSettingsNavigation,
  SettingsHelpCard,
  TaxpayerManager,
} from "@/components/host/account-settings";

export function TaxpayersPageClient({
  hostId,
  profile,
  vatRegistrations,
  isVerified,
}: {
  hostId: string;
  profile: HostTaxpayerProfileDTO | null;
  vatRegistrations: HostVatRegistrationDTO[];
  isVerified: boolean;
}) {
  const { t } = useLanguage();

  const badgeText = isVerified
    ? t("host_settings_taxpayers_badge_verified", "Verified Taxpayer")
    : profile
    ? t("host_settings_taxpayers_badge_review", "Under Review")
    : t("host_badge_action_required", "Action required");

  return (
    <Container className="max-w-6xl px-4 sm:px-6 py-6 sm:py-10">
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-4 lg:gap-8">
        <aside className="lg:col-span-1">
          <HostSettingsNavigation className="sticky top-24" />
        </aside>

        <section className="min-w-0 lg:col-span-3">
          <SettingsPageHeader
            title={t("host_settings_tax_docs_help_taxpayer", "Taxpayer Information")}
            subtitle={t(
              "host_settings_taxpayers_page_subtitle",
              "Manage your legal entity, Saudi National ID/Iqama/CR numbers, and ZATCA VAT registration details.",
            )}
            backHref="/host/account-settings/taxes"
            backLabel={t("host_settings_back_to_taxes", "Back to Tax Information")}
            breadcrumbs={[
              { label: t("host_settings_nav_taxes", "Tax Information"), href: "/host/account-settings/taxes" },
              { label: t("host_settings_taxes_tab_taxpayers", "Taxpayers") },
            ]}
            badge={badgeText}
            badgeVariant={isVerified ? "success" : profile ? "warning" : "info"}
          />

          <TaxpayerManager
            hostId={hostId}
            initialProfile={profile}
            initialVatRegistrations={vatRegistrations}
          />

          <div className="mt-8">
            <SettingsHelpCard
              title={t("host_settings_taxpayers_help_title", "Need assistance with tax certificates?")}
              description={t(
                "host_settings_taxpayers_help_desc",
                "Review Saudi ZATCA guidelines for electronic invoicing and VAT registration requirements for hospitality and short-term rentals.",
              )}
              links={[
                { label: t("host_settings_taxpayers_help_docs", "View Tax Documents"), href: "/host/account-settings/taxes?tab=documents" },
                { label: t("host_settings_taxpayers_help_hub", "Back to Tax Hub"), href: "/host/account-settings/taxes" },
              ]}
            />
          </div>
        </section>
      </div>
    </Container>
  );
}
