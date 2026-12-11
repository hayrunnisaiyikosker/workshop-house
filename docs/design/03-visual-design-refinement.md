# Workshop House - Visual Design Refinement Plan

**Project:** Workshop House  
**Status:** Refinement planning - documentation only. No production code modified by this document.  
**Branch:** feature/homepage-redesign  
**Date:** 2026-11-23 (updated 2026-12-01)  
**Parent document:** `docs/design/02-design-proposals.md`

---

## 1. Purpose and Scope

This document defines the next step in the visual design process: refining the current Google Stitch Cozy exploration into a cohesive, accessible visual direction for Workshop House. It does **not** repeat the full design proposal. It builds on `docs/design/02-design-proposals.md`, focusing specifically on:

- Comparing the Cozy Creative Community direction with the recommended Community Bulletin Board direction
- Establishing a refined visual direction that combines both
- Planning the Homepage Refinement (homepage-focused only)
- Identifying the next screens to design after the homepage
- Reviewing accessibility implications of color and visual decisions with computed contrast ratios
- Deciding whether the existing design proposal needs updating

---

## 2. Direction Comparison: Cozy vs Community Bulletin Board

### 2.1 Side-by-side evaluation

| Dimension | Cozy Creative Community (Stitch) | Community Bulletin Board (Proposal) | Decision |
|-----------|----------------------------------|-------------------------------------|----------|
| Background | Warm cream + pastels | Warm cream/off-white | **Retain** warm cream as base |
| Primary accent | Pastels (peach, butter yellow, sage, powder blue, lilac) | Saturated accessible accents (terracotta `#b8441f`) | **Refine** - Cozy hues used decoratively; saturated colors for interactive elements |
| Typography | Friendly, rounded | Friendly with clear hierarchy | **Combine** - system sans-serif with clear scale hierarchy |
| Imagery | Workshop photography | Minimal purposeful imagery / icons | **Refine** - photography as accent only on homepage; icons for functional elements |
| Components | Soft rounded, pastel-filled | Cards for discovery, tables for management | **Combine** - soft corners retained, but component fills use accessible colors |
| Layout | Softer, less structured | Defined breakpoints, role-appropriate | **Adopt** - defined breakpoints, cards for learner discovery, tables for staff |
| Focus rings | Soft, potentially low visibility | 3px solid high-contrast ring | **Adopt** - 3px solid ring as a design choice for high visibility |
| Brand character | Warm, creative, community | Warm but functional, professional where needed | **Combine** - welcoming identity with clear authority for admin tasks |

### 2.2 Elements to retain, combine, refine, reject

| Element | Source | Decision | Rationale |
|---------|--------|----------|-----------|
| Warm cream background | Cozy | **Retain** | Defines the "Workshop House" identity; accessible as a base (`#fdfaf5`) |
| Peach / butter yellow / sage / powder blue / lilac | Cozy | **Refine** - decorative only | Pastels fail contrast against cream (1.35:1 to 1.64:1); work well as subtle decorative accents only |
| Friendly typography | Cozy | **Retain** | Matches community/workshop brand; readable at all text scales |
| Workshop photography | Cozy | **Refine** - accent only | Adds page weight; decorative images need empty alt (or descriptive alt when informative); use sparingly on homepage |
| Saturated terracotta primary (`#b8441f`) | Bulletin Board | **Retain** | Passes 4.5:1 on cream (5.19:1) and white (5.41:1); clear interactive color |
| Cards for discovery, tables for management | Bulletin Board | **Retain** | Role-appropriate; learner needs discovery, staff needs data density |
| 3px focus ring, high contrast | Bulletin Board | **Retain** | Design choice (not a WCAG AA requirement) for clear keyboard focus visibility |
| Status badges with text + icon | Existing implementation | **Retain** | Preserves WCAG 1.4.1 Use of Color; do not change to color-only |
| Soft pastel component fills | Cozy | **Reject** for primary actions | Fails contrast against cream; use saturated colors for buttons, links, focus states |
| Generic corporate dashboard widgets | Neither | **Reject** | Not aligned with workshop/community identity; avoid |

---

