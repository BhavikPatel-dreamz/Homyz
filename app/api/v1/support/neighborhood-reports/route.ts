import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { SupportCaseParticipantRole, SupportCasePriority, SupportCaseStatus } from "@/generated/prisma/enums";
import { checkRateLimitAsync } from "@/lib/services/rate-limit";

export const dynamic = "force-dynamic";
const schema = z.object({ type: z.enum(["noise", "gathering", "safety", "property", "other"]), location: z.string().trim().min(5).max(300), description: z.string().trim().min(20).max(5000), contact: z.string().trim().min(5).max(254).email().or(z.string().trim().min(8).max(24)), website: z.string().max(0).optional(), idempotencyKey: z.string().uuid().optional() });
export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const rate = await checkRateLimitAsync(`neighborhood-report:${ip}`, 5, 3600);
  if (!rate.allowed) return NextResponse.json({ error: "Please wait before sending another report." }, { status: 429, headers: { "Retry-After": String(rate.retryAfter) } });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the report details and try again." }, { status: 400 });
  if (parsed.data.website) return NextResponse.json({ received: true }, { status: 202 });
  const caseData = { reporterRole: SupportCaseParticipantRole.GUEST, category: "NEIGHBORHOOD_CONCERN", issueType: parsed.data.type, subject: `Neighborhood concern: ${parsed.data.type}`, description: `Location: ${parsed.data.location}\nContact: ${parsed.data.contact}\n\n${parsed.data.description}`, priority: parsed.data.type === "safety" ? SupportCasePriority.HIGH : SupportCasePriority.MEDIUM, status: SupportCaseStatus.OPEN } as const;
  const existing = parsed.data.idempotencyKey ? await prisma.supportCase.findUnique({ where: { idempotencyKey: parsed.data.idempotencyKey }, select: { caseNumber: true } }) : null;
  if (existing) return NextResponse.json({ received: true, reference: existing.caseNumber }, { status: 200 });
  try {
    const row = await prisma.supportCase.create({ data: { ...caseData, caseNumber: `NC-${crypto.randomUUID().slice(0, 12).toUpperCase()}`, idempotencyKey: parsed.data.idempotencyKey } });
    return NextResponse.json({ received: true, reference: row.caseNumber }, { status: 201 });
  } catch (error) {
    if (parsed.data.idempotencyKey && error && typeof error === "object" && "code" in error && error.code === "P2002") {
      const duplicate = await prisma.supportCase.findUnique({ where: { idempotencyKey: parsed.data.idempotencyKey }, select: { caseNumber: true } });
      if (duplicate) return NextResponse.json({ received: true, reference: duplicate.caseNumber }, { status: 200 });
    }
    throw error;
  }
}
