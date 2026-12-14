---
name: react-native-reanimated
description: >-
  Build, port, and optimize 60/120fps native animations in mobile-app/ using
  React Native Reanimated 4, react-native-gesture-handler 3, react-native-svg,
  and expo-haptics. Use alongside the reanimate skill when porting captured web
  or video motion specs into Master HRMS mobile screens, cards, sheets, charts,
  and micro-interactions while complying with iOS 26 Liquid Glass and
  useReducedMotion().
---

# React Native Reanimated 4 (Master HRMS Mobile)

Use this skill when building or porting animations into `mobile-app/` (installed stack: `react-native-reanimated@4.7.1`, `react-native-gesture-handler@~3.3.0`, `react-native-svg@15.16.0`, `lottie-react-native@~7.5.0`, `expo-haptics`).

## Mapping `reanimate` Motion Specs to Reanimated 4

| `reanimate` Spec Curve | Reanimated 4 Equivalent |
| --- | --- |
| `easeOutExpo` `cubic-bezier(0.16, 1, 0.3, 1)` | `Easing.bezier(0.16, 1, 0.3, 1)` |
| `easeOutQuint` `cubic-bezier(0.22, 1, 0.36, 1)` | `Easing.bezier(0.22, 1, 0.36, 1)` |
| `easeOutCubic` `cubic-bezier(0.33, 1, 0.68, 1)` | `Easing.bezier(0.33, 1, 0.68, 1)` |
| `easeInOutCubic` `cubic-bezier(0.65, 0, 0.35, 1)` | `Easing.bezier(0.65, 0, 0.35, 1)` |
| `easeOutBack` `cubic-bezier(0.34, 1.56, 0.64, 1)` | `Easing.bezier(0.34, 1.56, 0.64, 1)` |
| Spring (~10% overshoot, ~600ms settle) | `withSpring(target, { damping: 20, stiffness: 300, mass: 1 })` |
| Snappy tactile press | `withSpring(target, { damping: 24, stiffness: 420, mass: 0.9 })` |
| Linear loop / marquee / shimmer | `withRepeat(withTiming(1, { duration, easing: Easing.linear }), -1, false)` |

## Core Implementation Rules

1. **Animate GPU-composited properties only:** Prefer `transform` (`translateX`, `translateY`, `scale`, `rotate`) and `opacity` inside `useAnimatedStyle`. Avoid animating `width`, `height`, `top`, `left`, or `padding` on scroll/gesture frames.
2. **Respect Reduced Motion (`useReducedMotion()`):**
   ```tsx
   import { useReducedMotion, withTiming, withSpring } from 'react-native-reanimated';

   const reduced = useReducedMotion();
   progress.value = reduced ? target : withTiming(target, { duration: 420, easing: Easing.bezier(0.16, 1, 0.3, 1) });
   ```
3. **Entering & Layout Transitions (v4):**
   - Use `FadeInDown.delay(index * 70).duration(420).easing(Easing.bezier(0.16, 1, 0.3, 1))` for staggered card entrances (skip entering animation when `useReducedMotion()` is true).
   - Use `LinearTransition.springify().damping(22).stiffness(280)` for smooth in-place state updates (matches AGENTS.md Rule 6: in-place animated confirmation + `expo-haptics`).
4. **Gesture-Driven Motion (`react-native-gesture-handler` v3):**
   - Compose gestures with `Gesture.Pan()`, `Gesture.Tap()`, or `Gesture.Simultaneous(...)` wrapped in `<GestureDetector>`.
   - Trigger `expo-haptics` back on the JS thread via `scheduleOnRN` (Reanimated 4 / `react-native-worklets`) — never call JS-only modules directly inside a worklet.
5. **Animated SVG (`react-native-svg` + `createAnimatedComponent`):**
   - Wrap `<Path>`, `<Circle>`, `<G>`, or `<Rect>` with `Animated.createAnimatedComponent(...)` and drive `strokeDashoffset`, `opacity`, or `transform` via `useAnimatedProps` (follow `mobile-app/components/empty-states/animated-empty-illustration.tsx`).
6. **Master HRMS Mobile Design Guardrails:**
   - Always use `useAppTheme()` tokens (`Color.ios` + `DynamicColorIOS`) — never hardcode `#fff`/`#000` or Tailwind Slate hexes.
   - Always pair non-pill `borderRadius` with `borderCurve: 'continuous'`.
   - Use `useWindowDimensions()` (never `Dimensions.get()`).
   - Keep `Pressable` background highlight on list rows; reserve spring scale feedback for buttons and interactive cards.
7. **Capturing Mobile Clones with `reanimate`:**
   - To frame-compare a mobile component with `.agents/skills/reanimate/scripts/capture.ts`, render the component in Expo Web (`npx expo start --web`) at mobile viewport (`--viewport 390x844`) or capture a screen recording from iOS Simulator / Android device and run `frames.ts` + `compare.ts`.

## Verification

Always run after editing mobile animation code:
```bash
cd mobile-app && npm run typecheck
```
