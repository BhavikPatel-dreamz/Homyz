import type { ReactNode } from "react";

type Tone = "default" | "success" | "warning" | "danger" | "muted";

const toneClasses: Record<Tone, string> = {
  default: "border-zinc-200 bg-white text-zinc-700",
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  danger: "border-rose-200 bg-rose-50 text-rose-800",
  muted: "border-zinc-200 bg-zinc-50 text-zinc-600",
};

export function ReportingPageHeader({
  eyebrow,
  title,
  description,
  actions,
  className = "",
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={`rounded-3xl border border-zinc-200/80 bg-[#fbfbfa] px-5 py-5 sm:px-7 sm:py-6 ${className}`}>
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 max-w-2xl">
          {eyebrow && <div className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-zinc-500">{eyebrow}</div>}
          <h1 className="text-2xl font-semibold tracking-[-0.035em] text-zinc-950 sm:text-3xl">{title}</h1>
          {description && <p className="mt-2 max-w-xl text-sm leading-6 text-zinc-600">{description}</p>}
        </div>
        {actions && <div className="flex w-full min-w-0 flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">{actions}</div>}
      </div>
    </header>
  );
}

export function ReportingSection({
  title,
  description,
  action,
  children,
  className = "",
  contentClassName = "",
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
          <h2 className="text-base font-semibold tracking-[-0.02em] text-zinc-950 sm:text-lg">{title}</h2>
          {description && <p className="mt-1 text-sm leading-5 text-zinc-500">{description}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className={contentClassName}>{children}</div>
    </section>
  );
}

export function MetricTrend({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "positive" | "negative" | "neutral";
}) {
  const className = tone === "positive"
    ? "bg-emerald-50 text-emerald-700"
    : tone === "negative"
      ? "bg-rose-50 text-rose-700"
      : "bg-zinc-100 text-zinc-600";
  return <span className={`inline-flex max-w-full items-center rounded-full px-2 py-1 text-[11px] font-medium ${className}`}>{children}</span>;
}

export function StatusBadge({ children, tone = "default" }: { children: ReactNode; tone?: Tone }) {
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-medium ${toneClasses[tone]}`}>{children}</span>;
}

export function ReportingEmptyState({
  title,
  description,
  action,
}: {
  title: ReactNode;
  description: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex min-h-44 flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 px-5 py-8 text-center">
      <span aria-hidden="true" className="mb-3 flex size-10 items-center justify-center rounded-full bg-white text-zinc-500 shadow-sm">—</span>
      <h3 className="text-sm font-semibold text-zinc-900">{title}</h3>
      <p className="mt-1 max-w-sm text-sm leading-5 text-zinc-500">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ReportingErrorState({ message, onRetry, retryLabel = "Retry" }: { message: ReactNode; onRetry?: () => void; retryLabel?: string }) {
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between">
      <span>{message}</span>
      {onRetry && <button type="button" onClick={onRetry} className="self-start rounded-full border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 sm:self-auto">{retryLabel}</button>}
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
