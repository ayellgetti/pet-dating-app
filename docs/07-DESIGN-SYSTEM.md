# 07 — Design System

## 1. Purpose

Maintain a consistent visual language across the web app and PWA. Implement tokens centrally and avoid one-off styling.

## 2. Brand direction

Friendly, optimistic, trustworthy and inclusive.

**Theme approved 2026-12-01:** a modern dating-app look chosen by the owner from a reference sheet: rose pink, white cards, pill-shaped controls, large photo cards, and a bottom bar with a raised middle button. The reference set the direction only. Its layouts, images, font and wording are not copied (doc 06, section 10).

Still open and needing owner approval: final product name, logo, and brand identity. The paw mark is a placeholder.

## 3. Where the theme lives

| What | File |
|---|---|
| Colour and font variables | `packages/ui/src/tokens.css` |
| Tailwind names for colours, font, and shadows | `packages/ui/tailwind-preset.js` |
| Buttons, fields, cards, alerts, page layout | `packages/ui/src/index.tsx` |
| Owner app icons | `apps/web/src/icons.tsx` |
| Welcome screen and the top of log in and sign up | `apps/web/src/pages/Welcome.tsx`, `apps/web/src/AuthHeading.tsx` |
| App icon and install colours | each app's `public/icon.svg`, `icon-192.png`, `icon-512.png`, `index.html`, `vite.config.ts` |

The owner app, moderator app, and marketing site share the tokens and shared components, so a change there reaches all three. Change a value in the token file, not in a screen.

## 4. Colours

Tokens are written as space-separated RGB channels so opacity can be applied (`bg-primary/50`).

| Token | Hex | RGB | Use |
|---|---|---|---|
| `primary` | `#D81B60` | 216 27 96 | Main actions, own chat bubbles, badges, logo |
| `primary-strong` | `#AD1457` | 173 20 87 | Hover, gradient end, pink text on `primary-soft` |
| `primary-soft` | `#FDE8F0` | 253 232 240 | Soft highlights, icon circles, selected tab on wide screens |
| `secondary` | `#0F6E6A` | 15 110 106 | Focus ring, Social badge, information notes, safety checklist |
| `accent` | `#FFBF47` | 255 191 71 | Offline banner |
| `background` | `#FAF9FB` | 250 249 251 | Page background |
| `surface` | `#FFFFFF` | 255 255 255 | Cards, header, bottom bar, text on pink |
| `text` | `#1E1E2A` | 30 30 42 | Body text |
| `muted` | `#626274` | 98 98 116 | Secondary text |
| `border` | `#8C8C9A` | 140 140 154 | Outlines of inputs and secondary buttons |
| `line` | `#ECE9EE` | 236 233 238 | Decorative dividers only |
| `success` | `#1A703F` | 26 112 63 | Success notes |
| `danger` | `#B3261E` | 179 38 30 | Errors and destructive actions |

Other fixed values: the photo shade on pet cards is black from 85% to transparent, and the pink gradient runs from `primary` to `primary-strong`.

### Contrast

WCAG 2.2 AA asks 4.5:1 for normal text and 3:1 for large text, icons, and control outlines.

| Pair | Ratio |
|---|---|
| White on `primary` | 4.95 |
| White on `primary-strong` | 6.97 |
| `primary` on white / on `background` | 4.95 / 4.71 |
| `primary-strong` on `primary-soft` | 5.96 |
| `text` on white / `background` / `primary-soft` | 16.48 / 15.70 / 14.11 |
| `muted` on white / `background` / `primary-soft` | 5.97 / 5.69 / 5.11 |
| `secondary` on white | 6.07 |
| `danger` on white / `primary-soft` | 6.54 / 5.60 |
| `success` on white | 6.12 |
| `text` on `accent` | 10.04 |
| `border` on white / `background` (outlines) | 3.32 / 3.16 |
| `primary` on `primary-soft` | 4.23: **icons only, not normal text** |

`line` is too faint to outline a control. A brighter pink than `primary` fails contrast with white button text.

## 5. Typography

Font stack (`--font`, Tailwind `font-sans`):

```
'Avenir Next', Avenir, 'Nunito Sans', 'Segoe UI', Roboto, system-ui, -apple-system, sans-serif
```

Only fonts already on the device are used: Avenir Next on Apple devices, otherwise Nunito Sans if installed, Segoe UI on Windows, Roboto on Android. Nothing is downloaded, so the text looks slightly different between devices and no font service sees visitors. One identical font everywhere would need a licensed font file shipped with the app, which needs owner approval.

