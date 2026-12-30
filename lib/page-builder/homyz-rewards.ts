import type { PageBuilderData } from "@/components/page-builder/types/data";
import type { PuckNode } from "./reusable-utils";

export const HOMYZ_REWARDS_SLUG = "guest-loyalty-and-rewards-program";
export const HOMYZ_REWARDS_TITLE = "Homyz Rewards: Guest Loyalty & Membership Program";
export const HOMYZ_REWARDS_INTRO =
  "Membership tiers, point accumulation rules, redemption options, and expiration terms for returning Guests.";

/**
 * Authoritative Homyz Rewards Puck page composition.
 * - Uses only supplied program terms (no invented benefits, ratings, badges, or stats).
 * - Excludes StayElite, Referral Credit, publication timestamps, and social features.
 */
export function buildHomyzRewardsPuckData(): PageBuilderData {
  const content: PuckNode[] = [
    {
      type: "Page Header",
      props: {
        id: "hr-rewards-hero",
        eyebrow: "Homyz Rewards",
        title: HOMYZ_REWARDS_TITLE,
        subtitle: HOMYZ_REWARDS_INTRO,
        variant: "editorial",
        backgroundColor: "#f5f3ef",
        breadcrumbs: [
          { label: "Home", href: "/" },
          { label: "Homyz Rewards", href: `/policies/${HOMYZ_REWARDS_SLUG}` },
        ],
        actions: [
          { label: "Explore stays", href: "/listings", style: "primary" },
          { label: "Membership tiers", href: "#membership-tiers", style: "secondary" },
        ],
        align: "start",
        showDivider: false,
        padding: "md",
      },
    } as unknown as PuckNode,

    {
      type: "Section",
      props: {
        id: "hr-rewards-tiers-section",
        eyebrow: "1. Membership Tiers & Progression",
        title: "Membership Tiers & Progression",
        subtitle:
          "Every registered Homyz Guest is automatically enrolled in Homyz Rewards at no cost. Guests progress through three membership tiers based on completed nights or total qualifying spend within a calendar year:",
        background: "#ffffff",
        padding: "comfortable",
        border: "subtle",
        radius: "xl",
        maxWidth: "full",
        content: [
          {
            type: "Rich Text",
            props: {
              id: "hr-rewards-tiers-anchor",
              content: '<div id="membership-tiers"></div>',
            },
          },
          {
            type: "ThreeColumn",
            props: {
              id: "hr-rewards-tier-cards",
              gap: 20,
              verticalAlign: "stretch",
              padding: "none",
              col1: [
                {
                  type: "Section",
                  props: {
                    id: "hr-tier-explorer",
                    eyebrow: "0–4 Nights",
                    title: "Explorer Tier",
                    subtitle: "Member-only seasonal rates and instant digital check-in access.",
                    background: "#f4f6f4",
                    padding: "compact",
                    border: "subtle",
                    radius: "xl",
                    maxWidth: "full",
                    content: [],
                  },
                },
              ],
              col2: [
                {
                  type: "Section",
                  props: {
                    id: "hr-tier-voyager",
                    eyebrow: "5–14 Nights",
                    title: "Voyager Tier",
                    subtitle:
                      "Earn 1.5x Homyz Points per SAR spent, priority customer support routing, and complimentary late check-out requests (subject to Host availability).",
                    background: "#f7f3eb",
                    padding: "compact",
                    border: "subtle",
                    radius: "xl",
                    maxWidth: "full",
                    content: [],
                  },
                },
              ],
              col3: [
                {
                  type: "Section",
                  props: {
                    id: "hr-tier-ambassador",
                    eyebrow: "15+ Nights",
                    title: "Ambassador Tier",
                    subtitle:
                      "Earn 2x Homyz Points per SAR spent, 24/7 dedicated VIP concierge support, and one complimentary flexible cancellation upgrade per year.",
                    background: "#eef2f6",
                    padding: "compact",
                    border: "subtle",
                    radius: "xl",
                    maxWidth: "full",
                    content: [],
                  },
                },
              ],
            },
          },
        ],
      },
    } as unknown as PuckNode,

    {
      type: "Section",
      props: {
        id: "hr-rewards-comparison",
        eyebrow: "Tier Comparison",
        title: "Compare membership benefits",
        subtitle: "Qualification is based on completed nights or total qualifying spend within a calendar year.",
        background: "#fafafa",
        padding: "comfortable",
        border: "subtle",
        radius: "xl",
        maxWidth: "full",
        content: [
          {
            type: "Rich Text",
            props: {
              id: "hr-rewards-comparison-table",
              content:
                '<table><thead><tr><th>Tier</th><th>Completed Nights</th><th>Included Benefits</th></tr></thead><tbody>' +
                '<tr><td><strong>Explorer Tier</strong></td><td>0–4 Nights</td><td>Member-only seasonal rates and instant digital check-in access.</td></tr>' +
                '<tr><td><strong>Voyager Tier</strong></td><td>5–14 Nights</td><td>Earn 1.5x Homyz Points per SAR spent, priority customer support routing, and complimentary late check-out requests (subject to Host availability).</td></tr>' +
                '<tr><td><strong>Ambassador Tier</strong></td><td>15+ Nights</td><td>Earn 2x Homyz Points per SAR spent, 24/7 dedicated VIP concierge support, and one complimentary flexible cancellation upgrade per year.</td></tr>' +
                "</tbody></table>",
            },
          },
        ],
      },
    } as unknown as PuckNode,

    {
      type: "FeatureCards",
      props: {
        id: "hr-rewards-points",
        heading: "2. Earning & Redeeming Homyz Points",
        description: "How Homyz Points are earned, redeemed toward future stays, and kept active.",
        columns: 3,
        variant: "bordered",
        items: [
          {
            icon: "sparkles",
            title: "Earning points",
            description: "Points are credited to your Homyz Wallet 48 hours after check-out from a completed, paid stay.",
          },
          {
            icon: "check",
            title: "Redeeming points",
            description: "Points may be redeemed directly at checkout toward future accommodation bookings on Homyz (100 Points = SAR 1.00).",
          },
          {
            icon: "calendar",
            title: "Points expiration",
            description: "Points remain valid for 18 months from the date of last qualifying booking activity and have no cash redemption value.",
          },
        ],
      },
    } as unknown as PuckNode,

    {
      type: "CTA",
      props: {
        id: "hr-rewards-cta",
        eyebrow: "Homyz Rewards",
        heading: "Start earning on your next stay",
        description: "Every registered Homyz Guest is automatically enrolled in Homyz Rewards at no cost.",
        primaryLabel: "Explore stays",
        primaryHref: "/listings",
        secondaryLabel: "Help Center",
        secondaryHref: "/help",
        variant: "forest",
      },
    } as unknown as PuckNode,
  ];

  return {
    root: {
      props: {
        title: HOMYZ_REWARDS_TITLE,
        description: HOMYZ_REWARDS_INTRO,
        background: "white",
        fontFamily: "poppins",
        showPageIntro: false,
        slug: HOMYZ_REWARDS_SLUG,
        seoTitle: `${HOMYZ_REWARDS_TITLE} | Homyz`,
        metaDescription: HOMYZ_REWARDS_INTRO,
        pageType: "POLICY",
      },
    },
    content: content as PageBuilderData["content"],
  };
}

