import React, { useCallback, useEffect, useMemo } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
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
 * right above the tab bar — supports Undo actions, swipe-down dismiss, and
 * press-to-pause auto-dismiss while honoring Reduce Motion.
 */
export function FloatingStatusDock() {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const notice = useFloatingDockStore((s) => s.notice);
  const dismissNotice = useFloatingDockStore((s) => s.dismissNotice);
  const pauseAutoDismiss = useFloatingDockStore((s) => s.pauseAutoDismiss);
  const resumeAutoDismiss = useFloatingDockStore((s) => s.resumeAutoDismiss);

  const progress = useSharedValue(0);
  const dragY = useSharedValue(0);

  useEffect(() => {
    dragY.set(0);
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
  }, [dragY, notice, progress, reducedMotion]);

  const dismissCurrent = useCallback(() => {
    if (!notice) return;
    impactLight();
    dismissNotice(notice.id);
  }, [dismissNotice, notice]);

  const swipeDismiss = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-6, 12])
        .onBegin(() => {
          scheduleOnRN(pauseAutoDismiss);
        })
        .onUpdate((e) => {
          if (e.translationY > 0) {
            dragY.set(e.translationY);
          } else {
            dragY.set(e.translationY * 0.2);
          }
        })
        .onEnd((e) => {
          if (e.translationY > 44 || e.velocityY > 420) {
            dragY.set(
              withTiming(96, { duration: 140 }, (finished) => {
                if (finished) {
                  scheduleOnRN(dismissCurrent);
                }
              })
            );
            return;
          }
          dragY.set(
            reducedMotion
              ? withTiming(0, { duration: 100 })
              : withSpring(0, IOS26_MOTION.pillSpring)
          );
          scheduleOnRN(resumeAutoDismiss);
        }),
    [dismissCurrent, dragY, pauseAutoDismiss, reducedMotion, resumeAutoDismiss]
  );

  const animStyle = useAnimatedStyle(() => {
    const p = progress.get();
    const dy = dragY.get();
    const fadeOut = dy > 0 ? Math.max(0.25, 1 - dy / 96) : 1;
    return {
      opacity: p * fadeOut,
      transform: [
        { translateY: (1 - p) * 20 + dy },
        { scale: 0.94 + p * 0.06 },
      ],
    };
  });

  if (!notice) return null;

  const vis = toneVisual(notice.tone, theme);
  const bottomClearance = Math.max(insets.bottom, 12) + 78;
  const glass = getLiquidGlassStyle(theme, 'pill');

  return (
    <Animated.View
      pointerEvents="box-none"
      accessibilityLiveRegion="polite"
      style={[styles.host, { bottom: bottomClearance }, animStyle]}
    >
      <GestureDetector gesture={swipeDismiss}>
        <Pressable
          onPressIn={pauseAutoDismiss}
          onPressOut={resumeAutoDismiss}
          style={styles.pillWrap}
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
                  impactLight();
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
                  impactLight();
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
        </Pressable>
      </GestureDetector>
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
  pillWrap: {
    width: '100%',
    maxWidth: 480,
  },
  pill: {
    width: '100%',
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
