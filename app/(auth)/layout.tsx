import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="account-page flex min-h-screen flex-col justify-center bg-white text-[#1F1F1F] font-sans">
      <main className="flex-1 flex flex-col justify-center bg-white">
        {children}
      </main>
    </div>
  );
}
