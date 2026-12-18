"use client";

import Link from "next/link";
import { AppHeader } from "@/components/dashboard/app-header";
import { Footer } from "@/components/dashboard/footer";
import { Container } from "@/components/ui/container";
import { useLanguage } from "@/lib/i18n/language-context";

export function HelpClient() {
  const { t } = useLanguage();

  const helpCategories = [
    {
      title: t("help_cat_booking_title", "Booking & Reservations"),
      description: t("help_cat_booking_desc", "How to search, reserve, change, or cancel your reservations."),
      icon: "📅",
      link: "/profile/tab/upcoming",
    },
    {
      title: t("help_cat_payments_title", "Payments & Refunds"),
      description: t("help_cat_payments_desc", "Understanding pricing, fees, payment methods, and refund policies."),
      icon: "💳",
      link: "/profile-management",
    },
    {
      title: t("help_cat_account_title", "Your Account & Profile"),
      description: t("help_cat_account_desc", "Manage your credentials, preferences, notifications, and identity."),
      icon: "👤",
      link: "/profile",
    },
    {
      title: t("help_cat_hosting_title", "Hosting on Homyz"),
      description: t("help_cat_hosting_desc", "Getting started as a host, managing listings, and host safety."),
      icon: "🏠",
      link: "/host/listings",
    },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#1F1F1F]">
      <AppHeader showBottomBorder />
      <main className="flex-1">
        <section className="bg-gradient-to-br from-[#f7f7f7] via-white to-[#eef2ff] py-14 sm:py-20">
          <Container>
            <div className="mx-auto max-w-4xl">
              <p className="text-sm font-semibold uppercase tracking-[0.18em] text-neutral-600">Homyz Help Center</p>
              <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
                {t("help_hero_title", "How can we help you?")}
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-7 text-[#727272]">
                {t("help_hero_desc", "Explore popular topics, browse guides, or get in touch with our 24/7 customer support team.")}
              </p>
              <form action="/help/search" className="mt-8 flex max-w-2xl gap-2 rounded-full bg-white p-2 shadow-[0_8px_30px_rgba(0,0,0,0.12)]" role="search">
                <label className="sr-only" htmlFor="legacy-help-search">{t("help_search_label", "Search help")}</label>
                <input className="min-w-0 flex-1 rounded-full px-4 py-2 outline-none focus-visible:outline-2 focus-visible:outline-neutral-950" id="legacy-help-search" minLength={2} name="q" placeholder={t("help_search_placeholder", "Search articles and guidance")} required />
                <button className="rounded-full bg-neutral-950 px-5 py-2 text-sm font-semibold text-white hover:bg-neutral-700" type="submit">{t("help_search_button", "Search")}</button>
              </form>
              <div className="mt-6 grid max-w-2xl gap-3 sm:grid-cols-2">
                <Link className="rounded-2xl border border-neutral-200 bg-white p-4 text-sm hover:border-neutral-400" href="/help?audience=guest"><span className="font-semibold">{t("help_guest_tab", "Guest Help")}</span><span className="mt-1 block text-neutral-600">{t("help_guest_tab_desc", "Bookings, stays and account guidance")}</span></Link>
                <Link className="rounded-2xl border border-neutral-200 bg-white p-4 text-sm hover:border-neutral-400" href="/help?audience=host"><span className="font-semibold">{t("help_host_tab", "Host Help")}</span><span className="mt-1 block text-neutral-600">{t("help_host_tab_desc", "Listings, reservations and hosting tools")}</span></Link>
              </div>
            </div>
          </Container>
        </section>
        <Container className="py-10 sm:py-16">
          <div className="mx-auto max-w-5xl space-y-10">

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {helpCategories.map((cat) => (
                <Link
                  key={cat.link}
                  href={cat.link}
                  className="rounded-xl border border-white bg-white shadow-[0_2px_4px_0px_#00000040] p-6 hover:bg-zinc-100/70 hover:border-zinc-300 transition-all flex items-start gap-4"
                >
                  <span className="text-3xl shrink-0" aria-hidden="true">{cat.icon}</span>
                  <div>
                    <h2 className="text-base font-medium text-[#1F1F1F]">{cat.title}</h2>
                    <p className="mt-1 text-sm text-[#727272] leading-relaxed">{cat.description}</p>
                  </div>
                </Link>
              ))}
            </div>

            <div className="rounded-3xl bg-neutral-950 p-6 text-white sm:flex-row sm:p-8 flex flex-col items-center justify-between gap-6">
              <div className="space-y-1 text-center sm:text-left">
                <h3 className="text-lg font-semibold">
                  {t("help_support_banner_title", "Need personalized support?")}
                </h3>
                <p className="text-sm text-neutral-300">
                  {t("help_support_banner_desc", "Our customer experience specialists are ready to assist you any time.")}
                </p>
              </div>
              <Link
                href="/profile/tab/support"
                className="shrink-0 rounded-full bg-white px-6 py-3 text-sm font-semibold text-neutral-950 transition-colors hover:bg-neutral-200"
              >
                {t("help_chat_btn", "Chat with Support")}
              </Link>
            </div>
          </div>
        </Container>
      </main>
      <Footer />
    </div>
  );
}
