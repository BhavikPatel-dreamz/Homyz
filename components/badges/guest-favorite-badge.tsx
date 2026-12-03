import type { HTMLAttributes } from "react";

type GuestFavoriteBadgeProps = HTMLAttributes<HTMLSpanElement> & {
  /** Persisted listing qualification; never derive this from ratings in the UI. */
  active: boolean | null | undefined;
  compact?: boolean;
  label?: string;
};

/** Public badge: only an explicit, persisted listing qualification may render it. */
export function GuestFavoriteBadge({
  active,
  compact = false,
  label = "Guest favourite",
  className = "",
  ...props
}: GuestFavoriteBadgeProps) {
  if (active !== true) return null;

  return (
    <span
      {...props}
      className={`inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 font-medium text-amber-950 ${
        compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs"
      } ${className}`}
    >
      <span aria-hidden="true">✦</span>
      <span>{label}</span>
    </span>
  );
}
