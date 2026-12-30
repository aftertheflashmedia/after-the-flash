# Changelog

All notable changes to this project are documented here.  
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).  
Versioning follows [Semantic Versioning](https://semver.org/).

---

## [Unreleased]

### Fixed
- Boards calendar no longer shows dates from finished boards, or lists a shoot twice on its own day
- The team to-do form fits on phones and labels its date field

### Added
- Each board has a Notion page button, a map link next to the location, and automatic updates can add inspo links

### Fixed
- Boards count down to the next step's own date and label the shoot countdown as the shoot
- Long locations and to-dos on a board wrap on phones instead of being cut off
- Boards calendar no longer shows dates from finished boards, or lists a shoot twice on its own day
- The team to-do form fits on phones and labels its date field

### Added
- Boards hub with calendar and team to-dos, a Money page for payments, and a Past shoots page

### Added
- Private, password-protected `/boards` area: one board per client with next step, dates, to-dos with reminders, deal, inspo, links and notes
- Supabase migration for boards, with row level security and a private image bucket
- Analytics scripts moved into a component that skips `/boards`

---

## [0.3.0-beta.1] — 2026-06-01

### Changed
- Updated team location to Alabama & the Southeast (was Los Angeles & New York)
- Updated hero subtitle, commission copy, and all four discipline descriptions
- Renamed "The Artists" section to "The Arsenal" throughout (nav, footer, page)
- Replaced Artists team grid with Arsenal gear list (two-column numbered rows)
- Added Response time metadata to commission section (was "Hours: By appointment")

### Added
- README.md with project structure, photo guide, and deployment docs
- CHANGELOG.md (this file)
- Semantic versioning + pre-release tagging workflow

---

## [0.2.0-beta.1] — 2026-06-01

### Changed
- Removed drag-drop ImageSlot component — replaced with static Photo component
- Images now load from `/public/images/` with tonal color fallback
- Removed Tweaks panel and toggle button
- Hero headline updated to "After the Flash" with FLASH in terracotta accent
- Increased nav/section horizontal padding for more breathing room

---

## [0.1.0-beta.1] — 2026-06-01

### Added
- Initial Next.js 15 / React 19 / TypeScript project
- Converted static HTML/CSS design prototype to component architecture
- All sections: Hero, The Collection, The Work, The Artists, Commission a Shoot, Footer
- Scroll-reveal animations via IntersectionObserver
- Scroll-aware fixed navigation
- Commission form with `/api/inquire` POST route stub
- `lib/db.ts` placeholder for future database wiring
- Git initialized, private GitHub repo created
- Deployed to Vercel with GitHub auto-deploy
