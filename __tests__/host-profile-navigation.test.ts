import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("public host links stay available for a published host and use the host identifier", () => {
  const service = read("services/user.service.ts");
  const loader = service.slice(service.indexOf("async function getPublicHostProfile"), service.indexOf("async function searchUsers"));
  const listingClient = read("app/listings/[id]/public-listing-detail-client.tsx");

  assert.match(loader, /profileIsExplicitlyPrivate/);
  assert.match(loader, /publicListingCountWhenPrivate === 0/);
  assert.match(loader, /hostId: host\.id/);
  assert.match(listingClient, /`\/users\/profile\/\$\{listing\.host\.id\}`/);
});

test("host card is the profile link while messaging and reporting remain separate actions", () => {
  const meetHost = read("components/listings/detail/meet-your-host-section.tsx");
  const overview = read("components/listings/detail/property-overview-section.tsx");

  assert.match(meetHost, /href=\{hostProfileHref\}/);
  assert.match(meetHost, /cursor-pointer/);
  assert.doesNotMatch(meetHost, /listing_detail_view_host_profile/);
  assert.ok(
    meetHost.indexOf("listing_detail_host_speaks") < meetHost.indexOf("Report this host"),
    "report action follows the host facts",
  );
  assert.match(meetHost, /onClick=\{onOpenContactHost\}/);
  assert.match(meetHost, /onClick=\{onReportHost\}/);
  assert.match(overview, /metadata: \{ hostId: host\?\.id, source: "summary_avatar" \}/);
  assert.match(overview, /metadata: \{ hostId: host\?\.id, source: "summary_title" \}/);
});
