# 20 — Architecture decisions

Date: 2026-11-30. These decisions unblock Phase 1. They do not close brand, payments, production hosting, maps, or breeding policy.

## ADR-001 Workspace

- Package manager: pnpm `11.29.0`, set in the root `packageManager` field.
- Monorepo: pnpm workspaces and Turborepo.
- `apps/web` — owner PWA, port 5173.
- `apps/crm` — staff PWA, port 5174.
- `apps/website` — marketing PWA, port 5175.
- `apps/api` — Express API, port 4000.
- `packages/types` — Zod schemas and shared constants.
- `packages/ui` — tokens and accessible components.
- `packages/config` — shared TypeScript defaults.
- HTTP routes are mounted under `/api`.
- React Router 6, TanStack Query, Tailwind 3.4, Lucide icons.
- English copy. `preferredLanguage` is stored for a later locale.

## ADR-002 Authorization without Supabase

Supabase is not a dependency. Phase 1 does not enable PostgreSQL row-level security.

Every protected query is scoped in Express from the server session. Tests cover unauthenticated access, cross-owner pet access, suspended accounts, and client role spoofing. A later ADR may add row-level security with a transaction-local owner id. Prisma will not provide that by itself.

Moderator and admin authority comes from `role_assignments`. Premium is not a role and is not implemented.

## ADR-003 Authentication

- Email and password. Passwords are hashed with scrypt. The API never returns the hash.
- Sessions are random tokens stored as SHA-256 hashes. The browser receives an httpOnly, SameSite=Lax cookie named `pet_session`.
- Date of birth is required. Registration is rejected when the person is under 18 in UTC calendar dates. The API does not collect identity documents.
- Terms, Privacy, and community-rules consent are stored with version `2026-11-30` and method `checkbox`.
- The in-app legal text is a development draft and is labelled as such.
- Email verification and password reset use single-use hashed tokens. The API response does not include the token.
- Messages are written to `email_outbox` (sending them: ADR-023). `GET /api/dev/outbox` exists only when `ENABLE_DEV_OUTBOX=true` and `NODE_ENV=development`. The session cookie is `Secure` unless `NODE_ENV=development`.
- Recovery responses do not reveal whether the email is registered.
- Login and registration are rate-limited in process memory. That limiter is not a multi-instance control.
- Account deletion in Phase 1 records `DELETION_REQUESTED` after the password is checked again. It does not hard-delete rows.

Account status values: `PENDING_VERIFICATION`, `ACTIVE`, `RESTRICTED`, `SUSPENDED`, `DELETION_REQUESTED`, `DELETED`.

Email verification moves `PENDING_VERIFICATION` to `ACTIVE`. Updated 2026-12-01:

- Verification needs both the emailed token and the account password, so a person cannot activate an account that someone else created with their email.
- A completed password reset also marks the email verified, activates a pending account, retires every other reset token, and ends all sessions.
- A sign-in that overlaps a password reset does not create a session.
- A pending account can still sign in. Features added later must require a verified email before they trust it.

`SUSPENDED` and `DELETED` accounts cannot sign in. `SUSPENDED` sessions lose pet writes. `RESTRICTED` can edit a profile. Discovery does not exist yet, so restricted accounts have nothing to be excluded from.

## ADR-009 Owner profile, privacy, and deletion request

Added 2026-12-01.

- Public display of the profile and of location are separate settings. Both are off by default. Marketing email is off by default.
- Turning any of those three on or off writes a consent record with `granted` true or false.
- Match, message, and meetup notification preferences are stored and default to on. In-app notifications follow them since 2026-12-01 (ADR-022). Account security and moderation messages are not configurable.
- The public projection is the owner id, display name, and bio, plus country, region, and city or area when location display is on. New columns are not public unless added to it.
- Only a signed-in `ACTIVE` account can view a public profile, and only an `ACTIVE` owner with display on is shown. Hidden and unknown owners both return not found.
- Editing needs an `ACTIVE` or `RESTRICTED` account. An unverified account cannot edit.
- A deletion request needs the password, is allowed for pending, active, and restricted accounts, and can be repeated safely. There is no self-service cancel. Suspended accounts cannot sign in, so they need a support route that does not exist yet.
- Public views are hidden when a block or a report exists in either direction (reports added 2026-12-01).
- Avatar upload comes with media storage in slice 3.

