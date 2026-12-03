"use client";

import { useLanguage } from "@/lib/i18n/language-context";

export default function VisualAuditPage() {
  const { t } = useLanguage();

  return (
    <main className="flex min-h-screen items-center justify-center bg-white px-6 py-12">
      <div className="w-full max-w-2xl rounded-2xl border border-zinc-200 bg-zinc-50 p-8 text-center shadow-sm">
        <h1 className="text-2xl font-medium text-[#1F1F1F]">
          {t("visual_audit_title", "Visual Audit")}
        </h1>
        <p className="mt-3 text-sm text-[#727272]">
          {t(
            "visual_audit_placeholder",
            "This page is intentionally left as a placeholder until the audit content is added.",
          )}
        </p>
      </div>
    </main>
  );
}
