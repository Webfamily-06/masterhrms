---
trigger: always_on
description: Mandatory 10 UI/UX design rules, 7 UX laws, and Squint Test verification for all CMS web and mobile app screens.
---

# MasterHRMS Permanent UI/UX, Accessibility & Visual Hierarchy Rules

Every screen, dialog, form, settings view, and component built or modified across `CMS/` and `mobile-app/` MUST comply with these ten mandatory rules and seven UX laws.

## The 10 Mandatory Screen Rules

1. **44pt / 44px Minimum Tap Targets:** Every interactive button, icon action, swatch, tab trigger, switch hit area, close control, and list row MUST have a tap target of at least `44px × 44px` on web (`min-h-11` / `min-w-11` or `h-11`) and `44pt × 44pt` on mobile (`minHeight: 44`, `minWidth: 44`).
2. **Minimum 16px Body & Input Text:** Body copy and text input/select controls MUST be at least `16px` (`text-base` in CMS CSS/Tailwind, `fontSize: 16` in React Native `TextInput` and `Typography.body`) to guarantee readability and prevent iOS/mobile auto-zoom.
3. **Proximity Spacing Hierarchy (Field → Sibling → Group):** Place field labels close above their own control (`4px` / `gap-1`), give sibling fields clear breathing room (`16px–20px` / `space-y-5`), and give distinct groups even more separation (`28px–36px` / `space-y-8` or `gap: 24`).
4. **Immediate Feedback Above 400ms:** Any fetch, save, reset, submit, or restore operation taking longer than `400ms` MUST display immediate loading progress (spinner, inline skeleton, or determinate/indeterminate bar) rather than rendering stale inputs or silent buttons.
5. **Group Lists Over 7 Items:** Never render a flat list, settings grid, toggle stack, swatch row, or menu exceeding ~7 items without grouping into labeled logical sections.
6. **4.5:1 Minimum Text Contrast:** Normal body text, labels, muted helper text, and placeholder/caption text MUST meet at least `4.5:1` contrast against their surface background (avoid low-opacity `/50` or washed gray ink like `#989CA8` on white).
7. **Co-located Related Settings:** Keep related settings inside a single cohesive container/card instead of scattering tightly coupled controls across separate disconnected boxes.
8. **Serial Position Priority:** Place the highest-priority information and actions first (summary, primary workflow, primary navigation) or last (primary Submit/Save button, destructive Sign Out).
9. **Smart Defaults, Zero Busywork:** Derive timezone, system appearance, date/time previews, and safe defaults automatically so users rarely need manual entry or format guesswork.
10. **Step Progress Visibility:** Multi-step flows, onboarding sequences, wizards, and trial timelines MUST explicitly display progress (`Step X of N`, progress bar, or milestone timeline) so users always know how close they are to done.

## The 7 UX Laws & Squint Test

1. **Jakob's Law:** Match standard Web, iOS, and Android conventions (grouped settings rows, OS-native navigation chrome, standard segmented controls, familiar OAuth placement).
2. **Hick's Law:** Present one clear primary action per screen or section instead of overwhelming walls of competing buttons and choices.
3. **60-30-10 Color Ratio:** Use the primary canvas/surface neutral for ~60%, secondary cards/surfaces for ~30%, and brand accent color (`--primary` / `BrandColors.indigo`) for ~10%.
4. **Von Restorff Effect (Single Accent CTA):** Reserve the vibrant brand accent color exclusively for the primary button so it commands attention instead of diluting it across decorative pills, borders, and icon ticks.
5. **Aesthetic-Usability:** Maintain flat surfaces, aligned baselines, even spacing, and concentric corner radii (`innerRadius = max(outerRadius - padding, 4)`), avoiding gradients, glow blurbs, decorative noise badges (`NEW`, `HOT`, `LIVE`), and infinite idle animations.
6. **Peak-End Effect:** Acknowledge completion of primary tasks cleanly (toast confirmation, inline state transition, haptics on mobile, or scheduled confirmation banner).
7. **Zeigarnik Effect:** Surface unfinished steps and readiness progress bars (`X/Y completed`, onboarding milestones, Day 5/Day 7 timeline) to motivate completion.
8. **Squint Test Check:** When any page or screen is blurred (`8px–12px` Gaussian blur), only three things should visually dominate: **the Headline, the single Accent CTA Button, and the Product/Core Content**. Any competing noise must be toned down in size, color saturation, or spacing.
