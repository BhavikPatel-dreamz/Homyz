import type { MetadataRoute } from "next";
import { getTrustedSiteUrl, isNonProductionEnvironment } from "@/lib/seo/seo-config";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getTrustedSiteUrl();

  // Protect development, preview, and staging deployments from search indexing.
  if (isNonProductionEnvironment()) {
    return {
      rules: [
        {
          userAgent: "*",
          disallow: "/",
        },
      ],
    };
  }

  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/listings",
          "/listings/",
          "/stay/",
          "/giftcards",
          "/help",
          "/help/",
          "/hosting",
          "/hosting-resources",
          "/hosting-resources/",
          "/policies",
          "/policies/",
          "/about",
          "/how-it-works",
          "/become-a-host",
          "/safety",
          "/cancellation-policy",
          "/payments-and-fees",
          "/contact-support",
          "/stayelite",
          "/referrals",
          "/_next/static/",
          "/images/",
          "/uploads/",
        ],
        disallow: [
          "/admin",
          "/host",
          "/dashboard",
          "/bookings",
          "/messages",
          "/account-settings",
          "/profile",
          "/loyalty",
          "/travel-profile",
          "/book",
          "/wishlists",
          "/api",
          "/login",
          "/register",
          "/forgot-password",
          "/reset-password",
          "/verify",
          "/accept-invitation",
          "/co-host-invitations",
          "/not-available",
          "/visual-audit",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
