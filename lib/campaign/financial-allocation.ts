import { AppError } from "@/lib/api/errors";
import type { CampaignOffer, FundingSource } from "@/lib/cms/campaign-registry";

/** All values are integer minor currency units. */
export type CampaignFundingAllocation = {
  fundingSource: FundingSource;
  campaignDiscountAmount: number;
  hostContributionAmount: number;
  homyzContributionAmount: number;
};

/**
 * Splits one already-calculated campaign discount. For shared funding, any
 * indivisible minor unit goes to Homyz, so the host is never overcharged.
 */
export function allocateCampaignFunding(
  offer: Pick<CampaignOffer, "fundingSource" | "hostSharePercent" | "platformSharePercent">,
  campaignDiscountAmount: number,
): CampaignFundingAllocation {
  const amount = Math.max(0, Math.round(campaignDiscountAmount));
  const fundingSource = offer.fundingSource;
  if (!fundingSource) throw AppError.badRequest("Campaign funding configuration is incomplete");

  if (fundingSource === "HOMYZ") {
    return { fundingSource, campaignDiscountAmount: amount, hostContributionAmount: 0, homyzContributionAmount: amount };
  }
  if (fundingSource === "HOST") {
    return { fundingSource, campaignDiscountAmount: amount, hostContributionAmount: amount, homyzContributionAmount: 0 };
  }

  const hostShare = offer.hostSharePercent ?? 0;
  const homyzShare = offer.platformSharePercent ?? 0;
  if (hostShare < 0 || homyzShare < 0 || hostShare + homyzShare !== 100) {
    throw AppError.badRequest("Shared campaign funding must allocate exactly 100% between Host and Homyz");
  }
  const hostContributionAmount = Math.floor((amount * hostShare) / 100);
  return {
    fundingSource,
    campaignDiscountAmount: amount,
    hostContributionAmount,
    homyzContributionAmount: amount - hostContributionAmount,
  };
}
