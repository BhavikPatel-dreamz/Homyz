# Manual QA Routes — Homyz Phase 17 Information System

**Base URL**: `http://localhost:3000` (development)  
**Test Date**: 2026-12-18  
**Tester**: [Your Name]

---

## Customer-Facing Website (Guest/Public)

### Core Pages
| # | Page | URL | Expected Content | Status |
|---|------|-----|------------------|--------|
| 1 | Homepage | `http://localhost:3000/` | Hero, search, footer (3 cols) | ☐ |
| 2 | Help Center | `http://localhost:3000/help` | Categories, search, featured, audience tabs | ☐ |
| 3 | Help Search | `http://localhost:3000/help/search?q=cancellation` | Results grid, 20 items | ☐ |
| 4 | Help Category (Guest) | `http://localhost:3000/help/guest-planning-and-booking` | Articles, FAQs, subcategories | ☐ |
| 5 | Help Category (Host) | `http://localhost:3000/help/host-listings-and-standards` | Articles, FAQs, subcategories | ☐ |
| 6 | Help Category (Legal) | `http://localhost:3000/help/legal-and-governance` | Policies, FAQs | ☐ |
| 7 | Help Article (Guest) | `http://localhost:3000/help/guest-planning-and-booking/guest-faq` | Full content, TOC, FAQs, read time | ☐ |
| 8 | Help Article (Host) | `http://localhost:3000/help/host-getting-started/host-faq` | Full content, TOC, application route | ☐ |
| 9 | Help Article (Policy) | `http://localhost:3000/help/legal-privacy/homyz-privacy-policy` | Full policy, effective date, jurisdiction | ☐ |

### Hosting Resources (Public)
| # | Page | URL | Expected Content | Status |
|---|------|-----|------------------|--------|
| 10 | Hosting Resources Landing | `http://localhost:3000/hosting-resources` | Hero, search, topics, featured, sections, FAQs | ☐ |
| 11 | Hosting Search | `http://localhost:3000/hosting-resources/search?q=pricing` | Results grid | ☐ |
| 12 | Hosting Category | `http://localhost:3000/hosting-resources/host-getting-started` | Subcategories, featured article, articles | ☐ |
| 13 | Hosting Article | `http://localhost:3000/hosting-resources/host-getting-started/host-faq` | Full content, TOC, read time, application route | ☐ |

### Policy Center
| # | Page | URL | Expected Content | Status |
|---|------|-----|------------------|--------|
| 14 | Policy Center | `http://localhost:3000/policies` | Policy cards grouped by category | ☐ |
| 15 | Privacy Policy | `http://localhost:3000/privacy` | Full legal content, TOC, last updated | ☐ |
| 16 | Terms of Service | `http://localhost:3000/terms` | Full legal content, TOC, last updated | ☐ |
| 17 | Cookie Policy | `http://localhost:3000/cookies` | Full legal content, TOC | ☐ |
| 18 | Cancellation Policy | `http://localhost:3000/cancellation-policy` | Policy content, FAQs | ☐ |
| 19 | Payments & Fees | `http://localhost:3000/payments-and-fees` | Policy content, FAQs | ☐ |

### Company & Program Pages
| # | Page | URL | Expected Content | Status |
|---|------|-----|------------------|--------|
| 20 | About Us | `http://localhost:3000/about` | Hero, mission, sections | ☐ |
| 21 | How It Works | `http://localhost:3000/how-it-works` | Hero, steps, guidance | ☐ |
| 22 | StayElite | `http://localhost:3000/stayelite` | Program info, tiers, benefits | ☐ |
| 23 | Invite & Earn | `http://localhost:3000/referrals` | Referral program, how it works | ☐ |
| 24 | Contact Support | `http://localhost:3000/contact-support` | Audience selector, topics, CTA | ☐ |
| 25 | Safety | `http://localhost:3000/safety` | Safety info, reporting | ☐ |
| 26 | Accessibility | `http://localhost:3000/accessibility` | Accessibility statement | ☐ |
| 27 | Become a Host | `http://localhost:3000/become-a-host` | Host landing, benefits, CTA | ☐ |
| 28 | Gift Cards | `http://localhost:3000/giftcards` | Gift card info, purchase | ☐ |
| 29 | Newsroom | `http://localhost:3000/newsroom` | Press releases, announcements | ☐ |
| 30 | Careers | `http://localhost:3000/careers` | Job listings, culture | ☐ |

### Footer Verification
| # | Link | URL | Should Navigate To | Status |
|---|------|-----|-------------------|--------|
| 31 | Help Center | `/help` | Help Center landing | ☐ |
| 32 | Get help with safety issue | `/safety` | Safety page | ☐ |
| 33 | Disability support | `/accessibility` | Accessibility page | ☐ |
| 34 | Cancellation options | `/cancellation-policy` | Cancellation policy | ☐ |
| 35 | Report neighborhood concern | `/anti-discrimination` | Anti-discrimination page | ☐ |
| 36 | Homyz your home | `/become-a-host` | Become a host | ☐ |
| 37 | Homyz your experience | `/hosting-resources` | Hosting resources | ☐ |
| 38 | Homyz your service | `/hosting-responsibly` | Hosting responsibly | ☐ |
| 39 | Homyz for Hosts | `/host/onboarding` | Host onboarding | ☐ |
| 40 | Hosting resources | `/hosting-resources` | Hosting resources | ☐ |
| 41 | Hosting responsibly | `/hosting-responsibly` | Hosting responsibly | ☐ |
| 42 | Find a co-host | `/host/co-host` | Co-host marketplace | ☐ |
| 43 | Newsroom | `/newsroom` | Newsroom | ☐ |
| 44 | Careers | `/careers` | Careers | ☐ |
| 45 | About Us | `/about` | About Us | ☐ |
| 46 | Gift cards | `/giftcards` | Gift cards | ☐ |
| 47 | Contact Us | `/contact` | Contact support | ☐ |
| 48 | Privacy | `/privacy` | Privacy policy | ☐ |
| 49 | Terms | `/terms` | Terms of service | ☐ |
| 50 | Cookies | `/cookies` | Cookie policy | ☐ |

