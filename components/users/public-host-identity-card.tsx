"use client";

import { useState } from "react";
import { useLanguage } from "@/lib/i18n/language-context";
import { SuperhostBadge } from "@/components/badges/superhost-badge";

type Props = {
  name: string;
  image?: string | null;
  isSuperhost: boolean;
  reviewCount: number;
  averageRating: number | null;
  tenure: string;
  roleLabel?: string;
  tenureLabel?: string;
};

/** A compact, privacy-safe identity card shared by public host and guest profiles. */
export function PublicHostIdentityCard({
  name,
  image,
  isSuperhost,
  reviewCount,
  averageRating,
  tenure,
  roleLabel = "Host",
  tenureLabel = "time hosting",
}: Props) {
  const { t } = useLanguage();
  const [imageFailed, setImageFailed] = useState(false);
  const initial = name.charAt(0).toUpperCase() || "H";

  return (
    <div className="h-fit self-start min-h-[260px] rounded-[10px] border border-[#dedede] bg-white px-7 py-7 shadow-[0_2px_5px_rgba(0,0,0,0.14)] transition-shadow hover:shadow-[0_5px_14px_rgba(0,0,0,0.14)] sm:rounded-[30px]">
      <div className="grid grid-cols-2 gap-x-7 gap-y-4">
        <div className="flex flex-col items-center justify-center text-center">
          {image && !imageFailed ? (
            // eslint-disable-next-line @next/next/no-img-element -- host avatars can be remote user media.
            <img
              src={image}
              alt={t("public_host_card_photo_alt", "Host profile photo")}
              loading="lazy"
              decoding="async"
              onError={() => setImageFailed(true)}
              className="size-[80px] sm:size-[104px] shrink-0 rounded-full border border-zinc-200 object-cover"
            />
          ) : (
            <div aria-hidden="true" className="flex size-[104px] shrink-0 items-center justify-center rounded-full border border-amber-200 bg-amber-100 text-2xl font-medium text-amber-900">{initial}</div>
          )}
          <div className="pt-4 text-center">
            <p className="break-words font-medium leading-tight capitalize text-[#1f1f1f] text-base">{name}</p>
            {isSuperhost ? (
              <SuperhostBadge active compact className="mt-2" aria-label={t("public_host_card_superhost", "Superhost")} />
            ) : (
              <p className="mt-1 text-sm font-light text-[#1f1f1f] sm:mt-2">{roleLabel}</p>
            )}
          </div>
        </div>
        <div className="min-w-0 divide-y divide-[#dedede]">
          <div className="pb-4">
            <p className="text-base font-normal leading-5 text-[#1f1f1f]">{reviewCount > 0 ? reviewCount : "—"}</p>
            <p className="mt-1 text-xs font-normal text-[#727272]">{t("public_host_card_reviews_label", "Reviews")}</p>
          </div>
          <div className="py-4">
            <p className="flex items-center gap-1 text-base font-normal leading-5 text-[#1f1f1f]">
              {averageRating === null ? "—" : <>{averageRating.toFixed(2)}<span className="text-[#e9a400]">★</span></>}
            </p>
            <p className="mt-2 text-xs font-normal text-[#727272]">{t("public_host_card_rating_label", "Rating")}</p>
          </div>
          <div className="pt-4">
            <p className="font-normal leading-5 text-[#1f1f1f] text-base">{tenure}</p>
            <p className="mt-2 text-xs font-normal text-[#727272]">{tenureLabel}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