## ADR-010 Pet profiles and uploads as built

Added 2026-12-01. Details ADR-004.

- A new pet is `HIDDEN`. The owner can set `ACTIVE`, `PAUSED`, or `HIDDEN`. Delete is soft. Species cannot change after creation.
- Size applies to dogs, cats, and rabbits. Activity level applies to those plus birds and small mammals. This list, the age bands, and the temperament tags are provisional values in `packages/types`.
- Limits: 20 live pets per account and 6 photos per pet. Photos of soft-deleted pets are kept and do not count, so total storage per account is not bounded yet.
- Writing pets or media needs an `ACTIVE` or `RESTRICTED` account.
- The breeding notice is draft text in `packages/types` and needs legal and veterinary review. A database check keeps breeding `discovery_enabled` false. Acknowledging again does not change an eligibility decision.
- Uploads are the raw image bytes with an image content type, up to 5 MB: JPEG, PNG, or WebP. They are re-encoded to JPEG at most 2048 pixels on each side.
- Owners can read their own media in any review state. Other signed-in active accounts can read only the newest approved avatar of a shown profile. Approved pet photos are also readable through discovery (ADR-016).
- One avatar waits for review at a time. Owners can delete their own media, which removes the file. Moderators approve or reject media (ADR-011).
- Optional health or vaccination declarations and per-field privacy are not built.

## ADR-011 Safety, staff access, and audit as built

Added 2026-12-01. Details ADR-005.

- Any signed-in account, including an unverified one, can block and report.
- Staff roles are granted and revoked only with `pnpm --filter @pet/api role`, run on the server. Granting needs an `ACTIVE` account. There is no web route for roles.
- Staff routes live under `/api/admin`. They check the role in the database on every request and need an `ACTIVE` account. `MODERATOR` and `ADMIN` work the report and media queues. `ADMIN` alone reads the audit log. `SUPPORT` has no routes yet. Staff use the same sign-in as owners.
- Report status moves `NEW`, `TRIAGED`, `UNDER_REVIEW`, then `ACTIONED`, `NO_VIOLATION`, or `ESCALATED`, then `CLOSED`. Each change needs a reason and may carry an evidence reference.
- Staff cannot see or handle reports they filed or are named in, or review their own uploads.
- Pending media can be approved or rejected. Approved media can later be rejected. Rejection needs a reason and is final.
- Audited: account activation, deletion requests, role changes, opening a report, report status changes, viewing and deciding media, and viewing deletion requests (ADR-024).
- A report about an owner or pet keeps a copy of the names, bios, and breed as filed (added 2026-12-01). Moderators see it beside the current text. Photos are not copied, so the owner can still change or delete them. How to keep reported photos is open.
- Not built: warnings, restriction, and other account actions besides suspension (ADR-021; `ACTIONED` only records the case outcome), appeals, case assignment, multi-factor sign-in for staff, and shorter staff sessions.
- Reports refuse hard deletion of the accounts and pets they name. Owners can still delete their own media, including rejected files. Retention rules are needed (ADR-006).

## ADR-012 Owner web app as built

Added 2026-12-01.

- Slice 5 is delivered in four parts (see `/docs/21-PHASE-EXECUTION.md`).
- `apps/web` reaches the API on its own origin through the Vite proxy (`/api`). Production hosting must keep one origin, or the cookie and origin rules need a new decision.
- `packages/ui` uses native elements with Tailwind tokens. Radix is added when a component needs it. Lucide is not used yet.
- Forms validate with the API's Zod schemas before sending.
- The service worker precaches the app shell only, and a new version waits for the owner to choose reload.
- The legal pages in the app are development drafts and are labelled as drafts.
- The name, icon, and palette are provisional.
- Vite 7, Vitest 3, and ESLint 9 are used so Node.js 20 remains supported.
- Navigation lists only built screens (extended in ADR-019). It sits at the bottom on narrow screens.
- Destructive actions confirm with the browser's own dialog.
- Cached data is dropped whenever the signed-in person changes.
- `/owners/:id` shows another owner's public profile with report and block. Discovery cards link to it when the owner's name is shown.
- Pets are reported from discovery and saved cards (ADR-019).

