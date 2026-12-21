import React, { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { getLiquidGlassStyle, LiquidGlassSurface } from '@/components/ui/liquid-glass';
import { IOS26_MOTION } from '@/components/ui/motion-primitives';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  type FloatingNoticeTone,
  useFloatingDockStore,
} from '@/store/floating-dock-store';
import { concentricRadius } from '@/theme/tokens';
import { impactLight } from '@/utils/haptics';

const OUTER_RADIUS = 24;
const PILL_PADDING = 10;
const INNER_RADIUS = concentricRadius(OUTER_RADIUS, PILL_PADDING);

function toneVisual(
  tone: FloatingNoticeTone,
  theme: ReturnType<typeof useAppTheme>
): { icon: AppSymbolName; fg: string; bg: string } {
  switch (tone) {
    case 'success':
      return {
        icon: 'checkmark.circle',
        fg: String(theme.success),
        bg: String(theme.bgSuccessSoft),
      };
    case 'warning':
      return {
        icon: 'exclamationmark.triangle',
        fg: String(theme.warning),
        bg: String(theme.bgWarningSoft),
      };
    case 'danger':
      return {
        icon: 'exclamationmark.circle',
        fg: String(theme.danger),
        bg: String(theme.bgDangerSoft),
      };
    case 'info':
    default:
      return {
        icon: 'info.circle',
        fg: String(theme.accentInfo),
        bg: String(theme.bgInfoSoft),
      };
  }
}

/**
 * Non-blocking contextual Liquid Glass pill floating in the bottom 60% thumb zone
 * right above the 4-tab bar — clears the 34pt home indicator & never blocks tabs or
 * freezes the screen like center Alert modals.
 */
export function FloatingStatusDock() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const notice = useFloatingDockStore((s) => s.notice);
  const dismissNotice = useFloatingDockStore((s) => s.dismissNotice);

  const progress = useSharedValue(0);

  useEffect(() => {
    const target = notice ? 1 : 0;
    if (reducedMotion) {
      progress.set(withTiming(target, { duration: IOS26_MOTION.reducedDuration }));
      return;
    }
    progress.set(
      target === 1
        ? withSpring(1, IOS26_MOTION.pillSpring)
        : withTiming(0, { duration: 150, easing: Easing.out(Easing.cubic) })
    );
  }, [notice, progress, reducedMotion]);

  const animStyle = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: p,
      transform: [
        { translateY: (1 - p) * 20 },
        { scale: 0.94 + p * 0.06 },
      ],
    };
  });

  if (!notice) return null;

  const vis = toneVisual(notice.tone, theme);
  // Clears iOS 34pt home indicator + 58pt floating 4-tab bar + 14pt breathing gap
  const bottomClearance = Math.max(insets.bottom, 12) + 78;
  const glass = getLiquidGlassStyle(theme, 'pill');

  return (
    <Animated.View
      pointerEvents="box-none"
      accessibilityLiveRegion="polite"
      style={[styles.host, { bottom: bottomClearance }, animStyle]}
    >
      <LiquidGlassSurface
        variant="pill"
        glassEffectStyle="regular"
        style={[
          styles.pill,
          {
            backgroundColor: glass.backgroundColor,
            borderColor: theme.border,
          },
          Platform.OS === 'web'
            ? ({
                backdropFilter: 'blur(24px) saturate(180%)',
                WebkitBackdropFilter: 'blur(24px) saturate(180%)',
              } as object)
            : undefined,
        ]}
      >
        <View style={[styles.iconTile, { backgroundColor: vis.bg }]}>
          <AppSymbol name={vis.icon} size={18} color={vis.fg} weight="semibold" filled />
        </View>

        <View style={styles.copyWrap}>
          <AppText variant="bodySemiBold" color={theme.textPrimary} numberOfLines={1}>
            {notice.title}
          </AppText>
          {notice.message ? (
            <AppText variant="caption" color={theme.textSecondary} numberOfLines={2}>
              {notice.message}
            </AppText>
          ) : null}
        </View>

        {notice.actionLabel && notice.onAction ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={notice.actionLabel}
            onPress={() => {
              void impactLight();
              const fn = notice.onAction;
              dismissNotice(notice.id);
              fn?.();
            }}
            style={({ pressed }) => [
              styles.actionBtn,
              {
                backgroundColor: theme.brandPrimary,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <AppText variant="captionSemiBold" color={theme.textOnBrand}>
              {notice.actionLabel}
            </AppText>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss notification"
            onPress={() => {
              void impactLight();
              dismissNotice(notice.id);
            }}
            style={({ pressed }) => [
              styles.dismissBtn,
              {
                backgroundColor: pressed ? theme.bgSurfaceAlt : 'transparent',
              },
            ]}
          >
            <AppSymbol name="xmark" size={14} color={theme.textMuted} weight="semibold" />
          </Pressable>
        )}
      </LiquidGlassSurface>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 70,
    alignItems: 'center',
  },
  pill: {
    width: '100%',
    maxWidth: 480,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: PILL_PADDING,
    borderRadius: OUTER_RADIUS,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  iconTile: {
    width: 38,
    height: 38,
    borderRadius: INNER_RADIUS,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  copyWrap: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  actionBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: INNER_RADIUS,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  dismissBtn: {
    width: 44,
    height: 44,
    borderRadius: INNER_RADIUS,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
