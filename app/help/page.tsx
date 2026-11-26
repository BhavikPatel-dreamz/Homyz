import type { Metadata } from "next";
import { seoService } from "@/services/seo.service";
import { HelpClient } from "./help-client";

export async function generateMetadata(): Promise<Metadata> {
  return seoService.resolveStaticPublicRouteMetadata("/help");
}

export default function HelpCentrePage() {
  return <HelpClient />;
}
