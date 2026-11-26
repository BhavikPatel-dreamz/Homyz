import { NextResponse } from "next/server";
import { sitemapService } from "@/services/sitemap.service";

export const dynamic = "force-dynamic";

export async function GET() {
  const xml = await sitemapService.renderRootSitemapXml();
  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=60",
    },
  });
}

