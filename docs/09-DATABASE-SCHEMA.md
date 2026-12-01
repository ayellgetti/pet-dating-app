# 09 — Database Schema

## 1. Data modelling principles

- Use UUID primary keys unless an existing convention is established.
- Store timestamps in UTC.
- Use explicit enums or constrained values for statuses and intents.
- Use foreign keys and appropriate unique constraints.
- Enforce access in the Express API and in PostgreSQL. If row-level security is used, default-deny and scope each policy narrowly.
- Separate public profile projections from private owner data.
- Minimize collection and retention of personal and animal-health data.

## 2. Proposed entities

### `users` / `owner_profiles`
- `id` (auth user ID)
- `display_name`
- `avatar_path`
- `bio`
- `country_code`
- `region`
- `city_or_area`
- `preferred_language`
- `adult_confirmed_at`
- `verification_status`
- `created_at`, `updated_at`

Built in Phase 2.1 (doc 20, ADR-015): `localities` (country, region, city, name, whole-city flag, centre latitude and longitude, source, source reference and date, active), `owner_profiles.locality_id` in place of the typed country, region, and city or area, and `location_changes` (owner and time only). No owner coordinates. Phase 2.2 added an index on pet species and status; `pet_intents.notice_version` now also records the discovery notice. Pet preferences are still not created. Phase 2.3 added `likes` (latest like, pass, or save), `matches`, `notifications`, and `like_events` (owner and time, for the daily cap). Phase 2.4 added `messages` (match, sender, text, time); a match is its conversation, so there are no conversation tables (ADR-018). Phase 3.1 added `meetups` (the proposed `meetup_requests`), `meetup_events` (every transition), and `meetup_feedback` (ADR-020).

Keep email, phone and verification evidence in appropriately protected records, not public profile data.

### `pets`
- `id`
- `owner_id`
- `name`
- `species`
- `breed_or_type`
- `breed_status` (known/mixed/unknown/not_applicable)
- `date_of_birth` or age band (choose privacy-conscious approach)
- `sex` (nullable/unknown where appropriate)
- `size_class` (species-dependent)
- `temperament_tags`
- `activity_tags`
- `bio`
- `visibility_status`
- `created_at`, `updated_at`

### `pet_media`
- `id`, `pet_id`, `owner_id`
- `storage_path`
- `media_type`
- `sort_order`
- `moderation_status`
- `created_at`

### `pet_intents`
- `id`, `pet_id`
- `intent` (`SOCIAL`, `BREEDING`)
- `status`
- `owner_consent_at`
- `eligibility_status` (for breeding only)
- `created_at`, `updated_at`

### `pet_preferences`
- `id`, `pet_id`, `intent`
- species/trait/radius preferences as structured fields
- Avoid free-form filters where controlled taxonomies are possible.

### `likes`
- `id`, `actor_owner_id`, `actor_pet_id`
- `target_owner_id`, `target_pet_id`
- `intent`
- `action` (`LIKE`, `PASS`, optionally `SAVE`)
- `created_at`
- Unique constraint for actor pet + target pet + intent as appropriate.

### `matches`
- `id`
- `pet_a_id`, `pet_b_id`
- `owner_a_id`, `owner_b_id`
- `intent`
- `status`
- `created_at`, `ended_at`
- Unique canonical pet pair + intent to prevent duplicates.

### `conversations`
- `id`, `match_id`, `status`, `created_at`

### `conversation_participants`
- `conversation_id`, `owner_id`
- Composite unique constraint.

### `messages`
- `id`, `conversation_id`, `sender_owner_id`
- `body`, `media_path` (nullable)
- `moderation_status`
- `created_at`, `edited_at`, `deleted_at`

### `meetup_requests`
- `id`, `match_id`, `proposed_by_owner_id`
- `proposed_at`, `general_area`
- `status`, `confirmed_at`, `cancelled_at`
- Avoid exact residential address fields.

### `breeding_reviews`
- `id`, `pet_intent_id`, `review_status`
- `declarations_version`
- `reviewed_by`, `reviewed_at`
- Restricted evidence references and audit fields.
- Do not store unnecessary medical records.

### `blocks`
- `blocker_owner_id`, `blocked_owner_id`, `created_at`
- Unique pair; apply in both discovery and messaging policies.

### `reports`
- `id`, `reporter_owner_id`, `target_owner_id` or target content reference
- `reason`, `details`, `status`, `created_at`
- Restricted evidence and moderator action references.
- Built (ADR-021): `report_actions.account_action` marks an entry that suspended or restored the reported owner.
- Built (ADR-011): `reports.snapshot` holds the reported names, bios, and breed as filed. It is personal data and needs a retention rule with the report.

### `notifications`
- `id`, `owner_id`, `type`, `payload_minimized`
- `read_at`, `created_at`
- Built: `match_id` is the only payload; types are listed in ADR-022.

### `subscriptions`
- `id`, `owner_id`, `provider`, `provider_customer_ref`
- `plan_id`, `status`, `period_start`, `period_end`
- Do not store card data.

### `plans` and `entitlements`
- Plan definitions and explicit feature entitlements.
- Server-side entitlement checks.

### `ad_events`
- Minimal event data, placement, timestamp and consent context.
- No private message or pet-health data.

### `audit_logs`
- Actor, action, target, timestamp and minimal metadata.
- Restrict access; do not log secrets.

## 3. Relationships

- Owner 1:N Pets
- Pet 1:N Media
- Pet 1:N Intents
- Pet 1:N Preferences
- Likes reference actor and target pets/owners
- Match connects two pets and two owners for one intent
- Match 1:1 or 1:N Conversations according to approved product rules
- Conversation N:M Owners through participants
- Conversation 1:N Messages
- Match 1:N Meetup Requests
- Pet Intent 0:1 or 1:N Breeding Reviews depending on review history design

## 4. Indexing guidance

Review actual queries and add indexes for:
- `pets.owner_id`, visibility and species
- `pet_intents.pet_id`, intent and status
- discovery filter columns
- likes actor/target pair and intent
- match participant/status lookup
- messages conversation/time
- notifications owner/read/time
- reports status/created time

Use geospatial extensions only after evaluating privacy and operational requirements.

## 5. Data integrity

- Validate enum values and required fields.
- Prevent owner from liking own pet.
- Prevent duplicate active matches.
- Prevent messaging without valid match participation.
- Prevent blocked parties from communicating.
- Enforce status transitions server-side.
- Use transactions for match creation and payment entitlement updates.

## 6. Privacy and retention

Define retention periods for accounts, messages, reports, verification evidence and audit logs with legal review. Support export and deletion requests, subject to lawful retention obligations. Avoid indefinite retention by default.

## 7. Migration policy

All schema changes must be versioned migrations, reviewed, tested in non-production, and accompanied by authorization updates and rollback considerations.

## 8. Phase 1 schema

The implemented model is `apps/api/prisma/schema.prisma`, migrated in `apps/api/prisma/migrations`. `email_outbox` also holds when to send, the number of tries, and when it was sent (ADR-023). It currently covers users (including `deletion_requested_at`), owner profiles (name, bio, country, region, city or area, language, visibility and notification settings), consents (including withdrawals), sessions, auth tokens, the local email outbox, pets, pet intents, and media (owner avatars and pet photos in one `media` table; the file name is derived from the id), role assignments, blocks, reports, report actions, and audit logs.

Not part of Phase 1: pet preferences, likes, matches, conversations, messages, meetups, breeding review evidence, notifications, plans, subscriptions, and ad events. Row-level security is not enabled. Authorization is described in `/docs/20-ARCHITECTURE-DECISIONS.md`.
