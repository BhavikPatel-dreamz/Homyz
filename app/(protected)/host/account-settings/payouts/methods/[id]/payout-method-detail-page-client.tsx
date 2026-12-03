"use client";

import React from "react";
import { useLanguage } from "@/lib/i18n/language-context";
import { Container } from "@/components/ui/container";
import type { HostPayoutMethod } from "@/services/payout.service";
import {
  SettingsPageHeader,
  HostSettingsNavigation,
  SettingsHelpCard,
  BuildingBankIcon,
} from "@/components/host/account-settings";
import { PayoutMethodDetailClient } from "@/components/host/account-settings/payout-method-detail-client";

export function PayoutMethodDetailPageClient({ method }: { method: HostPayoutMethod }) {
  const { t } = useLanguage();

  return (
    <Container className="max-w-6xl px-4 sm:px-6 py-6 sm:py-10">
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-4 lg:gap-8">
        <aside className="lg:col-span-1">
          <HostSettingsNavigation className="sticky top-24" />
        </aside>

        <section className="min-w-0 lg:col-span-3">
          <SettingsPageHeader
            title={method.bankName}
            subtitle={t(
              "host_settings_method_detail_subtitle",
              "Account details, permitted edits, and verification status for this payout destination.",
            )}
            backHref="/host/account-settings/payouts"
            backLabel={t("host_settings_back_to_payouts", "Back to Payout Settings")}
            breadcrumbs={[
              { label: t("host_settings_nav_payouts", "Payout Settings"), href: "/host/account-settings/payouts" },
              { label: method.bankName },
            ]}
          />

          <PayoutMethodDetailClient initialMethod={method} />

          <div className="mt-8">
            <SettingsHelpCard
              title={t("host_settings_method_detail_help_title", "Updating Account Details")}
              description={t(
                "host_settings_method_detail_help_desc",
                "Under SAMA financial compliance regulations, bank account numbers cannot be directly edited. To update your banking institution or account number, add a new payout method and designate it as your default.",
              )}
              icon={<BuildingBankIcon size={20} />}
            />
          </div>
        </section>
      </div>
    </Container>
  );
}