## 3. Refined Visual Direction

### 3.1 Color hierarchy

| Tier | Role | Example usage |
|------|------|---------------|
| **Base** | Warm cream (`#fdfaf5`) | Page background, large surface areas |
| **Surface** | White (`#ffffff`) / warm hover (`#f5f0e8`) | Cards, form backgrounds, modal panels |
| **Primary** | Saturated warm accent (terracotta `#b8441f`, hover `#9a3819`) | Primary buttons, active links, focus rings, key CTAs |
| **Secondary** | Saturated complementary / dark brown outline | Secondary actions, success states, staff accents |
| **Semantic** | Error red (`#991b1b`/`#b91c1c`), success green (`#166534`/`#15803d`), warning amber (`#92400e`/`#b45309`) | Form errors, status badges, alerts, capacity warnings |
| **Decorative** | Cozy pastels (peach `#f6c8c0`, butter yellow `#f4d96b`, sage `#bfd9c2`, powder blue `#c6d9ef`, lilac `#d6bde8`) | Decorative accents only; never for text, borders relied upon for contrast, or interactive states |
| **Text** | Warm dark brown (`#3f2e1e`) | Body, headings, labels - never pastel |
| **Text-muted** | Warm gray-brown (`#6b5a4a`) | Captions, helper text, timestamps |

### 3.2 Accessible primary and secondary colors

- **Primary:** `#b8441f` (terracotta) - 5.19:1 against `#fdfaf5` cream and 5.41:1 against `#ffffff` white (passes WCAG 2.2 AA 4.5:1 normal text and 3:1 UI). Hover `#9a3819` is 6.83:1 on cream and 7.11:1 on white.
- **Text on primary:** `#ffffff` on `#b8441f` is 5.41:1; on `#9a3819` is 7.11:1 (passes WCAG 2.2 AA 4.5:1).
- **Links:** `#9a3819` on cream (6.83:1), hover `#7a2c12` (9.18:1), visited `#7a3b69` (7.59:1).
- **All decorative pastels:** Never used for text, primary buttons, or focus indicators.

### 3.3 Decorative color usage

Cozy pastels are retained but demoted from structural to decorative:

- Subtle decorative accents on non-interactive homepage sections
- Never relied upon for text contrast, form field borders, status badges, focus rings, primary buttons, or error/success indicators

### 3.4 Typography principles

- **Family:** System sans-serif (existing stack: `system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif`) - no new font dependencies
- **Scale:** Respect existing text scaling (100% / 125% / 150%) via `data-text-scale` attribute
- **Hierarchy:** `h1` -> `h2` -> `h3` -> `h4` with clear size steps
- **Weights:** Regular (400) for body, Semibold (600) for buttons and labels, Bold (700) for page titles and critical data
- **Line height:** 1.5 for body; 1.2 for headings

### 3.5 Photography principles

- **Homepage only:** Full-bleed hero background photo slider (`public/images/hero/`, temporarily falling back to `/images/hero-workshop.jpg` while `public/images/hero/` is empty) to establish creative identity
- **Internal pages:** No decorative photography; use icons and typography instead
- **Alt text:** Hero slider images are meaningful content and carry descriptive `alt` text; purely decorative images elsewhere get `alt=""`
- **Performance & sizing:** Optimized, compressed images (~1920x1080, WebP or JPEG, under ~300 KB each) with explicit `width`/`height` attributes; first slide uses `loading="eager" fetchpriority="high"`, subsequent slides use `loading="lazy"`; no hero video

### 3.6 Layout composition

- **Container:** `max-width: 1024px` centered (existing `--container-max-width` preserved)
- **Learner pages:** Card-based discovery layout (2-3 columns desktop, 1 column mobile)
- **Trainer/Coordinator pages:** Table-based management layout with dense data
- **Breakpoints:** Mobile (< 640px), Tablet (640-1023px), Desktop (>= 1024px)
- **No sidebars:** Header-only navigation preserved (no architectural changes)

### 3.7 Card and list philosophy

