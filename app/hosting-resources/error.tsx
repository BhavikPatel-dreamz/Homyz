"use client";
import Link from "next/link";
export default function GuidanceError({ retry }: { retry: () => void }) {
  return <main className="mx-auto max-w-2xl px-5 py-20"><h1 className="text-3xl font-semibold">Guidance is temporarily unavailable</h1><p className="mt-4 text-neutral-600">Please try again, or contact support if you need help.</p><div className="mt-6 flex flex-wrap gap-4"><button onClick={retry} className="rounded-full bg-neutral-950 px-5 py-3 text-white">Try again</button><Link href="/contact-support" className="px-5 py-3 underline">Contact support</Link></div></main>;
}
