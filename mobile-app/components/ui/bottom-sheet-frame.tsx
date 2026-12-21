import React, { useCallback, useEffect, useMemo } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import {
  canUseNativeLiquidGlass,
  getLiquidGlassStyle,
  LiquidGlassSurface,
  useReduceTransparency,
} from '@/components/ui/liquid-glass';
import { IOS26_MOTION, SpringPressable } from '@/components/ui/motion-primitives';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useSpatialSheetStore } from '@/store/spatial-sheet-store';
import { impactLight } from '@/utils/haptics';

interface BottomSheetFrameProps {
  title: string;
  /** 'popup' floats with all-4 rounded 28px corners (confirmations/pickers); 'sheet' docks to bottom with rounded 28px top corners (tall forms). */
  variant?: 'popup' | 'sheet';
  /** Optional explicit viewport height ratio (0.35 - 0.92) for Android/Web sheet presentation. */
  heightRatio?: number;
  onClose: () => void;
  rightAction?: {
    icon: AppSymbolName;
    accessibilityLabel: string;
    disabled?: boolean;
    onPress: () => void;
  };
  disableBackdropDismiss?: boolean;
  /** Hide default iOS native header when the sheet renders its own carved floating header/close button. */
  hideNativeHeader?: boolean;
  children: React.ReactNode;
}

/**
 * Unified iOS 26 Liquid Glass Reanimated Sheet & Floating Popup Frame:
 * - On iOS: delegates to native `presentation: 'formSheet'` with `sheetCornerRadius: 28` & `HeaderToolbar`.
 * - On Android & Web: deterministic spring presentation (`damping: 22, stiffness: 280`),
 *   frosted Liquid Glass blur + specular rim, and interactive drag-down-to-dismiss gesture with rubber-banding.
 */
