# 11 — Authentication and Authorization

## 1. Authentication

Phase 1 uses email and password with an httpOnly session cookie on the Express API. The mechanism, age check, and outbox are specified in `/docs/20-ARCHITECTURE-DECISIONS.md`. OAuth, phone verification, and a production email provider are still open.

## 2. Adult-only accounts

- The platform is for adult owners.
- Require an age declaration and implement proportionate age assurance based on risk and applicable law.
- Do not collect identity documents unless necessary and legally reviewed.
- Do not allow minors to use owner messaging or breeding features.
- Define a process for suspected underage accounts.

## 3. Verification levels

Possible states:
- `UNVERIFIED`
- `EMAIL_VERIFIED`
- `PHONE_VERIFIED`
- `OWNER_IDENTITY_REVIEWED`
- `PET_OWNERSHIP_REVIEWED`
- `BREEDING_REVIEW_REQUIRED`
- `BREEDING_REVIEW_APPROVED`
- `REJECTED` / `EXPIRED`

Only show badges that accurately describe the verification completed.

## 4. Authorization model

Use role-based access control with least privilege:
- owner
- moderator
- support
- admin

Premium is an entitlement, not an administrative role.

## 5. Access rules

- Owners may modify only their own profile and pets.
- Public users see only approved public fields.
- Only match participants access match details and conversations.
- Blocked users cannot discover or contact each other.
- Moderators see only assigned cases where possible.
- Support agents cannot browse private conversations by default.
- Admin actions require strong authentication and audit logs.

## 6. Session and account security

- Secure session handling.
- Re-authenticate for sensitive account changes.
- Provide session/device management where supported.
- Protect password reset and verification flows from account enumeration.
- Rate-limit authentication endpoints.
- Never log credentials, tokens or OTPs.

## 7. Authorization testing

Test at least:
- unauthenticated user
- owner A accessing owner B's pet
- non-match accessing conversation
- blocked owner attempting contact
- suspended owner
- moderator accessing unassigned case
- premium entitlement expired
- admin role spoofed from client

## 8. Recovery and deletion

Provide account recovery, account deletion request and a documented process for lawful retention exceptions.
