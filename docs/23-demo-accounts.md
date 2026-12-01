# 23 — Demo accounts

For trying the app on your own machine. These accounts and this password are public, so they must never exist on a live server: the loader runs only with `NODE_ENV=development` and a database on this machine.

## Load them

With the database running (`docker compose up -d postgres`) and migrations applied:

```bash
pnpm --filter @pet/api demo
```

Or, if you use only Docker, after rebuilding the API image:

```bash
docker compose run --rm --build api pnpm --filter @pet/api demo
```

It adds 12 owners in Mumbai, each with one dog offered for social discovery, plus one staff account. If no areas are loaded, it loads the unapproved draft list. Accounts, matches and messages are dated across the last four weeks, so the moderator dashboard has a history to show. Running it again changes nothing. The pictures are drawings, not photos of real animals.

## Sign in

**Password for every account:** `paw-demo-2026`

Owner app: `http://localhost:5173`

| Email | Owner | Pet | Area | What this account shows when first loaded |
|---|---|---|---|---|
| `demo01@example.test` | Asha | Bruno | Bandra | Start here: two matches with messages, a meetup waiting for an answer, and three likes waiting |
| `demo02@example.test` | Rohan | Coco | Khar | Matched with Asha, with a conversation |
| `demo03@example.test` | Meera | Laddoo | Santacruz | Matched with Asha, and proposed the meetup |
| `demo04@example.test` | Kabir | Simba | Juhu | Has liked Bruno. Liking Simba as Asha makes a match |
| `demo05@example.test` | Priya | Momo | Mahim | Has liked Bruno |
| `demo06@example.test` | Arjun | Rocky | Vile Parle | Has liked Bruno |
| `demo07@example.test` | Neha | Biscuit | Dadar | Matched with Vikram |
| `demo08@example.test` | Vikram | Sheru | Andheri | Matched with Neha |
| `demo09@example.test` | Sana | Pepper | Matunga | Matched with Dev, with a message |
| `demo10@example.test` | Dev | Oreo | Worli | Matched with Sana |
| `demo11@example.test` | Isha | Ginger | Powai | No likes yet: every other pet is in Discover |
| `demo12@example.test` | Farhan | Tiger | Kurla | No likes yet: every other pet is in Discover |

Moderator app: `http://localhost:5174`

| Email | Roles |
|---|---|
| `demo.staff@example.test` | Moderator and administrator |

To be two people at once, use a second browser or a private window.
