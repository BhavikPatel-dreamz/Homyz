import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");

test("HeaderSearchContext prevents infinite reverse-geocode loops and clears stale country params", () => {
  const ctxSrc = read("components/header/header-search-context.tsx");
  const expandedSrc = read("components/header/expanded-search-bar.tsx");
  const mobileSrc = read("components/header/mobile-search-dialog.tsx");

  // 1. clearDestination must not execute a search or trigger geolocation loops
  const clearFnMatch = ctxSrc.match(/const clearDestination = useCallback\(\(\) => \{[\s\S]*?\}, \[\]\);/);
  assert.ok(clearFnMatch, "clearDestination callback exists with stable dependencies");
  assert.doesNotMatch(clearFnMatch[0], /executeSearchRef|reverse-geocode|geolocation/);

  // 2. executeSearch must never recursively re-invoke itself via geolocation with spreading overrides
  const executeFnMatch = ctxSrc.match(/const executeSearch = useCallback\([\s\S]*?\n    \},\s*\n\s*\[/);
  assert.ok(executeFnMatch, "executeSearch callback exists");
  assert.doesNotMatch(executeFnMatch[0], /reverse-geocode|navigator\.geolocation|executeSearchRef\.current/);

  // 3. executeSearch clears stale location & country query params when switching destination/country
  for (const param of ["location", "placeName", "fullAddress", "country", "countryCode", "city", "lat", "lng"]) {
    assert.ok(executeFnMatch[0].includes(`"${param}"`), `executeSearch cleans stale "${param}" query parameter`);
  }

  // 4. Typing destination clears stale selectedLocation via updateDestinationInput
  assert.match(ctxSrc, /const updateDestinationInput = useCallback/);
  assert.match(expandedSrc, /updateDestinationInput\(e\.target\.value\)/);
  assert.match(mobileSrc, /updateDestinationInput\(e\.target\.value\)/);

  // 5. Clicking inside desktop Where input keeps activeField="where" open instead of toggling closed
  assert.doesNotMatch(expandedSrc, /onClick=\{\(e\) => \{\s*e\.stopPropagation\(\);\s*toggleField\("where"\);/);

  // 6. handleUseCurrentLocation guards against overlapping reverse-geocode calls
  assert.match(ctxSrc, /isLocatingRef\.current/);

  // 7. URL-sync effect tracks serialized query string instead of unstable searchParams object identity
  assert.match(ctxSrc, /prevUrlQueryKeyRef\.current === urlQueryKey/);
});
