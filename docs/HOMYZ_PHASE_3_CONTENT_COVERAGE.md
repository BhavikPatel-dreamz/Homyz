# Homyz Phase 3 Content Coverage

## Canonical source set

The complete, machine-readable coverage register is [`scripts/fixtures/information/client-documents.manifest.json`](../scripts/fixtures/information/client-documents.manifest.json). It contains exactly the 74 authoritative DOCX paths, document numbers, slugs, audiences and root categories used by the importer. The older duplicate `66_Homyz_Master_Sitemap_and_Policy_Index(1).docx` is intentionally excluded; the authoritative unsuffixed #66 is included.

| Coverage state | Documents | Final review assignment | Publication |
| --- | --- | --- | --- |
| Applicable after codebase review | 01–06, 09–12, 14–17, 19–23, 25–26, 28, 30–32, 34–35, 41–42, 46–54, 56–57, 59, 62–68, 70, 72, 74 | Guest Help, Host Help, Legal/privacy, Trust/safety, or Technical support child topic | DRAFT / PENDING |
| Product/legal review required | 07–08, 13, 18, 24, 29, 33, 36–40, 43, 55, 61, 71, 73 | Appropriate child topic, visibly internal-preview only | DRAFT / PENDING |
| Unsupported — retain only for internal review | 27 Experiences/tours; 44 Channel-manager/API; 45 Sponsored listings; 58 Gift cards/vouchers; 60 AI/automated translation; 69 payment-gateway fallback | Trust/safety or Technical support review topic | DRAFT / PENDING |

All 74 source records retain their source document number, declared source version, filename, SHA-256 checksum, source path, title, headings, paragraphs, tables and links. The supplied files contained 24 DOCX table blocks and no embedded images; no media was invented.

## Database coverage verified on fresh isolated PostgreSQL

| Item | Count |
| --- | ---: |
| Imported authoritative source documents | 74 |
| Review landing pages | 2 |
| Verified Homyz-specific draft guides | 2 |
| Total information documents | 78 |
| Top-level + child categories | 19 |
| Same-topic related-article relationships | 63 |
| FAQs derived from imported Guest and Host FAQ documents | 18 |
| Published information documents | 0 |

The two original guides are database records, not hardcoded pages:

- `save-and-manage-listings` — verified against `/wishlists`, `/profile/tab/saved`, and the wishlist provider.
- `get-help-with-a-reservation` — verified against `/profile/tab/support`, the support resolution center, and the support-cases route.

## Review paths and UI coverage

- Secure preview root: `/admin/information-preview/help`
- Guest and Host category/child-category pages: `/admin/information-preview/help/[category]`
- Article pages: `/admin/information-preview/help/[category]/[article]`
- Search: `/admin/information-preview/help/search?q=…`
- Hosting resources: `/admin/information-preview/hosting-resources`
- Policy center/details: `/admin/information-preview/policies` and `/admin/information-preview/policies/[slug]`

Every preview route requires `cms.preview` at the server boundary. Public routes query only `PUBLISHED` records whose `publishedAt` is reached; the current draft dataset therefore remains absent from public Help/Policy search and detail reads.

## Missing-topic decision

The codebase supplies verified saved-listing and support-request flows, but the source set lacked focused end-user help for those routes. The two guides above fill that gap. No policy, pricing, protection, payment, gift-card, AI, API, experience, or partner claim was created beyond the imported review material.

## Approval state

No source document, landing, FAQ, guide, or category has publication approval. Publication remains a content-owner decision after internal preview and legal/product review.
