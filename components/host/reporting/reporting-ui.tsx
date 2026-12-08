import type { ReactNode } from "react";
import Link from "next/link";

type Tone = "default" | "success" | "warning" | "danger" | "muted" | "neutral" | "accent";

const toneClasses: Record<Tone, string> = {
  default: "border-zinc-200 bg-white text-zinc-700",
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  danger: "border-rose-200 bg-rose-50 text-rose-800",
  muted: "border-zinc-200 bg-zinc-50 text-zinc-600",
  neutral: "border-zinc-200 bg-zinc-50 text-zinc-600",
  accent: "border-[#FCDF9C] bg-[#FEF9EE] text-[#1F1F1F]",
};

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function ReportingBreadcrumbs({
  items,
  className = "",
}: {
  items: BreadcrumbItem[];
  className?: string;
}) {
  if (!items.length) return null;
  return (
    <nav
      aria-label="Breadcrumb"
      className={`flex flex-wrap items-center gap-1.5 text-xs font-medium text-[#727272] ${className}`}
    >
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span key={`${item.label}-${idx}`} className="inline-flex items-center gap-1.5">
            {idx > 0 && <span aria-hidden="true" className="text-zinc-400">/</span>}
            {item.href && !isLast ? (
              <Link
                href={item.href}
                className="transition-colors hover:text-[#1F1F1F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1F1F1F]"
              >
                {item.label}
              </Link>
            ) : (
              <span className={isLast ? "text-[#1F1F1F]" : ""}>{item.label}</span>
            )}
          </span>
        );
      })}
    </nav>
  );
}

export function ReportingPageHeader({
  eyebrow,
  title,
  description,
  actions,
  toolbar,
  breadcrumbs,
  meta,
  className = "",
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  toolbar?: ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  meta?: ReactNode;
  className?: string;
}) {
  return (
    <header className={`rounded-3xl border border-zinc-200/80 bg-white px-5 py-5 sm:px-7 sm:py-6 ${className}`}>
      {breadcrumbs && breadcrumbs.length > 0 && (
        <ReportingBreadcrumbs items={breadcrumbs} className="mb-3" />
      )}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 max-w-2xl">
          {eyebrow && (
            <div className="mb-1.5 flex flex-wrap items-center gap-2 text-xs font-medium text-[#727272]">
              {eyebrow}
            </div>
          )}
          <h1 className="text-2xl font-medium tracking-[-0.03em] text-[#1F1F1F] sm:text-3xl">
            {title}
          </h1>
          {description && (
            <p className="mt-1.5 max-w-xl text-sm font-normal leading-6 text-[#727272]">
              {description}
            </p>
          )}
          {meta && <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-[#727272]">{meta}</div>}
        </div>
        {actions && (
          <div className="flex w-full min-w-0 flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
            {actions}
          </div>
        )}
      </div>
      {toolbar && (
        <div className="mt-5 border-t border-zinc-100 pt-4">
          {toolbar}
        </div>
      )}
    </header>
  );
}

export function ReportingSection({
  title,
  description,
  action,
  children,
  className = "",
  contentClassName = "mt-5",
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <section className={`rounded-3xl border border-zinc-200/80 bg-white p-5 sm:p-6 ${className}`}>
      <div className="flex flex-col gap-3 border-b border-zinc-100 pb-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-base font-medium tracking-[-0.015em] text-[#1F1F1F] sm:text-lg">
            {title}
          </h2>
          {description && (
            <p className="mt-1 text-xs font-normal leading-5 text-[#727272] sm:text-sm">
              {description}
            </p>
          )}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className={contentClassName}>{children}</div>
    </section>
  );
}

export function ReportingKpiCard({
  label,
  value,
  subtext,
  periodBadge,
  trend,
  href,
  loading = false,
  className = "",
}: {
  label: ReactNode;
  value: ReactNode;
  subtext?: ReactNode;
  periodBadge?: ReactNode;
  trend?: { text: ReactNode; tone: "positive" | "negative" | "neutral" } | null;
  href?: string;
  loading?: boolean;
  className?: string;
}) {
  const inner = (
    <article
      aria-busy={loading}
      className={`group flex h-full flex-col justify-between rounded-2xl border border-zinc-200/80 bg-white p-4 transition-all duration-150 sm:p-5 ${
        href ? "hover:border-zinc-400 hover:shadow-xs" : ""
      } ${className}`}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs font-medium text-[#727272] sm:text-sm">{label}</p>
          {periodBadge && (
            <span className="shrink-0 rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-[#727272]">
              {periodBadge}
            </span>
          )}
        </div>
        {loading ? (
          <div className="mt-3 h-7 w-28 animate-pulse rounded-lg bg-zinc-100" />
        ) : (
          <p className="mt-2.5 text-2xl font-medium tracking-tight text-[#1F1F1F] tabular-nums">
            {value}
          </p>
        )}
      </div>
      {(subtext || trend || href) && (
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-zinc-100 pt-3">
          {loading ? (
            <div className="h-3.5 w-32 animate-pulse rounded bg-zinc-100" />
          ) : trend ? (
            <MetricTrend tone={trend.tone}>{trend.text}</MetricTrend>
          ) : (
            <span className="truncate text-xs font-normal text-[#727272]">{subtext}</span>
          )}
          {href && (
            <span className="shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[#1F1F1F]">
              <ReportingNavigationArrow className="size-3.5" />
            </span>
          )}
        </div>
      )}
    </article>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="block h-full rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-[#1F1F1F]"
      >
        {inner}
      </Link>
    );
  }
  return inner;
}

export function MetricTrend({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "positive" | "negative" | "neutral";
}) {
  const className =
    tone === "positive"
      ? "bg-emerald-50 text-emerald-700"
      : tone === "negative"
        ? "bg-rose-50 text-rose-700"
        : "bg-zinc-100 text-zinc-600";
  return (
    <span
      className={`inline-flex max-w-full items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${className}`}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ children, tone = "default" }: { children: ReactNode; tone?: Tone }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${toneClasses[tone]}`}
    >
      {children}
    </span>
  );
}

export function ReportingEmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: ReactNode;
  description: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex min-h-44 flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-[#fbfbfa] px-5 py-8 text-center">
      <span
        aria-hidden="true"
        className="mb-3 flex size-10 items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-500"
      >
        {icon ?? "—"}
      </span>
      <h3 className="text-sm font-medium text-[#1F1F1F]">{title}</h3>
      <p className="mt-1 max-w-md text-sm font-normal leading-5 text-[#727272]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ReportingErrorState({
  message,
  onRetry,
  retryLabel = "Retry",
}: {
  message: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-normal text-rose-900 sm:flex-row sm:items-center sm:justify-between"
    >
      <span>{message}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="self-start rounded-full border border-rose-200 bg-white px-3.5 py-1.5 text-xs font-medium text-rose-800 transition-colors hover:bg-rose-100 sm:self-auto cursor-pointer"
        >
          {retryLabel}
        </button>
      )}
    </div>
  );
}

export function ReportingSkeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-xl bg-zinc-100 ${className}`} />;
}

export function ReportingNavigationArrow({
  direction = "right",
  className = "",
}: {
  direction?: "left" | "right";
  className?: string;
}) {
  const isLeft = direction === "left";

  return (
    <svg
      className={`size-3.5 shrink-0 ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12h14" />
      {isLeft ? <path d="m12 5-7 7 7 7" /> : <path d="m12 5 7 7-7 7" />}
    </svg>
  );
}

export function withoutNavigationArrow(label: string) {
  return label.replace(/[←→]/g, "").replace(/\s{2,}/g, " ").trim();
}
