import Link from "next/link";

import { Role } from "@/generated/prisma/enums";
import { requirePagePermission, requirePageRole } from "@/lib/permissions/page-guards";
import { PERMISSIONS } from "@/lib/permissions/permissions";
import { adminService, type PersonalIdentityStatus } from "@/services/admin.service";

const statusTabs: Array<{ value: PersonalIdentityStatus | "ALL"; label: string }> = [
  { value: "ALL", label: "All submissions" },
  { value: "PENDING_REVIEW", label: "Pending review" },
  { value: "VERIFIED", label: "Verified" },
  { value: "ACTION_REQUIRED", label: "Action required" },
  { value: "REJECTED", label: "Rejected" },
];

function statusStyle(status: PersonalIdentityStatus) {
  if (status === "VERIFIED") return "bg-emerald-50 text-emerald-700";
  if (status === "REJECTED") return "bg-rose-50 text-rose-700";
  if (status === "PENDING_REVIEW" || status === "ACTION_REQUIRED") return "bg-amber-50 text-amber-800";
  return "bg-zinc-100 text-zinc-700";
}

export default async function AdminIdentityVerificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; search?: string; page?: string }>;
}) {
  await requirePageRole([Role.ADMIN]);
  await requirePagePermission(PERMISSIONS.USERS_VIEW);

  const params = await searchParams;
  const selectedStatus = statusTabs.some((tab) => tab.value === params.status)
    ? (params.status as PersonalIdentityStatus | "ALL")
    : "ALL";
  const search = params.search?.trim() || "";
  const page = Math.max(1, Number.parseInt(params.page || "1", 10) || 1);
  const pageSize = 25;
  const result = await adminService.listIdentityVerificationSubmissions({
    status: selectedStatus,
    search,
    skip: (page - 1) * pageSize,
    take: pageSize,
  });
  const totalPages = Math.max(1, Math.ceil(result.total / pageSize));

  const queryFor = (overrides: Record<string, string | number | undefined>) => {
    const query = new URLSearchParams();
    const status = overrides.status ?? selectedStatus;
    const nextSearch = overrides.search ?? search;
    const nextPage = overrides.page ?? page;
    if (status !== "ALL") query.set("status", String(status));
    if (nextSearch) query.set("search", String(nextSearch));
    if (nextPage !== 1) query.set("page", String(nextPage));
    const value = query.toString();
    return value ? `/admin/identity-verifications?${value}` : "/admin/identity-verifications";
  };

  return (
    <div className="space-y-6">
      <div>
        <h1>Identity verification</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Review submitted identity documents. Document previews and decisions are available from the user record.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {statusTabs.map((tab) => (
          <Link
            key={tab.value}
            href={queryFor({ status: tab.value, page: 1 })}
            className={`rounded-full px-3 py-1.5 text-xs font-medium ${selectedStatus === tab.value ? "bg-[var(--primary)] text-white" : "bg-[var(--surface-secondary)] text-[var(--muted-foreground)] hover:bg-zinc-200"}`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      <form className="flex gap-2" action="/admin/identity-verifications">
        {selectedStatus !== "ALL" && <input type="hidden" name="status" value={selectedStatus} />}
        <input
          name="search"
          defaultValue={search}
          placeholder="Search name or email"
          className="w-full max-w-sm rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm outline-none focus:border-zinc-500"
        />
        <button className="rounded-lg bg-[var(--primary)] px-4 py-2 text-sm font-medium text-white">Search</button>
      </form>

      <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-[var(--surface-secondary)] text-xs text-[var(--muted-foreground)]">
              <tr>
                <th className="px-4 py-3 font-medium">User</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Document</th>
                <th className="px-4 py-3 font-medium">Submitted</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {result.items.map((item) => (
                <tr key={item.userId}>
                  <td className="px-4 py-3"><div className="font-medium">{item.name}</div><div className="text-xs text-[var(--muted-foreground)]">{item.email}</div></td>
                  <td className="px-4 py-3">{item.role.toLowerCase()}</td>
                  <td className="px-4 py-3">{item.documentType.replace(/_/g, " ")}</td>
                  <td className="px-4 py-3">{new Date(item.submittedAt).toLocaleDateString()}</td>
                  <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-medium ${statusStyle(item.status)}`}>{item.status.replace(/_/g, " ").toLowerCase()}</span></td>
                  <td className="px-4 py-3"><Link className="font-medium underline" href={item.role === Role.HOST ? `/admin/hosts/${item.userId}` : `/admin/guests/${item.userId}`}>Open review</Link></td>
                </tr>
              ))}
              {result.items.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-[var(--muted-foreground)]">No identity verification submissions found.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] px-4 py-3 text-xs text-[var(--muted-foreground)]">
          <span>{result.total} submission{result.total === 1 ? "" : "s"}</span>
          <div className="flex gap-2">
            {page > 1 && <Link className="rounded border px-3 py-1.5" href={queryFor({ page: page - 1 })}>Previous</Link>}
            {page < totalPages && <Link className="rounded border px-3 py-1.5" href={queryFor({ page: page + 1 })}>Next</Link>}
          </div>
        </div>
      </div>
    </div>
  );
}