---

## Authenticated Host Portal

| # | Page | URL | Access | Expected Content | Status |
|---|------|-----|--------|------------------|--------|
| 51 | Host Dashboard | `http://localhost:3000/host/dashboard` | Host | Dashboard with Resources/Help nav | ☐ |
| 52 | Host Support | `http://localhost:3000/host/support` | Host | Support cases, KPIs, tabs | ☐ |
| 53 | Host Help Center | `http://localhost:3000/help?audience=host` | Host | Host categories only | ☐ |
| 54 | Host Resources (via nav) | `http://localhost:3000/hosting-resources` | Host | Full hosting resources | ☐ |
| 55 | Host Onboarding | `http://localhost:3000/host/onboarding` | Host | Onboarding flow | ☐ |

---

## Multilingual Testing

| # | Page | URL | Expected Behavior | Status |
|---|------|-----|-------------------|--------|
| 56 | Arabic Help | `http://localhost:3000/help?locale=ar` | RTL layout, UI in Arabic, content in EN | ☐ |
| 57 | Arabic Hosting | `http://localhost:3000/hosting-resources?locale=ar` | RTL layout, UI in Arabic | ☐ |
| 58 | Spanish Help | `http://localhost:3000/help?locale=es` | UI in Spanish, content in EN | ☐ |
| 59 | French Help | `http://localhost:3000/help?locale=fr` | UI in French, content in EN | ☐ |
| 60 | German Help | `http://localhost:3000/help?locale=de` | UI in German, content in EN | ☐ |
| 61 | Hindi Help | `http://localhost:3000/help?locale=hi` | UI in Hindi, content in EN | ☐ |

---

## Responsive Testing

| # | Viewport | Pages to Test | Expected Behavior | Status |
|---|----------|---------------|-------------------|--------|
| 62 | Mobile 375px | Homepage, Help, Hosting Resources, Footer | Stacked columns, collapsible nav, no overflow | ☐ |
| 63 | Mobile 390px | Same as above | No overflow | ☐ |
| 64 | Tablet 768px | Same as above | 2-col footer, comfortable spacing | ☐ |
| 65 | Desktop 1280px | Same as above | 3-col footer, optimal layout | ☐ |
| 66 | Desktop 1440px | Same as above | Max-width container centered | ☐ |
| 67 | Large 1920px | Same as above | No horizontal scroll, centered | ☐ |

---

## Admin Integration Testing

| # | Action | Steps | Expected Result | Status |
|---|--------|-------|-----------------|--------|
| 68 | Update article | Admin → Information → Edit article → Save draft → Verify not public → Publish → Verify public | Draft hidden, published visible | ☐ |
| 69 | Update footer link | Admin → CMS → Footer → Sections → Edit label → Preview → Publish | Live footer updates | ☐ |
| 70 | Reorder footer links | Admin → CMS → Footer → Drag links → Preview → Publish | New order on live site | ☐ |
| 71 | Update translation | Admin → Information → Translations → Edit → Approve → Publish | Localized content appears | ☐ |
| 72 | Restore footer version | Admin → CMS → Footer → History → Restore v1 → Publish | Previous version live | ☐ |

---

## API Endpoint Verification

| # | Endpoint | Method | Expected Response | Status |
|---|----------|--------|-------------------|--------|
| 73 | Footer Config | `GET /api/v1/cms/footer?locale=en` | Published footer JSON | ☐ |
| 74 | Help Navigation | `GET /api/v1/information/navigation?placement=HELP_CENTER&locale=en` | 9 nav items | ☐ |
| 75 | Hosting Resources Nav | `GET /api/v1/information/navigation?placement=HOSTING_RESOURCES&locale=en` | 9 nav items | ☐ |
| 76 | Policy Navigation | `GET /api/v1/information/navigation?placement=POLICY_CENTER&locale=en` | 12 nav items | ☐ |
| 77 | Search API | `GET /api/v1/information/search?q=cancellation&locale=en` | 20 results | ☐ |
| 78 | Help Landing | `GET /api/v1/information/documents/help` | Published landing doc | ☐ |
| 79 | Hosting Landing | `GET /api/v1/information/documents/hosting-resources` | Published landing doc | ☐ |

---

## Sign-Off

| Role | Name | Date | Signature |
|------|------|------|-----------|
| QA Lead | | | |
| Engineering Lead | | | |
| Product Owner | | | |

---

## Notes

- All pages tested on `http://localhost:3000` (development)
- Footer configuration managed at `http://localhost:3000/admin/cms/footer`
- Information management at `http://localhost:3000/admin/information`
- Host portal requires authenticated host account
- Translation fallback to English is expected for non-EN locales
- Some routes (newsroom, careers, contact) may serve CMS static pages as fallback