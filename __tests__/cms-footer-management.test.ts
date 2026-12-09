import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_FOOTER_CONFIG,
  FooterConfigPayloadSchema,
  HOMYZ_INTERNAL_ROUTES,
  applyFooterLocale,
  hasUnsafeScriptOrProtocol,
  isSafeCssColor,
  isSafeFooterDestination,
  isSafeSocialUrl,
  normalizeFooterDestination,
  resolveEffectiveCopyrightText,
  resolveEffectiveLicensingParts,
  resolveFooterDisplaySlices,
  shouldRenderFooterForContext,
} from "../lib/cms/footer-config";
import { cmsFooterService } from "../services/cms-footer.service";
import { prisma } from "../lib/db/prisma";
import { closeRedis } from "../lib/redis/client";
import { AppError } from "../lib/api/errors";
import type { AuthUser } from "../lib/auth/types";

test("1. Default footer configuration preserves all production sections, links, social icons & legal links", () => {
  const parsed = FooterConfigPayloadSchema.parse(DEFAULT_FOOTER_CONFIG);

  assert.equal(parsed.columns.length, 3);
  assert.deepEqual(
    parsed.columns.map((c) => c.title),
    ["Support", "Hosting", "Homyz"]
  );
  assert.equal(parsed.columns[0].links.length, 5);
  assert.equal(parsed.columns[1].links.length, 7);
  assert.equal(parsed.columns[2].links.length, 5);

  assert.deepEqual(
    parsed.socialLinks.map((s) => s.platform),
    ["facebook", "twitter", "instagram"]
  );
  assert.deepEqual(
    parsed.bottomLinks.map((b) => b.label),
    ["Privacy", "Terms", "Cookies"]
  );
  assert.equal(parsed.showBackToTop, true);
  assert.equal(parsed.showSocialIcons, true);
  assert.equal(parsed.copyrightNotice, "© 2026 Homyz Inc. All rights reserved.");
  assert.ok(HOMYZ_INTERNAL_ROUTES.length >= 20);
});

test("2. Legacy DB payloads without newly added optional fields parse cleanly", () => {
  const legacyPayload = {
    columns: [
      {
        id: "col-support",
        title: "Support",
        displayOrder: 1,
        enabled: true,
        links: [
          { id: "lnk-help", label: "Help Center", href: "/help", enabled: true, displayOrder: 1 },
        ],
      },
    ],
    socialLinks: [
      { id: "soc-fb", platform: "facebook", url: "https://facebook.com", enabled: true, displayOrder: 1 },
    ],
    bottomLinks: [
      { id: "bot-privacy", label: "Privacy", href: "/privacy", enabled: true, displayOrder: 1 },
    ],
    copyrightNotice: "© 2026 Homyz Inc. All rights reserved.",
    legalNotice: "",
    showBackToTop: true,
    showSocialIcons: true,
    appearance: {
      backgroundColor: "#F3F4F5",
      textColor: "#000000",
      mutedTextColor: "#727272",
      borderColor: "rgba(31,31,31,0.9)",
      accentColor: "#FCDF9C",
    },
  };

  const parsed = FooterConfigPayloadSchema.parse(legacyPayload);
  assert.equal(parsed.displaySettings.footerVisible, true);
  assert.equal(parsed.displaySettings.hostMode, "workspace_bar");
  assert.equal(parsed.displaySettings.copyrightPlacement, "left");
  assert.equal(parsed.displaySettings.legalLinksPlacement, "inline_with_copyright");
  assert.equal(parsed.displaySettings.licensingPlacement, "right");
  assert.equal(parsed.displaySettings.bottomLinksOrder, "after_copyright");
  assert.equal(parsed.displaySettings.showLegalSeparatorDot, true);
  assert.equal(parsed.appearance.columnLayout, "3-col");
  assert.equal(parsed.columns[0].placement, "ALL");

  const splitBottom = FooterConfigPayloadSchema.parse({
    ...legacyPayload,
    displaySettings: {
      copyrightPlacement: "right",
      legalLinksPlacement: "left",
      licensingPlacement: "center",
      bottomLinksOrder: "before_copyright",
      showLegalSeparatorDot: false,
    },
  });
  assert.equal(splitBottom.displaySettings.copyrightPlacement, "right");
  assert.equal(splitBottom.displaySettings.legalLinksPlacement, "left");
  assert.equal(splitBottom.displaySettings.licensingPlacement, "center");
  assert.equal(splitBottom.displaySettings.showLegalSeparatorDot, false);
});

