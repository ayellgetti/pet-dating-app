# PET Dating App — Master Lovable Project Instructions

## 1. Product identity and approved decisions

- Product: PET Dating App (working name; confirm final brand before launch).
- Category: pet matchmaking and social networking.
- Primary market: India first, designed for later global expansion.
- Platform: responsive web application and installable Progressive Web App (PWA).
- Supported animals: domestic pets only. Do not facilitate wildlife trade, exotic animal trafficking, or unlawful ownership.
- Primary purposes: responsible breeding/mating discovery AND non-breeding social connections/playdates. These are distinct intents and must never be conflated.
- Business model: free tier supported by clearly labelled ads, plus optional premium subscription.
- Development environment: pnpm workspaces and Turborepo. See `/docs/08-TECHNICAL-ARCHITECTURE.md`.
- Backend: Express, Prisma, and PostgreSQL, as approved in `/docs/08-TECHNICAL-ARCHITECTURE.md`.
- Phase 1 auth, local media storage, and local Docker ports are recorded in `/docs/20-ARCHITECTURE-DECISIONS.md`. Payments, production hosting, maps, and realtime transport remain open.

## 2. Product mission

Build a trustworthy, inclusive, safe and delightful platform that helps adult pet owners discover compatible domestic pets and connect with other owners for responsible breeding enquiries, companionship, socialization and playdates.

Pet welfare comes before engagement, growth, revenue or matching volume.

## 3. Non-negotiable product rules

1. Separate `BREEDING` and `SOCIAL` intents in onboarding, discovery, matching, filters, chat context and analytics.
2. Never imply that a social/playdate match is a breeding recommendation or that a match proves genetic, medical or behavioural compatibility.
3. Breeding discovery is for responsible owner-to-owner enquiries only. Require owner declarations and appropriate evidence/workflows before enabling breeding-intent visibility. Encourage veterinary assessment and applicable legal compliance.
4. Do not provide veterinary diagnoses, fertility guarantees, genetic compatibility guarantees or medical advice.
5. Do not enable breeding for animals that are underage, too old, unwell, pregnant, recovering, or otherwise unsuitable according to species/breed-specific veterinary advice. Age and eligibility rules must be configurable and reviewed by qualified veterinary/legal advisors; do not invent universal thresholds.
6. Do not facilitate sale, purchase, trafficking, fighting, exploitation or unlawful breeding of animals.
7. Do not expose precise home locations. Use approximate distance/area and user-controlled location visibility.
8. Only adult human users (18+) may create accounts or communicate. Provide age assurance proportionate to risk and local law.
9. Users must be able to block, report, unmatch and request account/data deletion.
10. Ads must be clearly labelled, must not interrupt safety-critical flows, and must not use sensitive personal or animal-health information for targeting.
11. Never ship mock data, fake success states, placeholder payment flows or non-functional controls as production features without clearly labelling them as prototypes.
12. Never expose service-role keys, secrets or privileged operations in browser code.

## 4. Personas and permissions

Support:
- Guest: public marketing pages and limited app preview.
- Registered owner: manages own account and pet profiles.
- Verified owner: optional/required trust tier for selected higher-risk capabilities.
- Premium owner: receives explicitly documented subscription entitlements.
- Moderator: handles reports and content review with least-privilege access.
- Administrator: manages configuration, plans, ads, moderation and analytics.
- Support agent: limited support access; no unrestricted private chat access by default.

An owner may manage multiple pets. A pet profile belongs to one owner account; ownership transfer, if supported, must be an audited workflow.

## 5. Core product modules

- Authentication and adult-user onboarding
- Owner profile and preferences
- Multiple pet profiles and media
- Intent selection: breeding or social/playdate
- Discovery, search and filters
- Like/pass/save and mutual matches
- Match details and owner-to-owner messaging
- Meetup/playdate planning and safety guidance
- Responsible breeding enquiry and eligibility workflow
- Notifications
- Block/report/moderation
- Free/premium entitlements
- Clearly labelled advertising
- Admin console and analytics
- Privacy, consent, data export and deletion
- PWA installability and offline-friendly shell

