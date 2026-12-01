# 07 — Design System

## 1. Purpose

Maintain a consistent visual language across the web app and PWA. Implement tokens centrally and avoid one-off styling.

## 2. Brand direction

Suggested direction: friendly, optimistic, trustworthy and inclusive. The final brand identity, logo and exact palette require owner approval.

Suggested starting palette (provisional):
- Primary: warm coral or terracotta.
- Secondary: soft teal.
- Accent: sunny amber.
- Background: warm off-white.
- Surface: white.
- Text: deep charcoal.
- Success, warning, danger and info: accessible semantic colours.

Do not treat these provisional values as final brand approval.

## 3. Typography

- Use a highly legible sans-serif family.
- Establish a consistent scale for display, headings, body, captions and labels.
- Avoid overly small text, especially on mobile.
- Use readable line lengths and sufficient line height.

## 4. Spacing and layout

- Use a consistent spacing scale based on 4px or 8px increments.
- Define content max-widths.
- Maintain consistent page gutters.
- Use a spacing token rather than arbitrary values.

## 5. Components

Create reusable variants for:
- Buttons: primary, secondary, tertiary, destructive.
- Inputs, selects, date pickers and text areas.
- Pet cards and owner cards.
- Intent badges.
- Verification indicators.
- Tabs and navigation.
- Dialogs, drawers and toasts.
- Empty states and skeletons.
- Report/block action menus.
- Subscription and ad cards.

## 6. Component states

Every interactive component should define default, hover, focus, active, disabled, loading, error and selected states as relevant.

## 7. Iconography and imagery

- Use one consistent icon family.
- Use real, licensed or user-uploaded pet images.
- Provide fallback images and meaningful alt text.
- Never infer breed, age, health or temperament solely from an image.

## 8. Motion

- Use subtle transitions only when they improve comprehension.
- Respect `prefers-reduced-motion`.
- Do not use animation to obscure consent, pricing or safety information.

## 9. Implementation

- Keep design tokens in central theme variables.
- Use existing project component library where possible.
- Avoid duplicate component implementations.
- Document any approved design-system change.
