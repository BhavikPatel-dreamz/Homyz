"use client";

import Link from "next/link";
import {
  useInformationNavigation,
  type InformationNavigationPlacementKey,
} from "@/components/information/information-navigation";

export function InformationNavigationBar({
  placement,
  audience,
  localeOverride,
  dark = false,
}: {
  placement: InformationNavigationPlacementKey;
  audience?: "GUEST" | "HOST";
  localeOverride?: string;
  dark?: boolean;
}) {
  const links = useInformationNavigation(placement, audience, localeOverride);
  if (!links.length) return null;

  return (
    <nav
      aria-label={`${placement.toLowerCase().replaceAll("_", " ")} links`}
      className="flex flex-wrap items-center justify-center gap-2"
    >
      {links.map((item) => (
        <Link
          key={item.id}
          href={item.href}
          className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
            dark
              ? "border border-white/25 bg-white/10 text-white hover:bg-white/20"
              : "border border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400 hover:text-neutral-950"
          }`}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