## ADR-013 Staff app as built

Added 2026-12-01.

- `apps/crm` shares `packages/ui` and `packages/client` (API calls, session, forms, load states) with the owner app.
- It shows screens according to the roles in `GET /me`. The API still checks every staff request.
- A case is fetched when a person opens or reloads it, not in the background, because each fetch is audited. A photo is loaded only after a moderator chooses to review it.
- Only waiting photos are listed. Taking down an approved photo works in the API and has no screen, because there is no list of approved media.
- The audit log shows short ids, not names.
- In local development both apps use `localhost`, so they share one session cookie: signing out of one signs out the other. Separate production host names would not share it.

## ADR-014 Marketing site and API contract as built

Added 2026-12-01.

- `apps/website` is static, calls no API, links to the owner app at `VITE_APP_URL` (default `http://localhost:5173`), and asks search engines not to index it while the product is a draft.
- Updated 2026-12-01: the start page has a hero with an example profile drawn as a collar tag, the steps to a first meetup, the kinds of pet, social and breeding side by side, safety points, and common questions, in English. It claims only what is built. The owner pointed to another pet app's site as a reference: its text, images, layout and name are not used, and neither are reviews, user numbers, press, partners, store buttons or paid plans, which this product does not have.
- The menu goes to How it works, Pets, Safety, and Questions, with Log in and Sign up; the footer repeats it. The start page also shows the app's meetup checklist from the same source (`SAFETY_CHECKLIST`).
- Draft legal text lives in `packages/types` and is shown by both the owner app and the site.
- The OpenAPI 3.1 document is `apps/api/src/openapi.ts`. Request bodies come from the Zod schemas. Response data shapes are not described yet. A test fails when documented and served routes differ.
- `/api/openapi.json` and `/api/docs` exist only when `NODE_ENV=development` or `ENABLE_API_DOCS=true`. Swagger UI can try `GET` requests only.
- `@scarf/scarf`, an install-time usage tracker pulled in by Swagger UI, is not allowed to run.
- Open: React Router 6 has two moderate advisories fixed only in version 7. No user input reaches `Link` or `useNavigate`, and there is no server rendering. Moving to version 7 changes ADR-001 and needs approval.

## ADR-015 Location and distance for discovery

Decided 2026-12-01: option B in `/docs/22-LOCATION-OPTIONS.md`. Choosing a location is built (Phase 2.1), and discovery uses distance bands (Phase 2.2, ADR-016).

As built:

- `owner_profiles.locality_id` replaced the typed country, region, and city or area. The migration discards the old text.
- `GET /localities` lists active places without coordinates. Responses describe a chosen place as country, region, city, and locality.
- Choosing a different place counts toward the limit; choosing the same one or removing it does not. Only the time of each change is kept, for 24 hours.
- `pnpm --filter @pet/api localities` imports a list, and only rows marked `approve = yes`. Rows marked `no` are switched off. Unapproved rows load only with `NODE_ENV=development` and `--include-unapproved`.
- The profile screen credits GeoNames when its places are offered.

- Owners choose a locality from a table the server holds. Each locality has one centre point.
- Distance is calculated between locality centres, stored and compared in metres, and shown only as a band. No response contains coordinates.
- Owner coordinates are not collected. No maps or geocoding vendor is used. This replaces free-text city or area for discovery.
- No geospatial database extension until query measurements call for one.
- Known limit: a determined person can infer a target's locality from distance bands or radius filters, even when the locality name is hidden. Owners must be told before joining discovery.

Also decided 2026-12-01 (questions 3 to 6 of the options document):

- An owner who hides the locality name can appear in discovery with a distance band, after a clear notice that the locality could still be inferred.
- An owner may choose a whole city instead of a locality. It needs its own centre point.
- An owner can change location at most 3 times in 24 hours.
- Bands are same locality, within 5 km, 5 to 15 km, and 15 to 50 km. Radius filters are 5, 15, and 50 km.

- Launch cities are Mumbai, Pune, and Bengaluru.
- Pets more than 50 km apart are not shown to each other in discovery.

