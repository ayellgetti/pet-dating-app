# 04 — Feature Specifications

## 1. Authentication and onboarding

**User story:** As an adult pet owner, I can create an account and understand the platform's two intents.

Requirements:
- Email/password or approved OAuth.
- Adult age confirmation and proportionate assurance.
- Consent to Terms, Privacy and community rules.
- Explain `SOCIAL` vs `BREEDING` before first discovery.
- Collect only necessary information.
- Support account recovery and session logout.

Acceptance:
- Underage users cannot complete registration.
- Consent versions are recorded.
- Authentication errors are clear and non-revealing.

## 2. Owner profile

Fields: display name, profile image, short bio, city/area, preferred language, optional phone verification, visibility preferences.

Acceptance:
- Owner can edit and preview public profile.
- Private fields are never included in public discovery responses.

## 3. Pet profile

Fields are species-aware. Common fields: pet name, species, breed/type, mixed/unknown option, date of birth or age band, sex if known/relevant, photos, description, temperament, activity level and optional care disclosures.

Species-specific fields must be configurable and reviewed; do not force dog-centric fields onto birds, reptiles, fish or small mammals.

Acceptance:
- Multiple pets supported.
- Image upload validates file type, size and ownership.
- User can pause, edit and delete a pet.
- Health/vaccination fields are optional unless a specific feature justifiably requires them.

## 4. Intent selection

Two independent modes:
- `SOCIAL`: playdates, companionship and social interaction.
- `BREEDING`: responsible breeding enquiry.

Acceptance:
- Intent is visible on relevant profile cards.
- Discovery and match records carry intent.
- Users can change intent with confirmation.
- Social users are not shown in breeding results by default.

## 5. Discovery

- Card and list views.
- Like, pass and save.
- Filters: species, location radius, age band, size or species-relevant traits, temperament, activity and intent.
- Exclude own pets, blocked accounts, paused profiles and restricted accounts.
- Show approximate location only.
- Radius and distance are measured between the centres of owner-chosen localities and shown as bands (doc 20, ADR-015).
- Provide explanatory no-results state.

## 6. Matching

- Mutual like on the same pet pair and same intent creates a match.
- Prevent duplicate match records.
- Notify both owners.
- Unmatch removes messaging access according to retention policy.
- Block takes precedence over all match states.

## 7. Chat

- Match-based one-to-one conversation between owners.
- Conversation references the pet(s) and intent involved.
- Text-first MVP.
- Rate limits and abuse reporting.
- Message edit/delete and retention policy to be defined.
- No staff access to message contents except controlled, audited moderation escalation.

## 8. Social meetup

- Send, accept, decline, reschedule and cancel request.
- Date/time and public meeting area.
- Safety reminder before confirmation.
- No exact home address or live location sharing by default.
- Feedback/report after meetup.

## 9. Breeding enquiry

- Separate conversation context and explicit notice.
- Eligibility declarations and required verification gate.
- Species-specific rules configurable only after veterinary/legal review.
- No automated compatibility or fertility claims.
- Provide education prompts: vet check, welfare, genetic screening where relevant, pregnancy/offspring care plan and local rules.
- Report suspicious or exploitative conduct.

## 10. Notifications

Types: account security, match, message, meetup, moderation, subscription and product updates. Marketing notifications require appropriate consent. Allow preferences and quiet hours.

## 11. Ads and premium

- Ad placements are labelled and non-deceptive.
- No ads in chat composer, safety warnings, report flow or checkout confirmation.
- Premium entitlements are server-validated.
- Subscription status, renewal, cancellation and refund states are visible.
- Do not make block/report, privacy or safety features premium-only.

## 12. Admin

- Dashboard with aggregate metrics.
- User/pet search with purpose limitation.
- Report queue and case history.
- Content review and action workflow.
- Role management and audit log.
- Ad and plan configuration.
- Data export/deletion request handling.

## 13. Cross-cutting states

Every module must define loading, empty, error, offline, permission-denied, success and restricted states.
