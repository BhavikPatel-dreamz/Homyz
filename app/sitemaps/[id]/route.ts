import { NextResponse } from "next/server";
import { sitemapService } from "@/services/sitemap.service";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const xml = await sitemapService.renderChunkSitemapXml(id);
  if (!xml) {
    return new NextResponse("Not Found", { status: 404 });
  }
  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=60",
    },
  });
}