The GeoNames postal code file was checked on 2026-12-01 and is not accurate enough for the launch cities. The GeoNames gazetteer, a different file, was checked the same day and is usable as a starting point for a curated list. It has not been adopted yet. OpenStreetMap may be able to fill gaps under conditions listed in section 7 of the options document, pending legal confirmation.

Still open: the data source and its licence, which surrounding towns count as part of each launch city, and legal review of location data.

## ADR-016 Social discovery, version 1

Added 2026-12-01.

- Search is social only. There is no breeding search.
- The searching account must be `ACTIVE`, and the searching pet must itself be `ACTIVE`, offered for social discovery with the current notice, and its owner must have a location.
- Another pet appears only if it meets the same pet conditions, its owner is `ACTIVE` with a location, no block exists either way, neither has reported the other (changed in 2.3), the distance band is within the radius, and the searching pet has not already liked, passed, or saved it.
- Same species only. Species preferences, and therefore cross-species results, are not built.
- Filters: radius (5, 15, or 50 km), age band, size, activity level, and temperament.
- Ordering: nearest band first, then pet id. No score and no popularity. Cards list temperament traits shared with the searching pet. The weighted ranking in doc 12 is not built.
- Cards show approved photos only, the owner's name only for a shown profile, and the area only for a shown profile with location display on. No date of birth, status, coordinates, or breeding information.
- Offering a pet requires acknowledging the discovery notice, whose wording is a draft. Changing the notice version removes pets from discovery until acknowledged again.
- Approved pet photos can be read by active accounts that could discover the pet. The radius is not checked for photo requests.
- Searches are limited to 60 a minute per network address. There is no per-account limit.

## ADR-017 Likes, matches, and notifications

Added 2026-12-01.

- One decision (like, pass, or save) per acting pet, target pet, and social intent. The latest wins and can be taken back until there is a match.
- A decision needs a target that the same search rules would show. Routes are `POST /pets/:petId/like|pass|save` with `petId` the acting pet and `targetPetId` in the body.
- A mutual like creates one match for the pair, in one transaction that locks both pets. Database checks keep likes and matches social only and the pair in one order.
- Once matched, decisions cannot change. An ended match is not revived.
- A match is visible, to both or neither, only while both owners are active, neither pet is hidden or deleted, and no block or report exists either way. Pausing a pet keeps its matches. Approved photos of a matched pet are readable by the other owner.
- A new match writes a notification for each owner who has match notifications on. It holds only the match id. Nothing is emailed or pushed. Other notification types are in ADR-022.
- At most 100 likes per account in 24 hours, a provisional limit. Taking a like back does not restore the allowance. Reactions are also rate-limited per network address.
- Likes are never shown to the other owner before a match.

## ADR-018 Match chat and unmatch

Added 2026-12-01.

- A match is its own conversation. Messages reference the match, and its two owners are the participants. The separate `conversations` and `conversation_participants` tables proposed in doc 09 are not created, and the routes are under `/matches/:matchId` in place of `/conversations`.
- Text only, 1 to 2000 characters. No editing, deleting, attachments, read receipts, or typing indicators.
- Reading and sending need an `ACTIVE` account and a visible match (ADR-017), so a block, report, suspension, or hidden or deleted pet closes the chat to both. Lifting a block restores the history. A paused pet keeps its chat.
- Either owner can unmatch, from any signed-in account, even when the match is already hidden. It is final.
- At most 30 messages per account in any minute, a provisional limit, plus a limit per network address.
- No realtime transport: clients ask again for the newest page. Realtime remains open.
- Staff have no route to messages. The controlled, audited escalation in doc 04 is not built, so a report about chat carries only what the reporter writes.
- Messages are stored as plain text and kept after unmatch until a retention rule exists. A new message notifies the other owner (ADR-022).

## ADR-019 Discovery, match, and chat screens as built

Added 2026-12-01.