test("3. URL, script, protocol, and CSS color safety validation rejects unsafe inputs", () => {
  assert.equal(hasUnsafeScriptOrProtocol("javascript:alert(1)"), true);
  assert.equal(hasUnsafeScriptOrProtocol("  java\nscript:alert(1)"), true);
  assert.equal(hasUnsafeScriptOrProtocol("vbscript:msgbox(1)"), true);
  assert.equal(hasUnsafeScriptOrProtocol("data:text/html,<script>alert(1)</script>"), true);
  assert.equal(hasUnsafeScriptOrProtocol("<script>alert(1)</script>"), true);

  assert.equal(isSafeFooterDestination("javascript:alert(1)", "INTERNAL"), false);
  assert.equal(isSafeFooterDestination("//evil.com/phish", "INTERNAL"), false);
  assert.equal(isSafeFooterDestination("/help", "INTERNAL"), true);
  assert.equal(isSafeFooterDestination("https://homyz.com/blog", "EXTERNAL"), true);
  assert.equal(isSafeFooterDestination("ftp://files.example.com", "EXTERNAL"), false);
  assert.equal(
    isSafeFooterDestination(normalizeFooterDestination("support@homyz.com", "EMAIL"), "EMAIL"),
    true
  );
  assert.equal(
    isSafeFooterDestination(normalizeFooterDestination("+966501234567", "PHONE"), "PHONE"),
    true
  );
  assert.equal(isSafeFooterDestination("#action-open_cookie_preferences", "ACTION"), true);

  assert.equal(isSafeSocialUrl("javascript:alert(1)"), false);
  assert.equal(isSafeSocialUrl("https://instagram.com/homyz"), true);

  assert.equal(isSafeCssColor("#F3F4F5"), true);
  assert.equal(isSafeCssColor("rgba(31,31,31,0.9)"), true);
  assert.equal(isSafeCssColor("red; background-image: url(https://evil.com)"), false);

  const badPayload = structuredClone(DEFAULT_FOOTER_CONFIG);
  badPayload.columns[0].links[0].href = "javascript:alert('xss')";
  const res = FooterConfigPayloadSchema.safeParse(badPayload);
  assert.equal(res.success, false);
});

test("4. Visibility rules, surface placement, route filters, and intentionally disabled states", () => {
  const cfg = structuredClone(DEFAULT_FOOTER_CONFIG);
  cfg.columns[0].enabled = false; // Intentionally disable Support
  cfg.columns[1].placement = "HOST";
  cfg.columns[2].links[0].authVisibility = "AUTHENTICATED";

  // Client guest should not see Support (disabled), Hosting (HOST only), or Newsroom (AUTHENTICATED)
  const guestSlices = resolveFooterDisplaySlices(cfg, {
    surface: "CLIENT",
    isAuthenticated: false,
    pathname: "/",
  });
  assert.deepEqual(
    guestSlices.visibleColumns.map((c) => c.title),
    ["Homyz"]
  );
  assert.equal(guestSlices.visibleColumns[0].links.some((l) => l.label === "Newsroom"), false);

  // Host authenticated should see Hosting + Homyz + Newsroom
  const hostAuthSlices = resolveFooterDisplaySlices(cfg, {
    surface: "HOST",
    isAuthenticated: true,
    pathname: "/host/today",
  });
  assert.deepEqual(
    hostAuthSlices.visibleColumns.map((c) => c.title),
    ["Hosting", "Homyz"]
  );
  assert.equal(hostAuthSlices.visibleColumns[1].links.some((l) => l.label === "Newsroom"), true);

  // Route filters & master visibility
  cfg.displaySettings.hiddenRoutes = ["/book/*"];
  assert.equal(
    shouldRenderFooterForContext(cfg, { surface: "CLIENT", pathname: "/book/123" }),
    false
  );
  assert.equal(
    shouldRenderFooterForContext(cfg, { surface: "CLIENT", pathname: "/listings" }),
    true
  );

  cfg.displaySettings.footerVisible = false;
  assert.equal(
    shouldRenderFooterForContext(cfg, { surface: "CLIENT", pathname: "/listings" }),
    false
  );
});

test("5. Auto copyright year, licensing/CR formatting, and locale translation overlay", () => {
  const cfg = structuredClone(DEFAULT_FOOTER_CONFIG);
  cfg.autoCopyrightYear = true;
  cfg.copyrightNotice = "© 2024 Homyz Inc. All rights reserved.";
  cfg.licensingInfo = "Licensed under Saudi Ministry of Tourism";
  cfg.commercialRegistration = "CR: 1010892341";
  cfg.translations = {
    ar: { copyrightNotice: "© 2026 هومز" },
  };
  cfg.columns[0].translations = { ar: { title: "الدعم" } };

  const currentYear = String(new Date().getFullYear());
  assert.ok(resolveEffectiveCopyrightText(cfg).includes(currentYear));
  assert.deepEqual(resolveEffectiveLicensingParts(cfg), [
    "Licensed under Saudi Ministry of Tourism",
    "CR: 1010892341",
  ]);

  const localized = applyFooterLocale(cfg, "ar");
  assert.equal(localized.copyrightNotice, "© 2026 هومز");
  assert.equal(localized.columns[0].title, "الدعم");
});

