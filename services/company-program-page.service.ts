import { prisma } from "@/lib/db/prisma";
import { STAYELITE_TIER_DEFINITIONS } from "@/services/stayelite-tier.service";
import { getReferralProgramConfig, getHostReferralProgramConfig } from "@/services/app-settings.service";

function ruleText(value: unknown): string[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.entries(value).flatMap(([key, detail]) => {
    const label = key.replace(/([A-Z])/g, " $1").toLowerCase();
    if (detail === true) return [label[0].toUpperCase() + label.slice(1)];
    if (typeof detail !== "number") return [];
    if (key === "averageGuestRating") return [`Average guest rating ${detail}+`];
    return [`${detail} ${label}`];
  });
}

function activeBenefitNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [];
    const benefit = item as { active?: unknown; key?: unknown };
    return benefit.active === true && typeof benefit.key === "string" ? [benefit.key.replaceAll("_", " ").toLowerCase()] : [];
  });
}

export async function getStayElitePresentation() {
  const configured = await prisma.stayEliteTierDefinition.findMany({ where: { enabled: true }, orderBy: { displayOrder: "asc" } });
  // The existing tier service is the operational fallback when definitions have
  // not been materialized in this database. It is never seeded or mutated here.
  const rows = configured.length ? configured.map((row) => ({ code: row.code, name: row.displayName, qualification: row.qualificationConfig, benefits: row.benefitMetadata }))
    : STAYELITE_TIER_DEFINITIONS.map((row) => ({ code: row.code, name: row.displayName, qualification: row.qualification, benefits: row.benefits }));
  return rows.map((row) => ({ code: row.code, name: row.name, qualification: ruleText(row.qualification), benefits: activeBenefitNames(row.benefits) }));
}

export async function getReferralPresentation() {
  const [guest, host] = await Promise.all([getReferralProgramConfig(), getHostReferralProgramConfig()]);
  return { guestPoints: guest?.inviterRewardPoints ?? null, hostAmount: host ? new Intl.NumberFormat("en", { style: "currency", currency: host.currency }).format(host.rewardAmountCents / 100) : null };
}