- Navigation is Discover, Matches, My pets, Profile, and Safety. The app name leads home. Messages live inside a match. Notifications have their own screen since ADR-022.
- Discovery is a two-column grid with visible Like and Pass buttons and no swipe gestures; a tile opens the pet's profile, which adds Save, report, and block (redesigned 2026-12-01). Tiles and profiles always state the Social intent and show distance as a range.
- A signed-out visitor to `/` sees a welcome screen; private pages send them to log in. The owner profile is viewed at `/profile` and edited at `/profile/edit`.
- The match list shows each match's latest message, cut to 140 characters, to its two owners only, and can be searched by name among the matches loaded.
- Every pet profile offers report and block; the chat adds unmatch. Blocking, unmatching, and deleting confirm with the browser's dialog.
- The chat asks for new messages every 5 seconds while it is open and the page is visible. Realtime transport remains open.
- Cached details of other people and their messages are dropped on leaving the screen.
- A card states only that the owner's email is verified.
- Only the newest page of notifications is checked for the new-match mark.
- Updated 2026-12-01: a like that completes a match opens `/matches/:matchId/matched`. Filters are a modal sheet that changes nothing until applied. In a chat, report, unmatch, and block are in a menu in its header, and on phones the writing bar replaces the bottom navigation. The chat follows new messages unless the reader has scrolled up.

## ADR-020 Meetups

Added 2026-12-01.

- A meetup belongs to a social match. One upcoming plan per match, up to 90 days ahead.
- The place is a locality from the list plus a kind of public venue. There is no free-text place, address, or live location. Owners can agree the exact spot in chat.
- Confirmation needs both owners: one proposes, the other accepts, and each acknowledges the safety checklist, whose wording is a draft. A new time or place is a new proposal. Answers name the version they saw.
- Stored statuses are `PROPOSED`, `CONFIRMED`, `DECLINED`, and `CANCELLED`. "Completed" and "no-show" in doc 05 are not statuses: each owner's private feedback records what happened. Every transition is kept with its time and terms.
- Either owner can cancel an upcoming plan from any signed-in account.
- Block, report, unmatch, and suspension by a moderator (ADR-021) cancel upcoming plans at once. A hidden pet cancels them when the other owner next reads or answers plans. Cancellation is permanent. Both owners still see that the plan is off. The only thing the plan then says about the other side is their opaque account id, so a safety concern can still be reported after blocking (added in 3.2).
- Feedback (met, other did not show, did not happen, and whether it felt safe) is private to its author. Safety concerns go through a report (`UNSAFE_MEETUP`). Staff have no meetup or feedback view yet.
- Changes notify the other owner in the app (ADR-022). There are no reminders.
- Owner screens (3.2): plans are listed at `/meetups`, reached from Matches and from a chat, not from the bottom bar. A chat shows the coming plan, checked every 30 seconds. Times are shown and entered in the device's time zone and stored as instants.

## ADR-021 Account suspension

Added 2026-12-01.

