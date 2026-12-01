# 19 — Implementation assessment

Assessment date: 2026-11-30. This file records the repository inspection before application code existed. Decisions taken from it are in `/docs/20-ARCHITECTURE-DECISIONS.md`. The execution sequence is `/docs/21-PHASE-EXECUTION.md`.

## Repository at assessment time

The repository contained only `AGENTS.md`, `README.md`, `CHANGELOG.md`, and `docs/01` through `docs/18`. There was no workspace, application code, Prisma schema, route, component, environment file, or git history.

## 1. Existing project structure

Documentation-only baseline. Approved product rules already lived in `AGENTS.md` and `/docs`. No routes, components, Supabase project, database, or row-level security existed to preserve.

Roadmap item PDA-001 remained "Planned" after the stack had already been approved. That status was stale.

## 2. Recommended frontend architecture

Approved stack:

- Node.js `>= 20`, pnpm 11 workspaces, Turborepo
- React 18, Vite, TypeScript, Tailwind, shadcn/Radix patterns
- Installable PWAs with `vite-plugin-pwa` and shell cache only
- Vitest and Testing Library for web tests

Approved applications:

| App | Purpose |
|---|---|
| `apps/web` | Owner product |
| `apps/crm` | Moderation, verification, and admin |
| `apps/website` | Marketing and legal pages |

Feature folders, separate `BREEDING` and `SOCIAL` journeys, visible Like/Pass controls, and the screen states in `docs/06` stay mandatory. Workspace package names, the router, and the icon set were not in the stack table. Those choices are recorded in doc 20.

## 3. Backend and database architecture

```
apps/web · apps/crm · apps/website
→ typed API client
→ Express API (Zod, OpenAPI)
→ Prisma
→ PostgreSQL
→ Redis for a future advisor cache only
→ OpenAI advisor deferred
```

Express is ESM. Source imports omit `.js`. The API build rewrites `dist` imports. Privileged calls stay on the server. Logical HTTP operations are in `docs/10-API-SPECIFICATIONS.md`. Phase 1 mounts them under `/api`.

## 4. Database tables and relationships

`docs/09-DATABASE-SCHEMA.md` was a proposal, not a migration. Phase 1 implements the account, pet, intent, media, consent, session, block, report, and audit subset. Discovery, matches, messages, meetups, subscriptions, ads, and the advisor are not created yet.

Relationships already fixed by the product docs:

- Owner 1:N pets
- Pet 1:N media and intents
- A future match joins two pets and two owners for one intent
- Blocks are owner-to-owner and apply in both directions

## 5. Authentication and authorization

The provider was undecided at assessment time. Required behaviour was already fixed: 18+, consent version and timestamp, recovery without account enumeration, server-derived identity, and role records that the client cannot spoof. Premium is an entitlement, not a role. The Phase 1 mechanism is in doc 20.

## 6. UI/UX design system

Warm, mobile-first, and pet-centred. The palette in `docs/07-DESIGN-SYSTEM.md` is provisional. Final brand, logo, and domain remain open. Phase 1 uses central CSS tokens and shared components, with draft legal pages labelled as drafts.

## 7. Feature implementation phases

Ship in the order in `docs/18-ROADMAP-AND-BACKLOG.md` and `docs/21-PHASE-EXECUTION.md`. Breeding discovery stays off until veterinary and legal approval. The OpenAI advisor is in the architecture table and is not a product feature until a separate spec exists.

## 8. Security and authorization

Supabase is not the backend. Phase 1 enforces authorization in Express and tests it. PostgreSQL row-level security is not enabled. Database credentials and session secrets stay on the server. Public responses use an explicit projection. Uploads are re-encoded so image location metadata is removed.

## 9. Third-party integrations

| Integration | Phase 1 choice |
|---|---|
| Email | SMTP when configured (ADR-023), otherwise a local outbox. No provider is chosen |
| Media | Local disk behind a storage module |
| Payments, ads, maps, push, analytics, OpenAI, production hosting | Not integrated |

## 10. Risks that remain

- India privacy, consumer, advertising, and animal-welfare review is still required before launch.
- Approximate distance still needs a location-precision design before discovery.
- In-memory rate limits protect a single API process only.
- Draft terms are not a launch privacy policy.
- Breeding age and health rules must come from qualified advisors. The app does not invent them.
- Redis and the advisor are provisioned in the architecture and unused.

## Contradictions resolved by doc 20

- Supabase row-level security text versus the approved Express and Prisma backend.
- PDA-001 marked planned after the stack was approved.
- Breeding "maybe in MVP" versus Phase 4 blocked on expert review. Phase 4 remains the rule.
- One verification ladder versus independent email, phone, identity, and per-pet breeding review.
- A pet in one intent versus both intents. Both records are allowed. Breeding cannot enter discovery in this phase.
- Match-to-conversation cardinality. The future rule is one conversation per match.
- The advisor versus the ban on AI medical or genetic advice. The advisor is not built.