## 6. Lovable implementation workflow

For every task:
1. Read this file and the relevant `/docs` files.
2. Inspect the existing repository, routes, components, database schema and current implementation before editing.
3. Summarize the proposed changes and affected modules when the task is cross-cutting or risky.
4. Reuse existing components, patterns and dependencies.
5. Implement in small, reviewable increments.
6. Include loading, empty, error, success and permission-denied states.
7. Validate forms both client-side and server-side.
8. Enforce authorization in database policies/server functions, not only in the UI.
9. Test the primary happy path and relevant negative/abuse cases.
10. Update documentation, roadmap and changelog when behaviour or architecture changes.

Do not rewrite working modules, alter unrelated screens, change approved product decisions, or introduce dependencies without a clear reason and approval where material.

## 7. Architecture and code standards

- Prefer TypeScript and strict type checking.
- Use accessible semantic HTML and keyboard-operable controls.
- Use reusable, composable components and clear feature boundaries.
- Keep data access separate from presentation.
- Validate external/user input with schemas (e.g. Zod if already in stack).
- Use the Express API for privileged operations. Do not call privileged third-party APIs from the browser.
- Use database migrations for schema changes.
- Add indexes for common lookup/filter paths after reviewing query patterns.
- Use explicit enums/status transitions rather than ambiguous free-text values.
- Use UTC timestamps in storage and localize display.
- Store money in integer minor units (paise) plus ISO currency code.
- Store distances in a consistent canonical unit and convert for display.
- Use signed/controlled media URLs and validate MIME type, size and ownership.
- Avoid storing unnecessary personal data.

## 8. Authorization requirements

Supabase is not the backend. Do not reintroduce it.

- Enforce authorization in the Express API. PostgreSQL row-level security is a deferred hardening option and is not enabled in Phase 1. See `/docs/20-ARCHITECTURE-DECISIONS.md`.
- Owners can read and update only their own private account and pet data.
- Public discovery must expose only an explicitly approved public profile projection, not raw private tables.
- Match and chat access must be restricted to match participants.
- Blocked relationships must prevent discovery and messaging in both directions.
- Moderators and admins use server-verified role records. Never trust client-supplied role values.
- Database credentials, session secrets, and vendor keys are server-side only.
- Media access must verify owner, path, and permitted visibility.
- Test authorization with multiple accounts and unauthenticated sessions.

## 9. Design system and UX

Follow `/docs/06-UI-UX-DESIGN-GUIDELINES.md` and `/docs/07-DESIGN-SYSTEM.md`.
- Mobile-first, responsive, warm, inclusive and pet-centred.
- Use consistent tokens, typography, spacing, icons and component states.
- Do not imitate another brand's exact UI or assets.
- Provide alt text and accessible labels.
- Avoid swipe-only interactions: always provide visible Like/Pass controls.
- Respect reduced-motion settings.
- Avoid dark patterns, deceptive ad placements and manipulative subscription prompts.

## 10. Quality gates

A feature is not done until:
- Acceptance criteria are met.
- Relevant user roles and permissions are tested.
- RLS/server authorization is verified where applicable.
- Loading, empty, error and success states work.
- Responsive layouts are checked at common mobile/tablet/desktop widths.
- Accessibility basics are checked.
- No secrets or sensitive data are exposed.
- Analytics events do not contain unnecessary personal data.
- Documentation is updated.

## 11. Documentation source of truth

The `/docs` directory is the product and technical source of truth. If code and docs disagree, do not silently choose: identify the mismatch and ask for a decision or update the docs after approval.

Keep `CHANGELOG.md` current. Update `/docs/18-ROADMAP-AND-BACKLOG.md` as work moves between planned, in progress, blocked and done.

## 12. First task for Lovable

Before coding, inspect the repository and report:
- Existing stack and folder structure
- Existing routes/components
- Existing Supabase/backend configuration
- Existing database schema and RLS status
- Current implementation gaps against the documentation
- Recommended phased implementation plan

Do not generate the whole application in one pass. Start with a foundation and proceed module by module.
