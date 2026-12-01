# 02 — Product Requirements

## 1. Scope

Build a responsive web application and installable PWA for adult pet owners. The first market is India. The system must be designed so localization, currencies, regional policies and languages can be added for future countries.

## 2. Functional requirements

### FR-01 Account
- Users can register, sign in, sign out, recover access and manage sessions.
- Account creation is restricted to adults (18+).
- Users accept Terms, Privacy Policy and relevant community/welfare rules.
- Record consent version, timestamp and method.

### FR-02 Owner profile
- Create and edit display name, profile photo, bio, city/area and preferences.
- Exact address is not required and must not be publicly displayed.
- User controls visibility and notification preferences.

### FR-03 Pet profiles
- One owner can manage multiple pets.
- Required fields vary by species.
- Support name, species, breed/type (including mixed/unknown), age/date of birth, sex where relevant, size/weight where relevant, temperament, activity, photos and optional health/vaccination declarations.
- Owners can mark fields private.
- A pet can be paused, hidden or deleted subject to retention/legal requirements.

### FR-04 Intent
- Each pet can have one or more explicit intent states only where product rules allow.
- `SOCIAL` and `BREEDING` must be stored separately.
- A user must choose intent before discovery.
- A profile must never appear in a different intent pool without owner consent.

### FR-05 Discovery
- Browse eligible profiles.
- Filters depend on species and intent.
- Show approximate distance only.
- Exclude blocked, reported/suspended, hidden and ineligible profiles.
- Provide list/card alternatives to swipe gestures.

### FR-06 Likes and matches
- Like/pass/save actions are idempotent.
- A mutual like creates one match for the same intent and pet pair.
- Unmatch and block immediately restrict access.
- Match history is available to participants subject to retention rules.

### FR-07 Messaging
- Only matched owners may start a conversation, unless a later approved feature changes this.
- Enforce participant-only read/write access.
- Provide report, block and unmatch controls.
- Support text initially; media can be enabled after moderation and storage controls are ready.

### FR-08 Social meetups
- Owners can propose date/time and a general public meeting area.
- Both owners must consent.
- Provide safety checklist and cancellation.
- Do not expose home addresses or live location by default.

### FR-09 Breeding enquiries
- Separate workflow from social matching.
- Require clear owner intent and eligibility declarations.
- Add review/verification gates defined in the welfare and moderation policies.
- Present warnings that a platform match is not professional clearance.
- No payments, animal sales or breeding guarantees in MVP.
- Provide report and escalation paths.

### FR-10 Notifications
- In-app notifications for likes/matches/messages/meetup requests and account events.
- Email/push only with appropriate consent and platform support.
- Users can configure non-essential notifications.

### FR-11 Monetization
- Free tier supports core safe functionality.
- Ads are clearly labelled and separated from organic results.
- Premium entitlements are explicit, cancellable and not required for safety controls.
- Do not sell or expose personal or pet-health data to advertisers.

### FR-12 Admin and moderation
- Review user reports, content and high-risk breeding profiles.
- Apply warnings, content removal, temporary restrictions and suspensions with audit logs.
- Provide appeal/contact process.
- Restrict staff access by role.

## 3. Non-functional requirements

- Responsive on mobile, tablet and desktop.
- Good performance on typical Indian mobile networks.
- Secure session handling and authorization.
- RLS/server-side access controls.
- Accessible forms and navigation.
- Reliable backups and recoverability.
- Observability for errors and abuse patterns.
- Localization-ready strings, dates, numbers and currency.
- PWA manifest, icons, install prompt and offline shell.
- Graceful degraded behaviour when network is unavailable.

## 4. MVP exclusions

Unless separately approved:
- Native iOS/Android apps.
- In-app veterinary consultations.
- Pet buying/selling/adoption listings.
- Payments between pet owners.
- AI medical or genetic advice.
- Automated breeding eligibility decisions.
- Public live tracking.
- Unmoderated public chat or public posting.

## 5. Acceptance criteria

A requirement is accepted only when its user story, permissions, validation, empty/error/loading states, analytics impact and test cases are documented and verified.

## 6. Priority labels

- P0: safety, security, account, core pet profile and access control.
- P1: discovery, matching, messaging, reporting.
- P2: meetups, premium, ads, advanced filters.
- P3: internationalization, advanced recommendations and community features.
