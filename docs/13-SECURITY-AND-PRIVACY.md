# 13 — Security and Privacy

## 1. Privacy by design

Collect only information necessary to provide the service. Make sensitive fields optional where possible, private by default and clearly explained.

## 2. Location

- Store only the precision needed for discovery.
- Publicly show approximate area or distance, not exact coordinates or address.
- Do not reveal home location through map pins, metadata or image EXIF.
- Strip location metadata from uploaded images where feasible.
- Do not enable live location sharing by default.
- Discovery uses the centre of an owner-chosen locality and collects no owner coordinates. Distance bands can still reveal the locality, so tell owners before they join (doc 20, ADR-015).

## 3. Personal and pet data

Treat identity evidence, phone numbers, precise location, private messages and animal-health disclosures as restricted data. Do not use pet-health data for advertising or unrelated profiling.

## 4. Application security

- RLS and server-side authorization.
- Secure secrets management.
- Input validation and output encoding.
- Upload validation and malware scanning where supported.
- Rate limiting and abuse detection.
- Secure headers and HTTPS.
- Dependency updates and vulnerability review.
- Audit privileged actions.
- Backups and recovery testing.

## 5. Messaging safety

- Report/block available in conversation.
- Rate limits and spam controls.
- Moderation access is purpose-limited and audited.
- Define retention and deletion rules.
- Do not use private messages for ad targeting.

## 6. Consent and transparency

Record consent to:
- Terms and Privacy Policy.
- Optional marketing communications.
- Location access where requested.
- Optional public display of selected fields.
- Any sensitive disclosures required for a feature.

Provide privacy controls and a way to withdraw optional consent.

## 7. India-first legal review

Before launch, obtain qualified advice on applicable Indian requirements, which may include data protection and privacy obligations, consumer protection, advertising standards, electronic payments, animal welfare, animal breeding and state/local rules. Applicability and commencement dates must be checked at launch. Do not treat this document as legal advice.

For global expansion, review each target jurisdiction separately.

## 8. Incident response

Document:
- Security contact.
- Severity levels.
- Containment and investigation process.
- User/regulator notification obligations as applicable.
- Credential/key rotation.
- Post-incident review.

## 9. User rights

Provide clear routes for access, correction, export, consent withdrawal and deletion requests, subject to applicable law and legitimate retention obligations.
