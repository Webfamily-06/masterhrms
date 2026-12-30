import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image } from 'expo-image';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';
import { AppText } from '@/components/ui/app-text';
import { AppSymbol } from '@/components/ui/app-symbol';
import { Radius } from '@/theme/tokens';

const OTTER_IMG = require('@/assets/error-otter/otter.webp');
const OTTER_IRIS_IMG = require('@/assets/error-otter/otter-iris.webp');

// Exact normalized eye socket coordinates of otter.webp (835 x 1624)
const EYE_SOCKETS = [
  { key: 'left', leftPct: 0.3161, topPct: 0.2443 },
  { key: 'right', leftPct: 0.6828, topPct: 0.2448 },
] as const;

const OTTER_ASPECT = 835 / 1624;

export interface CompassOtterStageProps {
  code?: string;
  height?: number;
  hopSignal?: number;
}

/**
 * Interactive sunlit honey studio stage with layered 3D-styled error numerals and the
 * animated Compass Otter explorer (live iris gaze tracking on tap + idle glances,
 * natural eyelid blinking, and joy hop on CTA tap).
 *
 * Uses flat sunlit studio color bands and timer-driven React Native Animated transitions
 * gated by system reduced-motion preferences.
 */
export function CompassOtterStage({
  code = '404',
  height = 280,
  hopSignal = 0,
}: CompassOtterStageProps) {
  const [stageSize, setStageSize] = useState({ width: 320, height });
  const [reduceMotion, setReduceMotion] = useState(false);

  const gazeX = useRef(new Animated.Value(0)).current;
  const gazeY = useRef(new Animated.Value(0)).current;
  const blinkVal = useRef(new Animated.Value(0)).current;
  const hopY = useRef(new Animated.Value(0)).current;
  const leanDeg = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduceMotion(Boolean(enabled));
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (enabled) => {
      setReduceMotion(Boolean(enabled));
    });
    return () => {
      active = false;
      sub?.remove?.();
    };
  }, []);

  // Joy hop reaction whenever primary CTA increments hopSignal
  useEffect(() => {
    if (hopSignal <= 0 || reduceMotion) return;
    Animated.sequence([
      Animated.parallel([
        Animated.timing(hopY, {
          toValue: -14,
          duration: 130,
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.spring(gazeX, { toValue: 0, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.spring(gazeY, { toValue: -1, useNativeDriver: USE_NATIVE_DRIVER }),
      ]),
      Animated.spring(hopY, {
        toValue: 0,
        friction: 5,
        tension: 120,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();
  }, [hopSignal, reduceMotion, hopY, gazeX, gazeY]);

  // Natural randomized blink + gentle idle gaze loop (cleaned up cleanly on unmount)
  useEffect(() => {
    if (reduceMotion) return;
    let mounted = true;
    let blinkTimer: ReturnType<typeof setTimeout> | null = null;
    let gazeTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleBlink = () => {
      blinkTimer = setTimeout(() => {
        if (!mounted) return;
        Animated.sequence([
          Animated.timing(blinkVal, {
            toValue: 1,
            duration: 75,
            easing: Easing.in(Easing.quad),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
          Animated.delay(35),
          Animated.timing(blinkVal, {
            toValue: 0,
            duration: 120,
            easing: Easing.out(Easing.quad),
            useNativeDriver: USE_NATIVE_DRIVER,
          }),
        ]).start(() => {
          if (mounted) scheduleBlink();
        });
      }, 2600 + Math.random() * 2800);
    };

    const idlePoints = [
      { x: 0, y: 0.7 }, // glance down at treasure map
      { x: -0.65, y: -0.15 }, // peek left
      { x: 0, y: 0 }, // look at viewer
      { x: 0.65, y: -0.2 }, // peek right
      { x: 0.15, y: 0.65 }, // inspect map again
    ];
    let stepIdx = 0;

    const scheduleIdleGaze = () => {
      gazeTimer = setTimeout(() => {
        if (!mounted) return;
        const pt = idlePoints[stepIdx % idlePoints.length];
        stepIdx += 1;
        Animated.parallel([
          Animated.spring(gazeX, { toValue: pt.x, friction: 8, tension: 65, useNativeDriver: USE_NATIVE_DRIVER }),
          Animated.spring(gazeY, { toValue: pt.y, friction: 8, tension: 65, useNativeDriver: USE_NATIVE_DRIVER }),
          Animated.spring(leanDeg, { toValue: pt.x * 1.6, friction: 9, tension: 50, useNativeDriver: USE_NATIVE_DRIVER }),
        ]).start();
        scheduleIdleGaze();
      }, 2400 + Math.random() * 1400);
    };

    scheduleBlink();
    scheduleIdleGaze();

    return () => {
      mounted = false;
      if (blinkTimer) clearTimeout(blinkTimer);
      if (gazeTimer) clearTimeout(gazeTimer);
    };
  }, [reduceMotion, blinkVal, gazeX, gazeY, leanDeg]);

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height: h } = e.nativeEvent.layout;
    if (width > 0 && h > 0) {
      setStageSize({ width, height: h });
    }
  }, []);

  const handleStageTap = useCallback(
    (e: GestureResponderEvent) => {
      if (reduceMotion) return;
      const { locationX, locationY } = e.nativeEvent;
      const nx = Math.max(-1, Math.min(1, (locationX / Math.max(1, stageSize.width) - 0.5) * 2.2));
      const ny = Math.max(-1, Math.min(1, (locationY / Math.max(1, stageSize.height) - 0.4) * 2.2));
      Animated.parallel([
        Animated.spring(gazeX, { toValue: nx, friction: 7, tension: 110, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.spring(gazeY, { toValue: ny, friction: 7, tension: 110, useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.spring(leanDeg, { toValue: nx * 2.1, friction: 8, tension: 70, useNativeDriver: USE_NATIVE_DRIVER }),
      ]).start();
    },
    [reduceMotion, stageSize, gazeX, gazeY, leanDeg]
  );

  const otterHeight = Math.round(height * 0.88);
  const otterWidth = Math.round(otterHeight * OTTER_ASPECT);
  const eyeW = otterWidth * 0.168;
  const eyeH = otterHeight * 0.078;
  const irisSize = eyeH * 0.86;
  const maxShiftX = eyeW * 0.18;
  const maxShiftY = eyeH * 0.14;

  const translateIrisX = gazeX.interpolate({
    inputRange: [-1, 1],
    outputRange: [-maxShiftX, maxShiftX],
  });
  const translateIrisY = gazeY.interpolate({
    inputRange: [-1, 1],
    outputRange: [-maxShiftY, maxShiftY],
  });
  const lidTranslateY = blinkVal.interpolate({
    inputRange: [0, 1],
    outputRange: [-eyeH, 0],
  });
  const bodyRotate = leanDeg.interpolate({
    inputRange: [-3, 3],
    outputRange: ['-3deg', '3deg'],
  });
  const codeParallaxX = gazeX.interpolate({
    inputRange: [-1, 1],
    outputRange: [8, -8],
  });

  const normalizedCode = (code || '404').slice(0, 4).toUpperCase();
  const codeFontSize = Math.round(
    Math.min(height * 0.5, (stageSize.width * 0.86) / Math.max(normalizedCode.length * 0.62, 1.5))
  );

  return (
    <Pressable
      onPress={handleStageTap}
      onLayout={handleLayout}
      accessibilityRole="image"
      accessibilityLabel={`Compass Otter explorer standing in front of ${normalizedCode}. Tap to catch its attention.`}
      style={[styles.stageContainer, { height }]}
    >
      {/* Layered sunlit honey studio bands (flat colours, zero decorative gradients) */}
      <View pointerEvents="none" style={styles.skyBandTop} />
      <View pointerEvents="none" style={styles.skyBandMid} />
      <View pointerEvents="none" style={styles.skyBandLower} />
      <View pointerEvents="none" style={styles.studioFloor} />
      <View pointerEvents="none" style={styles.sunGlowOval} />

      {/* Layered 3D-styled cream status numerals behind the otter */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.codeLayer,
          { transform: [{ translateX: codeParallaxX }] },
        ]}
      >
        {/* Depth extrusion back-shadow */}
        <AppText
          style={[
            styles.codeText,
            styles.codeDepthShadow,
            { fontSize: codeFontSize, lineHeight: Math.round(codeFontSize * 1.04) },
          ]}
        >
          {normalizedCode}
        </AppText>
        {/* Soft pillow bevel mid-layer */}
        <AppText
          style={[
            styles.codeText,
            styles.codeBevelMid,
            { fontSize: codeFontSize, lineHeight: Math.round(codeFontSize * 1.04) },
          ]}
        >
          {normalizedCode}
        </AppText>
        {/* Front warm ivory face */}
        <AppText
          style={[
            styles.codeText,
            styles.codeFront,
            { fontSize: codeFontSize, lineHeight: Math.round(codeFontSize * 1.04) },
          ]}
        >
          {normalizedCode}
        </AppText>
      </Animated.View>

      {/* Animated Otter Explorer + Precision Eye Sockets */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.otterAnchor,
          {
            width: otterWidth,
            height: otterHeight,
            transform: [{ translateY: hopY }, { rotate: bodyRotate }],
          },
        ]}
      >
        <View
          style={[
            styles.contactShadow,
            {
              width: otterWidth * 0.78,
              height: Math.max(8, Math.round(otterHeight * 0.042)),
            },
          ]}
        />
        <Image
          source={OTTER_IMG}
          style={{ width: otterWidth, height: otterHeight }}
          contentFit="contain"
        />

        {EYE_SOCKETS.map((eye) => {
          const left = otterWidth * eye.leftPct - eyeW / 2;
          const top = otterHeight * eye.topPct - eyeH / 2;
          return (
            <View
              key={eye.key}
              style={[
                styles.eyeSocket,
                {
                  left,
                  top,
                  width: eyeW,
                  height: eyeH,
                  borderRadius: eyeH / 2,
                },
              ]}
            >
              <Animated.View
                style={[
                  styles.irisTrack,
                  {
                    transform: [{ translateX: translateIrisX }, { translateY: translateIrisY }],
                  },
                ]}
              >
                <View
                  style={[
                    styles.irisDisc,
                    {
                      width: irisSize,
                      height: irisSize,
                      borderRadius: irisSize / 2,
                    },
                  ]}
                >
                  <Image
                    source={OTTER_IRIS_IMG}
                    style={{ width: irisSize, height: irisSize }}
                    contentFit="cover"
                  />
                  <View
                    style={[
                      styles.pupil,
                      {
                        width: irisSize * 0.54,
                        height: irisSize * 0.54,
                        borderRadius: (irisSize * 0.54) / 2,
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.catchlightMain,
                      {
                        width: Math.max(2.5, irisSize * 0.25),
                        height: Math.max(2.5, irisSize * 0.22),
                        borderRadius: irisSize * 0.14,
                        top: irisSize * 0.17,
                        left: irisSize * 0.21,
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.catchlightFill,
                      {
                        width: Math.max(1.5, irisSize * 0.11),
                        height: Math.max(1.5, irisSize * 0.11),
                        borderRadius: irisSize * 0.08,
                        bottom: irisSize * 0.2,
                        right: irisSize * 0.22,
                      },
                    ]}
                  />
                </View>
              </Animated.View>

              {/* Animated upper eyelid shutter */}
              <Animated.View
                style={[
                  styles.eyelidShutter,
                  {
                    height: eyeH,
                    transform: [{ translateY: lidTranslateY }],
                  },
                ]}
              />
            </View>
          );
        })}
      </Animated.View>
    </Pressable>
  );
}

export interface CompassOtterErrorViewProps {
  code?: string;
  badge?: string;
  headline: string;
  subcopy: string;
  primaryLabel?: string;
  onPrimaryPress?: () => void;
  primaryLoading?: boolean;
  secondaryLabel?: string;
  onSecondaryPress?: () => void;
  variant?: 'full' | 'compact';
  children?: React.ReactNode;
}

export function CompassOtterErrorView({
  code = '404',
  badge,
  headline,
  subcopy,
  primaryLabel,
  onPrimaryPress,
  primaryLoading = false,
  secondaryLabel,
  onSecondaryPress,
  variant = 'full',
  children,
}: CompassOtterErrorViewProps) {
  const [hopSignal, setHopSignal] = useState(0);

  const handlePrimary = () => {
    setHopSignal((n) => n + 1);
    if (onPrimaryPress) {
      setTimeout(() => onPrimaryPress(), 160);
    }
  };

  if (variant === 'compact') {
    return (
      <View style={styles.compactCard}>
        <CompassOtterStage code={code} height={156} hopSignal={hopSignal} />
        <View style={styles.compactBody}>
          {badge ? (
            <View style={styles.badgePill}>
              <AppText variant="captionSemiBold" style={styles.badgeText}>
                {badge}
              </AppText>
            </View>
          ) : null}
          <AppText variant="cardTitle" style={styles.headlineCompact}>
            {headline}
          </AppText>
          <AppText variant="caption" style={styles.subcopyCompact} selectable>
            {subcopy}
          </AppText>
          {primaryLabel && onPrimaryPress ? (
            <Pressable
              onPress={handlePrimary}
              disabled={primaryLoading}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.primaryCta,
                styles.primaryCtaCompact,
                pressed && styles.primaryCtaPressed,
              ]}
            >
              <AppSymbol name="arrow.clockwise" size={15} color="#FFFFFF" weight="semibold" />
              <AppText variant="bodySemiBold" color="#FFFFFF">
                {primaryLoading ? 'Please wait...' : primaryLabel}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.fullRoot}>
      {/* Brand header strip on honey backdrop */}
      <View style={styles.fullHeader}>
        <View style={styles.brandRow}>
          <View style={styles.compassBadge}>
            <View style={styles.compassNeedleTop} />
            <View style={styles.compassNeedleBottom} />
          </View>
          <AppText variant="h3" style={styles.brandTitle}>
            MasterHRMS
          </AppText>
        </View>
        {badge ? (
          <View style={styles.headerPill}>
            <AppText variant="captionSemiBold" style={styles.headerPillText}>
              {badge}
            </AppText>
          </View>
        ) : null}
      </View>

      {/* Main animated Compass Otter stage */}
      <CompassOtterStage code={code} height={296} hopSignal={hopSignal} />

      {/* Bottom copy & actions on white studio floor */}
      <View style={styles.copySection}>
        <AppText variant="h2" style={styles.headlineFull}>
          {headline}
        </AppText>
        <AppText variant="body" style={styles.subcopyFull} selectable>
          {subcopy}
        </AppText>

        <View style={styles.actionsWrap}>
          {primaryLabel && onPrimaryPress ? (
            <Pressable
              onPress={handlePrimary}
              disabled={primaryLoading}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.primaryCta,
                pressed && styles.primaryCtaPressed,
              ]}
            >
              <AppSymbol name="chevron.left" size={16} color="#FFFFFF" weight="bold" />
              <AppText variant="bodySemiBold" color="#FFFFFF">
                {primaryLoading ? 'Please wait...' : primaryLabel}
              </AppText>
            </Pressable>
          ) : null}

          {secondaryLabel && onSecondaryPress ? (
            <Pressable
              onPress={onSecondaryPress}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.secondaryCta,
                pressed && { opacity: 0.78 },
              ]}
            >
              <AppText variant="bodySemiBold" style={styles.secondaryCtaText}>
                {secondaryLabel}
              </AppText>
            </Pressable>
          ) : null}
        </View>

        {children ? <View style={styles.extraSlot}>{children}</View> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stageContainer: {
    width: '100%',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'flex-end',
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
  },
  skyBandTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '32%',
    backgroundColor: '#F0C968',
  },
  skyBandMid: {
    position: 'absolute',
    top: '30%',
    left: 0,
    right: 0,
    height: '24%',
    backgroundColor: '#F5DA90',
  },
  skyBandLower: {
    position: 'absolute',
    top: '52%',
    left: 0,
    right: 0,
    height: '22%',
    backgroundColor: '#FCF4DF',
  },
  studioFloor: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '28%',
    backgroundColor: '#FFFFFF',
  },
  sunGlowOval: {
    position: 'absolute',
    top: '8%',
    width: '74%',
    height: '46%',
    borderRadius: 999,
    backgroundColor: 'rgba(255, 246, 214, 0.56)',
  },
  codeLayer: {
    position: 'absolute',
    top: '14%',
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeText: {
    fontWeight: '900',
    letterSpacing: -3,
    textAlign: 'center',
  },
  codeDepthShadow: {
    position: 'absolute',
    color: 'rgba(138, 95, 24, 0.22)',
    transform: [{ translateY: 7 }],
  },
  codeBevelMid: {
    position: 'absolute',
    color: '#EAD5A7',
    transform: [{ translateY: 3 }],
  },
  codeFront: {
    color: '#FFF9EE',
  },
  otterAnchor: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: 8,
  },
  contactShadow: {
    position: 'absolute',
    bottom: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(92, 61, 22, 0.24)',
  },
  eyeSocket: {
    position: 'absolute',
    backgroundColor: '#F3EAE0',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  irisTrack: {
    position: 'absolute',
    inset: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  irisDisc: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pupil: {
    position: 'absolute',
    backgroundColor: '#180E08',
  },
  catchlightMain: {
    position: 'absolute',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
  },
  catchlightFill: {
    position: 'absolute',
    backgroundColor: 'rgba(255, 255, 255, 0.58)',
  },
  eyelidShutter: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    backgroundColor: '#78533B',
    borderBottomWidth: 1.5,
    borderBottomColor: '#2A190E',
  },
  fullRoot: {
    flex: 1,
    width: '100%',
    backgroundColor: '#FFFFFF',
  },
  fullHeader: {
    width: '100%',
    backgroundColor: '#F0C968',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  compassBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#2A2012',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F6DD98',
  },
  compassNeedleTop: {
    width: 4,
    height: 6,
    backgroundColor: '#C45D14',
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
  },
  compassNeedleBottom: {
    width: 4,
    height: 6,
    backgroundColor: '#2A2012',
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  brandTitle: {
    color: '#2A2012',
    letterSpacing: -0.4,
  },
  headerPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(42, 32, 18, 0.12)',
  },
  headerPillText: {
    color: '#2A2012',
  },
  copySection: {
    flex: 1,
    width: '100%',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: 28,
    gap: 10,
  },
  headlineFull: {
    color: '#19140D',
    textAlign: 'center',
    letterSpacing: -0.6,
  },
  subcopyFull: {
    color: '#6E655B',
    textAlign: 'center',
    maxWidth: 340,
    lineHeight: 22,
  },
  actionsWrap: {
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
  },
  primaryCta: {
    minHeight: 48,
    minWidth: 180,
    paddingHorizontal: 22,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: '#EC8429',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#C45D14',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 4,
  },
  primaryCtaCompact: {
    minHeight: 44,
    minWidth: 148,
    marginTop: 6,
  },
  primaryCtaPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.97 }],
  },
  secondaryCta: {
    minHeight: 44,
    minWidth: 160,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderCurve: 'continuous',
    backgroundColor: '#FFF9EC',
    borderWidth: 1,
    borderColor: '#E5CFA0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryCtaText: {
    color: '#2A2012',
  },
  extraSlot: {
    width: '100%',
    maxWidth: 380,
    marginTop: 8,
    gap: 10,
  },
  compactCard: {
    width: '100%',
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: '#EAD5A6',
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  compactBody: {
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 18,
    gap: 6,
  },
  badgePill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#FFF3D4',
    borderWidth: 1,
    borderColor: '#E8C57B',
  },
  badgeText: {
    color: '#9B450C',
  },
  headlineCompact: {
    color: '#19140D',
    textAlign: 'center',
  },
  subcopyCompact: {
    color: '#6E655B',
    textAlign: 'center',
    maxWidth: 300,
    lineHeight: 19,
  },
});
