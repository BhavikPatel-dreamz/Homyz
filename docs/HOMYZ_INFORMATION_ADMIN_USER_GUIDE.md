# Homyz Information Management — Client User Guide

This guide is for administrators who manage Homyz help, policies, hosting resources, FAQs, translations, media, and navigation without editing code.

## Start here

Open `/admin/information` in the admin portal. The Overview shows live database counts and safety warnings. It is the safest starting point because it makes the current draft, approval, translation, and publication state visible before anything is changed.

Useful existing workspaces:

- Information Management: `/admin/information`
- Footer Management: `/admin/cms/footer`
- Media Library: `/admin/cms/media`
- Protected navigation preview: `/admin/information-preview/navigation`
- Protected Help Center preview: `/admin/information-preview/help`
- Protected Hosting Resources preview: `/admin/information-preview/hosting-resources`
- Protected policy preview: `/admin/information-preview/policies`

## The simple workflow

1. Select **Content** and use the quick filters (Pages, Articles, Policies, Hosting resources, or authoritative sources). Secondary status, audience, source, and translation filters are under **Advanced filters**.
2. Select **Edit** on the record you need. The editor uses titles, summaries, headings, paragraphs, lists, tables, links, images, categories, related articles, FAQs, and contextual actions rather than raw JSON.
3. Choose **English (US)** or **Arabic**. The direction indicator shows LTR or RTL. Arabic fields must be authored and reviewed; the interface does not invent translations.
4. Use the preview panel to switch Desktop, Tablet, or Mobile. The preview is the actual protected Homyz page renderer, not a mock card.
5. Click **Save Draft**. The preview is deliberately labelled as the last saved draft. Unsaved local edits are visibly separate, and closing the editor or leaving the page warns before discarding them.
6. Use **Send to review** when the content is ready for business/legal/editorial review. Do not publish policy or financial claims without explicit approval.
7. Use **Translations** for language coverage and **Review** for unsupported source scope, incomplete metadata, approval queue, and link warnings. Unsent drafts are not counted as submitted review items.
8. Use **Navigation**, then the contextual **Footer**, **Guest menu**, or **Host menu** filter, to assign an existing approved page. Draft and archived records are not exposed publicly.

## What each workspace does

### Overview

Shows actual counts for all content, drafts, submitted review items, approved records, published records, missing Arabic, navigation assignments, and blocked source scope. “Awaiting review” excludes unsent drafts. The common-task links take you directly to the relevant workspace.

### Content

Search and filter records without knowing route slugs or database IDs. Each row shows its human-readable type, audience, status, source/authority context, and edit action. Authoritative source fields remain protected by provenance warnings.

### Categories and FAQs

Categories can be ordered and assigned to audiences. FAQs can be created, edited, ordered, and linked to the relevant category or document. Both remain draft until the normal review and publication workflow is completed.

### Navigation

Manage existing information assignments and display labels without changing operational navigation such as Calendar, Listings, Messages, Reservations, Earnings, or account settings. Use `/admin/cms/footer` for footer sections, social/legal settings, version history, and the persistent footer preview.

### Translations and Review

This is the safety checkpoint. Review the approval banner, unsupported-source count, missing Arabic counts, incomplete metadata, unsafe links, provenance warnings, and translation dashboard before requesting publication.

### Media library

Use `/admin/cms/media` to search, upload, inspect usage, and select existing images. The information editor displays “Existing image selected from the media library” rather than requiring an administrator to understand an asset ID.

## Preview and publication safety

Protected previews are for review only and include an explicit “Admin review preview — this content is not public” banner. Saving a draft does not publish it. A draft, review record, unsupported record, or archived record must not be added to public navigation. Publication remains a separate approval action and should be performed only after owner, business, legal, policy, and translation review.

## Screenshots

Fresh Phase 15.1 evidence is in [`artifacts/phase15-1-screenshots`](../artifacts/phase15-1-screenshots/): [Overview](../artifacts/phase15-1-screenshots/admin-overview.png), [Content](../artifacts/phase15-1-screenshots/admin-pages.png), [Desktop editor preview](../artifacts/phase15-1-screenshots/admin-editor-preview.png), [Tablet editor preview](../artifacts/phase15-1-screenshots/admin-editor-preview-tablet.png), [Mobile editor preview](../artifacts/phase15-1-screenshots/admin-editor-preview-mobile.png), [Categories](../artifacts/phase15-1-screenshots/admin-categories.png), [FAQs](../artifacts/phase15-1-screenshots/admin-faqs.png), [Footer management](../artifacts/phase15-1-screenshots/admin-footer-management.png), [Guest menu](../artifacts/phase15-1-screenshots/admin-guest-menu.png), [Host menu](../artifacts/phase15-1-screenshots/admin-host-menu.png), [Translations](../artifacts/phase15-1-screenshots/admin-translations.png), [Review](../artifacts/phase15-1-screenshots/admin-review.png), [Media Library](../artifacts/phase15-1-screenshots/admin-media-management.png), [Arabic Help Center](../artifacts/phase15-1-screenshots/admin-help-rtl.png), [English fallback in Arabic layout](../artifacts/phase15-1-screenshots/admin-english-fallback-rtl.png), and [mobile overview](../artifacts/phase15-1-screenshots/admin-overview-mobile.png).

If a control is unavailable, do not work around it by editing the database or source files. Record the issue for the Homyz product owner and keep the record in draft.
