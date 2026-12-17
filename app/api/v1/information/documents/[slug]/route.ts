import { NextResponse } from "next/server";
import { apiHandler } from "@/lib/api/handler";
import { ok } from "@/lib/api/response";
import { informationPublicService } from "@/services/information-public.service";

export const GET = apiHandler(async (request, context: { params: Promise<{ slug: string }> }) => {
  const { slug } = await context.params;
  const item = await informationPublicService.getPublishedDocument(slug, request.nextUrl.searchParams.get("locale")?.slice(0, 12) || "en");
  return item ? ok(item) : NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
});
