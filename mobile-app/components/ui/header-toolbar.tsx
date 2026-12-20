import React, { useMemo, useRef } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import type { SFSymbol } from 'sf-symbols-typescript';
import { APP_SYMBOLS, AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';

export interface HeaderToolbarItem {
  key?: string;
  /** Cross-platform icon name (SF Symbol on iOS, Material Symbol on Android/Web). */
  icon?: AppSymbolName;
  /** Optional explicit SF Symbol override on iOS. */
  iosIcon?: SFSymbol;
  /** Use filled icon variant when selected/active. */
  filled?: boolean;
  /** Text label displayed for text-action toolbar buttons (e.g. Create, Send). */
  title?: string;
  accessibilityLabel: string;
  disabled?: boolean;
  tintColor?: string;
  variant?: 'plain' | 'done' | 'prominent';
  onPress: () => void;
}

export interface HeaderToolbarProps {
  placement: 'left' | 'right';
  items: HeaderToolbarItem[];
  /** Override tint color for all items (e.g. dark media viewer headers). */
  tintColor?: string;
}

/**
 * Cross-platform native header toolbar:
 * - iOS 26+: renders genuine `<Stack.Toolbar>` with SF Symbols & Liquid Glass chrome.
 * - Android & Web: renders `<Stack.Toolbar asChild>` with native header Pressable items
 *   using `<AppSymbol>` (Material Symbols) or `<AppText>`, completely avoiding Expo Router's
 *   Android `Stack.Toolbar.Button` SF-Symbol warning and `@expo/ui` PNG requirement.
 */
export function HeaderToolbar({ placement, items, tintColor }: HeaderToolbarProps) {
  const theme = useAppTheme();
  const handlersRef = useRef<Array<() => void>>([]);
  handlersRef.current = items.map((it) => it.onPress);

  // Build a deterministic signature of visual props so `<Stack.Toolbar asChild>`
  // receives a stable element reference and never triggers header re-render loops.
  const signature = items
    .map(
      (it, idx) =>
        `${it.key ?? idx}:${it.icon ?? ''}:${it.filled ? 1 : 0}:${it.title ?? ''}:${it.accessibilityLabel}:${it.disabled ? 1 : 0}:${it.tintColor ?? ''}:${it.variant ?? ''}`
    )
    .join('|');

  const androidWebChild = useMemo(() => {
    if (Platform.OS === 'ios') return null;
    return (
      <View style={[styles.row, placement === 'left' ? styles.rowLeft : styles.rowRight]}>
        {items.map((item, idx) => {
          const isPrimaryText = Boolean(item.title && !item.icon);
          const color = item.disabled
            ? theme.textMuted
            : item.tintColor || tintColor || (isPrimaryText ? theme.brandPrimary : theme.textPrimary);

          return (
            <Pressable
              key={item.key ?? `${item.accessibilityLabel}-${idx}`}
              onPress={() => handlersRef.current[idx]?.()}
              disabled={item.disabled}
              accessibilityRole="button"
              accessibilityLabel={item.accessibilityLabel}
              accessibilityState={{ disabled: Boolean(item.disabled) }}
              hitSlop={6}
              style={({ pressed }) => [
                isPrimaryText ? styles.textBtn : styles.iconBtn,
                pressed && !item.disabled ? { backgroundColor: theme.bgSurfaceAlt } : null,
                item.disabled ? styles.disabled : null,
              ]}
            >
              {item.icon ? (
                <AppSymbol name={item.icon} size={20} color={color} filled={item.filled} />
              ) : null}
              {item.title ? (
                <AppText variant="bodySemiBold" color={color} style={styles.titleText}>
                  {item.title}
                </AppText>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, placement, tintColor, theme.textPrimary, theme.brandPrimary, theme.textMuted, theme.bgSurfaceAlt]);

  if (items.length === 0) return null;

  if (Platform.OS === 'ios') {
    return (
      <Stack.Toolbar placement={placement} tintColor={tintColor}>
        {items.map((item, idx) => {
          const spec = item.icon ? APP_SYMBOLS[item.icon] : undefined;
          const resolvedSf: SFSymbol | undefined =
            item.iosIcon ??
            (spec
              ? item.filled && 'sfFilled' in spec && spec.sfFilled
                ? spec.sfFilled
                : spec.sf
              : undefined);

          if (item.title && !resolvedSf) {
            return (
              <Stack.Toolbar.Button
                key={item.key ?? `${item.accessibilityLabel}-${idx}`}
                accessibilityLabel={item.accessibilityLabel}
                disabled={item.disabled}
                tintColor={item.tintColor || tintColor}
                variant={item.variant}
                onPress={item.onPress}
              >
                {item.title}
              </Stack.Toolbar.Button>
            );
          }

          return (
            <Stack.Toolbar.Button
              key={item.key ?? `${item.accessibilityLabel}-${idx}`}
              icon={resolvedSf}
              accessibilityLabel={item.accessibilityLabel}
              disabled={item.disabled}
              tintColor={item.tintColor || tintColor}
              variant={item.variant}
              onPress={item.onPress}
            />
          );
        })}
      </Stack.Toolbar>
    );
  }

  return (
    <Stack.Toolbar placement={placement} asChild>
      {androidWebChild}
    </Stack.Toolbar>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  rowLeft: {
    marginRight: 8,
  },
  rowRight: {
    marginLeft: 8,
  },
  iconBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  textBtn: {
    minHeight: 44,
    borderRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  titleText: {
    fontWeight: '600',
  },
  disabled: {
    opacity: 0.45,
  },
});
