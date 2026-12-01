# PET Dating App

A mobile-first web and PWA platform for adult pet owners in India initially, with a path to global expansion. The product supports two separate use cases: responsible breeding discovery and non-breeding social connections/playdates for domestic pets.

## Product decisions

- **Animals:** Domestic pets only; no wildlife or unlawful exotic-animal activity.
- **Intents:** Breeding and social/playdate, kept distinct throughout the product.
- **Market:** India first; global expansion later.
- **Platform:** Responsive web app + PWA.
- **Revenue:** Free tier with clearly labelled ads + optional premium subscription.
- **Stack:** Node.js, pnpm workspaces, Turborepo, React, Express, Prisma, and PostgreSQL. See `docs/08-TECHNICAL-ARCHITECTURE.md`.

## Documentation

Read `AGENTS.md` first. Then review the 18 files in `/docs` relevant to the task.

## Suggested first release

1. Authentication and adult-user onboarding
2. Owner profile
3. Pet profile creation and media
4. Intent selection
5. Discovery and filters
6. Like/pass and mutual matches
7. Basic match-based messaging
8. Block/report and moderation basics
9. PWA baseline

Breeding-intent capabilities should not launch until eligibility, verification, welfare, legal and moderation requirements have been reviewed.

## Local setup

Needs Node.js `>=20`, pnpm 11, and Docker. Keep secrets in the deployment environment, never in committed files.

```bash
cp .env.example .env
pnpm install
pnpm db:up
pnpm db:migrate
pnpm dev
```

The API runs at `http://localhost:4000/api`. Email is not delivered: read messages at `GET /api/dev/outbox` while `ENABLE_DEV_OUTBOX=true`. `pnpm test` uses the separate `pet_test` database and empties its tables.

## Product safety

This platform is not a veterinary service, breeding certification service, animal marketplace or guarantee of compatibility. Owners are responsible for seeking qualified veterinary guidance and complying with applicable laws.
# pet-dating-app
# pet-dating-app
