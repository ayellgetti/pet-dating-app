# Changelog

All notable project changes should be recorded here.

## [Unreleased]

### Added
- Initial product documentation baseline.
- Product decisions: domestic pets, separate breeding and social/playdate intents, India-first market, web + PWA, free + ads + premium.
- Master Lovable project instructions.
- Implementation assessment, architecture decisions, and phase execution plan (`docs/19` through `docs/21`).
- 2026-12-01: Phase 1 slice 1. pnpm and Turborepo workspace, Docker Compose, Express API with adult-only registration, consent records, email verification (local outbox), cookie sessions, password reset, rate limits, and API tests.
- 2026-12-01: Database migration `phase1_auth` (users, owner profiles, consents, sessions, auth tokens, email outbox).
- 2026-12-01: Phase 1 slice 2. Owner profile editing, opt-in public display and location, notification and marketing preferences with consent records, public profile view, and account deletion requests. `GET /api/me` now also returns profile settings and a public preview.
- 2026-12-01: Database migration `phase1_owner_profile` (profile and preference columns, `consents.granted`, three consent types, `users.deletion_requested_at`).
- 2026-12-01: Phase 1 slice 3. Multiple pet profiles with species-aware fields, pause, hide and soft delete, separate social and breeding intents, and avatar and pet photo uploads with metadata stripping and pending moderation. New dependency: `sharp`.
- 2026-12-01: Database migration `phase1_pets_media` (`pets`, `pet_intents`, `media`, and a check that breeding is never discoverable).
- 2026-12-01: Phase 1 slice 4. Block and report APIs, staff roles granted by a server command, report queue and media review for moderators and administrators, and an audit log. `GET /api/me` now returns `roles`.
- 2026-12-01: Database migration `phase1_safety_staff` (`role_assignments`, `blocks`, `reports`, `report_actions`, `audit_logs`).
- 2026-12-01: Phase 1 slice 5a. Shared UI package and the owner web app (installable PWA) with sign-up, sign-in, email verification, password reset, sign-out, draft legal pages, component tests and lint.
- 2026-12-01: Phase 1 slice 5b. Owner screens for the profile and avatar, privacy and notification settings, pets and photos, separate social and breeding intents, owner public profiles, blocking, reporting, and account deletion requests.
- 2026-12-01: Phase 1 slice 5c. Moderator app (installable PWA) with staff sign-in, report queue and case handling, photo review, and an audit log for administrators. Shared client code moved to `packages/client`.
- 2026-12-01: Phase 1 slice 5d. Marketing site (installable PWA) with safety and draft legal pages, and an OpenAPI document with Swagger UI, off unless in development or enabled. New dependency: `swagger-ui-express`.
- 2026-12-01: Location options for Phase 2 (`docs/22`) and ADR-015: distance between owner-chosen locality centres, with no owner coordinates. Not built. Launch cities are Mumbai, Pune, and Bengaluru, with an unapproved draft locality list from GeoNames (CC BY 4.0).
- 2026-12-01: Phase 2.1. Owners choose a locality or whole city, at most three changes in 24 hours. New locality import command and `GET /api/localities`. Breaking API change: `PATCH /api/me` takes `localityId` instead of `countryCode`, `region`, and `cityOrArea`.
- 2026-12-01: Phase 2.2. Social discovery search with distance bands, filters and pages; approved pet photos are readable through discovery. Breaking API change: offering a pet for social discovery needs `acknowledgeDiscoveryNotice`, and pets offered earlier do not appear until acknowledged.
- 2026-12-01: Database migration `phase2_discovery_index` (index on pet species and status).
- 2026-12-01: Phase 2.3. Like, pass and save, saved list, mutual matches, match notifications and a daily like limit. A report now separates both accounts in discovery, and decided pets no longer reappear in search.
- 2026-12-01: Database migrations `phase2_matching` and `phase2_like_events` (`likes`, `matches`, `notifications`, `like_events`).
- 2026-12-01: Phase 2.4. Text chat between matched owners, unmatch, and a per-account message limit.
- 2026-12-01: Database migration `phase2_messages` (`messages`).
- 2026-12-01: Phase 2.5. Owner screens to discover and save pets, matches, chat with unmatch, report and block, and pet reports. Navigation changed to Discover, Matches, My pets, Profile, Safety.
- 2026-12-01: Phase 3.1. Meetup API: public-place proposals agreed by both owners, rescheduling, cancellation (automatic when a match is lost), and private feedback.
- 2026-12-01: Database migration `phase3_meetups` (`meetups`, `meetup_events`, `meetup_feedback`).
- 2026-12-01: Phase 3.2. Meetup screens in the owner app: propose, accept or decline, change, cancel, private feedback, and reporting a safety concern. Meetup plans now include the other owner's id. The owner app and marketing site no longer say meetups are unavailable.
- 2026-12-01: Moderators can suspend and restore a reported owner from the case, with a reason, case history and audit entry. Suspension signs the owner out and cancels their upcoming meetups. Only administrators can act on staff accounts.
- 2026-12-01: Database migration `moderator_suspension` (`report_actions.account_action`).
- 2026-12-01: In-app notifications for new messages and meetup changes, with a notifications screen and unread count. Cancelled meetups are always reported. `GET /api/notifications` adds `petName`, and `matchId` can be null.
- 2026-12-01: Database migration `notification_types` (new notification types).
- 2026-12-01: Fixed a database deadlock that new notifications caused when two matched owners wrote at the same moment (found by tests before release).
- 2026-12-01: Fixed: a report now hides public profiles and avatars between the two accounts, as it already did in discovery and chat.
- 2026-12-01: Fixed: only the latest notification of each type is kept per match, so repeated changes cannot bury other notices.
- 2026-12-01: Fixed: reports keep the reported text as filed, and moderators see it beside the current text. Photos are not kept yet.
- 2026-12-01: Database migration `report_snapshot` (`reports.snapshot`). Reports filed before it have no copy.
- 2026-12-01: New theme in all three apps: rose pink, pill controls, rounded cards, an icon bottom bar with a raised pet button, large pet cards, a welcome panel, and new app icons. Colours, fonts and components are recorded in `docs/07`.
- 2026-12-01: Redesigned chat, a full match screen, and a filter sheet with a distance slider and choice pills. Report, unmatch and block moved into the chat's menu.
- 2026-12-01: Real email over SMTP when configured, sent after saving, with retries, a per-address cap, and message text erased once sent. New dependency: `nodemailer`.
- 2026-12-01: Database migration `email_delivery` (`email_outbox` send time, tries, and sent time).
- 2026-12-01: Administrators can see accounts waiting to be deleted, longest first. Read only, and each look is audited. Narrow screens no longer squash the moderator app's navigation.
- 2026-12-01: Redesigned to the owner's reference: welcome, log in and sign up (password reveal and repeat), a two-column discovery grid, full-screen pet profiles, own profile view and edit screens, a match list with latest messages and search, flatter notifications, a new chat writing bar, relative times, and a filter icon in the header. "Sign in" now reads "Log in". The website's opening section matches.
- 2026-12-01: `GET /api/matches` adds `lastMessage`, and `GET /api/notifications` adds `petPhotoId`.
- 2026-12-01: `AUTO_VERIFY_EMAIL=true` lets new accounts log in without email verification, in development only.
- 2026-12-01: `docker compose` can run the API, owner app, moderator app, and website for local development.
- 2026-12-01: new marketing start page: steps to a first meetup, kinds of pet, social and breeding, safety, and common questions.
- 2026-12-01: website menu for phones and wide screens, new footer, wider desktop layout, and the meetup checklist on the start page. The Safety page now says that a distance range is shown for pets in social discovery.
- 2026-12-01: in Docker, the three web apps show saved source changes without a rebuild.
- 2026-12-01: `pnpm --filter @pet/api demo` loads demo owners, pets, matches and messages into a local development database.
- 2026-12-01: the moderator app has an admin layout: side menu, tables for reports, audit log and deletion requests, a photo grid, and a two-column report screen.
- 2026-12-01: administrator dashboard with weekly counts, an activity chart, waiting work, and `GET /api/admin/overview`; the moderator app gains menu icons, a narrow menu, and a top bar with breadcrumbs.
- 2026-12-02: the dashboard has a range for every number, measure cards with trend lines that choose the chart, the period before drawn dashed, an owner funnel, and a safety and moderation panel; `GET /api/admin/overview` takes `range` instead of `period`. Demo data is dated across four weeks.
- 2026-12-01: moderator app header has a notifications drop-down and an account drop-down with Profile, Change password and Sign out; adds `POST /api/me/password` and `GET /api/admin/notifications`.
- 2026-12-01: Database migration `phase2_localities` (`localities`, `location_changes`, `owner_profiles.locality_id`; the typed location columns are removed and their contents discarded).

