# 14 — Admin and Moderation

## 1. Objectives

Protect pets and owners, maintain platform integrity and provide accountable review of reports and high-risk activity.

## 2. Admin modules

- Overview dashboard.
- Owner search and account status.
- Pet profile review.
- Verification queue.
- Breeding-intent review queue.
- Reports and case management.
- Content moderation.
- Subscription and ad configuration.
- Audit log.
- Data rights/deletion requests. Built: a read-only list of waiting requests (doc 20, ADR-024). Deleting data is not built.

## 3. Report categories

- Harassment or abusive behaviour.
- Suspected scam or impersonation.
- Inappropriate or illegal content.
- Animal abuse or neglect.
- Suspected unlawful breeding or trafficking.
- Unsafe meetup behaviour.
- Underage account concern.
- Spam or commercial solicitation.
- Privacy violation.
- Other.

## 4. Case lifecycle

New → Triaged → Under review → Actioned / No violation / Escalated → Closed.

Every status change should record actor, timestamp, reason and evidence reference.

## 5. Moderation actions

- Remove or hide content.
- Issue warning.
- Restrict discovery or messaging.
- Pause breeding intent.
- Temporarily suspend account.
- Permanently suspend account.
- Escalate to specialist/legal authority where required.

Use proportionate actions and an appeal route where appropriate.

Built so far: photo rejection, and suspending and restoring an account from a case (doc 20, ADR-021). A suspension has no end date. The other actions and the appeal route are not built.

## 6. Breeding review

Review is not a veterinary certification. Staff should verify only the defined evidence and declarations. Complex health, genetic or species-specific questions must be referred to qualified professionals. Keep evidence access restricted and define deletion timelines.

## 7. Admin security

- MFA for privileged roles where supported.
- Least privilege.
- Separate moderator and administrator permissions.
- Audit all sensitive access and changes.
- No shared admin accounts.
- Avoid unrestricted access to private messages.
- Periodically review staff permissions.

## 8. Moderation service levels

Set operational targets before launch. Prioritize credible animal harm, threats, underage concerns and imminent safety risks. Do not publish service-level promises until staffing can meet them.

## 9. Metrics

Track report volume, reason, time to first review, time to resolution, repeat violations, appeal outcomes and false-positive trends. Use aggregated reporting where possible.
