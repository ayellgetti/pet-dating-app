# 16 — Testing Strategy

## 1. Quality objective

Verify functionality, privacy, security, animal-welfare guardrails, accessibility and responsive behaviour.

## 2. Test levels

- Unit tests: utilities, validation, eligibility rules, entitlement logic.
- Component tests: forms, cards, navigation and state handling.
- Integration tests: auth, database, storage, realtime and payment workflows.
- End-to-end tests: complete owner journeys.
- Security tests: RLS, authorization, upload validation and rate limits.
- Accessibility tests: keyboard, screen reader basics, contrast and focus.
- Performance tests: discovery pagination, image loading and chat.
- PWA tests: manifest, installability, offline shell and update behaviour.

## 3. Critical scenarios

### Accounts
- Adult user registers and verifies.
- Underage declaration is blocked.
- Password recovery works.
- Suspended user is restricted.

### Pets
- Owner creates multiple pets.
- Owner cannot edit another owner's pet.
- Invalid media upload is rejected.
- Private fields are not returned publicly.

### Intent and discovery
- Social profiles do not appear in breeding results by default.
- Breeding profile without required review is excluded.
- Blocked owners do not see or contact each other.
- Own pet is excluded.
- Paused/deleted profiles are excluded.

### Matching and messaging
- Mutual like creates one match.
- Duplicate likes do not create duplicate matches.
- Non-match cannot read/write conversation.
- Unmatch/block restricts access.
- Rate limits prevent spam.

### Meetups
- Both owners consent before confirmation.
- Cancellation and rescheduling work.
- Exact home address is not exposed.

### Payments and ads
- Client cannot grant itself premium.
- Invalid webhook signature is rejected.
- Failed payment does not grant entitlement.
- Ads are labelled and absent from safety-critical screens.

### Moderation
- Report creates a case.
- Moderator permissions are scoped.
- Actions are audited.
- Appeal route works if implemented.

## 4. Test data

Use synthetic accounts and pet profiles. Never use real identity, health or private-message data in test environments.

## 5. Release gate

Do not release if any P0 security, privacy, adult-user, animal-safety or payment-verification defect remains open.

## 6. Regression

Run tests for affected modules and critical end-to-end journeys after every material change. Record known limitations before release.