- **Cards:** Learner-facing discovery (session browsing, non-clickable "How it works" info cards on homepage). Soft corners, cream or white surface, subtle border, primary action prominent where interactive.
- **Tables:** Staff-facing management (attendance roster, session management, course management). Dense, scannable, row-level actions, `scope="col"` headers.
- **Never:** Forcing cards onto admin pages or tables onto management tables.

### 3.8 Navigation

- **Header:** Brand + public links (`Home`, `Workshops`, `Community`, `About`) first, followed by role-filtered nav links + shortcuts button + user info + sign in/out (`layout.njk` structure).
- **Active indicator:** Current page marked with `aria-current="page"` (bold terracotta `#b8441f` + 2px underline).
- **Public informational pages (`/about`, `/community`):** Added as public GET routes with content derived from real app behavior (trainers' public names and course titles only on `/community`; no emails, IDs, or new schema). These pages are additions beyond the SRS FR-01 through FR-25 list (per `04-current-vs-reference-gap-analysis.md`; `pypdf` was unavailable to parse the SRS PDF directly).
- **No breadcrumbs** (not required by SRS; keeps header simple).

### 3.9 Visual hierarchy

- **Primary actions:** Saturated primary button (`#b8441f`), full-width on mobile, inline on desktop
- **Secondary actions:** Outline or secondary button with clear border and dark text
- **Destructive actions:** Error red, always with confirmation

### 3.10 Brand character

- **Warm but not saccharine:** Cream background + friendly type + sparing photography = welcoming
- **Functional where it matters:** Saturated colors for buttons, focus rings, capacity warnings, errors = clear authority
- **Workshop-appropriate:** Creative but not childish; professional but not corporate

---

## 4. Homepage Refinement

### 4.1 What should remain (from current Cozy homepage)

- Warm cream background (`#fdfaf5`) as the page base
- Friendly system typography for headings and body
- Workshop photography (`hero-workshop.jpg`) to establish creative identity
- Soft rounded component corners (`6px`)
- Pastel hues as decorative accents only (not structural)

### 4.2 What should change

- **Primary button color:** Saturated terracotta (`#b8441f` / `#9a3819` hover) with white text (5.41:1 / 7.11:1)
- **Link colors:** Saturated terracotta `#9a3819` with underline (`text-underline-offset: 0.15em`)
- **Focus rings:** `3px solid #b8441f` with `2px` offset (design choice for high visibility)
- **Text colors:** Warm dark brown `#3f2e1e` (12.44:1 on cream) and muted `#6b5a4a` (6.33:1 on cream)
- **Homepage role cards removed:** Replace Learner/Trainer/Coordinator role-selection cards with three non-clickable info cards ("Discover workshops", "Reserve your seat", "Check in with QR"). Role is determined by the user's account, not chosen on the homepage (`requireAuth` only redirects unauthenticated users).
- **Homepage hero layout:** Full-screen welcome hero (`min-height: calc(100svh - var(--header-h))` with `100vh` fallback, never fixed height) with a full-bleed background photo slider (`opacity` crossfade, no sliding) and a solid cream card (`#fdfaf5`) for headline, lead text, and CTAs (left on desktop, bottom on mobile; no text directly on photos).
- **Slider controls & reduced motion:** Vanilla JS (`public/js/hero-slider.js`, no inline scripts) with Previous, Next, Pause/Play buttons (`44x44px`, solid fill + `2px` `#8a7461` border + `3px` focus ring), dot indicators (`aria-current="true"` on active), `ArrowLeft`/`ArrowRight` keyboard support on controls, `aria-live="off"` while playing and `"polite"` while paused. Autoplay (6s) pauses on focus inside, pointer hover, or hidden tab, and starts paused (never auto-advancing) when `prefers-reduced-motion: reduce` or `<html data-reduced-motion="true">` is active (reacting to runtime attribute changes).
- **Scroll-down anchor:** Bottom hero link to `#upcoming-workshops` (`scroll-margin-top: 1.5rem`), smooth scrolling only when reduced motion is not requested.
- **CTA alignment:**
  - Unauthenticated: primary `"Browse Workshops"` (`/sessions`), secondary `"Sign In"` (`/auth/login`)
  - Authenticated: `"Continue"` (`/my-sessions` for learners; note `/my-sessions` requires `learner` role via `requireRole('learner')` in `src/routes/learner.ts`, while trainers/coordinators use `/trainer/sessions`, `/coordinator/sessions`, or `/dashboard`)

### 4.3 What should be added

- Clear visual hierarchy: `h1` hero headline, `h2` section headers, body text with readable measure
- Verified CTA buttons matching authentication state (`/sessions`, `/auth/login`, `/my-sessions`)
- Three non-clickable info cards: `"Discover workshops"`, `"Reserve your seat"`, `"Check in with QR"`
- Accessible focus states on all interactive elements
- Skip link (visible on focus)

### 4.4 What should be removed

- Learner/Trainer/Coordinator role-selection cards on the homepage
- Pastel text on cream backgrounds (fails contrast)
- Pastel-filled primary buttons (fails contrast, unclear affordance)
- Generic dashboard widgets or metric cards on homepage
- Overly soft shadows or low-contrast borders on interactive elements

### 4.5 Visual elements to refine

- **Buttons:** Saturated fill (`#b8441f`), white text, clear hover state (`#9a3819`), 44px min-height design target
- **Inputs:** White surface, dark border (`#8a7461`, 4.42:1 on white), visible focus ring, `aria-invalid` states
- **Cards:** White/cream surface, subtle border, clear hierarchy
- **Photography:** Compressed, purposeful, descriptive alt text when informative or `alt=""` if decorative

### 4.6 UX improvements necessary

- Clear CTA hierarchy (primary vs secondary)
- Accurate workflow entry points matching account-based roles (no misleading role-selection cards)
- Skip link to `#main-content`
- Mobile-responsive card stacking

### 4.7 Homepage refinement brief

> Refine the Workshop House homepage in `src/views/pages/home.njk` and `public/css/theme.css`. Keep the warm cream background (`#fdfaf5`), system sans-serif typography, and hero workshop photograph. Use saturated terracotta (`#b8441f` / `#9a3819`) for primary interactive elements and warm dark brown (`#3f2e1e`) for text. For unauthenticated visitors, show primary CTA "Browse Workshops" (`/sessions`) and secondary CTA "Sign In" (`/auth/login`). For authenticated users, show "Continue" (`/my-sessions` for learners, and appropriate staff links for trainers/coordinators). Replace the three role-selection cards with three non-clickable info cards: "Discover workshops", "Reserve your seat", and "Check in with QR". Keep pastels decorative only, preserve `data-text-scale`, `data-high-contrast`, `data-reduced-motion`, skip link, and visible focus rings.

---

## 5. Next Screens to Design (After Homepage)

Prioritized by SRS workflow frequency and role coverage:

| Priority | Screen | Role | Why this order | Dependencies |
|----------|--------|------|----------------|--------------|
| 1 | Login (`/auth/login`) | All | Entry point for all authenticated workflows (FR-01) | Homepage visual direction established |
| 2 | Session list (`/sessions`) | Learner | Core discovery flow; most frequently used learner screen (FR-06) | Homepage card style established |
| 3 | Session detail (`/sessions/:id`) | Learner | Enrollment decision point; capacity, QR, resource visibility (FR-07, FR-13, FR-17) | Session list card component |
| 4 | My Sessions (`/my-sessions`) | Learner | Post-enrollment management; cancel/re-enroll, check-in codes (FR-10, FR-12) | Session detail patterns |
| 5 | Trainer sessions overview (`/trainer/sessions`) | Trainer | Trainer entry point; assigned sessions, attendance/check-in links (FR-24, FR-13) | Card style from session list |
| 6 | Check-in terminal (`/trainer/sessions/:id/checkin`) | Trainer | Live session workflow; QR/code input prominence (FR-18, FR-19) | Trainer sessions overview |
| 7 | Attendance roster (`/trainer/sessions/:id/attendance`) | Trainer | Mark attended/absent/completion (FR-15, FR-16, FR-20) | Trainer sessions overview |
| 8 | Coordinator dashboard (`/dashboard`) | All (auth) / Coordinator | Program metrics; fill rates, totals (FR-22, FR-23) | Table style from attendance roster |
| 9 | Course/session management forms (`/coordinator/courses`, `/coordinator/sessions`) | Coordinator | Create/edit with validation (FR-03, FR-04, FR-25) | Dashboard table patterns |

**Dependency note:** The homepage visual direction (colors, typography, buttons, cards) must be locked before refining the session list, because the session list reuses the card component. Login should be refined early because it establishes form patterns (inputs, errors, buttons) reused across all authenticated screens.

---

## 6. Accessibility Review

### 6.1 Computed contrast ratios for proposed color combinations

Contrast ratios below were computed using the WCAG 2.x relative luminance formula (`L = 0.2126 R + 0.7152 G + 0.0722 B`). WCAG 2.2 AA requires **4.5:1** for normal text, **3:1** for large text (>= 18pt / 24px or >= 14pt / 18.67px bold), and **3:1** for UI components and graphical objects (SC 1.4.11).

| Combination | Context | Computed Ratio | WCAG 2.2 AA Status |
|-------------|---------|----------------|--------------------|
| `#b8441f` (primary terracotta) on `#fdfaf5` (cream bg) | Primary buttons, borders | **5.19:1** | Pass (4.5:1 normal text & 3:1 UI) |
| `#b8441f` (primary terracotta) on `#ffffff` (white surface) | Secondary surfaces | **5.41:1** | Pass (4.5:1 normal text & 3:1 UI) |
| `#9a3819` (primary hover / link) on `#fdfaf5` (cream bg) | Links, hover states | **6.83:1** | Pass (4.5:1 normal text) |
| `#9a3819` (primary hover / link) on `#ffffff` (white surface) | Links on cards | **7.11:1** | Pass (AAA 7:1 & AA 4.5:1) |
| `#7a2c12` (link hover) on `#fdfaf5` (cream bg) | Link hover | **9.18:1** | Pass (AAA) |
| `#7a3b69` (link visited) on `#fdfaf5` (cream bg) | Visited link | **7.59:1** | Pass (AAA) |
| `#ffffff` (white text) on `#b8441f` (primary btn) | Primary button text | **5.41:1** | Pass (AA 4.5:1) |
| `#ffffff` (white text) on `#9a3819` (primary hover btn) | Primary hover button text | **7.11:1** | Pass (AAA) |
| `#3f2e1e` (warm dark brown) on `#fdfaf5` (cream bg) | Body, headings | **12.44:1** | Pass (AAA) |
| `#3f2e1e` (warm dark brown) on `#ffffff` (white surface) | Card body, headings | **12.96:1** | Pass (AAA) |
| `#6b5a4a` (text-muted) on `#fdfaf5` (cream bg) | Captions, metadata | **6.33:1** | Pass (AA 4.5:1) |
| `#6b5a4a` (text-muted) on `#ffffff` (white surface) | Card metadata | **6.59:1** | Pass (AA 4.5:1) |
| `#8a7461` (input border) on `#fdfaf5` (cream bg) | Form input borders | **4.24:1** | Pass (SC 1.4.11 3:1 UI) |
| `#8a7461` (input border) on `#ffffff` (white surface) | Form input borders | **4.42:1** | Pass (SC 1.4.11 3:1 UI) |
| `#d9c7b3` (card border) on `#fdfaf5` (cream bg) | Decorative card borders | **1.58:1** | Fails 3:1 UI (decorative only; cards also have `#ffffff` surface) |
| `#8a7461` (slider control border) on `#fdfaf5` / `#ffffff` | Slider control bar & button borders | **4.24:1 / 4.42:1** | Pass (SC 1.4.11 3:1 UI) |
| `#b8441f` (active dot pip) on `#ffffff` (dot button) | Active slide dot indicator | **5.41:1** | Pass (SC 1.4.11 3:1 UI) |
| `#6b5a4a` (inactive dot pip) on `#ffffff` (dot button) | Inactive slide dot indicator | **6.59:1** | Pass (SC 1.4.11 3:1 UI) |
| `#b91c1c` (error border) on `#fdfaf5` (cream bg) | Error field borders | **6.21:1** | Pass (4.5:1 & 3:1 UI) |
| `#991b1b` (error text) on `#fef2f2` (error bg) | Error alerts | **7.60:1** | Pass (AAA) |
| `#15803d` (success border) on `#fdfaf5` (cream bg) | Success borders | **4.82:1** | Pass (4.5:1 & 3:1 UI) |
| `#166534` (success text) on `#f0fdf4` (success bg) | Success alerts | **6.81:1** | Pass (AA 4.5:1) |
| `#b45309` (warning border) on `#fdfaf5` (cream bg) | Warning borders | **4.82:1** | Pass (4.5:1 & 3:1 UI) |
| `#92400e` (warning text) on `#fffbeb` (warning bg) | Warning alerts | **6.84:1** | Pass (AA 4.5:1) |
| `#52697f` (info border) on `#eef3f6` (info bg) | Info borders | **5.10:1** | Pass (4.5:1 & 3:1 UI) |
| `#3f2e1e` (info text) on `#eef3f6` (info bg) | Info text | **11.59:1** | Pass (AAA) |

### 6.2 Colors that should NOT be used for text or interactive elements

All five Cozy pastels fail WCAG 2.2 AA (both 4.5:1 text and 3:1 UI) against `#fdfaf5` cream and are restricted to **decorative use only** (no text, no interactive controls, no focus rings):

- `#f6c8c0` (peach) on `#fdfaf5` cream: **1.45:1**
- `#f4d96b` (butter yellow) on `#fdfaf5` cream: **1.35:1**
- `#bfd9c2` (sage) on `#fdfaf5` cream: **1.45:1**
- `#c6d9ef` (powder blue) on `#fdfaf5` cream: **1.38:1**
- `#d6bde8` (lilac) on `#fdfaf5` cream: **1.64:1**

### 6.3 Accessibility principles to preserve

- **Focus ring:** 3px solid `#b8441f` (5.19:1 on cream, 5.41:1 on white) is a **design choice, not a WCAG AA requirement** (WCAG 2.4.13 Focus Appearance is Level AAA, not required for AA).
- **Touch targets:** `44x44px` is a **design target** for comfortable touch interaction; WCAG 2.2 AA minimum target size (SC 2.5.8 Target Size Minimum) is `24x24px`.
- **Reduced motion:** `data-reduced-motion="true"` override and `prefers-reduced-motion: reduce` media query preserved.
- **Skip link:** Visible on focus, links to `#main-content`.
- **Error messages:** Shown next to fields with `aria-describedby`, not color alone.
- **Capacity indicators:** Text + color (never color alone), prominent on session cards and detail pages.
- **Status badges:** Text + icon (existing pattern preserved).

### 6.4 Audit status

- Color pair contrast ratios in Section 6.1 and 6.2: **computed and verified**.
- Playwright + axe-core accessibility audits (`npm run test:a11y`): run after implementation (results reported in session output).
- Manual screen-reader walkthrough, 150% text-scale visual check on all nav states, and 200% zoom visual inspection across all breakpoints: **not yet audited**.

---

## 7. Documentation Decision

### 7.1 Does the existing design proposal need updating?

**No.** The refinement decisions in this document do **not** materially change the original proposal:

- The recommended direction (Community Bulletin Board) remains the same
- The refinement simply specifies *how* to combine Cozy warmth with Bulletin Board accessibility
- All page-level proposals, requirements mapping, design pattern inventory, and design system from `02-design-proposals.md` remain valid
- No business rules, routes, services, or technical constraints have changed

### 7.2 Where this document lives

This refinement plan (`docs/design/03-visual-design-refinement.md`) sits alongside `02-design-proposals.md` as a focused execution plan for the Homepage Refinement. It does not duplicate the full proposal.

### 7.3 When to update `02-design-proposals.md`

Update the parent proposal only if:

- The refined color palette or homepage decisions need to be mirrored back into Section 10.1.1 / Section 14.1
- A design token file or CSS custom property specification is created

---

## 8. Summary of Refinement Decisions

| Decision | Detail |
|----------|--------|
| Visual direction | Community Bulletin Board refined with Cozy warmth - saturated accessible accents on warm cream background |
| Cozy pastels | Decorative only (1.35:1 to 1.64:1 on cream); never for text, buttons, focus rings, or interactive states |
| Primary color | Saturated terracotta (`#b8441f`, 5.19:1 on cream / 5.41:1 on white; white text 5.41:1) |
| Typography | System sans-serif, clear hierarchy, respects existing `data-text-scale` (100% / 125% / 150%) |
| Photography | Homepage hero accent only; icons for functional elements |
| Layout | Cards for learner discovery and non-clickable homepage info cards; tables for staff management; defined breakpoints |
| Homepage CTAs | Unauthenticated: "Browse Workshops" (`/sessions`) + "Sign In" (`/auth/login`); Authenticated: "Continue" (`/my-sessions` for learners) |
| Homepage cards | Three non-clickable info cards: "Discover workshops", "Reserve your seat", "Check in with QR" (no role-selection cards) |
| Next screens | Login -> Session list -> Session detail -> My Sessions -> Trainer overview -> Check-in -> Attendance -> Dashboard -> Forms |
| Audit status | Color contrasts computed; post-implementation Playwright + axe audit not yet audited |
| Parent document | `02-design-proposals.md` remains valid; no material changes needed |

## 9. Session Detail Template Formatting Decisions

| Decision | Detail | Audit Status |
|----------|--------|--------------|
| Date formatting | `formatDate` filter applied to `starts_at` and `ends_at` in session detail meta grid and enrollment box; raw JS date strings no longer printed | not yet audited |
| Trainer display | Trainer name only (`{{ session.trainer_name }}`); email omitted as no FR-01 through FR-25 requires trainer contact details to be displayed | not yet audited |
| Conditional room | "When & Where" bullet and room printed only when `session.room` / `e.room` is set, in both `detail.njk` and `learner/my-sessions.njk` | not yet audited |
| Format test | New `tests/session-detail-format.test.ts` verifies logged-in learner detail page returns 200, contains no `GMT+` and no `@workshophouse.test` | not yet audited |

---

## 10. Header, Footer, and Account Menu Refinement

- **Sticky header & 3-zone layout:** Brand link on the left, centered primary navigation (`Home`, `Workshops`, `Community`, `About`), and account menu / `Sign In` action on the right (`src/views/layout.njk`, `public/css/theme.css`). Dynamic `--header-h` measurement is handled by `public/js/header-height.js`.
- **Account menu dropdown:** Progressive-enhancement dropdown (`public/js/account-menu.js`) showing user identity, role-appropriate links, `Preferences`, `Take the tour`, `Keyboard shortcuts` (when enabled), and `Sign Out`.
- **Footer:** Dark brown surface (`#3f2e1e`) with cream text (`#fdfaf5`), `#e9d3b8` section headings, `#f3e6d6` links (underline on hover), and `rgba(255, 255, 255, 0.2)` copyright divider; high-contrast mode overrides to black background and white/link text.
- **Audit status:** Automated axe-core checks pass on tested pages; manual screen-reader walkthrough and 200% zoom visual inspection across all breakpoints: **not yet audited**.

---

## 11. Homepage Hero (Single Image)

- **Single hero image:** `heroSlides` in `src/views/pages/home.njk` uses a single entry (`/images/hero-workshop.jpg`) rather than a multi-slide carousel; `aria-roledescription="carousel"`, `role="group"`, `aria-roledescription="slide"`, and slider controls (`[data-slider-toggle]`, `[data-slider-dot]`, `[data-slider-next]`, `[data-slider-prev]`) are removed.
- **Full-viewport sizing:** `.hero-landing` fills the remaining viewport height below the sticky header (`min-height: calc(100vh - var(--header-h))` and `calc(100svh - var(--header-h))`) with `object-fit: cover` and `object-position: center`, keeping the hero card centered and the `"Upcoming workshops"` scroll link near the bottom so `#upcoming-workshops` starts below the fold.
- **Audit status:** Playwright hero and axe-core tests pass (`tests/a11y/hero-slider.test.ts`); 150% text-scale and 200% zoom visual inspection: **not yet audited**.

---

## 12. Typography (Self-Hosted Playfair Display & Inter)

- **Self-hosted font files in `public/fonts/`:**
  - `inter-latin-wght-normal.woff2` and `inter-latin-ext-wght-normal.woff2` (`Inter` for body and UI controls)
  - `playfair-display-latin-wght-normal.woff2` and `playfair-display-latin-ext-wght-normal.woff2` (`Playfair Display` for headings `h1`–`h4`, brand link, hero title, and card/section headings)
- **Fallback & scale:** System serif and sans-serif fallbacks defined in `--font-display` and `--font-body` (`public/css/theme.css`).
- **Audit status:** Font rendering and 150% text-scale visual check across all pages: **not yet audited**.

---

## 13. Session Filters, Pagination, and Views

- **Filter form (`/sessions`):** Supports keyword (`q`), delivery mode (`delivery`), course (`course`), date range (`from`, `to`), and open-seats-only (`free`) filtering, preserving active query parameters across view switches (`Cards` vs `List`) and pagination (`src/views/pages/sessions/index.njk`).
- **Views:** `Cards` grid for visual browsing and `List` table for compact comparison, toggled via `.view-switch` links with `aria-current="true"` on the active view.
- **Audit status:** Automated Vitest (`tests/session-list.test.ts`) and Playwright/axe checks (`tests/a11y/sessions-list.test.ts`) pass; manual keyboard/screen-reader walkthrough of all filter combinations: **not yet audited**.

---

## 14. Delivery Mode and Join-Link Visibility

- **Delivery mode:** Sessions support `in_person` (with optional `room`) and `online` (with `meeting_url`).
- **Join-link visibility:** Online meeting join links are only exposed to authorized users (enrolled learners with active status, assigned trainers, or coordinators) and validated for safe `http:`/`https:` URLs; unauthenticated or non-enrolled visitors see a placeholder message instead of the URL.
- **Audit status:** Automated tests (`tests/delivery-visibility.test.ts`, `tests/resource-coordinator.test.ts`) pass; visual/screen-reader audit on mobile viewports: **not yet audited**.

---

## 15. Dashboard Role Restriction

- **Access control:** `/dashboard` is restricted to `trainer` and `coordinator` roles; learners and unauthenticated users are denied access, and the Dashboard link is omitted from learner navigation and footer menus.
- **Audit status:** Automated role-access tests (`tests/dashboard.test.ts`, `tests/dashboard-access.test.ts`) pass; full end-to-end visual audit for both staff roles: **not yet audited**.

---

## 16. Onboarding Tour

- **Implementation:** Native `<dialog id="onboarding-tour-dialog">` driven by `public/js/onboarding-tour.js` for signed-in users (`<body data-user-role="...">`), with a dismissible first-visit prompt (`"Take a 1-minute tour?"` with `"Start"` and `"No thanks"`), `localStorage` persistence (`wh_tour_done` wrapped in `try/catch`), and account-menu replay (`data-start-tour`).
- **Role-specific steps:** 5 steps for learners and 3 steps for trainers/coordinators, with `Step X of Y` counter, `Back` / `Next` / `Done` / `Skip tour`, `Esc` close, focus trapping, focus restoration to the trigger, and reduced-motion support.
- **Audit status:** Automated Playwright/axe checks (`tests/a11y/onboarding-tour.test.ts`) pass for learner flow; trainer and coordinator tour walkthroughs: **not yet audited**.

---

## 17. Known Limitations

- **No CSRF token:** Forms rely on `SameSite=Lax` session cookies only; dedicated anti-CSRF tokens are not implemented.
- **No login rate limiting:** `/auth/login` does not enforce per-IP or per-account brute-force throttling.
- **Tests reset the development database:** Running the Vitest suite executes migrations and `seed()` against the configured database, resetting its state.
- **Manual attendance has no time guard:** `markAttendanceManual` does not block trainers from marking attendance before a session's `starts_at` timestamp (documented in `tests/trainer-manual-attendance.test.ts`; rule decision pending).
- **Trainers cannot create courses:** Course creation is restricted to coordinators; trainers can only manage sessions assigned to them.