| Role | Classes | Size / weight |
|---|---|---|
| Page title (`h1`) | `text-2xl font-bold` | 24px / 700; centred on phone-width pages, left on wide pages |
| Welcome headline | `text-4xl font-bold` | 36px / 700 |
| Log in, sign up, and match headlines | `text-3xl font-bold` | 30px / 700 |
| Pet name on a card | `text-2xl font-bold` | 24px / 700 |
| Profile name | `text-xl font-bold` | 20px / 700 |
| Section title (`h2`) | `text-lg font-semibold` | 18px / 600 |
| Body | default | 16px / 400 |
| Button | `font-semibold` | 16px / 600 |
| Field label | `text-sm font-semibold` | 14px / 600 |
| Hint and secondary text | `text-sm text-muted` | 14px / 400 |
| Bottom bar label and count badge | `text-xs` | 12px; nothing smaller |

## 6. Spacing, shape, and depth

- Spacing follows Tailwind's 4px scale. Page gutter 16px; gap between blocks 16px.
- Page width: 448px (`max-w-md`) for owner screens, 768px (`max-w-3xl`) for the website's text pages, 1152px (`max-w-6xl`) for moderator app screens and the website start page, header, and footer.

| Shape | Class | Used for |
|---|---|---|
| Pill | `rounded-full` | Buttons, inputs, selects, badges, avatars, chips |
| 16px | `rounded-2xl` | Text areas, alerts, small cards, photos |
| 24px | `rounded-3xl` | Cards, lists, pet cards, chat bubbles, top of the bottom bar |
| 40px | `rounded-b-[2.5rem]` | Bottom of the welcome panel |

| Shadow | Value | Used for |
|---|---|---|
| `shadow-soft` | `0 8px 24px rgb(30 30 42 / 0.08)` | Cards, header, lists |
| `shadow-lift` | `0 6px 16px rgb(216 27 96 / 0.35)` | Primary buttons and the raised pet button |

## 7. Components

