# Master HRMS Mobile App — Root UI/UX & Native iOS 26+ (Liquid Glass) Standard

## iOS native rules
Before any screen work in `mobile-app/`, follow these. Target: **iOS 26+ (Liquid Glass)** while preserving the **Master HRMS Root Brand Identity** (Brand Orange `#FF6B00`, Primary Blue `#0D6EFD`, Violet `#7C3AED`, Public Sans typography, cohesive HRMS employee flows):

- **Tabs:** Expo Router `NativeTabs` (`expo-router/native-tabs` on SDK 58). No custom `tabBar`, no `tabBarStyle`. 3 to 5 tabs, no action buttons in the bar. SF Symbols (`sf={{ default, selected }}`), filled when selected, Material Symbols (`md`) for Android. Search is its own tab with `role="search"`. `minimizeBehavior="onScrollDown"`.
- **Icons:** SF Symbols through `expo-symbols` `SymbolView` (via `@/components/ui/app-symbol`), weight matched to adjacent text, filled when selected, with Material fallback for Android/Web. No `lucide-react-native`, `@expo/vector-icons`, emojis, or decorative `Sparkles` (`✨`).
- **Lists:** One inset grouped section per group (`<GroupedSection>` / `<GroupedRow>` with `StyleSheet.hairlineWidth` separators in `Color.ios.separator` inset to row text). No `borderWidth: 1` on rows, no per-row shadows. `borderCurve: 'continuous'` with every non-pill `borderRadius`.
- **Headers:** Native stack header. Never `headerShown: false` with a hand-drawn title or back button. `headerLargeTitleEnabled: true` on top-level tab stacks; `contentInsetAdjustmentBehavior="automatic"` on scroll views; actions in `<Stack.Toolbar>` (`Stack.Toolbar.Button`); search in `<Stack.SearchBar>`.
- **Sheets:** `presentation: 'formSheet'` with `sheetAllowedDetents` and `sheetGrabberVisible: true`. Put Close (top-left) and Save/Done (top-right) in `<Stack.Toolbar>`. Do not override iOS 26 inset Liquid Glass sheet background. No `<Modal>` with a centered card.
- **Feedback:** No `Alert.alert` after a successful save and no redundant success toast banners. Show the result in place (animated), call `Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)`, offer Undo for destructive actions where sensible, show validation inline, and ship zero `"Coming soon"` placeholders.
- **Color:** `Color.ios` / `PlatformColor` (`systemGroupedBackground`, `secondarySystemGroupedBackground`, `label`, `secondaryLabel`, `separator`, `systemFill`) + `DynamicColorIOS({ light, dark })` for brand accents via `useAppTheme()`. No `#fff`, `#000`, or Tailwind Slate hexes (`#F8FAFC`, `#F1F5F9`, `#0F172A`, `#64748B`) in screens. `app.json` has `"userInterfaceStyle": "automatic"` + dark splash config.
- **Rows & Controls:** List rows use `Pressable` with a system background highlight (`Color.ios.systemFill`), never `TouchableOpacity` or opacity-fade on rows.
- **Keyboards:** Every `<TextInput>` sets `autoComplete`, `textContentType`, `keyboardType`, `autoCapitalize`, and `returnKeyType`.
- **Layout & Materials:** Use `useWindowDimensions()` + flex (never `Dimensions.get`). Never draw fake blur/glassmorphism cards in scrolling content.

After any UI change, verify both Light & Dark Mode and run `npm run typecheck`.
