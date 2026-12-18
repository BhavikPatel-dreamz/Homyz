# Homyz Information System Route Inventory

**Audit date:** 2026-12-18  
**Database:** owner-authorized development/staging; no writes made

## Inventory baseline

| Record type | Count |
|---|---:|
| Information documents | 110 |
| Authoritative source documents | 74 |
| Articles | 46 |
| Application-verified operational articles | 25 |
| Categories | 24 |
| Sections | 263 |
| FAQs | 77 |
| Related relationships | 231 |
| Navigation records | 67 |
| Published documents | 0 |
| Published navigation records | 0 |

## Public route families

| Surface | Route | Source | Publication behavior |
|---|---|---|---|
| Help Center | `/help` | `help` landing document; legacy fallback while unpublished | published-only information, safe fallback |
| Help search | `/help/search` | shared public information search | published-only; audience query supported |
| Help category | `/help/[category]` | published category | 404 until category is published |
| Help article | `/help/[category]/[article]` | published ARTICLE + category relation | 404 until article is published |
| Hosting Resources | `/hosting-resources` | `hosting-resources` landing; legacy fallback while unpublished | published-only information, safe fallback |
| Hosting search | `/hosting-resources/search` | shared HOST search | safe 200 empty fallback while landing is unpublished |
| Hosting topic | `/hosting-resources/[category]` | published HOST/PUBLIC category | 404 until category/landing is published |
| Resource article | `/hosting-resources/[category]/[article]` | published article + category relation | 404 until article is published |
| Policy Center | `/policies` | published policy listing | published-only |
| Policy detail | `/policies/[slug]` | published POLICY | published-only |
| Support/company landing pages | `/cancellation-policy`, `/payments-and-fees`, `/safety`, `/contact-support`, `/hosting`, `/about`, `/how-it-works`, `/stayelite`, `/referrals` | existing landing documents and legacy fallback routes | approval/publication gated |

## Protected preview route families

- `/admin/information-preview/help`, `/help/search`, `/help/[category]`, `/help/[category]/[article]`
- `/admin/information-preview/hosting-resources`, `/hosting-resources/search`, `/hosting-resources/[category]`, `/hosting-resources/[category]/[article]`
- `/admin/information-preview/policies`, `/policies/[slug]`
- `/admin/information-preview/navigation`
- `/admin/cms/footer`
- `/admin/information`

Protected routes require the existing CMS preview/admin permissions and intentionally include draft content. Preview navigation preserves locale query parameters; Hosting Resources links now preserve locale through topic, category, article, related-resource, breadcrumb, and search links.

## Navigation placements

The database contains 67 draft navigation records: HELP_CENTER 9, HOSTING_RESOURCES 9, POLICY_CENTER 18, SUPPORT 4, FOOTER 11, GUEST_NAVIGATION 6, and HOST_NAVIGATION 10. Public navigation resolves to zero records until publication checks pass; protected navigation preview displays draft assignments.

## Route verification status

- Existing source preview walk: 74/74 passed in the Phase 14.3 harness.
- Phase 14.2 operational previews: 25/25 passed.
- Phase 14.4 Hosting Resources browser captures: 19 screenshot files generated; the article desktop capture was re-run after waiting for real content markers.
- Phase 14.5 authenticated browser pass: 20 screenshot files generated across Help, Hosting Resources, policy/support/company pages, navigation/footer previews, admin management, mobile and Arabic RTL surfaces.
- Public staging information records: zero published, so public category/article routes correctly remain restricted.

