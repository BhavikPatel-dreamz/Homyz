"use client";

import React from "react";
import { useLanguage } from "@/lib/i18n/language-context";
import { Container } from "@/components/ui/container";
import type { HostPayoutMethod } from "@/services/payout.service";
import type { PayoutRoutingRuleDTO } from "@/services/payout-routing.service";
import {
  SettingsPageHeader,
  HostSettingsNavigation,
  SettingsHelpCard,
  PayoutRoutingManager,
} from "@/components/host/account-settings";

export function RoutingRulesPageClient({
  hostId,
  defaultPayoutMethod,
  listings,
  initialRules,
}: {
  hostId: string;
  defaultPayoutMethod: HostPayoutMethod | null;
  listings: Array<{ id: string; title: string; city: string | null }>;
  initialRules: PayoutRoutingRuleDTO[];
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
            title={t("host_settings_routing_page_title", "Payout Routing Rules")}
            subtitle={t(
              "host_settings_routing_page_subtitle",
              "Configure split payouts, route earnings from specific listings to different bank accounts, and set co-host revenue shares.",
            )}
            backHref="/host/account-settings/payouts"
            backLabel={t("host_settings_back_to_payouts", "Back to Payout Settings")}
            breadcrumbs={[
              { label: t("host_settings_nav_payouts", "Payout Settings"), href: "/host/account-settings/payouts" },
              { label: t("host_settings_routing_crumb", "Routing Rules") },
            ]}
          />

          <PayoutRoutingManager
            hostId={hostId}
            defaultPayoutMethod={defaultPayoutMethod}
            listings={listings}
            initialRules={initialRules}
          />

          <div className="mt-8">
            <SettingsHelpCard
              title={t("host_settings_routing_help_title", "Need to add a co-host to a property?")}
              description={t(
                "host_settings_routing_help_desc",
                "Co-hosts must be invited and accept their co-hosting invitation for the listing. Once they add a verified payout method, you can allocate a percentage of booking payouts directly to them.",
              )}
              links={[{ label: t("host_settings_manage_cohosts", "Manage Co-Hosts"), href: "/host/co-host" }]}
            />
          </div>
        </section>
      </div>
    </Container>
  );
}
