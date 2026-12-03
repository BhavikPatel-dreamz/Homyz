"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { useLanguage } from "@/lib/i18n/language-context";
import { trackListingEvent } from "@/lib/analytics/listing-analytics";

type HostSummary = {
  id: string;
  name?: string | null;
  image?: string | null;
  isSuperhost?: boolean;
  rating?: number | null;
  reviewsCount?: number | null;
};

type MeetYourHostSectionProps = {
  listingId: string;
  host: HostSummary;
  hostProfileHref?: string | null;
  hostImageFailed: boolean;
  onHostImageError: () => void;
  hostTenure: string | null;
  hostWork: string;
  hostLanguages: string[];
  hostBio: string;
  hostSince: string | null;
  reviewRating: number | null;
  reviewCount: number;
  canMessageHost: boolean;
  isHostUser: boolean;
  onOpenContactHost: () => void;
  onReportHost: () => void;
};

function CompactHostCard({
  host,
  imageFailed,
  onImageError,
  hostTenure,
  reviewRating,
  reviewCount,
}: {
  host: HostSummary;
  imageFailed: boolean;
  onImageError: () => void;
  hostTenure: string | null;
  reviewRating: number | null;
  reviewCount: number;
}) {
  const { t } = useLanguage();
  const effectiveReviewCount =
    typeof host.reviewsCount === "number" && host.reviewsCount > 0
      ? host.reviewsCount
      : reviewCount;

  const effectiveRating =
    typeof host.rating === "number" && host.rating > 0
      ? host.rating
      : reviewRating;

  const formattedRating =
    effectiveRating !== null && effectiveRating > 0
      ? Number.isInteger(effectiveRating)
        ? `${effectiveRating}.0`
        : effectiveRating.toFixed(2).replace(/0$/, "")
      : null;

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md">
      <div className="grid grid-cols-[1fr_auto] items-center gap-6">
        <div className="flex flex-col items-center text-center">
          {host.image && !imageFailed ? (
            <img
              src={host.image}
              alt={t("listing_detail_host_photo_alt", { name: host.name || t("book_host", "Host") }, "{name}'s profile photo")}
              loading="lazy"
              decoding="async"
              onError={onImageError}
              className="size-20 shrink-0 rounded-full border border-zinc-200 object-cover"
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex size-20 shrink-0 items-center justify-center rounded-full border border-amber-200 bg-amber-100 text-2xl font-medium text-amber-900"
            >
              {(host.name || "H")[0]?.toUpperCase()}
            </div>
          )}
          <p className="mt-3 break-words text-lg font-medium capitalize text-[#1f1f1f]">
            {host.name || t("listing_detail_homyz_host", "Homyz host")}
          </p>
          <p className="mt-0.5 text-xs font-normal text-[#727272]">
            {host.isSuperhost ? t("home_superhost", "Superhost") : t("book_host", "Host")}
          </p>
        </div>

        <div className="min-w-[96px] divide-y divide-zinc-200 border-l border-zinc-100 pl-6">
          <div className="pb-2.5">
            <p className="text-lg font-medium leading-tight text-[#1f1f1f] tabular-nums">
              {effectiveReviewCount > 0 ? effectiveReviewCount : "—"}
            </p>
            <p className="text-[11px] font-normal text-[#727272]">{t("listing_detail_review_many", "Reviews")}</p>
          </div>
          <div className="py-2.5">
            <p className="flex items-center gap-1 text-lg font-medium leading-tight text-[#1f1f1f] tabular-nums">
              {formattedRating ? (
                <>
                  <span>{formattedRating}</span>
                  <span className="text-sm text-[#e9a400]">★</span>
                </>
              ) : (
                <span className="text-sm font-normal text-[#727272]">★ {t("listings_new", "New")}</span>
              )}
            </p>
            <p className="text-[11px] font-normal text-[#727272]">{t("listing_detail_rating_label", "Rating")}</p>
          </div>
          <div className="pt-2.5">
            <p className="text-base font-medium leading-tight text-[#1f1f1f]">{hostTenure || "—"}</p>
            <p className="text-[11px] font-normal text-[#727272]">{t("listing_detail_hosting_label", "Hosting")}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export const MeetYourHostSection = React.memo(function MeetYourHostSection({
  listingId,
  host,
  hostProfileHref,
  hostImageFailed,
  onHostImageError,
  hostTenure,
  hostWork,
  hostLanguages,
  hostBio,
  hostSince,
  reviewRating,
  reviewCount,
  canMessageHost,
  isHostUser,
  onOpenContactHost,
  onReportHost,
}: MeetYourHostSectionProps) {
  const { t } = useLanguage();

  return (
    <section className="border-b border-zinc-200/80 py-10 sm:py-12" aria-labelledby="meet-host-heading">
      <h2 id="meet-host-heading" className="mb-6 text-[22px] font-medium leading-7 text-[#1f1f1f]">
        {t("listing_detail_meet_host", "Meet your host")}
      </h2>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-[340px_minmax(0,1fr)] md:gap-10 lg:gap-14">
        {/* Left: Summary Identity Card + Quick Facts */}
        <div>
          {hostProfileHref ? (
            <Link
              href={hostProfileHref}
              aria-label={t("listing_detail_view_named_host_profile_aria", { name: host.name || t("listing_detail_host_lower", "host") }, "View {name}'s profile")}
              onClick={() => {
                trackListingEvent({
                  eventType: "host_profile_clicked",
                  propertyId: listingId,
                  metadata: { hostId: host.id },
                });
              }}
              className="block cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1f1f1f]"
            >
              <CompactHostCard
                host={host}
                imageFailed={hostImageFailed}
                onImageError={onHostImageError}
                hostTenure={hostTenure}
                reviewRating={host.rating ?? reviewRating}
                reviewCount={host.reviewsCount ?? reviewCount}
              />
            </Link>
          ) : (
            <CompactHostCard
              host={host}
              imageFailed={hostImageFailed}
              onImageError={onHostImageError}
              hostTenure={hostTenure}
              reviewRating={host.rating ?? reviewRating}
              reviewCount={host.reviewsCount ?? reviewCount}
            />
          )}

          {(hostWork || hostLanguages.length > 0 || !isHostUser) && (
            <div className="mt-5 space-y-2.5 text-sm text-[#1f1f1f]">
              {hostWork && (
                <p className="flex items-center gap-3">
                  <Image src="/images/icons/job-search.svg" alt="" width={18} height={18} className="size-4.5 shrink-0 opacity-80" />
                  <span>{t("listing_detail_host_work", { work: hostWork }, `My work: ${hostWork}`)}</span>
                </p>
              )}
              {hostLanguages.length > 0 && (
                <p className="flex items-center gap-3">
                  <Image src="/images/icons/translate-icon.svg" alt="" width={18} height={18} className="size-4.5 shrink-0 opacity-80" />
                  <span>{t("listing_detail_host_speaks", { languages: hostLanguages.join(", ") }, `Speaks ${hostLanguages.join(", ")}`)}</span>
                </p>
              )}
              {!isHostUser && (
                <button
                  type="button"
                  onClick={onReportHost}
                  className="inline-flex min-h-8 items-center gap-1.5 pt-1 text-xs font-medium text-[#727272] underline underline-offset-2 transition-colors hover:text-[#1f1f1f] cursor-pointer"
                >
                  <Image src="/images/icons/report-icon.svg" alt="" width={14} height={14} className="size-3.5 shrink-0 opacity-75" />
                  <span>{t("listing_detail_report_host", "Report this host")}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right: Host Bio, Details & Actions */}
        <div className="min-w-0">
          <h3 className="text-lg font-medium text-[#1f1f1f]">
            {host.isSuperhost
              ? t("listing_detail_host_is_superhost", { name: host.name || t("listing_detail_this_host", "This host") }, "{name} is a Superhost")
              : t("listing_detail_hosted_by", { name: host.name || t("listing_detail_homyz_host", "Homyz host") }, "Hosted by {name}")}
          </h3>

          {host.isSuperhost && (
            <p className="mt-1.5 max-w-2xl text-sm font-normal leading-6 text-[#727272]">
              {t("listing_detail_superhost_desc", "Superhosts are experienced, highly rated hosts who are committed to providing great stays for guests.")}
            </p>
          )}

          {hostBio && (
            <p className="mt-3 max-w-2xl line-clamp-4 whitespace-pre-line text-sm font-normal leading-6 text-[#1f1f1f]">
              {hostBio}
            </p>
          )}

          {(hostSince || host.isSuperhost) && (
            <div className="mt-5 space-y-1">
              <h4 className="text-sm font-medium text-[#1f1f1f]">
                {t("listing_detail_host_details_heading", "Host details")}
              </h4>
              {hostSince && (
                <p className="text-sm font-normal text-[#727272]">
                  {t("listing_detail_joined_in", { date: hostSince }, `Joined Homyz in ${hostSince}`)}
                </p>
              )}
              {host.isSuperhost && (
                <p className="flex items-center gap-1.5 text-sm font-normal text-[#727272]">
                  <span aria-hidden="true">★</span> {t("home_superhost", "Superhost")}
                </p>
              )}
            </div>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {canMessageHost && (
              <button
                type="button"
                onClick={onOpenContactHost}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1f1f1f] px-4 text-sm font-medium text-white transition-colors hover:bg-black cursor-pointer"
              >
                <Image src="/images/icons/messages.svg" alt="" width={16} height={16} className="size-4 brightness-0 invert" />
                <span>{t("listing_detail_message_host", "Message host")}</span>
              </button>
            )}
          </div>

          <p className="mt-5 max-w-2xl text-xs font-normal leading-5 text-[#727272]">
            {t("listing_detail_protect_payment_help", "*To help protect your payment, always use Homyz to send money and communicate with hosts.")}
          </p>
        </div>
      </div>
    </section>
  );
});
