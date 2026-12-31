"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/lib/i18n/language-context";

export function AdminBreadcrumb() {
  const pathname = usePathname();
  const { t } = useLanguage();

  const getBreadcrumbs = (path: string) => {
    const items = [{ label: t("admin_breadcrumb_root", "Admin"), href: "/admin" }];

    if (path === "/admin" || path === "/admin/") {
      items.push({ label: t("admin_breadcrumb_overview", "Overview"), href: "/admin" });
      return items;
    }

    if (path === "/admin/profile" || path.startsWith("/admin/profile/")) {
      items.push({ label: t("admin_profile_nav_label", "My Profile"), href: "/admin/profile" });
      return items;
    }

    if (path === "/admin/security-access" || path.startsWith("/admin/security-access/")) {
      items.push({ label: t("header_security_access", "Security & Access"), href: "/admin/security-access" });
      return items;
    }

    if (path.startsWith("/admin/hosts")) {
      items.push({ label: "Management", href: "/admin/hosts" });
      items.push({ label: "Hosts", href: "/admin/hosts" });
      if (path.split("/").length > 3) {
        items.push({ label: "Host Details", href: path });
      }
      return items;
    }

    if (path.startsWith("/admin/guests")) {
      items.push({ label: "Management", href: "/admin/guests" });
      items.push({ label: "Guests", href: "/admin/guests" });
      if (path.split("/").length > 3) {
        items.push({ label: "Guest Details", href: path });
      }
      return items;
    }

    if (path.startsWith("/admin/roles")) {
      items.push({ label: "Administration", href: "/admin/roles" });
      items.push({ label: "Roles & Permissions", href: "/admin/roles" });
      return items;
    }

    if (path.startsWith("/admin/admins")) {
      items.push({ label: "Administration", href: "/admin/admins" });
      items.push({ label: "Admin Accounts", href: "/admin/admins" });
      return items;
    }

    if (path.startsWith("/admin/activity-logs")) {
      items.push({ label: "Administration", href: "/admin/activity-logs" });
      items.push({ label: "Audit Logs", href: "/admin/activity-logs" });
      return items;
    }

    const parts = path.split("/").filter(Boolean);
    parts.forEach((part, idx) => {
      if (part === "admin") return;
      const href = "/" + parts.slice(0, idx + 1).join("/");
      const label = part.charAt(0).toUpperCase() + part.slice(1).replace(/-/g, " ");
      items.push({ label, href });
    });

    return items;
  };

  const breadcrumbs = getBreadcrumbs(pathname);

  return (
    <nav className="flex items-center gap-1.5 text-xs text-[var(--muted-foreground)] font-medium overflow-x-auto py-1 select-none">
      {breadcrumbs.map((item, index) => {
        const isLast = index === breadcrumbs.length - 1;

        return (
          <div key={`${item.href}-${index}`} className="flex items-center gap-1.5 whitespace-nowrap">
            {index > 0 && (
              <svg aria-hidden="true" className="w-3 h-3 text-[var(--muted-foreground)] opacity-60 shrink-0 rtl:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            )}
            {isLast ? (
              <span className="font-medium text-muted-foreground">{item.label}</span>
            ) : (
              <Link href={item.href} className="hover:text-muted-foreground transition-colors">
                {item.label}
              </Link>
            )}
          </div>
        );
      })}
    </nav>
  );
}
