#!/usr/bin/env tsx
import { homepageService } from "@/services/homepage.service";

async function main() {
  const data = await homepageService.getHomepageData({});
  console.log("Homepage mode:", data.mode);
  console.log("Sections:", data.sections.length);
  for (const s of data.sections) {
    console.log(`  - ${s.title} (${s.id}) priority=${s.priority} props=${s.properties.length} total=${s.totalCount}`);
  }
}

main().catch(console.error);