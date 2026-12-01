# 17 — Deployment and Environments

## 1. Environments

- Local/development
- Staging/QA
- Production

Use separate backend projects and credentials where feasible. Do not use production data in development.

## 2. Deployment workflow

1. Feature branch or isolated change.
2. Review diff and documentation.
3. Run lint/type checks/tests available in repository.
4. Apply database migrations to staging.
5. Verify RLS and critical flows.
6. Product owner approval.
7. Deploy production.
8. Run smoke tests.
9. Monitor errors and rollback if necessary.

## 3. Secrets

- Store secrets in approved environment/hosting secret management.
- Never commit `.env` secrets.
- Never expose service-role keys or payment secrets in frontend bundles.
- Rotate credentials after suspected exposure.

## 4. Database operations

- Version migrations.
- Back up before high-risk changes.
- Test restore procedures.
- Verify indexes and RLS after migrations.
- Plan rollback or forward-fix.

## 5. PWA release

- Version service worker and cached assets.
- Avoid caching private data.
- Test install prompt and update flow.
- Communicate significant updates where appropriate.
- Ensure old cached app versions fail safely when APIs change.

## 6. Domain and release readiness

- Configure HTTPS and DNS.
- Set production redirect URLs and auth callback URLs.
- Configure email sender and required domain records.
- Configure monitoring and support contact.
- Publish Terms, Privacy Policy, Community Guidelines and safety information.
- Complete legal, animal welfare and payment reviews.

## 7. Monitoring

Monitor uptime, client/server errors, auth failures, database performance, payment webhook failures, report queue backlog and unusual abuse patterns.

## 8. Incident and rollback

Define an owner for release decisions, incident communication and rollback. Keep a record of deployment version, migration version and known issues.
