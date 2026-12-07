"use client";

import Link from "next/link";
import { HostHeader } from "@/components/host/host-header";
import { Container } from "@/components/ui/container";
import { useLanguage } from "@/lib/i18n/language-context";

export function CoHostClient() {
  const { t } = useLanguage();

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#1F1F1F]">
      <HostHeader />
      <main className="flex-1 py-10 sm:py-16">
        <Container>
          <div className="mx-auto max-w-3xl space-y-8 text-center">
            <div className="inline-flex size-16 items-center justify-center rounded-full bg-amber-100 text-3xl">
              🗝️
            </div>
            <div className="space-y-3">
              <h1>
                {t("host_cohost_hub_title", "Manage Co-Hosting")}
              </h1>
              <p className="text-sm sm:text-base text-zinc-600 max-w-md mx-auto">
                {t("host_cohost_hub_description", "Invite a trusted collaborator from each listing's Co-hosts section. Invitations remain inactive until the recipient accepts them.")}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
              <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-5 space-y-2">
                <span className="text-2xl" aria-hidden="true">💬</span>
                <h3 className="text-sm font-medium text-[#1F1F1F]">
                  {t("host_cohost_feature_comm_title", "Guest Communication")}
                </h3>
                <p className="text-xs text-[#727272]">
                  {t("host_cohost_hub_access_description", "Accepted co-hosts can access the listings assigned to them under the current Homyz access policy.")}
                </p>
              </div>
              <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-5 space-y-2">
                <span className="text-2xl" aria-hidden="true">🧹</span>
                <h3 className="text-sm font-medium text-[#1F1F1F]">
                  {t("host_cohost_hub_invitation_title", "Listing-specific invitations")}
                </h3>
                <p className="text-xs text-[#727272]">
                  {t("host_cohost_hub_invitation_description", "Choose a listing, send a secure email or SMS invitation, and track whether it is pending or accepted.")}
                </p>
              </div>
              <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-5 space-y-2">
                <span className="text-2xl" aria-hidden="true">📈</span>
                <h3 className="text-sm font-medium text-[#1F1F1F]">
                  {t("host_cohost_hub_owner_title", "Owner-controlled access")}
                </h3>
                <p className="text-xs text-[#727272]">
                  {t("host_cohost_hub_owner_description", "Only the listing owner can invite or remove a co-host. An invitation does not grant access before acceptance.")}
                </p>
              </div>
            </div>

            <div>
              <Link
                href="/host/listings"
                className="inline-flex rounded-full bg-[#1F1F1F] text-white px-8 py-3.5 text-sm font-medium hover:bg-zinc-800 transition-colors"
              >
                {t("host_cohost_hub_choose_listing", "Choose a listing")}
              </Link>
            </div>
          </div>
        </Container>
      </main>
    </div>
  );
}