export function BottomSheetFrame({
  title,
  variant = 'sheet',
  heightRatio,
  onClose,
  rightAction,
  disableBackdropDismiss = false,
  hideNativeHeader = false,
  children,
}: BottomSheetFrameProps) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const reduceTransparency = useReduceTransparency();
  const useNativeGlass = !reduceTransparency && canUseNativeLiquidGlass();
  const isDark = theme.mode === 'dark';

  const backdropAlpha = useSharedValue(reducedMotion ? 1 : 0);
  const sheetY = useSharedValue(reducedMotion ? 0 : 320);
  const sheetScale = useSharedValue(reducedMotion ? 1 : 0.94);

  useEffect(() => {
    if (Platform.OS === 'ios') return;
    const spatial = useSpatialSheetStore.getState();
    spatial.openSheet();
    if (reducedMotion) {
      backdropAlpha.set(1);
      sheetY.set(0);
      sheetScale.set(1);
    } else {
      backdropAlpha.set(withTiming(1, { duration: 190, easing: Easing.out(Easing.cubic) }));
      sheetY.set(withSpring(0, IOS26_MOTION.sheetSpring));
      sheetScale.set(withSpring(1, IOS26_MOTION.sheetSpring));
    }
    return () => {
      useSpatialSheetStore.getState().closeSheet();
    };
  }, [backdropAlpha, reducedMotion, sheetScale, sheetY]);

  const animatedDismiss = useCallback(() => {
    if (disableBackdropDismiss) return;
    void impactLight();
    if (reducedMotion || Platform.OS === 'ios') {
      onClose();
      return;
    }
    useSpatialSheetStore.getState().setRecessProgress(0);
    backdropAlpha.set(withTiming(0, { duration: 150 }));
    sheetY.set(withTiming(340, { duration: 170, easing: Easing.in(Easing.cubic) }));
    sheetScale.set(withTiming(0.95, { duration: 170 }));
    setTimeout(() => {
      onClose();
    }, 145);
  }, [backdropAlpha, disableBackdropDismiss, onClose, reducedMotion, sheetScale, sheetY]);

  const panGesture = useMemo(() => {
    return Gesture.Pan()
      .enabled(!disableBackdropDismiss)
      .runOnJS(true)
      .activeOffsetY([-10, 10])
      .onUpdate((e) => {
        if (e.translationY < 0) {
          // Subtle iOS upward rubber-band resistance
          sheetY.set(e.translationY * 0.18);
          useSpatialSheetStore.getState().setRecessProgress(1);
        } else {
          sheetY.set(e.translationY);
          const remaining = Math.max(0, 1 - e.translationY / 280);
          useSpatialSheetStore.getState().setRecessProgress(remaining);
        }
      })
      .onEnd((e) => {
        if (e.translationY > 95 || e.velocityY > 600) {
          animatedDismiss();
        } else {
          sheetY.set(withSpring(0, IOS26_MOTION.sheetSpring));
          useSpatialSheetStore.getState().setRecessProgress(1);
        }
      });
  }, [animatedDismiss, disableBackdropDismiss, sheetY]);

  const backdropStyle = useAnimatedStyle(() => {
    const dragFade = interpolate(sheetY.get(), [0, 280], [1, 0.25], Extrapolation.CLAMP);
    return {
      opacity: backdropAlpha.get() * dragFade,
    };
  });

  const sheetAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: sheetY.get() },
      { scale: sheetScale.get() },
    ],
  }));

  // Native iOS 26+ formSheet path (inherits translucent Liquid Glass system sheet backdrop)
  if (Platform.OS === 'ios') {
    return (
      <View
        style={[
          styles.iosRoot,
          { backgroundColor: useNativeGlass ? 'transparent' : theme.bgCanvas },
        ]}
      >
        <Stack.Screen
          options={{
            title,
            headerShown: !hideNativeHeader,
          }}
        />
        {!hideNativeHeader ? (
          <>
            <HeaderToolbar
              placement="left"
              items={[
                {
                  key: 'close',
                  icon: 'xmark',
                  accessibilityLabel: 'Close',
                  disabled: disableBackdropDismiss,
                  onPress: onClose,
                },
              ]}
            />
            {rightAction ? (
              <HeaderToolbar
                placement="right"
                items={[
                  {
                    key: 'right-action',
                    icon: rightAction.icon,
                    accessibilityLabel: rightAction.accessibilityLabel,
                    disabled: rightAction.disabled,
                    onPress: rightAction.onPress,
                  },
                ]}
              />
            ) : null}
          </>
        ) : null}
        {children}
      </View>
    );
  }

  const isPopup = variant === 'popup';
  const maxSheetHeight = Math.round(windowHeight * (isPopup ? 0.84 : 0.91));
  const resolvedRatio = heightRatio ?? (isPopup ? 0.68 : 0.84);
  // Explicit sheet height prevents Android Yoga from collapsing `flex: 1` ScrollView/KeyboardAwareScrollView children to 0px.
  const targetSheetHeight = Math.min(
    maxSheetHeight,
    Math.max(isPopup ? 360 : 480, Math.round(windowHeight * resolvedRatio))
  );
  const glassSheet = getLiquidGlassStyle(theme, 'sheet');

  const webBackdropBlur =
    Platform.OS === 'web'
      ? ({
          backdropFilter: 'blur(12px) saturate(150%)',
          WebkitBackdropFilter: 'blur(12px) saturate(150%)',
        } as object)
      : undefined;

  return (
    <View style={styles.overlayRoot}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Translucent Dimmed Frosted Backdrop */}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: isDark ? 'rgba(0, 0, 0, 0.62)' : 'rgba(15, 23, 42, 0.42)',
          },
          webBackdropBlur,
          backdropStyle,
        ]}
      >
        <Pressable
          accessibilityLabel="Dismiss sheet"
          disabled={disableBackdropDismiss}
          onPress={animatedDismiss}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      {/* Deeply Rounded Liquid Glass Sheet / Popup Surface */}
      <Animated.View
        testID="liquid-glass-sheet"
        style={[
          styles.sheetCard,
          isPopup ? styles.popupCard : styles.dockedSheet,
          glassSheet,
          {
            height: targetSheetHeight,
            maxHeight: maxSheetHeight,
            paddingBottom: isPopup ? 6 : Math.max(insets.bottom, 10),
            marginBottom: isPopup ? Math.max(insets.bottom, 14) : 0,
          },
          sheetAnimStyle,
        ]}
      >
        {!hideNativeHeader ? (
          /* Drag Handle + Header Gesture Zone */
          <GestureDetector gesture={panGesture}>
            <View>
              <View style={styles.grabberWrap}>
                <View
                  style={[
                    styles.grabber,
                    { backgroundColor: isDark ? 'rgba(255,255,255,0.28)' : 'rgba(15,23,42,0.20)' },
                  ]}
                />
              </View>

              <View style={[styles.headerRow, { borderBottomColor: theme.borderSubtle }]}>
                <LiquidGlassSurface
                  variant="pill"
                  isInteractive
                  style={[
                    styles.headerCircleBtn,
                    {
                      backgroundColor: theme.bgSurfaceAlt,
                      opacity: disableBackdropDismiss ? 0.45 : 1,
                    },
                  ]}
                >
                  <SpringPressable
                    accessibilityRole="button"
                    accessibilityLabel="Close"
                    disabled={disableBackdropDismiss}
                    onPress={animatedDismiss}
                    pressScale={0.9}
                    style={styles.headerCircleBtn}
                  >
                    <AppSymbol name="xmark" size={16} color={theme.textPrimary} weight="semibold" />
                  </SpringPressable>
                </LiquidGlassSurface>

                <AppText variant="cardTitle" style={styles.headerTitle} numberOfLines={1}>
                  {title}
                </AppText>

                {rightAction ? (
                  <SpringPressable
                    accessibilityRole="button"
                    accessibilityLabel={rightAction.accessibilityLabel}
                    disabled={rightAction.disabled}
                    onPress={rightAction.onPress}
                    pressScale={0.9}
                    style={[
                      styles.headerCircleBtn,
                      {
                        backgroundColor: theme.brandPrimary,
                        opacity: rightAction.disabled ? 0.45 : 1,
                      },
                    ]}
                  >
                    <AppSymbol
                      name={rightAction.icon}
                      size={16}
                      color={theme.textOnBrand}
                      weight="semibold"
                    />
                  </SpringPressable>
                ) : (
                  <View style={styles.headerSpacer} />
                )}
              </View>
            </View>
          </GestureDetector>
        ) : null}

        {/* Sheet Body */}
        <View style={styles.bodyWrap}>{children}</View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  iosRoot: {
    flex: 1,
  },
  overlayRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetCard: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    overflow: 'hidden',
    borderCurve: 'continuous',
  },
  popupCard: {
    width: '94%',
    borderRadius: 28,
  },
  dockedSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderBottomWidth: 0,
  },
  grabberWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  grabber: {
    width: 38,
    height: 4.5,
    borderRadius: 3,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  headerCircleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
  },
  headerSpacer: {
    width: 44,
  },
  bodyWrap: {
    flex: 1,
    minHeight: 0,
  },
});
