import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");

test("AuthPageSkeleton mirrors exact HomyzAuthForm two-column layout, containers, and responsive promo image rules", () => {
  const skeleton = read("components/auth/auth-page-skeleton.tsx");
  const authForm = read("components/forms/homyz-auth-form.tsx");
  const authHero = read("components/auth/auth-hero-image.tsx");
  const authLoading = read("app/(auth)/loading.tsx");

  // App (auth) loading route renders AuthPageSkeleton
  assert.match(authLoading, /AuthPageSkeleton/);

  // Shared page wrapper & responsive container footprint match HomyzAuthForm
  assert.match(skeleton, /max-w-\[1318px\]/);
  assert.match(authForm, /max-w-\[1318px\]/);
  assert.match(skeleton, /max-w-\[538px\].*lg:w-1\/2.*xl:w-\[643px\]/);
  assert.match(skeleton, /lg:pl-13\.5/);

  // Left column placeholders: back button, heading, subtitle, country code (171px) + phone (flex-1), disclaimer, continue, or divider, 3 social buttons, continue with email
  assert.match(skeleton, /sm:w-\[171px\]/);
  assert.match(skeleton, /h-\[56px\]/);
  assert.match(skeleton, /rounded-\[30px\].*bg-\[#FCDF9C\]/);
  assert.match(skeleton, /grid-cols-3/);
  assert.match(skeleton, /bg-\[#E9EBFF\]/);
  assert.match(skeleton, /skeleton-shimmer/);

  // Mobile and desktop hero image skeletons match AuthHeroImage dimensions & visibility breakpoints
  assert.match(skeleton, /aspect-\[4\/4\.5\].*max-h-\[460px\].*lg:hidden/);
  assert.match(skeleton, /hidden.*h-\[520px\].*max-w-\[619px\].*lg:block.*lg:h-\[580px\].*lg:w-1\/2.*xl:h-\[714px\].*xl:w-\[619px\]/);
  assert.match(authHero, /aspect-\[4\/4\.5\].*max-h-\[460px\].*lg:hidden/);
  assert.match(authHero, /hidden.*h-\[520px\].*max-w-\[619px\].*lg:block.*lg:h-\[580px\].*lg:w-1\/2.*xl:h-\[714px\].*xl:w-\[619px\]/);

  // AuthHeroImage provides non-blocking shimmer behind cached/async image without hiding form
  assert.match(authHero, /skeleton-shimmer/);
  assert.match(authHero, /img\.complete/);
  assert.match(authHero, /onLoad/);

  // HomyzAuthForm must NOT gate the phone/email form behind an artificial mounted delay
  assert.doesNotMatch(authForm, /\{!mounted\s*\?/);

  // Obeys GEMINI font-weight policy
  for (const [name, src] of [
    ["auth-page-skeleton.tsx", skeleton],
    ["auth-hero-image.tsx", authHero],
    ["homyz-auth-form.tsx", authForm],
  ] as const) {
    assert.doesNotMatch(src, /\b(font-bold|font-semibold)\b|<b\b|<strong\b/i, `${name} obeys GEMINI font-weight guideline`);
  }
});

