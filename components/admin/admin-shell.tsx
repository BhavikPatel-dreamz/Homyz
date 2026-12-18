"use client";

import React, { useState } from "react";
import { usePathname } from "next/navigation";
import { AdminSidebar } from "./admin-sidebar";
import { AdminHeader } from "./admin-header";

export function AdminShell({ children }: { children: React.ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();

  // Protected information previews still pass through the server-side admin
  // permission layouts, but render as the real website page rather than a
  // website page nested inside another admin shell.
  if (pathname?.startsWith("/admin/information-preview")) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen w-full bg-[#F8F9FA] dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 font-sans antialiased">
      {/* Left Collapsible Sidebar */}
      <AdminSidebar
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
      />

      {/* Main Right Layout Content */}
      <div className="flex flex-1 flex-col min-w-0 min-h-screen">
        {/* Admin Header */}
        <AdminHeader
          onToggleSidebar={() => setCollapsed((prev) => !prev)}
          onOpenMobileSidebar={() => setMobileOpen(true)}
        />

        {/* Dynamic Page Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 min-w-0 overflow-x-clip">
          {children}
        </main>
      </div>
    </div>
  );
}
