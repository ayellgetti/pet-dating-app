# 22 — Location and distance: options for Phase 2

Status: **option B chosen on 2026-12-01** and recorded as ADR-015 in `/docs/20-ARCHITECTURE-DECISIONS.md`. Questions 3 to 6 in section 8 were accepted as proposed the same day. Launch cities are Mumbai, Pune, and Bengaluru, and pets more than 50 km apart are left out of discovery. The data source is still open. Nothing here is implemented.

## 1. Question

How does Phase 2 discovery know which pets are nearby without revealing where an owner lives?

## 2. Fixed requirements

- Show approximate area or distance only. Never exact coordinates or an address (`AGENTS.md` rule 7, docs 02, 13).
- Let owners filter by radius (doc 04) and use approximate distance in ranking (doc 12).
- Visibility of location is controlled by the owner. No live location by default.
- Do not use precise location for advertising or analytics (doc 15).
- Store distances in one canonical unit. Add geospatial database extensions only after review (docs 09, `AGENTS.md`).
- Third-party calls happen on the server, never with a privileged key in the browser.

Today the app stores country, region, and a free-text "city or area". No coordinates exist. Free text cannot be used for distance, and nothing stops an owner typing a street address into it.

## 3. The risk every option must handle

Someone who can see distances can move their own claimed position several times and work out where a target is (trilateration). Published research found this on major dating apps, including ones that hid or rounded the distance:

- A "within range or not" filter is enough on its own to leak position.
- Hiding the distance number does not fix it.
- Rounding the **stored or compared position** before any distance is calculated is what limits the damage. Rounding only the displayed number can be reversed at the rounding thresholds.

## 4. Options

### A. Pick an area from a list, no coordinates

Owners choose country, region, city, and locality from a list. Discovery filters by "same locality" or "same city".

- Good: no coordinates anywhere, nothing to triangulate beyond the chosen area, no vendor.
- Bad: no distance and no radius filter, so docs 02, 04, and 12 would have to change. Neighbours across a boundary never match. The list must be built and maintained.

### B. Pick a locality; the server knows each locality's centre (recommended)

As A, but every locality in a server-held table has one centre point. Distance is calculated **between locality centres** and shown as a band.

- Good: meets the radius and distance requirements. No owner coordinates are ever collected. The most anyone can learn is the locality the owner chose. No vendor and no calls at run time.
- Bad: distances are coarse, and large or oddly shaped localities make them wrong at the edges. Needs a licensed dataset and a quality check for the launch cities.

### C. Device location, rounded on the server

The browser asks for location permission. The server snaps the position to a grid square, stores only the square, and compares squares.

- Good: accurate "near me", no list to maintain.
- Bad: precise position travels to the server even if it is not stored, so logs and errors must never contain it. Needs a permission prompt, consent record, a fallback for people who refuse, and protection against faked positions. The grid size decides the privacy: finer is more useful and easier to attack. Reflects where the phone is, which may not be where the pet lives.

### D. Maps or geocoding vendor

A vendor supplies address or place search and coordinates.

- Good: best search experience and global coverage.
- Bad: owner searches go to a third party, there is a running cost, and terms restrict storage. Google's general Maps terms, for example, limit caching of latitude and longitude to 30 days for several services. Terms vary by service and must be read for the one chosen. Privacy still depends on rounding, as in C.

## 5. Comparison

| | A: area list | B: locality centres | C: device, rounded | D: vendor |
|---|---|---|---|---|
| Radius and distance | No | Yes, coarse | Yes | Yes |
| Owner coordinates collected | No | No | Yes, then discarded | Depends on design |
| Finest thing that can leak | Chosen area | Chosen locality | Grid square | Depends on rounding |
| Third party at run time | No | No | No | Yes |
| Ongoing work | List upkeep | List and data quality | Permissions, abuse | Cost, terms |
| Outside India | New lists | New lists | Works | Works |

## 6. Recommendation: B

It is the only option that gives distance without ever holding an owner's position, and it needs no vendor before the product has users. C can be added later as a way to **suggest** a locality, discarding the coordinates, without changing the data model.

### Proposed design

- New table `localities`: id, country, region, city, name, latitude, longitude, source, source date.
- `owner_profiles.locality_id` replaces the free-text city or area. Region and country follow from it.
- Distance in metres between centres. A simple bounding-box query plus the great-circle formula, with no database extension until query measurements call for one.
- Bands: same locality, within 5 km, 5 to 15 km, 15 to 50 km. Radius filter: 5, 15, or 50 km. Pets further than 50 km apart are not shown. The API returns the band, never a number or coordinates.
- Limit how often an owner can change locality (proposed: 3 times in 24 hours) and rate-limit discovery.
- Audit nothing about location beyond the change itself, and keep locality out of analytics and ad data.
- Pets use their owner's locality.

