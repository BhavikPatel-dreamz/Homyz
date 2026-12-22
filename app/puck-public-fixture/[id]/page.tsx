import { notFound } from "next/navigation";
import { resolvePublishedPuckPage } from "@/services/information-puck-public.service";
import { PuckPublicClient } from "@/components/page-builder/renderer/puck-public-client";

export default async function PuckPublicFixturePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ locale?: string }> }) {
  const databaseUrl = process.env.DATABASE_URL;
  if (process.env.HOMYZ_ISOLATED_PREVIEW !== "1" || !databaseUrl || new URL(databaseUrl).pathname !== "/homyz_puck_phase12") notFound();
  const { id } = await params;
  if (!/^[a-z0-9-]{6,64}$/i.test(id)) notFound();
  const { locale } = await searchParams;
  const page = await resolvePublishedPuckPage(id, locale?.slice(0, 12) || "en");
  if (!page) notFound();
  return <PuckPublicClient data={page.data} resolution={page.resolution} />;
}
