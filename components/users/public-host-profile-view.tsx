"use client";

import { useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import Image from "next/image";
import { useLanguage } from "@/lib/i18n/language-context";
import { ListingCard } from "@/components/listings/listing-card";
import { PublicHostIdentityCard } from "@/components/users/public-host-identity-card";
import { ReportContentModal } from "@/components/moderation/report-content-modal";
import type { PublicHostProfile } from "@/services/user.service";

interface PublicHostProfileViewProps {
  host: PublicHostProfile["host"];
  stats: PublicHostProfile["stats"];
  reviews: PublicHostProfile["reviews"];
  guestStats: PublicHostProfile["guestStats"];
  guestReviews: PublicHostProfile["guestReviews"];
  listings: PublicHostProfile["listings"];
}

function publicText(profile: Record<string, unknown>, key: string): string {
  const value = profile[key];
  return typeof value === "string" ? value.trim() : "";
}

function publicList(profile: Record<string, unknown>, key: string): string[] {
  const value = profile[key];
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && Boolean(item.trim()))
    : typeof value === "string" && value.trim() ? [value.trim()] : [];
}

type ProfileFact = {
  icon: "work" | "home" | "skill" | "language";
  text: string;
};

function ProfileFactIcon({ icon }: Pick<ProfileFact, "icon">) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

  if (icon === "work") {
    return <svg className="size-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="2" {...common} /><path d="M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2M3 12h18M10 12v2h4v-2" {...common} /></svg>;
  }
  if (icon === "home") {
    return <svg className="size-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7v10H3Z" {...common} /><path d="M9 20v-6h6v6" {...common} /></svg>;
  }
  if (icon === "skill") {
    return <svg className="size-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true"><path d="m14 4 6 6M3 21l8.5-8.5M5 5l2 2M3 9l2 2M9 3l2 2M15 13l-4-4 5-5 4 4-5 5Z" {...common} /></svg>;
  }
  return <svg className="size-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z" {...common} /><path d="M3.6 9h16.8M3.6 15h16.8M12 3c2.2 2.4 3.3 5.4 3.3 9S14.2 18.6 12 21c-2.2-2.4-3.3-5.4-3.3-9S9.8 5.4 12 3Z" {...common} /></svg>;
}

