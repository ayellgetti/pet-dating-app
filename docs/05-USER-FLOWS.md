# 05 — User Flows

## 1. Registration

Landing page → Sign up → Adult confirmation → Verify email/phone as configured → Accept Terms/Privacy → Owner basics → Add first pet → Select intent → Discovery introduction → Discovery.

Provide a clear route to pause onboarding and resume later, while restricting features that require incomplete verification.

## 2. Add another pet

Owner dashboard → My Pets → Add Pet → Select species → Species-aware form → Upload photos → Review visibility → Save → Choose whether this pet is active in discovery.

## 3. Social discovery

Select pet → Choose Social intent → Discovery filters → View pet card/profile → Like or Pass → Mutual match → Chat → Propose public meetup → Other owner accepts → Safety checklist → Meetup → Optional feedback/report.

## 4. Breeding discovery

Select pet → Choose Breeding intent → Read responsible breeding notice → Complete declarations → Complete required verification/review → Browse eligible profiles → Review profile and disclosures → Send enquiry → Match/consent as designed → Owner conversation → Seek veterinary assessment and comply with local rules.

Do not allow a user to skip mandatory eligibility/review gates. A match is not a clearance to breed.

## 5. Block and report

Profile/chat → More actions → Block or Report → Select reason → Add optional details/evidence → Submit → Confirmation → Remove discovery/chat access as policy specifies → Moderator case created.

## 6. Meetup lifecycle

Draft → Sent → Accepted / Declined → Reschedule requested (optional) → Confirmed → Completed / Cancelled / No-show.

All transitions must be authorized and timestamped.

## 7. Premium purchase

Plan comparison → Entitlement details → Price and renewal disclosure → Payment provider checkout → Server-side payment verification → Active / Pending / Failed → Receipt and manage/cancel route.

Never grant premium based only on a client redirect or success query parameter.

## 8. Account deletion

Settings → Delete account → Explain consequences and retention exceptions → Re-authenticate → Confirm → Deletion request status → Delete/anonymize according to policy → Confirmation.

## 9. Navigation model

Primary mobile navigation proposal:
- Discover
- Matches
- Messages
- My Pets
- Profile

Secondary routes:
- Notifications
- Meetups
- Premium
- Settings
- Safety Centre

Admin routes must be isolated from owner navigation and role-protected.

## 10. Flow design rules

- Keep breeding and social journeys visually and semantically distinct.
- Confirm irreversible actions.
- Do not hide report/block controls.
- Preserve user input after recoverable errors.
- Make every flow keyboard and screen-reader accessible.
