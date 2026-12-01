# 18 — Roadmap and Backlog

## 1. Delivery approach

Ship a safe, usable core before advanced monetization or high-risk breeding workflows. Work in small vertical slices with acceptance criteria.

## 2. Phase 0 — Product and compliance foundation

- Confirm brand and domain.
- Confirm supported domestic species for initial launch.
- Review India legal/privacy/animal welfare obligations.
- Define adult-user assurance.
- Obtain veterinary input for breeding policy and eligibility.
- Stack is approved in `/docs/08-TECHNICAL-ARCHITECTURE.md`. Confirm hosting, auth, file storage, and realtime.
- Finalize design system and product analytics policy.

**Exit:** approved product scope, legal/welfare review plan, architecture and designs.

## 3. Phase 1 — MVP foundation

- App shell and responsive navigation.
- Authentication and adult onboarding.
- Owner profile.
- Pet CRUD and media.
- Intent selection.
- Privacy settings.
- Basic admin and report workflow.
- PWA manifest and offline shell.

**Exit:** owners can safely create and manage profiles; access controls tested.

## 4. Phase 2 — Social discovery and matching

- Social discovery.
- Filters and approximate location.
- Like/pass.
- Mutual matches.
- Match notifications.
- Match-based chat.
- Block/report.

**Exit:** complete social journey works with tested authorization and moderation.

## 5. Phase 3 — Meetups and trust

- Meetup requests.
- Public-area suggestions.
- Safety checklist.
- Owner verification enhancements.
- Feedback and incident reporting.

**Exit:** meetup journey is consent-based and privacy-safe.

## 6. Phase 4 — Responsible breeding capability

- Species-specific policy review.
- Eligibility declarations.
- Evidence/review workflow.
- Restricted breeding discovery.
- Separate breeding enquiry context.
- Escalation and audit process.

**Exit:** written approval from qualified veterinary/legal advisors and operational moderation readiness. Do not launch this phase solely because the UI is complete.

## 7. Phase 5 — Monetization

- Free-tier limits.
- Premium plan and entitlement service.
- Payment integration and webhooks.
- Clearly labelled ads.
- Ad preferences and privacy controls.
- Subscription management and support.

**Exit:** end-to-end payment verification, disclosures, cancellation and refund handling tested.

## 8. Phase 6 — Growth and international expansion

- Localization framework.
- Additional languages and currencies.
- Country-specific legal and welfare policies.
- Additional payment providers.
- Improved discovery and recommendations.
- Partnerships and community features.

**Exit:** each new market has localized policy, moderation and support readiness.

## 9. Backlog format

Each item should include:
- ID
- User story
- Business value
- Priority (P0–P3)
- Dependencies
- Acceptance criteria
- Security/privacy/welfare impact
- Test plan
- Status (Planned / In Progress / Blocked / Done)

## 10. Initial backlog

| ID | Item | Priority | Status |
|---|---|---|---|
| PDA-001 | Confirm stack and repository baseline | P0 | Done |
| PDA-002 | Design system and app shell | P0 | In Progress |
| PDA-003 | Adult authentication and consent | P0 | In Progress |
| PDA-004 | Owner profile | P0 | In Progress |
| PDA-005 | Multi-pet profile management | P0 | In Progress |
| PDA-006 | Intent separation | P0 | In Progress |
| PDA-007 | API authorization test suite (RLS deferred; see doc 20) | P0 | In Progress |
| PDA-008 | Social discovery | P1 | In Progress |
| PDA-009 | Like/pass and mutual matches | P1 | In Progress |
| PDA-010 | Match-based messaging | P1 | In Progress |
| PDA-011 | Block/report/moderation | P0 | In Progress |
| PDA-012 | Meetup workflow | P2 | In Progress |
| PDA-013 | Breeding policy and review workflow | P0 gate | Blocked pending expert review |
| PDA-014 | Premium entitlement and billing | P2 | Planned |
| PDA-015 | Advertising placements and controls | P2 | Planned |
| PDA-016 | PWA installability and offline shell | P1 | In Progress |
