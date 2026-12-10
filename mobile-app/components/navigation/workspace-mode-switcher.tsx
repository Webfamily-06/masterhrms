import React, { useEffect, useRef, useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { getLiquidGlassStyle } from '@/components/ui/liquid-glass';
import { IOS26_MOTION, triggerLiquidStretch } from '@/components/ui/motion-primitives';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAppStore, WorkspaceMode } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { impactLight } from '@/utils/haptics';
import { canSwitchWorkspaceMode } from '@/utils/roles';

interface WorkspaceModeSwitcherProps {
  compact?: boolean;
}

/**
 * 1-tap Liquid Glass Workspace Mode Switcher (`HR Workspace` ⇄ `My ESS`)
 * with spring-animated sliding Obsidian Noir capsule & liquid stretch pulse.
 */
export function WorkspaceModeSwitcher({ compact = false }: WorkspaceModeSwitcherProps) {
  const theme = useAppTheme();
  const reducedMotion = useReducedMotion();
  const glassPill = getLiquidGlassStyle(theme, 'pill');
  const user = useAppStore((s) => s.user);
  const activeMode = useAppStore((s) => s.activeWorkspaceMode);
  const setActiveMode = useAppStore((s) => s.setActiveWorkspaceMode);

  const [rects, setRects] = useState<Record<string, { x: number; width: number }>>({});
  const initialized = useRef(false);
  const pillX = useSharedValue(0);
  const pillW = useSharedValue(0);
  const stretch = useSharedValue(0);

  const activeRect = rects[activeMode];

  useEffect(() => {
    if (!activeRect || activeRect.width <= 0) return;
    if (!initialized.current || reducedMotion) {
      initialized.current = true;
      pillX.set(activeRect.x);
      pillW.set(activeRect.width);
      return;
    }
    pillX.set(withSpring(activeRect.x, IOS26_MOTION.pillSpring));
    pillW.set(withSpring(activeRect.width, IOS26_MOTION.pillSpring));
    triggerLiquidStretch(stretch, reducedMotion);
  }, [activeRect, pillW, pillX, reducedMotion, stretch]);

  const pillAnimStyle = useAnimatedStyle(() => {
    const s = stretch.get();
    return {
      transform: [
        { translateX: pillX.get() },
        { scaleX: interpolate(s, [0, 1], [1, 1.08]) },
        { scaleY: interpolate(s, [0, 1], [1, 1.03]) },
      ],
      width: pillW.get(),
      opacity: pillW.get() > 0 ? 1 : 0,
    };
  });

  if (!canSwitchWorkspaceMode(user)) return null;

  const handleSelect = (mode: WorkspaceMode) => {
    if (mode === activeMode) return;
    void impactLight();
    void setActiveMode(mode);
  };

  const onItemLayout = (key: string) => (e: LayoutChangeEvent) => {
    const { x, width } = e.nativeEvent.layout;
    setRects((prev) => {
      const existing = prev[key];
      if (existing && Math.abs(existing.x - x) < 0.5 && Math.abs(existing.width - width) < 0.5) {
        return prev;
      }
      return { ...prev, [key]: { x, width } };
    });
  };

  return (
    <View
      testID="workspace-mode-switcher"
      style={[
        styles.wrap,
        compact ? styles.wrapCompact : undefined,
        glassPill,
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.slidingBg,
          { backgroundColor: theme.brandPrimary },
          pillAnimStyle,
        ]}
      />
      {(
        [
          { key: 'hr', label: 'HR Workspace', icon: 'building' as const },
          { key: 'employee', label: 'My ESS', icon: 'person' as const },
        ] as const
      ).map((opt) => {
        const active = activeMode === opt.key;
        return (
          <Pressable
            key={opt.key}
            testID={`workspace-mode-${opt.key}`}
            onLayout={onItemLayout(opt.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => handleSelect(opt.key)}
            style={[
              styles.pill,
              compact ? styles.pillCompact : undefined,
              active && !activeRect ? { backgroundColor: theme.brandPrimary } : undefined,
            ]}
          >
            <AppSymbol
              name={opt.icon}
              size={compact ? 13 : 14}
              color={active ? theme.textOnBrand : theme.textSecondary}
              weight="semibold"
              filled={active}
            />
            <AppText
              variant={compact ? 'micro' : 'captionSemiBold'}
              color={active ? theme.textOnBrand : theme.textSecondary}
              numberOfLines={1}
            >
              {opt.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: Radius.full,
    gap: 4,
    position: 'relative',
  },
  wrapCompact: {
    alignSelf: 'flex-start',
  },
  slidingBg: {
    position: 'absolute',
    left: 0,
    top: 3,
    bottom: 3,
    borderRadius: Radius.full,
    zIndex: 0,
  },
  pill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: Radius.full,
    zIndex: 1,
  },
  pillCompact: {
    flex: 0,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
});