| Component | Appearance |
|---|---|
| Primary button | Pink pill, white text, pink shadow, at least 48px high |
| Secondary button | White pill, grey outline |
| Destructive button | White pill, red outline and text |
| Disabled or loading button | 60% opacity; loading reads "Please wait…" |
| Input and select | White pill, grey outline, 48px; red outline and message on error. Log in and sign up show the label inside the empty field and keep it for screen readers |
| Password field | An eye button shows or hides what was typed |
| Card | White, 24px corners, soft shadow, 20px padding |
| Alert | White, coloured left edge, begins with "Problem:", "Done:", or "Note:" |
| Header | Paw mark and name; round bell button with unread count; on Discover, a small filter icon beside it. Absent on the welcome, log-in, and sign-up screens |
| Bottom bar (phones) | Discover, Matches, **My pets** raised in the middle, Profile, Safety; icon and label. Selected: bold pink |
| Top bar (wide screens) | Same links in a row; selected one has a soft pink pill |
| Moderator app layout | From 768px a 256px menu down the left side with icons, grouped into Manage and Administration, that can be narrowed to icons (remembered on the device). A top bar holds breadcrumbs, a notifications bell, and the account button with name and role. Below 768px the menu opens from a button in that bar and closes on a choice or Escape. Signed-out and no-access screens have a plain header and no menu |
| Header drop-downs | The bell shows a count of what waits and lists the newest five with links to each queue. The account button opens name, email, Profile, Change password, and Sign out. A drop-down closes on Escape, a click elsewhere, tabbing away, or going to a page; on a phone it spans the screen under the header |
| Dashboard | Administrators only. A range (7, 30, or 90 days, or 52 weeks) sets every number. Four measures (new owners, pets, matches, messages sent) each show the range, the change on the same length before in words, and a small line; choosing one draws it in a line chart against the period before, with a legend, a tooltip on hover or arrow keys, and a table. Below: where owners get to (a funnel from sign-up to first message), safety and moderation (what waits and for how long, what staff did, reports by category), pets by kind, and owners by city |
| Chart colours | This period `#D81B60`; the period before is a dashed grey `#8C8C9A`, so the two differ by more than colour. Lines 2px, area at 8%, hairline grid. `#2A78D6` is the checked partner for pink if a second series is ever needed; the brand teal does not pair with it |
| Staff lists | Reports, audit log, and deletion requests are tables that scroll sideways on narrow screens; status shows as a worded badge. Photos to review are a grid. A report puts the evidence and history beside the account and next-step forms on wide screens |
| Website header and footer | Header stays at the top. From 768px the links sit in a row; below it a Menu button opens them in a column, and it closes on a choice or Escape. Footer: Explore, Your account, and Legal in one, two, or four columns |
| Website start page | Steps run downwards on narrow screens and across from 1024px; the safety points and meetup checklist sit side by side |
| Welcome | Full pink gradient, large paw, headline at the lower left, outlined Log in and white Sign up |
| Log in and sign up | Back arrow and screen name, large title with one line under it, pill fields. Log in: forgot link, "or", Sign up with email. Sign up: repeated password, date of birth, three consent boxes |
| Discover grid | Two tiles to a row: 3:4 picture, Social badge, name and distance over a dark shade, round Pass and Like beneath. Tapping the picture opens the pet's profile |
| Pet profile | Full screen: large picture with a back button, a white sheet riding over it with name and age, facts, Social badge, round Pass and Like; then Location, About, Temperament chips, Gallery, owner, Save for later, Block, Report |
| No photo | Pink gradient with a paw; "No photo yet" on the pet profile |
| Match screen | Both pets' round pictures overlapping with a heart, "Congrats, it's a match!", Send message, Keep looking, safety line. Shown to the owner whose like completed the match |
| Filter screen | Sheet from the bottom over a dimmed page (modal dialog): close, title, Clear; location with a change link; distance slider with three stops; choices as pills (filled when chosen); fixed Apply button. A badge on the header icon shows how many are in use |
| Match list | Flat rows: round picture, pet name with Social badge, the latest message (bold when new), how long ago, pink dot for new. Search by name and a menu with Your meetups in the corner |
| Notification list | Flat rows: round pet picture or icon, pet name and what happened, how long ago, pink dot and bold when unread |
| Chat screen | Back arrow, pet picture, title, owner and "Social match", three-dot menu with Report, Unmatch, Block; safety line; meetup bar; one rounded writing bar with the send button inside, fixed to the bottom on phones, where the bottom navigation and footer are hidden |
| Chat bubble | Own: pink, right. Other: light grey (`line`), left. Square corner towards the sender; "2 min ago" under each. Each says who for screen readers |
| Own profile | Round picture, name, area; About and Gallery buttons; Edit in the corner. About shows what others see. Gallery shows the owner's pet photos with review state |
| Edit profile | Back arrow, Save in the corner, round picture with a camera button, underlined fields, read-only email, then privacy and notification settings |

Still to design: tabs, toasts, loading skeletons, subscription and ad cards.

## 8. Component states

Every interactive component should define default, hover, focus, active, disabled, loading, error and selected states as relevant.

- Focus: 3px `secondary` outline, 2px offset, on every control.
- Hover: primary darkens to `primary-strong`; secondary, destructive, and list rows take `primary-soft`.
- Selected navigation: weight and colour together, never colour alone.
- Touch targets: at least 44px.

## 9. Iconography and imagery

- One family: hand-drawn line icons on a 24px grid, 1.8px stroke, in `apps/web/src/icons.tsx`: compass, chat, paw, person, shield, bell, heart, cross, bookmark, back, send, dots, filter, search, camera, calendar.
- Icons are decorative (`aria-hidden`). A visible or screen-reader label always carries the meaning.
- Use real, licensed or user-uploaded pet images. None are bundled.
- Provide fallback images and meaningful alt text.
- Never infer breed, age, health or temperament solely from an image.

## 10. Motion

- Use subtle transitions only when they improve comprehension.
- Respect `prefers-reduced-motion`: animations and transitions are effectively switched off in the token file.
- Do not use animation to obscure consent, pricing or safety information.

## 11. Product rules that outrank the look

- Social and breeding stay separate and labelled.
- Like and Pass are visible buttons on every tile and profile, with Save on the profile; nothing depends on swiping.
- Report and block stay reachable from profiles, cards, and chats.
- Distance is a range and a place is an area; no exact location.
- No control is shown for something that does not work. The reference's social sign-in, voice and video calls, follower counts, online status, photo messages, match requests, phone number, age and gender interest filters, and side menu are not built and not shown.

## 12. Implementation

- Keep design tokens in central theme variables.
- Use existing project component library where possible.
- Avoid duplicate component implementations.
- Document any approved design-system change.
