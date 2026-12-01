# 12 — Matching Algorithm

## 1. Core rule

Matching is intent-specific. `SOCIAL` and `BREEDING` must use separate eligibility, discovery, ranking and messaging contexts.

A platform match is a discovery connection, not proof of behavioural, medical, genetic or breeding compatibility.

## 2. Eligibility before ranking

Exclude:
- Own pet.
- Hidden or paused pet.
- Suspended/restricted owner.
- Blocked owner in either direction.
- Deleted or moderated profile.
- Wrong intent.
- Species mismatch where the owner has not allowed it.
- Incomplete required profile.
- Breeding profile without required declarations/review.
- Any pet marked unavailable or unsuitable by its owner.

## 3. Social discovery

Potential ranking signals:
- Species compatibility/preferences.
- Approximate distance.
- Age band where relevant.
- Size/energy/activity preferences where meaningful.
- Temperament tags.
- Owner-selected preferences.
- Profile completeness.

Do not claim scientific compatibility. Explain that suggestions are preference-based.

## 4. Breeding discovery

Breeding mode requires stricter gates:
- Owner explicitly selects breeding intent.
- Required ownership and identity verification completed.
- Species-specific declarations completed.
- Eligibility/review rules approved by qualified veterinary and legal advisors.
- Relevant health disclosures are voluntary, protected and handled carefully.
- Any flagged condition or unresolved concern blocks breeding-intent visibility pending review.

Do not invent universal breeding age, health or genetic thresholds. Use species/breed-specific, professionally reviewed configuration. The app must not diagnose or recommend mating.

## 5. Ranking approach

Start with transparent rules-based ranking. Avoid opaque AI ranking in MVP.

Possible score:
`score = preference_fit + distance_fit + profile_quality + activity_fit`

Weights must be configurable and documented. Hard eligibility checks always run before scoring. Do not use protected or sensitive traits for ranking.

## 6. Likes and mutual match

- A like is tied to actor pet, target pet and intent.
- Mutual likes create one match for the same pet pair and intent.
- Use a transaction or atomic server-side operation.
- Prevent duplicate match creation.
- Notify both owners only after successful commit.
- A block overrides an existing match and disables access according to policy.

## 7. Fairness and abuse controls

- Prevent automated mass liking.
- Rate-limit actions.
- Detect spam patterns.
- Avoid ranking users solely by popularity.
- Offer clear filters and user control.
- Monitor outcomes for unfair exclusion and unintended species bias.

## 8. Explainability

Show concise reasons such as “matches your selected species and distance preferences.” Never say “genetically compatible,” “medically safe” or “guaranteed match.”

## 9. Future AI

Any AI recommendation must be optional, explainable, evaluated for bias and safety, and must not provide medical/breeding clearance. Human/professional review remains necessary for high-risk decisions.
