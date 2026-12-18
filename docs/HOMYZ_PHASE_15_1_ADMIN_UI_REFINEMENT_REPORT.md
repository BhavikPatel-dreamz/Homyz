# Homyz Phase 15.1 — Admin UI Refinement Report

Date: 2026-12-18

## Verdicts

| Area | Verdict | Evidence |
| --- | --- | --- |
| UI quality | READY for draft-only staging review | One primary Information Management navigation, responsive editor, protected previews, and 19 fresh browser captures |
| Usability | READY for client review | Content, Navigation, Translations, Review, and Media are visible workspaces; secondary filters are contextual or advanced |
| Media integrity | NOT READY for publication | 32 of 34 database media URLs failed an HTTP HEAD check; original files must be recovered |
| Workflow verification | PARTIAL | Read-only staging checks and protected browser workflows pass; disposable database and mutation fixtures were unavailable |
| Translation readiness | PARTIAL | Stored Arabic coverage is 4/110 documents; English fallback now retains LTR block direction inside an Arabic layout |
| Publication readiness | NOT READY | All real information content remains unpublished and approval/legal/media blockers remain |

## Screenshot-based issues and fixes

- The old workspace showed a second tab strip with overlapping “Review & approval” and “Translations” state. The duplicate strip was removed. The single primary row is now Overview, Content, Categories, FAQs, Navigation, Translations, Review, and Media; Content and Navigation expose contextual secondary filters.
- The top summary duplicated Overview metrics and counted all `PENDING` approvals, including unsent drafts. The duplicate summary cards were replaced by a provenance guardrail. “Awaiting review” now uses `IN_REVIEW` only.
- Content search and common type/source/translation filters remain visible; status, approval, audience, provenance, and locale filters are in an expandable Advanced filters panel. Rows now expose Edit, Translations, Preview, Duplicate, and permitted workflow actions.
- The editor keeps sticky Preview, Close, and Save Draft actions, groups technical fields under Advanced settings, keeps source provenance locked, and adds a mobile Edit/Preview switch.
- Protected preview pages no longer render inside the admin sidebar/header shell. Server-side preview authentication and role checks remain unchanged. The embedded frame keeps the protected-preview banner and uses desktop/tablet/mobile widths.
- Resolved translation direction is applied to cards, sections, FAQs, navigation labels, rich text, and document headers. When Arabic is requested but only English exists, the page remains in the Arabic layout while the resolved English block is explicitly LTR.
- Information navigation components now automatically use the protected preview API while under `/admin/information-preview`, so draft navigation assignments can be reviewed there without changing the public endpoint.
- Legacy loopback media URLs are normalized at the application boundary to `MEDIA_PUBLIC_BASE_URL`; database values were not changed. Missing originals remain visibly missing rather than being replaced.
- The black circular `N` indicator in the footer screenshot is the Next.js development indicator. Browser console/runtime/network verification found no application errors; it is not a footer or CMS failure.

## Staging database verification

The authorized staging URL in `.env` was read-only during this phase. Counts remained:

`110` information documents, `74` source documents, `46` articles, `24` categories, `263` sections, `77` FAQs, `231` relationships, `67` navigation records, and `114` document translations (`4` Arabic document translations). Document states are `109 DRAFT`, `1 IN_REVIEW`, and `0 PUBLISHED`; the review queue is therefore `1`, while the approval-status `PENDING` count remains `109` because drafts retain that status.

`prisma migrate status` reports 109 repository migrations and an up-to-date staging schema. Historical migration drift remains documented from Phase 15 (12 checksum differences and three missing migration directories); Phase 15.1 did not edit, resolve, reset, or deploy migrations.

## Verification evidence

- Fresh captures: [`artifacts/phase15-1-screenshots`](../artifacts/phase15-1-screenshots/). The harness captured 19 views: overview, content, categories, FAQs, navigation, footer, guest menu, host menu, translations, review, editor desktop/tablet/mobile, protected navigation mobile/tablet, media, mobile overview, Arabic Help, and English fallback inside Arabic layout. The directory also retains one earlier Phase 15 `admin-review-translations.png` artifact.
- Browser harness result: `captured=19`, `failures=[]`; all protected preview captures report `nestedAdminShell=false`. Information pages report zero broken visible images; the media library reports the known missing originals below.
- Runtime check: `node scripts/check-phase15-1-runtime.mjs` returned `hasWorkspace=true` and `errors=[]`.
- `pnpm prisma validate`: passed.
- `pnpm prisma generate`: passed.
- `pnpm typecheck`: passed.
- Focused ESLint over all Phase 15.1 source and verification files: passed. Repository-wide `pnpm lint` completed with 14,964 existing/generated-tree findings (3,660 errors and 11,304 warnings), including `.next-phase8-preview` output and unrelated services; those baseline findings are not attributed to this phase.
- `pnpm exec tsx --test __tests__/information-foundation.test.ts`: 3/3 passed.
- With the authorized staging environment loaded, `cms-footer-management.test.ts`, `cms-media-library-lifecycle.test.ts`, and `information-foundation.test.ts` passed 10/10 tests. The existing guest/host support source-contract suites passed 3/6; three failures are pre-existing text-contract mismatches in support components outside this phase and those files were not modified.
- No information records, media records, navigation assignments, imports, publication, migration resolution, or production writes were performed. The existing CMS footer regression test used its built-in synthetic `zz-test` locale and cleaned it; a read-only check confirmed zero `zz-test` rows afterward.

## Modified files

- `components/admin/information/information-management-client.tsx`
- `components/admin/admin-shell.tsx`
- `components/information/information-pages.tsx`
- `components/information/information-navigation.ts`
- `components/information/information-navigation-bar.tsx`
- `components/information/support-pages.tsx`
- `components/information/hosting-resource-pages.tsx`
- `services/information-admin.service.ts`
- `services/information-public.service.ts`
- `services/cms-media.service.ts`
- `lib/storage/media.ts`
- `scripts/capture-phase15-screenshots.mjs`
- `scripts/check-phase15-1-runtime.mjs`
- `docs/HOMYZ_INFORMATION_ADMIN_USER_GUIDE.md`

## Remaining release blockers

1. Recover and verify the original media files listed in [`HOMYZ_PHASE_15_1_MEDIA_ASSET_AUDIT.md`](HOMYZ_PHASE_15_1_MEDIA_ASSET_AUDIT.md); do not substitute unrelated images.
2. Run create/edit/reorder/translation/navigation/workflow fixtures against a disposable PostgreSQL database. No disposable instance was available in this phase, so no mutation success is claimed from staging.
3. Complete a restricted-role negative browser walkthrough.
4. Obtain owner/editorial/legal approval and Arabic authoring/review. Do not publish the 74 authoritative sources or policy/financial claims.
5. Reconcile historical Prisma checksums and missing migration directories before future schema deployment.

**Final Phase 15.1 status: READY for simplified draft-only staging review; NOT READY for public publication.**
