# 08 — Technical Architecture

## 1. Architecture objective

Build a maintainable, secure web application and PWA that can support India-first growth and future international expansion.

## 2. Approved stack

| Layer | Technology |
|---|---|
| Runtime | Node.js `>=20` |
| Package manager | pnpm 11 workspaces |
| Monorepo | pnpm Workspaces + Turborepo |
| Frontend | React 18 + Vite + TypeScript + Tailwind + shadcn/Radix. Installable PWAs (`vite-plugin-pwa`): shell cache only |
| Backend | Express + TypeScript + ESM (source imports omit `.js`; build rewrites `dist`) |
| ORM | Prisma |
| Database | PostgreSQL |
| Cache | Redis (advisor report cache) |
| AI | OpenAI (advisor; optional locally) |
| Validation | Zod |
| Web tests | Vitest + Testing Library |
| API tests | `tsx --test src/tests` |
| API docs | OpenAPI + Swagger UI |
| Lint | ESLint (web), `tsc` (api) |
| Containers | Docker Compose |

This stack replaces the earlier Supabase/Lovable proposal. Do not reintroduce that proposal as the backend.

Auth provider, file storage, realtime transport, payments, and hosting are not decided in this table. Record those choices here before implementing them. Do not call privileged third-party APIs from the browser.

## 3. Logical architecture

```
apps/web · apps/crm · apps/website
(installable PWAs, `vite-plugin-pwa`, shell cache only)
→ React feature modules
→ typed API client
→ Express API (OpenAPI, Zod)
→ Prisma
→ PostgreSQL
→ Redis for advisor report cache
→ OpenAI for the advisor (optional in local development)
```

Privileged workflows, secrets, and the OpenAI client stay in the API process. Browser apps send only the calls the API exposes.

Express source is ESM and imports omit the `.js` extension. The build rewrites those imports for `dist`.

## 4. Workspace layout

- `apps/web` — owner-facing app. Installable PWA. Shell cache only.
- `apps/crm` — internal CRM. Installable PWA. Shell cache only.
- `apps/website` — marketing site. Installable PWA. Shell cache only.
- API workspace — Express service, Prisma, OpenAPI, and API tests.

pnpm workspaces and Turborepo own install, task graph, and package boundaries. Share types and UI only through explicit workspace packages.

## 5. Suggested feature boundaries

- auth
- owner-profile
- pets
- discovery
- likes
- matches
- messaging
- meetups
- breeding-review
- advisor
- notifications
- subscriptions
- advertising
- moderation
- admin / CRM
- settings
- shared UI and utilities

Organize by feature rather than creating a large unstructured component directory. Keep `BREEDING` and `SOCIAL` intents separate in discovery, matching, filters, chat context, and analytics.

## 6. Environment separation

Maintain separate development, staging, and production environments. Each environment has its own PostgreSQL database and Redis instance. Do not use production user data in development.

OpenAI is optional locally. Advisor behaviour that depends on the model must degrade or be skipped when no key is configured, and must not be presented as a successful report.

Run the stack locally with Docker Compose where the compose file defines the services.

## 7. Integration boundaries

External services may include:

- OpenAI for the advisor. Server-side only. Cache advisor reports in Redis.
- Payment provider suitable for India, subject to commercial/legal review.
- Maps/geocoding provider with privacy controls.
- Email/SMS/push provider.
- Ad provider.
- Analytics and error monitoring.

Wrap integrations behind service modules so vendors can be replaced. The advisor must not provide veterinary diagnoses, fertility guarantees, genetic compatibility guarantees, or medical advice.

## 8. PWA requirements

- `apps/web`, `apps/crm`, and `apps/website` use `vite-plugin-pwa` and are installable.
- Service worker caches the app shell only. Do not cache `/api`, private chat, sensitive profile data, advisor reports, or payment data.
- Web app manifest with approved name, icons, theme, and display mode on each app.
- Offline app shell and helpful offline messaging.
- Update notification/version strategy.
- Installability and cross-browser testing for `apps/web`, `apps/crm`, and `apps/website`.

## 9. API, validation, and tests

- Validate external and user input with Zod on the API. Mirror important constraints in the client.
- Publish the HTTP contract with OpenAPI and serve it through Swagger UI.
- Web tests: Vitest and Testing Library.
- API tests: `tsx --test src/tests`.
- Lint: ESLint for web apps. Typecheck the API with `tsc`.

Authorization is enforced in the API and in database access, not only in the UI. Owners can read and update only their own private account and pet data. Public discovery exposes an approved public projection. Match and chat access is limited to match participants. Blocked relationships prevent discovery and messaging in both directions. Moderator and admin roles come from server-verified records.

## 10. Performance

- Lazy-load non-critical routes and media.
- Resize/compress images and use responsive formats.
- Paginate discovery, messages, and admin tables.
- Avoid unbounded database queries.
- Add indexes based on query plans.
- Track Core Web Vitals.
- Use Redis for advisor report cache. Do not cache authenticated API responses in the service worker.

## 11. Observability

Capture application errors, failed background jobs, payment verification failures, advisor failures, and moderation workflow failures. Avoid logging passwords, tokens, private messages, or unnecessary personal data.

## 12. Architecture decisions

Record significant choices, alternatives, risks, and dates in this document or a future ADR directory. Do not silently change database, auth, or hosting architecture.

| Date | Decision |
|---|---|
| 2026-11-30 | Approved runtime, monorepo, frontend, Express/Prisma/PostgreSQL API, Redis advisor cache, optional OpenAI advisor, validation, tests, OpenAPI, lint, and Docker Compose as listed in section 2. Supabase is not the backend. Auth, file storage, realtime, payments, and hosting remain open. |
| 2026-11-30 | Frontend apps are installable PWAs (`vite-plugin-pwa`) with shell cache only. `apps/website` follows the same rule as `apps/web` and `apps/crm`. |
| 2026-11-30 | Phase 1 decisions: pnpm 11.29.0, apps under `/api`, email/password sessions, local media storage, no Supabase, no row-level security yet, breeding discovery forced off. See `/docs/20-ARCHITECTURE-DECISIONS.md`. |
