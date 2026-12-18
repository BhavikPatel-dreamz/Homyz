# Homyz Information System Link Audit

**Audit date:** 2026-12-18  
**Command:** `pnpm --silent exec tsx -r dotenv/config scripts/audit-information-links.ts`

## Result

The read-only audit inspected 110 information documents, 24 categories, 67 navigation records, 231 related-document relations, section rich-text links, attachments, and verified application CTA metadata.

```json
{
  "documents": 110,
  "sources": 74,
  "categories": 24,
  "navigation": 67,
  "relations": 231,
  "findings": 0
}
```

The audit validates safe local/external hrefs, flags unresolved dynamic routes, checks navigation target relations, and checks related-document source/target integrity. The contextual guidebook route `/guidebooks/[id]` is intentionally not treated as a public CTA; the article tells users to use the host/account-provided share link.

## Navigation and publication findings

- All 67 navigation records are DRAFT.
- Zero navigation records are publicly eligible.
- All 110 information documents remain non-public (109 DRAFT and one pre-existing IN_REVIEW/APPROVED record).
- Draft links are visible only in protected navigation/footer previews.
- No duplicate route families were found in the checked route inventory, and no missing relation targets were found by the database audit.

## Application routes and media

Verified application CTA routes include `/login`, `/listings`, `/wishlists`, `/bookings`, `/messages`, `/profile/tab/support`, `/host/onboarding`, `/host/application`, `/host/dashboard`, `/host/listings/new?type=HOME`, `/host/calendar`, `/host/today`, `/host/messages`, `/host/earnings`, `/host/co-host`, `/host/operations`, and `/host/support`. Dynamic identifier paths are contextual only.

Branding settings were also inspected: stale loopback upload URLs returned 404 from the local media server and are now ignored by `resolvePublicBranding`, which uses bundled logo fallbacks. No database branding setting was edited.