test("6. Service idempotent init, draft/publish isolation, conflict detection, rollback & restore defaults", async (t) => {
  const TEST_LOCALE = "zz-test";
  // Ensure clean test row before and after
  await prisma.cmsContent.deleteMany({
    where: { type: "FOOTER_CONFIG", locale: TEST_LOCALE },
  });

  t.after(async () => {
    await prisma.cmsContent.deleteMany({
      where: { type: "FOOTER_CONFIG", locale: TEST_LOCALE },
    });
    await closeRedis();
    await prisma.$disconnect();
  });

  const adminActor = {
    id: "test-admin-actor-does-not-need-user-row",
    email: "admin-test@homyz.local",
    role: "SUPER_ADMIN",
    status: "ACTIVE",
    permissions: [],
    name: "Test Admin",
  } as unknown as AuthUser;

  // Idempotent seed creates once and never duplicates/overwrites on repeat calls
  const seeded1 = await cmsFooterService.ensureDefaultFooterSeeded(TEST_LOCALE);
  const seeded2 = await cmsFooterService.ensureDefaultFooterSeeded(TEST_LOCALE);
  assert.equal(seeded1.id, seeded2.id);

  // Save draft changes -> live published remains unchanged!
  const initialDraftState = await cmsFooterService.getDraftFooter(TEST_LOCALE);
  assert.equal(initialDraftState.publishedVersionNumber, 1);

  const edited = structuredClone(initialDraftState.payload);
  edited.columns[0].title = "Support Updated In Draft";
  edited.copyrightNotice = "© 2026 Homyz Draft Test";

  await cmsFooterService.saveDraft(
    adminActor,
    edited,
    "Draft heading edit",
    TEST_LOCALE,
    initialDraftState.draftVersionId
  );

  const publishedBeforePublish = await cmsFooterService.getPublishedFooter(TEST_LOCALE);
  assert.equal(publishedBeforePublish.columns[0].title, "Support");

  // Concurrency check: saving again with stale draftVersionId fails with CONFLICT (409)
  await assert.rejects(
    () =>
      cmsFooterService.saveDraft(
        adminActor,
        edited,
        "Stale save",
        TEST_LOCALE,
        initialDraftState.draftVersionId
      ),
    (err: unknown) => err instanceof AppError && err.status === 409
  );

  // Publish draft -> live published updates immediately
  const afterDraftState = await cmsFooterService.getDraftFooter(TEST_LOCALE);
  assert.equal(afterDraftState.hasUnpublishedChanges, true);
  await cmsFooterService.publishFooter(adminActor, afterDraftState.draftVersionId ?? undefined, TEST_LOCALE);

  const publishedAfter = await cmsFooterService.getPublishedFooter(TEST_LOCALE);
  assert.equal(publishedAfter.columns[0].title, "Support Updated In Draft");

  // Repeat idempotent init does NOT overwrite published admin edits
  await cmsFooterService.ensureDefaultFooterSeeded(TEST_LOCALE);
  const publishedAfterReinit = await cmsFooterService.getPublishedFooter(TEST_LOCALE);
  assert.equal(publishedAfterReinit.columns[0].title, "Support Updated In Draft");

  // Save draft then Discard draft
  const draftToDiscard = structuredClone(publishedAfterReinit);
  draftToDiscard.columns[0].title = "Temporary Discardable Edit";
  await cmsFooterService.saveDraft(adminActor, draftToDiscard, "Discardable", TEST_LOCALE);
  await cmsFooterService.discardDraft(adminActor, TEST_LOCALE);
  const postDiscard = await cmsFooterService.getDraftFooter(TEST_LOCALE);
  assert.equal(postDiscard.payload.columns[0].title, "Support Updated In Draft");
  assert.equal(postDiscard.hasUnpublishedChanges, false);

  // Rollback to v1
  const v1 = postDiscard.versions.find((v) => v.versionNumber === 1);
  assert.ok(v1);
  await cmsFooterService.rollbackFooter(adminActor, v1.id, TEST_LOCALE);
  const publishedRollback = await cmsFooterService.getPublishedFooter(TEST_LOCALE);
  assert.equal(publishedRollback.columns[0].title, "Support");

  // Single-call saveAndPublishFooter with batch transaction
  const quickEdit = structuredClone(publishedRollback);
  quickEdit.columns[0].title = "Support Batch Published";
  await cmsFooterService.saveAndPublishFooter(
    adminActor,
    quickEdit,
    "Direct save and publish",
    TEST_LOCALE
  );
  const publishedQuick = await cmsFooterService.getPublishedFooter(TEST_LOCALE);
  assert.equal(publishedQuick.columns[0].title, "Support Batch Published");
});