export function PublicHostProfileView({ host, stats, reviews, guestStats, guestReviews, listings }: PublicHostProfileViewProps) {
  const { t } = useLanguage();
  const { data: session, status: sessionStatus } = useSession();
  const [mountedTime] = useState(() => Date.now());
  const [isReportHostOpen, setIsReportHostOpen] = useState(false);
  const [showAllAbout, setShowAllAbout] = useState(false);

  const isAuthenticated = sessionStatus === "authenticated";
  const canReportHost = isAuthenticated && session?.user?.id !== host.id;
  const hostName = host.name || (host.isHost ? t("public_host_default_name", "Homyz host") : t("public_host_default_traveler_name", "Homyz traveler"));
  const profileData = host.publicProfile || {};
  const hostBio = publicText(profileData, "bio");
  const bioTitle = publicText(profileData, "bioTitle");
  const location = publicText(profileData, "whereILive");
  const work = publicText(profileData, "myWork");
  const school = publicText(profileData, "school");
  const funFact = publicText(profileData, "funFact");
  const pets = publicText(profileData, "pets");
  const decadeBorn = publicText(profileData, "decadeBorn");
  const uselessSkill = publicText(profileData, "uselessSkill");
  const favoriteSong = publicText(profileData, "favoriteSong");
  const obsessedWith = publicText(profileData, "obsessedWith");
  const languages = publicList(profileData, "languages");
  const interests = publicList(profileData, "interests");
  const prompts = profileData.prompts && typeof profileData.prompts === "object" && !Array.isArray(profileData.prompts)
    ? profileData.prompts as Record<string, unknown>
    : {};
  const hobbies = publicText(prompts, "hobbies") || publicText(profileData, "spendTooMuchTime");
  const education = publicText(prompts, "education") || school;
  const homeUnique = publicText(prompts, "homeUnique");
  const guestsShouldKnow = publicText(prompts, "guestsShouldKnow");
  const perfectGuest = publicText(prompts, "perfectGuest");
  const primaryFacts: ProfileFact[] = [
    work ? { icon: "work", text: t("public_host_my_work", { work }, `My work: ${work}`) } : null,
    homeUnique ? { icon: "home", text: t("public_host_home_special", { text: homeUnique }, `What makes my home special: ${homeUnique}`) } : null,
    uselessSkill ? { icon: "skill", text: t("public_host_useless_skill", { skill: uselessSkill }, `Most useless skill: ${uselessSkill}`) } : null,
    languages.length > 0 ? { icon: "language", text: t("public_host_speaks", { languages: languages.join(", ") }, `Speaks ${languages.join(", ")}`) } : null,
  ].filter((fact): fact is ProfileFact => fact !== null);
  const additionalDetails = [
    bioTitle && { label: t("public_host_detail_about", "About"), value: bioTitle },
    location && { label: t("public_host_detail_lives_in", "Lives in"), value: location },
    education && { label: t("public_host_detail_education", "Education"), value: education },
    hobbies && { label: t("public_host_detail_interests", "Interests"), value: hobbies },
    funFact && { label: t("public_host_detail_fun_fact", "Fun fact"), value: funFact },
    pets && { label: t("public_host_detail_pets", "Pets"), value: pets },
    decadeBorn && { label: t("public_host_detail_born_in", "Born in"), value: decadeBorn },
    favoriteSong && { label: t("public_host_detail_fav_song", "Favorite song"), value: favoriteSong },
    obsessedWith && { label: t("public_host_detail_currently_into", "Currently into"), value: obsessedWith },
    guestsShouldKnow && { label: t("public_host_detail_good_to_know", "Good to know"), value: guestsShouldKnow },
    perfectGuest && { label: t("public_host_detail_great_guest", "A great guest"), value: perfectGuest },
    interests.length > 0 && { label: t("public_host_detail_enjoys", "Enjoys"), value: interests.join(", ") },
  ].filter((detail): detail is { label: string; value: string } => Boolean(detail));
  const hasPublicDetails = Boolean(hostBio || primaryFacts.length || additionalDetails.length);
  const shownReviewStats = host.isHost ? stats : guestStats;

  const nowYear = new Date(mountedTime).getFullYear();
  const nowMonth = new Date(mountedTime).getMonth();

  function formatTenure(createdAtVal: Date | string): string {
    const createdAt = typeof createdAtVal === "string" ? new Date(createdAtVal) : createdAtVal;
    const years = Math.max(0, nowYear - createdAt.getFullYear() - (nowMonth < createdAt.getMonth() ? 1 : 0));
    if (years === 0) {
      return t("public_host_card_tenure_less_than_year", "Less than a year");
    }
    if (years === 1) {
      return t("public_host_card_tenure_one_year", "1 year");
    }
    return t("public_host_card_tenure_years", "{years} years").replace("{years}", String(years));
  }

  function formatRelativeDate(dateVal: Date | string): string {
    const date = typeof dateVal === "string" ? new Date(dateVal) : dateVal;
    const days = Math.max(0, Math.floor((mountedTime - date.getTime()) / 86_400_000));
    if (days === 0) return t("public_host_date_today", "Today");
    if (days === 1) return t("public_host_date_one_day_ago", "1 day ago");
    if (days < 30) return t("public_host_date_days_ago", "{days} days ago").replace("{days}", String(days));
    const months = Math.floor(days / 30);
    if (months === 1) return t("public_host_date_one_month_ago", "1 month ago");
    return t("public_host_date_months_ago", "{months} months ago").replace("{months}", String(months));
  }

  return (
    <div className="mx-auto w-full max-w-[1262px]">
      <h1 className="sr-only">
        {host.isHost
          ? t("public_host_profile_sr_title", { name: hostName }, `${hostName}’s host profile`)
          : t("public_host_traveler_sr_title", { name: hostName }, `${hostName}'s profile`)}
      </h1>

      {/* Public identity & optional public profile details */}
      <section
        className="grid gap-8 border-b border-zinc-200/80 py-7.5 sm:py-12 md:grid-cols-[376px_minmax(0,1fr)] md:gap-16"
        aria-label={t("public_host_overview_aria", "Profile overview")}
      >
        <PublicHostIdentityCard
          name={hostName}
          image={host.image}
          isSuperhost={host.isSuperhost}
          reviewCount={shownReviewStats.reviewCount}
          averageRating={shownReviewStats.averageRating}
          tenure={formatTenure(host.createdAt)}
          roleLabel={host.isHost ? t("public_host_card_host", "Host") : t("public_host_review_author_guest", "Guest")}
          tenureLabel={host.isHost ? t("public_host_card_tenure_label", "time hosting") : t("public_host_tenure_on_homyz", "on Homyz")}
        />
        <div className="min-w-0 pt-1">
          {hasPublicDetails && <>
          <h2 id="about-host-heading" className="text-[20px] font-normal text-[#1f1f1f]">
            {t("public_host_about_heading", "About {name}").replace("{name}", hostName)}
          </h2>
          {host.isSuperhost && (
            <p className="mt-2 flex items-center gap-1.5 text-base text-[#727272]">
              <span aria-hidden="true">★</span> {t("public_host_superhost_label", "Superhost")}
            </p>
          )}
          {primaryFacts.length > 0 && (
            <ul className="mt-7 max-w-2xl space-y-4 text-base leading-6 text-[#1f1f1f]">
              {primaryFacts.map((fact) => (
                <li key={fact.text} className="flex items-start gap-3">
                  <ProfileFactIcon icon={fact.icon} />
                  <span>{fact.text}</span>
                </li>
              ))}
            </ul>
          )}
          {additionalDetails.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAllAbout((current) => !current)}
              aria-expanded={showAllAbout}
              className="mt-7 inline-flex min-h-12 items-center rounded-xl bg-[#f3f3f3] px-5 text-sm font-medium text-[#1f1f1f] transition-colors hover:bg-zinc-200"
            >
              {showAllAbout ? t("host_about_show_less", "Show less") : t("host_about_show_all", "Show all")}
            </button>
          )}
          {showAllAbout && additionalDetails.length > 0 && (
            <dl className="mt-6 grid max-w-2xl gap-x-8 gap-y-4 text-sm leading-6 text-[#1f1f1f] sm:grid-cols-2">
              {additionalDetails.map((detail) => (
                <div key={detail.label}>
                  <dt className="font-medium">{detail.label}</dt>
                  <dd className="mt-0.5 text-[#727272]">{detail.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {hostBio && (
            <p className="mt-7 max-w-2xl whitespace-pre-line text-base font-normal leading-6 text-[#1f1f1f]">
              {hostBio}
            </p>
          )}
          </>}
          {!hasPublicDetails && (
            <div className="flex min-h-[180px] max-w-xl flex-col justify-center rounded-2xl border border-dashed border-zinc-200 bg-zinc-50/70 px-6 py-7">
              <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-full bg-amber-100 text-amber-900">
                <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
                  <circle cx="12" cy="8" r="3.25" />
                  <path d="M5.5 20c.7-3.25 3.18-5 6.5-5s5.8 1.75 6.5 5" strokeLinecap="round" />
                </svg>
              </span>
              <h2 className="mt-4 text-lg font-medium text-[#1f1f1f]">{t("public_host_empty_title", "Public profile")}</h2>
              <p className="mt-1 max-w-md text-sm leading-6 text-[#727272]">
                {t("public_host_empty_desc", { name: hostName }, `${hostName} has not added any public profile details yet.`)}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Reviews received as a host are scoped to active public listings. */}
      {host.isHost && <section className="border-b border-zinc-200/80 py-8 sm:py-12" aria-labelledby="host-reviews-heading">
        <h2 id="host-reviews-heading" className="text-[20px] font-normal text-[#1f1f1f]">
          {t("public_host_reviews_heading", "{name}’s reviews").replace("{name}", hostName)}
        </h2>
        {reviews.length > 0 ? (
          <>
            <div className="mt-8 grid gap-x-8 gap-y-8 sm:grid-cols-2 xl:grid-cols-4">
              {reviews.map((review) => {
                const authorName = review.author.name || t("public_host_review_author_guest", "Guest");
                const ratingAria = t("public_host_review_rating_aria", "{rating} out of 5 stars").replace(
                  "{rating}",
                  String(review.rating),
                );
                return (
                  <article key={review.id} className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      {review.author.image ? (
                        // eslint-disable-next-line @next/next/no-img-element -- remote review author avatar
                        <img
                          src={review.author.image}
                          alt=""
                          loading="lazy"
                          className="size-12 rounded-full border-2 border-[#e9a400] object-cover"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="flex size-12 items-center justify-center rounded-full border-2 border-[#e9a400] bg-amber-100 text-sm font-medium text-amber-950"
                        >
                          {(review.author.name || "G")[0]?.toUpperCase()}
                        </span>
                      )}
                      <div>
                        <p className="text-sm font-medium text-[#1f1f1f]">{authorName}</p>
                        <p className="text-xs text-[#727272]">{formatRelativeDate(review.createdAt)}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center text-xs text-zinc-600">
                      <span
                        className="flex items-center gap-0.5 text-[#1F1F1F]"
                        aria-label={ratingAria}
                      >
                        {Array.from({ length: 5 }, (_, index) => (
                          <Image
                            key={index}
                            src="/images/icons/review-star.svg"
                            alt=""
                            width={15}
                            height={15}
                            className={`size-[15px] ${index < review.rating ? "opacity-100" : "opacity-20"}`}
                          />
                        ))}
                        <span className="sr-only">{ratingAria}</span>
                      </span>
                    </div>
                    <p className="mt-3 line-clamp-3 text-sm leading-6 text-[#727272] sm:text-base">
                      {review.comment}
                    </p>
                  </article>
                );
              })}
            </div>
            {stats.reviewCount > reviews.length && (
              <Link
                href={`/users/profile/${host.id}/reviews`}
                className="mt-8 inline-flex min-h-12 items-center rounded-full border border-[#1f1f1f] bg-white px-6 text-base font-normal text-[#1f1f1f] hover:text-white transition-colors hover:bg-[#1f1f1f] focus-visible:outline-none"
              >
                {t("public_host_show_all_reviews", "Show all {count} reviews").replace(
                  "{count}",
                  String(stats.reviewCount),
                )}
              </Link>
            )}
          </>
        ) : (
          <p className="mt-3 text-sm font-normal text-[#727272]">
            {t("public_host_no_reviews", "No published reviews yet.")}
          </p>
        )}
      </section>}

      {guestReviews.length > 0 && (
        <section className="border-b border-zinc-200/80 py-8 sm:py-12" aria-labelledby="guest-reviews-heading">
          <h2 id="guest-reviews-heading" className="text-[20px] font-normal text-[#1f1f1f]">{t("public_host_guest_feedback_heading", "Guest feedback")}</h2>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {guestReviews.map((review) => (
              <article key={review.id} className="rounded-2xl border border-zinc-200 p-5">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-[#1f1f1f]">{review.author.name || t("public_host_card_host", "Host")}</p>
                  <span className="text-sm text-[#1f1f1f]" aria-label={t("public_host_review_rating_aria", { rating: review.rating }, `${review.rating} out of 5 stars`)}>{review.rating.toFixed(1)} <span className="text-[#e9a400]">★</span></span>
                </div>
                <p className="mt-1 text-xs text-[#727272]">{formatRelativeDate(review.createdAt)}</p>
                <p className="mt-3 whitespace-pre-line text-sm leading-6 text-[#727272]">{review.comment}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Only active, public listings are returned by the server. */}
      {host.isHost && (
        <section className="py-8 sm:py-12" aria-labelledby="host-listings-heading">
          <h2 id="host-listings-heading" className="text-[20px] font-normal text-[#1f1f1f]">
            {t("public_host_listings_heading", "{name}’s listings").replace("{name}", hostName)}
          </h2>
          {listings.length > 0 ? <>
            <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
              {listings.map((listing, index) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                showFavorite={false}
                priority={index < 4}
                variant="search-grid"
              />
              ))}
            </div>
            {stats.listingCount > listings.length && (
              <p className="mt-5 text-sm text-[#727272]">
                {t("public_host_showing_latest_listings", { shown: listings.length, total: stats.listingCount }, `Showing the latest ${listings.length} of ${stats.listingCount} public listings.`)}
              </p>
            )}
          </> : <p className="mt-3 text-sm text-[#727272]">{t("public_host_no_listings", "No public listings currently.")}</p>}
        </section>
      )}

      {canReportHost && (
        <div className="border-t border-zinc-200/80 py-6">
          <button
            type="button"
            onClick={() => setIsReportHostOpen(true)}
            className="inline-flex items-center gap-1.5 text-sm text-[#727272] underline underline-offset-4 transition-colors hover:text-red-600"
          >
            <svg className="size-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l1.664 9.526A2 2 0 006.644 14H17m0 0l1 5H6M17 14l1-7H7.5" />
            </svg>
            {t("public_host_report_btn", "Report this host")}
          </button>
        </div>
      )}

      {isReportHostOpen && (
        <ReportContentModal
          isOpen={isReportHostOpen}
          onClose={() => setIsReportHostOpen(false)}
          targetType="USER"
          targetId={host.id}
          targetTitle={hostName}
        />
      )}
    </div>
  );
}
