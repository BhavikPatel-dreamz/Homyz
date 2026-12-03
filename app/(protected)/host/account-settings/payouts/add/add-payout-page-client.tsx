"use client";

import React from "react";
import { useLanguage } from "@/lib/i18n/language-context";
import { Container } from "@/components/ui/container";
import {
  SettingsPageHeader,
  HostSettingsNavigation,
  SettingsHelpCard,
  BuildingBankIcon,
} from "@/components/host/account-settings";
import { AddPayoutMethodWizard } from "@/components/host/account-settings/add-payout-method-wizard";

export function AddPayoutPageClient() {
  const { t } = useLanguage();

  return (
    <Container className="max-w-6xl px-4 sm:px-6 py-6 sm:py-10">
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-4 lg:gap-8">
        <aside className="lg:col-span-1">
          <HostSettingsNavigation className="sticky top-24" />
        </aside>

        <section className="min-w-0 lg:col-span-3">
          <SettingsPageHeader
            title={t("host_settings_payouts_add_card_title", "Add Payout Method")}
            subtitle={t(
              "host_settings_add_payout_subtitle",
              "Connect a Saudi commercial bank account to receive reservation earnings in SAR via SAMA SARIE.",
            )}
            backHref="/host/account-settings/payouts"
            backLabel={t("host_settings_back_to_payouts", "Back to Payout Settings")}
            breadcrumbs={[
              { label: t("host_settings_nav_payouts", "Payout Settings"), href: "/host/account-settings/payouts" },
              { label: t("host_settings_add_payout_crumb", "Add Method") },
            ]}
            badge={t("host_settings_badge_sama_sarie", "SAMA SARIE")}
            badgeVariant="neutral"
          />

          {/* 5-Step Wizard */}
          <AddPayoutMethodWizard />

          <div className="mt-8">
            <SettingsHelpCard
              title={t("host_settings_supported_banks_title", "Supported Saudi Financial Institutions")}
              description={t(
                "host_settings_supported_banks_desc",
                "Al Rajhi Bank, Saudi National Bank (SNB), Riyad Bank, Alinma Bank, Banque Saudi Fransi, SAB (Saudi Awwal Bank), Bank AlJazira, Saudi Investment Bank, Bank AlBilad, Arab National Bank, Gulf International Bank, Emirates NBD KSA.",
              )}
              icon={<BuildingBankIcon size={20} />}
            />
          </div>
        </section>
      </div>
    </Container>
  );
}
