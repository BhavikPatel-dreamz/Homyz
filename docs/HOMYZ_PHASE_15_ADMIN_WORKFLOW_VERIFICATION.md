# Homyz Phase 15 — Admin Workflow Verification

**Environment:** authenticated staging admin session, local running application, staging inspected read-only  
**Date:** 2026-12-18

The table distinguishes what was visibly verified in the browser from mutation workflows deliberately not run because a disposable PostgreSQL database was unavailable.

| Workflow | Evidence / route | Result |
|---|---|---|
| Open centralized Information Management | `/admin/information`, Overview tab | PASS; real counts and actions |
| Find a page or article | Pages & articles tab, search and quick filters | PASS; actual records |
| View categories | Categories tab | PASS; 24 database categories |
| View FAQs | FAQs tab | PASS; 77 database FAQs |
| View footer/menu assignments | Footer & menus tab | PASS; 67 assignments |
| Edit a document | Existing editor opened from Pages & articles | UI PASS; mutation fixture deferred |
| Edit English content | English locale editor and source-provenance warning | UI PASS; mutation fixture deferred |
| Edit Arabic content | Arabic locale selector and RTL indicator | UI PASS; authoring remains incomplete |
| Add/reorder sections and blocks | Existing structured editor controls | UI/API audited; disposable mutation deferred |
| Select an existing image | Media picker and selected-asset label | UI PASS; no new asset uploaded |
| Manage related articles | Existing related-document controls | UI/API audited; disposable mutation deferred |
| Manage FAQs | FAQ manager and editor | UI/API audited; disposable mutation deferred |
| Desktop/tablet/mobile preview | Editor device selector; protected navigation/help captures | PASS; screenshots include desktop, 768px tablet, and mobile |
| Arabic RTL preview | `/admin/information-preview/navigation?locale=ar&viewport=mobile` and Help Center | PASS; `dir=rtl` asserted and visually inspected |
| Footer section management | `/admin/cms/footer` | PASS; actual footer state, tabs, versioning, persistent preview |
| Guest/Host menu management | Footer & menus and protected navigation preview | PASS; draft filtering and placement controls visible |
| Hosting Resources editorial controls | Existing document/category/editor metadata and protected preview | UI/API audited; no unsupported claims activated |
| Translation coverage review | Review & approval / Translations | PASS; 106 missing Arabic documents surfaced, plus section/FAQ/navigation gaps |
| Submit for review | Existing workflow action and permission guard | UI/API audited; no staging content transitioned |
| Publish or archive | Existing protected workflow actions | Not executed; no publication authorized and no disposable DB |
| Public draft isolation | Anonymous HTTP checks | PASS; admin pages redirect to login, admin API returns 401, representative draft routes return 404 |
| Restricted-role enforcement | Backend guards and existing permission code | Backend PASS; no separate restricted-role browser account available |

## Evidence files

The actual captures are under [`artifacts/phase15-screenshots`](../artifacts/phase15-screenshots/). The most representative are [admin-overview.png](../artifacts/phase15-screenshots/admin-overview.png), [admin-editor-preview.png](../artifacts/phase15-screenshots/admin-editor-preview.png), [admin-navigation-preview-tablet.png](../artifacts/phase15-screenshots/admin-navigation-preview-tablet.png), [admin-footer-management.png](../artifacts/phase15-screenshots/admin-footer-management.png), [admin-media-management.png](../artifacts/phase15-screenshots/admin-media-management.png), and [admin-help-rtl.png](../artifacts/phase15-screenshots/admin-help-rtl.png).

## Database safety

The post-verification read-only inventory is 110 documents, 74 sources, 46 articles, 24 categories, 263 sections, 77 FAQs, 231 relations, and 67 navigation records, with zero published documents. The only service-level fixture used by the focused footer test was the isolated `zz-test` locale; teardown removed it and a subsequent count returned zero rows. The information integration suites were not enabled because their `INFORMATION_DB_TESTS=true` gate would require a disposable database for safe writes.
