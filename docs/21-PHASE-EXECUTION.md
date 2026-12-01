# 21 — Phase execution

Work is sequential. A later phase does not start by scaffolding empty production features. Screens for unbuilt features use an honest empty state that says the capability is not available yet.

## Phase 0 — Decisions

Status: done in `/docs/19-IMPLEMENTATION-ASSESSMENT.md` and `/docs/20-ARCHITECTURE-DECISIONS.md`.

Exit: implementation defaults are written down, and Supabase is recorded as rejected.

## Phase 1 — Foundation

Status: in progress. Correction 2026-12-01: an earlier version of this file said Phase 1 was executed, but the repository held no application code. Work restarted on 2026-12-01 in small slices.

Slice status:

| Slice | State |
|---|---|
| 1. Workspace, Docker Compose, environment example, API with registration, 18+ check, consent, email verification, sessions, password reset, API tests | Done 2026-12-01 |
| 2. Owner profile, privacy and notification preferences, public projection, account deletion request | Done 2026-12-01 (API only; avatar moves to slice 3) |
| 3. Multi-pet profiles, intents, media upload | Done 2026-12-01 (API only; media approval is in slice 4) |
| 4. Block, report, role assignments, audit log, CRM queue | Done 2026-12-01 (API only; CRM screens are in slice 5) |
| 5a. `packages/ui`, owner web PWA shell, sign-up, sign-in, email verification, password reset, web lint and component tests | Done 2026-12-01 |
| 5b. Owner web screens for profile, pets, intents, photos, block, report, deletion request | Done 2026-12-01 |
| 5c. CRM PWA: staff sign-in, report queue, media review, audit log | Done 2026-12-01 |
| 5d. Marketing PWA with draft legal pages, and OpenAPI with Swagger UI | Done 2026-12-01 |

All slices are built, and the exit criteria below are covered by automated tests with a partial browser pass. Phase 1 awaits the owner's review. Open before any launch: legal text, the remaining account actions for moderators (suspend and restore were added 2026-12-01, ADR-021), a support route for suspended owners, staff multi-factor sign-in, an email provider and sending domain (SMTP sending is built, ADR-023), hosting, data retention, and the remaining review findings.

Planned scope:

- pnpm workspace, Turborepo, Docker Compose, and environment example.
- Express API, Zod validation, OpenAPI, Prisma migration.
- Adult registration, consent, email verification, session cookie, password reset.
- Owner profile, privacy and notification preferences, public projection.
- Multi-pet create, edit, pause, hide, and soft delete.
- Species-aware fields and independent social and breeding intent records.
- Media upload with metadata stripping and moderation status.
- Block and report APIs.
- CRM sign-in, report queue, and media review for moderator and admin.
- Marketing site with draft legal pages.
- Installable PWA shells that do not cache `/api`.
- API authorization tests and a web component test.

Excluded on purpose:

- Discovery feed, likes, matches, messages, meetups.
- Breeding approval and breeding visibility.
- Payments, ads, and premium.
- Live email, object storage, maps, and OpenAI.

Exit criteria: an adult can register, verify email from the local outbox, edit a profile, add a pet, set intent, upload a photo, and file a platform report. A second owner cannot edit the first owner's pet. An underage date of birth cannot register. Breeding intent stays undiscoverable.

## Phase 2 — Social discovery and matching

Status: in progress since 2026-12-01.

| Slice | State |
|---|---|
| 2.1 Localities: table, list import, owner location with a daily change limit, profile screen | Done 2026-12-01. The locality list is still an unapproved draft |
| 2.2 Social discovery: eligible pets, filters, distance bands, cursor pages | Done 2026-12-01 (API and the opt-in notice; the browsing screen is in 2.5) |
| 2.3 Like, pass, save, mutual matches, match notification records | Done 2026-12-01 (API only; screens are in 2.5) |
| 2.4 Match chat, unmatch, block effects, rate limits | Done 2026-12-01 (API only; screens are in 2.5) |
| 2.5 Owner web screens for discovery, matches, and chat | Done 2026-12-01 |

All Phase 2 slices are built, with automated tests and a partial browser pass. Phase 2 awaits the owner's review. Open before launch: an approved locality list, legal review of the discovery notice and location handling, the remaining items listed under Phase 1, and the limits recorded in ADR-016 to ADR-019.

- Social discovery only. Breeding rows with `discovery_enabled = false` stay out.
- Filters, and distance bands between chosen localities (doc 20, ADR-015).
- Like, pass, and save.
- One mutual match per canonical pet pair and social intent.
- Match notification records.
- Text chat for participants.
- Block and unmatch remove access.
- Cursor pagination and rate limits.

## Phase 3 — Meetups and trust

Status: in progress since 2026-12-01.

Consent-based public-area meetups, safety checklist, reschedule, cancel, and feedback. No home address and no live location.

| Slice | State |
|---|---|
| 3.1 Meetup API: propose, accept, decline, reschedule, cancel, safety checklist, private feedback | Done 2026-12-01 |
| 3.2 Owner web screens for meetups | Done 2026-12-01 |
| 3.3 In-app notifications for matches, messages and meetups (ADR-022) | Done 2026-12-01 |

Doc 18 also lists owner verification enhancements. They are not in this plan: they need a verification method and legal review first.

## Phase 4 — Breeding

Status: blocked on veterinary and legal review.

Do not flip `discovery_enabled` for breeding from UI completeness alone.

## Phase 5 — Monetization

Status: not started.

Server-verified payments, explicit entitlements, labelled ads. Safety actions stay free.

## Phase 6 — Expansion

Status: not started.

Locales, currencies, and per-country policy.

## Verification for Phase 1

- `pnpm test` for the API authorization suite.
- `pnpm --filter @pet/web test` for the component test.
- Browser pass over registration, pets, intent, and the CRM queue.