- Moderators and administrators suspend or restore the owner a report is about (for a pet report, the pet's owner), from that case, with a reason and an optional evidence reference. The rule that staff never handle a case they filed or are named in applies.
- Only an administrator can suspend or restore an account that holds a staff role.
- No suspension from a case that is `CLOSED` or `NO_VIOLATION`. Restoring is allowed from any case about that owner, so an appeal can be honoured later.
- Suspension ends every session, refuses sign-in, removes the owner from discovery, matches, and chat, and cancels their upcoming meetups. It does not delete anything. It has no end date.
- Restoring returns the account to deletion requested, active, or pending verification. Cancelled meetups stay cancelled. `RESTRICTED` is not remembered, because nothing sets it yet.
- Each change is an entry in the case history (`report_actions.account_action`, case status unchanged) and an audit log row with the case id. The reason is not copied into the audit log.
- Not built: warning, discovery or messaging restriction, timed suspension, telling the owner, and appeals. A suspended owner cannot sign in, so they cannot request account deletion in the app. A support route for that and for appeals is needed before launch.

## ADR-022 In-app notifications

Added 2026-12-01.

- Types: new match, new message, and meetup proposed, accepted, declined, rescheduled, and cancelled. Each is written in the same transaction as the thing it reports and stores only the owner, the type, and the match id.
- The match, message, and meetup settings turn their types off. Cancellations are always written, so nobody goes to a meetup that is off.
- Only the latest notification of each type is kept for each owner and match, read or not, so one match cannot bury the others.
- A meetup change tells the other owner. A plan cancelled automatically (block, report, unmatch, suspension, hidden pet) tells both, without saying why or who. Reading notifications also checks for plans that stopped being possible.
- A notification is shown only while its match is visible, except a cancellation, which then carries no match id or pet name. The other pet's name is added when shown, not stored.
- Owner app: a header link with the unread count, and `/notifications`. Opening a chat reads its match and message notifications; opening meetups reads the meetup ones. The app asks again every 30 seconds while open.
- Not built: push, email, reminders, quiet hours, moderation and account security notices, and a retention rule for old notifications.
- Row locks on accounts and matches use `FOR NO KEY UPDATE`, because writing a notification refers to the recipient's account and the match. With `FOR UPDATE`, two owners writing to each other at once deadlocked.

## ADR-023 Email delivery over SMTP

Added 2026-12-01.

- Email is sent with Nodemailer to the SMTP server named in the environment. No provider is chosen: any SMTP service works. Without `SMTP_HOST`, messages stay in the outbox and are never sent, even if a server is configured later.
- The outbox row is written with the change that causes it. A loop in the API sends due rows every 5 seconds, so nothing is sent for a transaction that rolled back, and requests do not wait for the mail server.
- A row is claimed with `FOR UPDATE SKIP LOCKED` and its next try booked before sending, so several API instances do not send it twice. Delivery is at least once.
- Failures are retried after 1, 2, 4, 8, 16, 32, and 60 minutes, then given up after the eighth try. Logs hold the row id and error code only.
- The body is erased once sent or given up, because it can hold a sign-in link.
- At most 5 messages are queued for one address in an hour. This also means someone repeating requests for an address can delay its owner's own reset for up to an hour.
- Port 465 uses TLS from the start. Other ports require STARTTLS, except to a server on the same machine. The server refuses to start with a partial configuration.
- Not built: HTML messages, bounce and complaint handling, a staff view of failed messages, and removal of old outbox rows. A live service also needs a sending domain with SPF, DKIM, and DMARC set up at the provider, and the privacy notice must name the provider.

## ADR-024 Deletion request list

Added 2026-12-01.

- Administrators see accounts that have asked to be deleted and are not yet `DELETED`, longest waiting first, at `GET /api/admin/deletion-requests` and in the moderator app. A suspended account that had asked stays on the list.
- Each row is the account id, email, status, and request time. Each look writes `deletion_requests.view` to the audit log with the number shown, and no addresses.
- Read only. Nothing is deleted, anonymised, or marked as handled: that waits for the retention policy (ADR-006). Who handles requests and by when is not decided, and is tracked outside the app.

## ADR-025 Skipping email verification locally

Added 2026-12-01.

- `AUTO_VERIFY_EMAIL=true` creates new accounts as `ACTIVE` with the email marked verified, with no token and no verification email. The audit entry `account.activated` carries `auto: true`.
- It is accepted only with `NODE_ENV=development`. Otherwise the API refuses to start and refuses registration, because anyone could hold a verified account on someone else's address.
- The registration answer is the same for new and already registered addresses, and adds `verified: true` so the app can say to log in. It changes nothing for accounts made earlier. Any other value keeps verification by email.

## ADR-026 Administrator dashboard

Added 2026-12-01, reworked 2026-12-02.

- `GET /api/admin/overview?range=7d|30d|90d|52w` (30 days unless asked) is for administrators. It returns counts only.
- A range is whole days ending with today, in UTC. Each measure (new owners, new pets, new matches, messages sent) comes as a count for every day, or every seven days for 52 weeks, for the range and for the same length before it, plus an all-time total. The app adds the points up, so a card and its chart always agree. Deleted pets are not counted. Owner counts include staff and unverified accounts.
- The funnel counts owners (staff left out) who signed up, verified their email, chose a place, added a pet, offered a pet for social discovery, got a match, and sent a message, each step counting only those who reached the one before.
- Safety figures: reports filed in the range against the range before, cases closed (report actions that moved to `CLOSED`), photos approved and rejected (from the audit log), reports by category, and what waits now with the age of the oldest new report and oldest photo. What waits uses the same filters as the queues, so staff do not see their own cases counted.
- Also pets by species and owners by city. No name, address, or message text is returned, so a look is not audited.
- Computed when asked, which scans the messages table. An index or a daily summary is the answer when it grows. The chart is drawn in the app; no chart library was added.

## ADR-027 Changing a password, and staff notifications

Added 2026-12-01.

- `POST /api/me/password` is for any signed-in account and needs the current password. The new one follows the sign-up rule and must differ. It ends every session, starts a fresh one for the device that asked, cancels unused reset links, writes `account.password_changed` to the audit log, and emails the owner without any password. Limited to 10 a minute per address. The moderator app offers it; the owner app has no screen for it yet.
- `GET /api/admin/notifications` is for moderators and administrators. It gives counts and the newest five of: reports still `NEW`, photos waiting, and, for administrators only, deletion requests. Filters match the queues. It returns ids, dates, and the report category or photo kind, so it is not audited.
- Nothing is stored or marked as read: an entry goes when the work is done. Deletion requests stay, since nothing deletes them yet. The app asks again each minute.

## ADR-004 Pets, media, and intents

Initial species values are domestic and configurable in `packages/types`: dog, cat, bird, rabbit, fish, small mammal, and reptile. They are not a claim that every species is legally appropriate in every Indian state.

Public age is an owner-selected display band. Optional date of birth stays on the private pet record. Display bands are not breeding eligibility rules.

A pet may store `SOCIAL` and `BREEDING` together.

- Social may set `discovery_enabled`.
- Breeding requires the owner to acknowledge the breeding notice.
- Breeding `discovery_enabled` is forced to false.
- Breeding `eligibility_status` is `REVIEW_REQUIRED`.
- The API rejects any client attempt to approve breeding eligibility.

Location in Phase 1 is country, region, and city or area text. Coordinates are not stored. Exact addresses are not collected.

Photos and avatars are re-encoded with sharp to JPEG, which drops source metadata including location. Files are stored under `UPLOAD_DIR` on paths the server generates. Clients cannot choose the storage path. New media stays `PENDING` until a moderator or admin approves it. Owners can see their pending media. Public avatar and photo routes serve approved media only.

There is no object-storage vendor yet. The storage helper is the replacement point.

## ADR-005 Safety records present in Phase 1

- `blocks` are unique per blocker and blocked owner. An owner cannot block themselves.
- `reports` may target an owner, a pet, or the platform when no target exists.
- Report status changes in the CRM write `report_actions` and `audit_logs`.
- Support cannot open the CRM report queue. Moderator and admin can.

Matches, chat, and discovery filters that consult blocks arrive in Phase 2. The block rule is already: either direction prevents a future discovery or message relationship.

## ADR-006 Explicitly deferred

| Item | When |
|---|---|
| Discovery, likes, matches, chat, meetups | Phase 2 and Phase 3 |
| One conversation per match | Decided now, built with messaging |
| Save collection | Phase 2 |
| Payments, ads, premium entitlements | Phase 5 |
| OpenAI advisor and Redis cache reads | Separate spec required |
| Maps or geocoding vendor | Not used for distance (ADR-015) |
| Production hosting, SMS, push, OAuth | Open |
| PostgreSQL row-level security | Optional later hardening |
| Hard deletion and retention periods | After legal review |

Redis is defined in Docker Compose so the approved local topology exists. The API does not connect to it in Phase 1.

## ADR-007 PWA cache

`apps/web`, `apps/crm`, and `apps/website` are installable. The service worker uses a shell cache. Navigation fallback must ignore `/api`. Authenticated JSON, media bytes, and the dev outbox are not precached.

## ADR-008 Local services

Docker Compose runs PostgreSQL 16 and Redis 7. Published local ports are `54329` and `63799` so they do not collide with other projects. Credentials in the compose file are for local development only.

Updated 2026-12-01:

- Compose can also run `api` (4000), `app-web` (5173), `app-crm` (5174), and `website` (5175), plus pgAdmin (5050). The four apps share one development image, `containers/node/22/Dockerfile`, with the code copied in. The web apps' `src` and `public` folders and the shared packages' `src` are also mounted read-only, so saved changes show without a rebuild; the API and other files need one. This is not a production image; hosting stays open.
- Every port is published on `127.0.0.1` only, because the development API serves the email outbox and may skip email verification.
- `API_PROXY_TARGET` tells the owner and moderator dev servers where the API is. Unset, it is `http://127.0.0.1:4000`.
