"use client";

import Link from "next/link";
import { useLanguage } from "@/lib/i18n/language-context";

// Rendered by unauthorized() (401). Pages generally prefer redirect("/login"),
// but this covers any explicit unauthorized() call. Requires authInterrupts.
export default function Unauthorized() {
  const { t } = useLanguage();

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <p className="text-sm font-medium text-[#727272]">401</p>
      <h1>
        {t("auth_unauthorized_title", "Sign in required")}
      </h1>
      <p className="max-w-md text-zinc-600 dark:text-[#727272]">
        {t("auth_unauthorized_desc", "You need to be signed in to view this page.")}
      </p>
      <Link
        href="/login"
        className="rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-50 dark:text-[#1F1F1F]"
      >
        {t("auth_unauthorized_login_cta", "Go to sign in")}
      </Link>
    </main>
  );
}
