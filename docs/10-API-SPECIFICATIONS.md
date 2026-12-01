# 10 — API Specifications

## 1. API principles

Implement these operations on the Express API. Validate inputs with Zod at trust boundaries. Return consistent error shapes. Never trust client-supplied owner IDs, roles, prices, or payment status. Publish the contract with OpenAPI and Swagger UI.

## 2. Proposed operation groups

### Authentication
Handled through the selected auth provider:
- sign up
- sign in
- sign out
- password recovery
- session refresh

### Owner profile
- `GET /me`
- `PATCH /me`
- `GET /owners/:id/public` (approved public projection only)
- `POST /me/deletion-request` (password required)

Implemented 2026-12-01. `GET /me` and `PATCH /me` return the account, its settings, `visibleToOthers`, and `publicPreview`. `PATCH /me` accepts `displayName`, `bio`, `countryCode`, `region`, `cityOrArea`, `preferredLanguage`, `profileVisible`, `showLocation`, `notifyMatches`, `notifyMessages`, `notifyMeetups`, and `marketingEmails`, and rejects other fields. Access rules are in `/docs/20-ARCHITECTURE-DECISIONS.md`, ADR-009.

Changed 2026-12-01 (ADR-015): `GET /localities` lists places. `PATCH /me` takes `localityId` (or null) and no longer accepts `countryCode`, `region`, or `cityOrArea`; a fourth change in 24 hours returns `429 LOCATION_CHANGE_LIMIT`. `GET /me` returns `localityId` and `location`; a public profile with location display on includes `countryCode`, `region`, `city`, and `locality`. Discovery will return distance bands, never coordinates or exact distances.

### Pets
- `GET /pets`
- `POST /pets`
- `GET /pets/:petId`
- `PATCH /pets/:petId`
- `DELETE /pets/:petId`
- `POST /pets/:petId/media`
- `PUT /pets/:petId/intents/:intent` and `DELETE /pets/:petId/intents/:intent` (`SOCIAL` or `BREEDING`)
- `POST /me/avatar`
- `GET /media/:id` and `DELETE /media/:id`

Implemented 2026-12-01. Uploads send the image bytes as the request body with `Content-Type` `image/jpeg`, `image/png`, or `image/webp`. A social intent takes `{ "discoveryEnabled": boolean }`. A breeding intent takes `{ "acknowledgeNotice": true }`. Rules are in `/docs/20-ARCHITECTURE-DECISIONS.md`, ADR-010.

### Discovery
- `POST /discovery/search`
- `POST /pets/:petId/like`
- `POST /pets/:petId/pass`
- `POST /pets/:petId/save`

Implemented 2026-12-01 (ADR-016): `POST /discovery/search` takes `petId`, optional `radiusKm` (5, 15, or 50), `ageBands`, `sizeClasses`, `activityLevels`, `temperament`, and `cursor`. It returns up to 20 cards with a `distanceBand` and `meta.nextCursor`. `409 PET_NOT_DISCOVERABLE` and `409 LOCATION_REQUIRED` explain what the owner must set first. A social intent that offers a pet now needs `acknowledgeDiscoveryNotice: true`.

Added 2026-12-01 (ADR-017): `POST /pets/:petId/like|pass|save` with `{ "targetPetId" }` returns `{ action, matchId }`; `409 ALREADY_MATCHED` and `429 LIKE_LIMIT` apply. `DELETE /pets/:petId/reactions/:targetPetId` takes a decision back. `GET /pets/:petId/saved`, `GET /matches`, `GET /matches/:matchId`, `GET /notifications`, and `POST /notifications/:id/read`. A notification is `{ id, type, matchId, petName, petPhotoId, readAt, createdAt }`; `matchId`, `petName`, and `petPhotoId` are null for a cancellation whose match is gone (ADR-022). `petPhotoId` is an approved photo or null. A match includes `lastMessage`: `{ body, createdAt, mine }` with the body cut to 140 characters, or null.

Added 2026-12-01 (ADR-018): `POST /matches/:matchId/unmatch`, and `GET` and `POST /matches/:matchId/messages`. A message is `{ id, body, createdAt, mine }`. Sending takes `{ "body" }`; `429 MESSAGE_LIMIT` applies. These replace the proposed `/conversations` routes.

### Matches
- `GET /matches`
- `GET /matches/:matchId`
- `POST /matches/:matchId/unmatch`

### Conversations
- `GET /conversations`
- `GET /conversations/:id/messages`
- `POST /conversations/:id/messages`

### Meetups
- `POST /matches/:matchId/meetups`
- `PATCH /meetups/:id/respond`
- `PATCH /meetups/:id/cancel`

Implemented 2026-12-01 (ADR-020), with `GET /meetups` (optional `matchId`), `PATCH /meetups/:id/reschedule`, and `POST /meetups/:id/feedback`. A proposal takes `startsAt`, `localityId`, `placeType`, and `acknowledgeSafety: true`. Respond takes `version`, `accept`, and the acknowledgement when accepting. `409 MEETUP_EXISTS` and `409 MEETUP_CHANGED` apply. A plan includes `otherOwnerId` even after its match is gone, for reporting.

### Safety
- `POST /owners/:id/block`
- `DELETE /owners/:id/block`
- `POST /reports`
- `GET /me/blocks`

### Staff
- `GET /admin/reports`, `GET /admin/reports/:id`, `POST /admin/reports/:id/status`
- `POST /admin/reports/:id/suspension` (`suspended`, `reason`, optional `evidenceRef`; ADR-021)
- A report's detail includes `snapshot`, the reported text as filed, or null (ADR-011)
- `GET /admin/media`, `GET /admin/media/:id/file`, `POST /admin/media/:id/decision`
- `GET /admin/audit-logs` (administrator only)
- `GET /admin/deletion-requests` (administrator only, audited; ADR-024)

Implemented 2026-12-01. Lists return up to 50 items and `meta.nextCursor`. Access rules are in `/docs/20-ARCHITECTURE-DECISIONS.md`, ADR-011.

### Subscription
- `GET /plans`
- `POST /billing/checkout`
- `POST /billing/webhook` (provider-authenticated server endpoint)
- `GET /billing/subscription`
- `POST /billing/cancel`

These names are the logical HTTP contract for the Express API. Confirm path and payload details in the OpenAPI document when the routes are implemented.

## 3. Request validation

- Validate UUIDs and enums.
- Limit text lengths and payload sizes.
- Validate file MIME types and sizes.
- Normalize search filters.
- Enforce pagination maximums.
- Reject unexpected fields where practical.

## 4. Standard response shape

Success:
```json
{
  "data": {},
  "meta": {}
}
```

Error:
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please review the submitted information."
  }
}
```

Do not expose SQL errors, stack traces, internal identifiers or sensitive details.

## 5. Authorization

- Derive current owner identity from authenticated session.
- Verify ownership on every mutation.
- Verify match participation on match/chat operations.
- Verify block status before discovery and messaging.
- Verify premium entitlements on the server.
- Verify payment webhook signatures.
- Use idempotency keys for payment and high-impact mutation flows where appropriate.

## 6. Pagination and performance

Use cursor pagination for discovery, messages and large admin queues. Apply stable ordering and query limits. Do not return unbounded lists.

## 7. Rate limits

Apply rate limits to login attempts, likes, messages, reports, media uploads, discovery requests and payment initiation. Tune limits based on abuse observations.

## 8. Versioning

Document breaking changes. Keep frontend and backend contracts aligned. Add contract tests for critical operations.