### What B does not protect

If discovery shows distance bands or filters by radius, a determined person can infer a target's **locality** even when the locality name is hidden. The change limit slows this and does not prevent it. In a thinly populated locality, the locality alone may identify someone. Owners should be told this before they join discovery, and should be able to choose a whole city instead of a locality.

## 7. Data source to settle before building B

| Source | What was found | To confirm |
|---|---|---|
| [GeoNames postal codes](https://download.geonames.org/export/zip/readme.txt) | Readme read 2026-12-01: Creative Commons Attribution 4.0, credit to GeoNames (a website link is accepted). Coordinates are described as estimated. Where no matching place exists, they are averaged from neighbouring postal codes. Each row has an accuracy value | Checked below: not usable for these cities. An earlier search result reported an India-specific accuracy warning; the readme read here has none |
| [OpenStreetMap](https://osmfoundation.org/wiki/Licence) | Licence page read 2026-12-01: Open Database License 1.0 | Attribution and share-alike duties, which that page links to and were not read. Share-alike may affect a locality table built from it |
| All India Pincode Directory (data.gov.in) | The government site refused the request (HTTP 403), so its licence and fields are unconfirmed. Search results report the Government Open Data License - India, with latitude and longitude in one version | Everything, by opening it in a browser |

### GeoNames postal file checked: not usable

`IN.zip` from the postal code export, downloaded 2026-12-01 (1,742,701 bytes, SHA-256 `8c3f4275b98b9d55301f67c17c57d07f0bc012aa121c7f1152406e15392045d9`). It was not added to the project. Rows were selected by district: Mumbai, Pune, and Bengaluru.

| District | Rows | Postal codes | Distinct coordinates | Most rows on one coordinate |
|---|---|---|---|---|
| Mumbai | 238 | 89 | 24 | 121 |
| Pune | 791 | 143 | 116 | 382 |
| Bengaluru | 266 | 114 | 14 | 237 |

Many different neighbourhoods carry the same point, so distance bands would be meaningless. Compared with approximate reference points (from general knowledge, not a survey): in Bengaluru, Indiranagar, Koramangala, Whitefield, HSR Layout, and Marathahalli all sit on one point, about 25 to 40 km from where they are. In Mumbai, Andheri, Powai, and Borivali sit about 15 to 28 km away. In Pune, Kothrud is placed more than 100 km away. Koregaon Park and Hinjewadi were not found by name.

District boundaries also do not match the cities: the Pune district extends far beyond the city, and Thane is a separate district.

**Result:** do not use this file for coordinates.

### GeoNames gazetteer checked: usable as a starting point

`IN.zip` from the gazetteer export (`/export/dump/`), downloaded 2026-12-01 (15,755,325 bytes, SHA-256 `8e127f4b73a977c64d0ccdb7bed97a66b1300cf927c4ffe27935fd09970b41a5`), Creative Commons Attribution 4.0 according to its readme. It was not added to the project. Entries within 30 km of an approximate city centre:

| City | Populated places | Of which neighbourhood sections (`PPLX`) | Distinct coordinates |
|---|---|---|---|
| Mumbai | 135 | 32 | 130 |
| Pune | 61 | 4 | 61 |
| Bengaluru | 1,203 | 40 | 1,203 |

Sample of 21 well-known localities, compared with approximate reference points from general knowledge: 19 have an entry within about 1.5 km. Kothrud and Aundh (Pune) have no place entry.

Work the list still needs:

- Names need cleaning and aliases: for example "Borivli", "Hinjawadi", and HSR Layout appearing as "H .S .R Layout B .D .A Complex". Dadar is listed as an area, not a populated place.
- Bengaluru has far too many fine-grained entries to offer in a menu, and Pune has gaps. Both need a person to choose and fill.
- Anything added by hand needs a recorded source with a licence that allows it. Do not copy coordinates from a map service whose terms forbid it.
- A 30 km circle is not the metro boundary. Which towns belong to each city is still undecided.

**Suggestion:** build a curated list for the three cities from this gazetteer, show GeoNames attribution, and record the source of every hand-added entry.

### Draft locality list for review

[`22-launch-localities-draft.csv`](22-launch-localities-draft.csv), drafted 2026-12-01. **Not approved and not used by the app.** Contains data from [GeoNames](https://www.geonames.org), licensed under [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/), selected and renamed for this project.

The names to look for were chosen by hand from general knowledge. Every coordinate comes from the gazetteer file; none was typed in.

| City | Localities proposed | Look clean | Need checking | Not in the source |
|---|---|---|---|---|
| Mumbai | 51 | 33 | 8 | 10 |
| Pune | 36 | 15 | 2 | 19 |
| Bengaluru | 42 | 28 | 7 | 7 |

Each city also has one whole-city row. "Look clean" means no automatic warning, not that the position is verified. Positions more than 2 km from a rough check (general knowledge) are marked `CHECK POSITION`; Kalyan Nagar is about 15 km out. Matunga, Mahim, and Sion share one point, as do Dadar and Wadala, so at least some of those are wrong or too coarse.

Mumbai includes outer towns marked `outer`. Colaba and Kalyan are just over 50 km apart, so those two would not see each other.

To review: set `approve` to yes or no on each row, correct names, and give a licensed source for any coordinate added or changed.

### OpenStreetMap for the missing points: possible, with conditions

Licence pages read 2026-12-01. This is a reading of the terms, not legal advice, and the OpenStreetMap Foundation's community guidelines do not carry formal legal weight.

- The [Substantial guideline](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Substantial_-_Guideline) treats fewer than 100 features as not substantial, provided the extraction is one-off and not repeated for the same or a similar project. Repeated small extractions are counted together. If the part taken is not substantial, share-alike should not apply.
- Filling the 36 gaps and correcting the 17 doubtful rows would be 53 features, counted once. Later additions or refreshes from OpenStreetMap add to that total.
- Risk: the [Geocoding guideline](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Geocoding_-_Guideline) excludes systematic attempts to collect all features of a type across a city or larger area. A table meant to cover the neighbourhoods of three cities could be read that way.
- If the part taken is substantial, mixing OpenStreetMap and GeoNames points of the same kind would likely not count as a mere collection under the [Collective Database guideline](https://osmfoundation.org/wiki/Licence/Community_Guidelines/Collective_Database_Guideline_Guideline). The table would then likely fall under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/) if used publicly or published, including the duty to offer it. Whether showing only distance bands counts as public use of the database is not settled by the pages read.
- Publishing the table, including committing it to a public repository, makes the data available to others and raises these duties if the part is substantial.
- Credit "OpenStreetMap" with a link to its [copyright page](https://www.openstreetmap.org/copyright) in the app's credits.
- The rules for any automated lookup service were not read. Look points up by hand.

**Conditions if used:** one pass, under 100 points in total, `source` recorded on each row, credit shown, no commit of OpenStreetMap-derived points without accepting that the GitHub repository is public (checked 2026-12-01), and a lawyer's confirmation before launch.

## 8. Decisions needed

| # | Question | Proposed answer |
|---|---|---|
| 1 | Which option? | **Decided: B** |
| 2 | Which cities at launch? | **Decided:** Mumbai, Pune, and Bengaluru |
| 3 | Can an owner whose location name is hidden appear in discovery with a distance band? | **Decided:** Yes, after a clear notice about locality inference. |
| 4 | May an owner choose only a city? | **Decided:** Yes |
| 5 | Locality change limit | **Decided:** 3 per 24 hours |
| 6 | Bands and radius choices | **Decided:** As in section 6 |

Also needed before launch: legal review of location data under Indian law, and wording for the discovery notice and consent.

## 9. Next steps

1. Done 2026-12-01: record ADR-015 and update docs 04, 09, 10, and 13.
2. Choose and check the data source for the launch cities.
3. Done 2026-12-01: the `localities` table, the import, and the profile change, with tests that responses contain no coordinates.
4. Build discovery on top of it.

## Sources

The GeoNames readme and the OpenStreetMap licence page were read on 2026-12-01. The others were seen only as search results. Confirm licences and terms before use.

- [GeoNames postal code readme](https://download.geonames.org/export/zip/readme.txt)
- [OpenStreetMap licence](https://osmfoundation.org/wiki/Licence)
- [All India Pincode Directory](https://data.gov.in/resource/all-india-pincode-directory-till-last-month)
- [Notes on Indian postal code licensing (DataHub)](https://datahub.io/logistics/postal-codes-in/.licensing-notes)
- [Google Maps Platform service terms](https://cloud.google.com/maps-platform/terms/maps-service-terms)
- [Check Point: geolocation risks in dating apps](https://research.checkpoint.com/2024/the-illusion-of-privacy-geolocation-risks-in-modern-dating-apps/)
- [TechCrunch on KU Leuven's dating app location research](https://techcrunch.com/2024/07/31/bumble-and-hinge-allowed-stalkers-to-pinpoint-users-locations-down-to-2-meters-researchers-say)
- [Research paper: location privacy in dating apps (arXiv 1604.07850)](https://arxiv.org/pdf/1604.07850)
