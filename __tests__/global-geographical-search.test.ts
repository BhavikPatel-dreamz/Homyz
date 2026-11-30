import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { normalizeCountry } from "@/lib/location/country-normalization";
import { resolveSearchContext } from "@/lib/location/search-context";

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");

test("country aliases resolve to a canonical global country identity", async () => {
  for (const [input, expectedCode] of [
    ["Saudi Arabia", "SA"],
    ["KSA", "SA"],
    ["المملكة العربية السعودية", "SA"],
    ["United Arab Emirates", "AE"],
    ["UAE", "AE"],
  ] as const) {
    assert.equal(normalizeCountry(input)?.code, expectedCode, input);
  }

  const context = await resolveSearchContext({ destination: "KSA", locationType: "country" });
  assert.equal(context?.placeType, "country");
  assert.equal(context?.countryCode, "SA");
  assert.equal(context?.city, null);
  assert.equal(context?.latitude, null);
});

test("public listing search uses administrative fields for countries and cities, not a country radius", () => {
  const service = read("services/listing.service.ts");
  const api = read("app/api/v1/listings/route.ts");

  assert.match(service, /countryIdentity\.storedValues/);
  assert.match(service, /if \(isCountrySearch\)/);
  assert.match(service, /effectiveLocationType === "city" && effectiveCity/);
  assert.match(service, /const usesRadius = !isCountrySearch && !isStructuredArea/);
  assert.match(api, /firstQueryValue\("country", "countryCode"\)/);
});
