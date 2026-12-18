import Link from "next/link";
import { InformationNavigationPlacement } from "@/generated/prisma/enums";
import { requirePagePermission } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { normalizeSupportedLocale } from "@/lib/i18n/config";
import { isSafeInformationHref } from "@/lib/information/content";
import { informationAdminService } from "@/services/information-admin.service";

export const metadata = {
  title: "Navigation Preview | Information | Homyz",
  description: "Protected preview of draft footer, guest and host information navigation.",
};

type SearchParams = Promise<{ locale?: string; viewport?: string }>;

function PreviewLink({ label, href }: { label: string; href: string }) {
  return (
    <Link href={href} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-800 hover:border-zinc-400">
      <span className="truncate">{label}</span>
      <span aria-hidden="true" className="text-zinc-400">↗</span>
    </Link>
  );
}

function PreviewColumn({ title, description, links }: { title: string; description: string; links: Array<{ label: string; href: string }> }) {
  return (
    <section className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
      <h2 className="text-base font-semibold text-zinc-950">{title}</h2>
      <p className="mt-1 text-xs leading-5 text-zinc-600">{description}</p>
      <div className="mt-4 space-y-2">
        {links.length ? links.map((link) => <PreviewLink key={`${link.href}-${link.label}`} {...link} />) : <p className="rounded-xl border border-dashed border-zinc-300 px-3 py-4 text-sm text-zinc-500">No active draft assignments.</p>}
      </div>
    </section>
  );
}

export default async function InformationNavigationPreviewPage({ searchParams }: { searchParams?: SearchParams }) {
  await requirePagePermission(PERMISSIONS.CMS_PREVIEW, "/admin/information-preview/navigation");
  const params = (await searchParams) ?? {};
  const locale = normalizeSupportedLocale(params.locale);
  const viewport = params.viewport === "mobile" || params.viewport === "tablet" ? params.viewport : "desktop";
  const rows = await informationAdminService.listNavigation(locale);
  const active = rows.filter((row) => row.status !== "ARCHIVED" && row.resolvedHref && isSafeInformationHref(row.resolvedHref));
  const linksFor = (placement: InformationNavigationPlacement, audience?: "GUEST" | "HOST") => active
    .filter((row) => row.placement === placement && (!audience || row.audience === "PUBLIC" || row.audience === audience))
    .map((row) => ({ label: row.label, href: row.resolvedHref as string }));
  const dir = locale === "ar" ? "rtl" : "ltr";
  const width = viewport === "mobile" ? "max-w-[390px]" : viewport === "tablet" ? "max-w-[768px]" : "max-w-[1180px]";

  return (
    <main dir={dir} className="min-h-screen bg-zinc-100 px-4 py-8 text-zinc-950 sm:px-6" lang={locale}>
      <div className={`mx-auto ${width} transition-[max-width]`}>
        <div className="rounded-3xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-800">Protected admin preview</p>
              <h1 className="mt-1 text-2xl font-semibold tracking-tight">Footer & navigation assignments</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-amber-950/80">This preview includes draft and review records for layout review only. It does not publish links or change the public website.</p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {(["desktop", "tablet", "mobile"] as const).map((value) => <Link key={value} href={`/admin/information-preview/navigation?locale=${locale}&viewport=${value}`} className={`rounded-full border px-3 py-1.5 ${viewport === value ? "border-zinc-950 bg-zinc-950 text-white" : "border-zinc-300 bg-white text-zinc-700"}`}>{value}</Link>)}
              {(["en", "ar"] as const).map((value) => <Link key={value} href={`/admin/information-preview/navigation?locale=${value}&viewport=${viewport}`} className={`rounded-full border px-3 py-1.5 ${locale === value ? "border-zinc-950 bg-zinc-950 text-white" : "border-zinc-300 bg-white text-zinc-700"}`}>{value.toUpperCase()}</Link>)}
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-4 lg:grid-cols-3">
          <PreviewColumn title="Guest menu" description="Guest-facing information assignments, filtered by the GUEST audience." links={linksFor(InformationNavigationPlacement.GUEST_NAVIGATION, "GUEST")} />
          <PreviewColumn title="Host resources" description="Host resources and support assignments, filtered by the HOST audience." links={linksFor(InformationNavigationPlacement.HOST_NAVIGATION, "HOST")} />
          <PreviewColumn title="Footer information" description="Links available to the footer Information column after approval and publication." links={linksFor(InformationNavigationPlacement.FOOTER)} />
        </div>
      </div>
    </main>
  );
}