### Changed
- Approved the technical stack in `/docs/08-TECHNICAL-ARCHITECTURE.md`: Node.js 20, pnpm workspaces, Turborepo, React 18 installable PWAs (`vite-plugin-pwa`, shell cache only) for `apps/web`, `apps/crm`, and `apps/website`, Express, Prisma, PostgreSQL, Redis, and optional OpenAI. Supabase is no longer the proposed backend.
- Recorded Phase 1 authorization as Express session checks. PostgreSQL row-level security is not enabled in this phase.

### Fixed
- 2026-12-01: Breaking API change: `POST /api/auth/verify-email` now requires `password` as well as `token`.
- 2026-12-01: Password reset now verifies the email, activates a pending account, and retires older reset links.
- 2026-12-01: Fixed a sign-in during a password reset keeping its session, and the auth rate limit being bypassed by changing the spelling of the path.
- 2026-12-01: Sign-up now writes the account, verification token and email in one transaction.
- 2026-12-01: A damaged session cookie, a name with a zero character, and an unreadable request body now return a 4xx error instead of 500. Oversized bodies return 413.
- 2026-12-01: The API now exits with an error when its port is already in use.
- 2026-12-01: The dev outbox and non-Secure session cookies now require `NODE_ENV=development`. An unset `NODE_ENV` is treated as a live server.
- 2026-12-01: API tests refuse to run against a database whose name does not end in `_test`, and test files run one at a time.
- 2026-12-01: Raised the password hashing cost (scrypt `p` from 1 to 5). Existing passwords still work.
- 2026-12-01: Emails with surrounding spaces are now accepted and trimmed.
- 2026-12-01: Removed changelog and phase-status claims that Phase 1 code existed. The repository contained documentation only.

## Changelog rules

- Add dated entries under the relevant release or `Unreleased`.
- Describe user-visible changes and material technical changes.
- Mention database migrations and breaking changes.
- Do not include secrets, personal data or private incident details.
