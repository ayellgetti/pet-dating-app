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

The owner web app runs at `http://localhost:5173`, the moderator app at `http://localhost:5174`, the marketing site at `http://localhost:5175`, and the API at `http://localhost:4000/api` with its documentation at `http://localhost:4000/api/docs`. `pnpm typecheck`, `pnpm lint`, `pnpm test`, and `pnpm build` check the workspace. Unless an SMTP server is configured (below), email is not delivered: read messages at `GET /api/dev/outbox`, which exists only when `NODE_ENV=development` (set by `pnpm dev`) and `ENABLE_DEV_OUTBOX=true`. Session cookies are `Secure` in every other environment. Uploads are stored in `uploads/`. To give a verified account a staff role (`MODERATOR`, `SUPPORT`, or `ADMIN`):

```bash
pnpm --filter @pet/api role grant someone@example.com MODERATOR
```

To skip email verification while working locally, set `AUTO_VERIFY_EMAIL=true` in `.env` and restart the API: new accounts can log in at once and no verification email is made. It applies to sign-ups from then on. Accounts already waiting can be verified by resetting their password. The API refuses to start with it outside development, because nobody would have proved they own their address.

To send real email, put your provider's SMTP details in `.env` and restart the API:

```bash
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=your-smtp-username
SMTP_PASSWORD='your-smtp-password'
SMTP_FROM="PET Dating App <no-reply@example.com>"
```

Port 465 connects encrypted, and other ports must switch to encryption before anything is sent. Keep the quotes around `SMTP_FROM`. Emailed links start with `WEB_ORIGIN`. The API prints at startup whether it will send. Messages are sent a few seconds after they are saved, retried for about three hours, and capped at five an hour for each address. Their text is erased once sent, so the development outbox shows it empty. Only messages created while SMTP is configured are sent.

Owners choose their location from a list you load. Only rows marked `approve = yes` are imported:

```bash
pnpm --filter @pet/api localities path/to/reviewed-list.csv
```

To try the app locally before a list is approved:

```bash
NODE_ENV=development pnpm --filter @pet/api localities docs/22-launch-localities-draft.csv --include-unapproved
```

To fill the app with 12 demo owners who can find and match each other, run `pnpm --filter @pet/api demo`. Their sign-in details are in `docs/23-demo-accounts.md`.

`pnpm test` uses the separate `pet_test` database and empties its tables; the tests refuse to run unless the database name ends in `_test`.

## Run everything in Docker

An alternative to `pnpm dev` that needs only Docker. Stop `pnpm dev` first, because both use ports 4000 and 5173 to 5175. Copy `.env.example` to `.env` once, then:

```bash
docker compose up --build -d app-web app-crm website api
```

This also starts PostgreSQL, and the API applies database migrations as it starts. The apps are at the addresses above. The three web apps show a saved change at once: their `src` and `public` folders, and those of the shared `ui`, `types`, and `client` packages, are mounted into the containers. Everything else is copied into the image, so run the same command again after any other change, such as to the API (including the shared types it uses), to `package.json` or `index.html`, or to dependencies. `.env` settings such as `AUTO_VERIFY_EMAIL` and `SMTP_*` apply; the database address and upload folder are set by `docker-compose.yml`, and uploads are shared with `uploads/`.

```bash
docker compose logs -f api app-web app-crm website
```

```bash
docker compose stop app-web app-crm website api
```

The role and locality commands run inside the API container, for example `docker compose exec api pnpm --filter @pet/api role grant someone@example.com MODERATOR`. `docker compose up -d pgadmin` starts pgAdmin at `http://localhost:5050`, with its sign-in in `docker-compose.yml`; add a server there with host `postgres`, port `5432`, and the database user from the same file.

## Product safety

This platform is not a veterinary service, breeding certification service, animal marketplace or guarantee of compatibility. Owners are responsible for seeking qualified veterinary guidance and complying with applicable laws.
# pet-dating-app
# pet-dating-app
