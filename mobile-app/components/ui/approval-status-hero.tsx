import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { LiquidGlassSurface } from '@/components/ui/liquid-glass';
import { useAppTheme } from '@/hooks/use-app-theme';
import { CallSurfaceTokens, DarkTheme, LightTheme, Radius } from '@/theme/tokens';
import { impactLight, impactMedium } from '@/utils/haptics';

export type ApprovalVisualState = 'approved' | 'pending' | 'rejected';

interface ApprovalStatusHeroProps {
  state: ApprovalVisualState;
  /** Optional stamp label override (defaults to APPROVED / REJECTED; hidden on pending). */
  stampLabel?: string;
  /** Shows the carved top-right concave notch & interactive iOS 26 Liquid Glass close button. */
  onClose?: () => void;
  closeDisabled?: boolean;
  /** Compact height when embedded inside a scrollable form sheet. */
  compact?: boolean;
  /** Optional trigger key to replay entrance/stamp animation when transitioning state. */
  animationKey?: string | number;
}

const STATE_PALETTE: Record<
  ApprovalVisualState,
  {
    orbLight: string;
    orbMid: string;
    orbDeep: string;
    orbGlow: string;
    badgeBg: string;
    stampColor: string;
    closeTint: string;
    defaultStamp: string;
  }
> = {
  rejected: {
    orbLight: '#FF6B9E',
    orbMid: '#FF1766',
    orbDeep: '#D90B52',
    orbGlow: 'rgba(255, 23, 102, 0.28)',
    badgeBg: '#FF1766',
    stampColor: '#E11D48',
    closeTint: '#D91B60',
    defaultStamp: 'REJECTED',
  },
  pending: {
    orbLight: '#FFA64D',
    orbMid: '#FF6B00',
    orbDeep: '#E04800',
    orbGlow: 'rgba(255, 107, 0, 0.28)',
    badgeBg: '#FF5C00',
    stampColor: '#EA580C',
    closeTint: '#D91B60',
    defaultStamp: 'PENDING',
  },
  approved: {
    orbLight: '#4ADE80',
    orbMid: '#10B981',
    orbDeep: '#047857',
    orbGlow: 'rgba(16, 185, 129, 0.28)',
    badgeBg: '#10B981',
    stampColor: '#059669',
    closeTint: '#059669',
    defaultStamp: 'APPROVED',
  },
};

/**
 * Reanimated 4 + SVG recreation of the floating Application Status hero stage:
 * - Soft tonal stage with carved concave top-right close notch (`UIGlassEffect` interactive close button)
 * - Radial luminous halo orb with breathing ambient glow
 * - 3-sheet fanned white document stack with staggered spring fan-out
 * - Floating tilted status badge (× / hourglass / checkmark)
 * - Elastic rubber ink-stamp slam (`REJECTED` / `APPROVED`) with tactile haptic hit
 */
export function ApprovalStatusHero({
  state,
  stampLabel,
  onClose,
  closeDisabled = false,
  compact = false,
  animationKey,
}: ApprovalStatusHeroProps) {
  const theme = useAppTheme();
  const reducedMotion = useReducedMotion();
  const isDark = theme.mode === 'dark';
  const pal = STATE_PALETTE[state];
  const showStamp = state === 'rejected' || state === 'approved';
  const effectiveStamp = stampLabel || pal.defaultStamp;

  // Shared values aligned with `.reanimate/approval-status/spec.md`
  const orbScale = useSharedValue(reducedMotion ? 1 : 0.72);
  const orbOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const orbBreath = useSharedValue(1);

  const backY = useSharedValue(reducedMotion ? 0 : 22);
  const backOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const backRot = useSharedValue(reducedMotion ? -10 : 0);

  const midY = useSharedValue(reducedMotion ? 0 : 20);
  const midOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const midRot = useSharedValue(reducedMotion ? -4 : 0);

  const frontY = useSharedValue(reducedMotion ? 0 : 18);
  const frontOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const frontRot = useSharedValue(reducedMotion ? 2 : 0);
  const floatY = useSharedValue(0);

  const badgeScale = useSharedValue(reducedMotion ? 1 : 0.35);
  const badgeOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const badgeRot = useSharedValue(reducedMotion ? (state === 'pending' ? 10 : -11) : -24);
  const badgePulse = useSharedValue(1);

  const stampScale = useSharedValue(reducedMotion ? 1 : 1.9);
  const stampOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const stampRot = useSharedValue(reducedMotion ? -8 : -16);

  useEffect(() => {
    const targetBadgeRot = state === 'pending' ? 10 : -11;
    if (reducedMotion) {
      orbScale.set(1);
      orbOpacity.set(1);
      orbBreath.set(1);
      backY.set(0);
      backOpacity.set(1);
      backRot.set(-10);
      midY.set(0);
      midOpacity.set(1);
      midRot.set(-4);
      frontY.set(0);
      frontOpacity.set(1);
      frontRot.set(2);
      floatY.set(0);
      badgeScale.set(1);
      badgeOpacity.set(1);
      badgeRot.set(targetBadgeRot);
      badgePulse.set(1);
      stampScale.set(1);
      stampOpacity.set(1);
      stampRot.set(-8);
      return;
    }

    // Reset before replay
    orbScale.set(0.72);
    orbOpacity.set(0);
    orbBreath.set(1);
    backY.set(22);
    backOpacity.set(0);
    backRot.set(0);
    midY.set(20);
    midOpacity.set(0);
    midRot.set(0);
    frontY.set(18);
    frontOpacity.set(0);
    frontRot.set(0);
    floatY.set(0);
    badgeScale.set(0.35);
    badgeOpacity.set(0);
    badgeRot.set(-24);
    badgePulse.set(1);
    stampScale.set(1.9);
    stampOpacity.set(0);
    stampRot.set(-16);

    const easeOutExpo = Easing.bezier(0.16, 1, 0.3, 1);

    // 1. Halo orb bloom (t=70ms) + ambient breathing loop
    orbOpacity.set(withDelay(70, withTiming(1, { duration: 320, easing: easeOutExpo })));
    orbScale.set(withDelay(70, withSpring(1, { stiffness: 280, damping: 18, mass: 1 })));
    orbBreath.set(
      withDelay(
        600,
        withRepeat(
          withSequence(
            withTiming(1.038, { duration: 1600, easing: Easing.inOut(Easing.ease) }),
            withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.ease) })
          ),
          -1,
          false
        )
      )
    );

    // 2. Fanned 3-sheet paper stack (stagger +65ms)
    backOpacity.set(withDelay(130, withTiming(1, { duration: 320, easing: easeOutExpo })));
    backY.set(withDelay(130, withTiming(0, { duration: 420, easing: easeOutExpo })));
    backRot.set(withDelay(130, withTiming(-10, { duration: 440, easing: easeOutExpo })));

    midOpacity.set(withDelay(195, withTiming(1, { duration: 320, easing: easeOutExpo })));
    midY.set(withDelay(195, withTiming(0, { duration: 420, easing: easeOutExpo })));
    midRot.set(withDelay(195, withTiming(-4, { duration: 440, easing: easeOutExpo })));

    frontOpacity.set(withDelay(260, withTiming(1, { duration: 320, easing: easeOutExpo })));
    frontY.set(withDelay(260, withTiming(0, { duration: 420, easing: easeOutExpo })));
    frontRot.set(withDelay(260, withTiming(2, { duration: 440, easing: easeOutExpo })));

    if (state === 'pending') {
      floatY.set(
        withDelay(
          700,
          withRepeat(
            withSequence(
              withTiming(-3.5, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
              withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.ease) })
            ),
            -1,
            false
          )
        )
      );
    }

    // 3. Tilted status corner tile (t=340ms)
    badgeOpacity.set(withDelay(340, withTiming(1, { duration: 220 })));
    badgeScale.set(withDelay(340, withSpring(1, { stiffness: 420, damping: 16, mass: 0.9 })));
    badgeRot.set(withDelay(340, withSpring(targetBadgeRot, { stiffness: 360, damping: 18 })));

    if (state === 'pending') {
      badgePulse.set(
        withDelay(
          850,
          withRepeat(
            withSequence(
              withTiming(1.09, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
              withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.ease) })
            ),
            -1,
            false
          )
        )
      );
    }

    // 4. Rubber ink-stamp slam (t=450ms) + tactile haptic impact
    let hapticTimer: ReturnType<typeof setTimeout> | null = null;
    if (showStamp) {
      stampOpacity.set(withDelay(450, withTiming(1, { duration: 150 })));
      stampScale.set(withDelay(450, withSpring(1, { stiffness: 460, damping: 18, mass: 0.95 })));
      stampRot.set(withDelay(450, withSpring(-8, { stiffness: 420, damping: 18 })));
      hapticTimer = setTimeout(() => {
        void impactMedium();
      }, 490);
    }

    return () => {
      if (hapticTimer) clearTimeout(hapticTimer);
    };
  }, [
    animationKey,
    backOpacity,
    backRot,
    backY,
    badgeOpacity,
    badgePulse,
    badgeRot,
    badgeScale,
    floatY,
    frontOpacity,
    frontRot,
    frontY,
    midOpacity,
    midRot,
    midY,
    orbBreath,
    orbOpacity,
    orbScale,
    reducedMotion,
    showStamp,
    stampOpacity,
    stampRot,
    stampScale,
    state,
  ]);

  const orbStyle = useAnimatedStyle(() => ({
    opacity: orbOpacity.get(),
    transform: [{ scale: orbScale.get() * orbBreath.get() }],
  }));

  const backSheetStyle = useAnimatedStyle(() => ({
    opacity: backOpacity.get(),
    transform: [
      { translateX: -12 },
      { translateY: backY.get() + floatY.get() * 0.5 },
      { rotate: `${backRot.get()}deg` },
    ],
  }));

  const midSheetStyle = useAnimatedStyle(() => ({
    opacity: midOpacity.get(),
    transform: [
      { translateX: -4 },
      { translateY: midY.get() + floatY.get() * 0.75 },
      { rotate: `${midRot.get()}deg` },
    ],
  }));

  const frontSheetStyle = useAnimatedStyle(() => ({
    opacity: frontOpacity.get(),
    transform: [
      { translateX: 4 },
      { translateY: frontY.get() + floatY.get() },
      { rotate: `${frontRot.get()}deg` },
    ],
  }));

  const badgeAnimStyle = useAnimatedStyle(() => ({
    opacity: badgeOpacity.get(),
    transform: [
      { scale: badgeScale.get() * badgePulse.get() },
      { rotate: `${badgeRot.get()}deg` },
    ],
  }));

  const stampAnimStyle = useAnimatedStyle(() => ({
    opacity: stampOpacity.get(),
    transform: [{ scale: stampScale.get() }, { rotate: `${stampRot.get()}deg` }],
  }));

  const stageHeight = compact ? 174 : 212;
  const stageScale = compact ? 0.86 : 1;
  const [stageWidth, setStageWidth] = useState(0);

  return (
    <View style={[styles.stageOuter, { height: stageHeight }]}>
      {/* Soft tonal inner stage matching the uploaded reference card */}
      <View
        onLayout={(e) => {
          const w = Math.ceil(e.nativeEvent.layout.width);
          if (w > 0) setStageWidth((prev) => (prev === w ? prev : w));
        }}
        style={[
          styles.stageBg,
          {
            backgroundColor: isDark ? 'rgba(255, 255, 255, 0.05)' : '#F5F6FA',
            borderColor: isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(15, 23, 42, 0.04)',
          },
        ]}
      >
        {stageWidth > 0 ? (
          <Svg
            width={stageWidth}
            height={stageHeight}
            viewBox="0 0 340 212"
            preserveAspectRatio="none"
            style={StyleSheet.absoluteFill}
          >
            <Defs>
              <LinearGradient id="heroStageFade" x1="0%" y1="0%" x2="0%" y2="100%">
                <Stop
                  offset="0%"
                  stopColor={isDark ? '#1D2130' : '#F3F4F8'}
                  stopOpacity={isDark ? 0.72 : 0.92}
                />
                <Stop
                  offset="100%"
                  stopColor={isDark ? DarkTheme.bgSurface : LightTheme.bgSurface}
                  stopOpacity={isDark ? 0.15 : 0.04}
                />
              </LinearGradient>
            </Defs>
            <Rect x={0} y={0} width={340} height={212} fill="url(#heroStageFade)" />
          </Svg>
        ) : null}
      </View>

      {/* Carved Concave Corner Notch + Interactive Apple UIGlassEffect Close Button */}
      {onClose ? (
        <View
          style={[
            styles.closeNotchBay,
            { backgroundColor: isDark ? 'rgba(18, 20, 28, 0.85)' : LightTheme.bgSurface },
          ]}
        >
          <LiquidGlassSurface
            variant="pill"
            glassEffectStyle="regular"
            isInteractive
            style={[
              styles.closeCircle,
              {
                borderColor: isDark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.08)',
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              disabled={closeDisabled}
              onPress={() => {
                void impactLight();
                onClose();
              }}
              style={[styles.closeHit, { opacity: closeDisabled ? 0.45 : 1 }]}
            >
              <AppSymbol name="xmark" size={14} color={pal.closeTint} weight="semibold" />
            </Pressable>
          </LiquidGlassSurface>
        </View>
      ) : null}

      {/* Centered Animated 3-Layer Emblem */}
      <View style={[styles.emblemWrap, { transform: [{ scale: stageScale }] }]}>
        {/* Layer 1: Luminous Radial Halo Orb */}
        <Animated.View
          style={[
            styles.orbWrap,
            { boxShadow: `0px 12px 28px ${pal.orbGlow}` },
            orbStyle,
          ]}
        >
          <Svg width={136} height={136} viewBox="0 0 136 136">
            <Defs>
              <RadialGradient id={`orbGrad-${state}`} cx="42%" cy="32%" r="65%">
                <Stop offset="0%" stopColor={pal.orbLight} stopOpacity={1} />
                <Stop offset="58%" stopColor={pal.orbMid} stopOpacity={1} />
                <Stop offset="100%" stopColor={pal.orbDeep} stopOpacity={0.96} />
              </RadialGradient>
            </Defs>
            <Circle cx={68} cy={68} r={62} fill={`url(#orbGrad-${state})`} />
            <Circle
              cx={68}
              cy={68}
              r={61}
              fill="none"
              stroke="rgba(255,255,255,0.34)"
              strokeWidth={1.5}
            />
          </Svg>
        </Animated.View>

        {/* Layer 2: Fanned 3-Sheet Stacked Paper Cards */}
        <View style={styles.docsAnchor}>
          <Animated.View style={[styles.docSheet, styles.docSheetBack, backSheetStyle]} />
          <Animated.View style={[styles.docSheet, styles.docSheetMid, midSheetStyle]} />
          <Animated.View style={[styles.docSheet, styles.docSheetFront, frontSheetStyle]}>
            {/* Crisp mini document skeleton lines matching screenshot */}
            <View style={styles.docTopRow}>
              <View style={styles.docAvatar} />
              <View style={styles.docHeaderLines}>
                <View style={[styles.docLine, { width: 34, height: 5 }]} />
                <View style={[styles.docLine, { width: 22, height: 4, opacity: 0.65 }]} />
              </View>
            </View>
            <View style={styles.docBlock} />
            <View style={styles.docBodyLines}>
              <View style={[styles.docLine, { width: '92%' }]} />
              <View style={[styles.docLine, { width: '76%' }]} />
              <View style={[styles.docLine, { width: '58%' }]} />
            </View>
          </Animated.View>

          {/* Layer 3a: Tilted Corner Status Badge Tile */}
          <Animated.View
            style={[
              styles.cornerBadge,
              state === 'pending' ? styles.cornerBadgeBottomRight : styles.cornerBadgeLeft,
              {
                backgroundColor: pal.badgeBg,
                boxShadow: `0px 6px 14px ${pal.orbGlow}`,
              },
              badgeAnimStyle,
            ]}
          >
            {state === 'pending' ? (
              <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M6 3h12M6 21h12M7.5 3v4.2c0 1.4.7 2.7 1.8 3.5L12 12l-2.7 1.3c-1.1.8-1.8 2.1-1.8 3.5V21M16.5 3v4.2c0 1.4-.7 2.7-1.8 3.5L12 12l2.7 1.3c1.1.8 1.8 2.1 1.8 3.5V21"
                  stroke={CallSurfaceTokens.onDark}
                  strokeWidth={2.3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            ) : state === 'approved' ? (
              <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M5 13l4.5 4.5L19 7.5"
                  stroke={CallSurfaceTokens.onDark}
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            ) : (
              <Svg width={13} height={13} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M6.5 6.5l11 11M17.5 6.5l-11 11"
                  stroke={CallSurfaceTokens.onDark}
                  strokeWidth={3}
                  strokeLinecap="round"
                />
              </Svg>
            )}
          </Animated.View>

          {/* Layer 3b: Angled Rubber Ink-Stamp (REJECTED / APPROVED) */}
          {showStamp ? (
            <Animated.View
              style={[
                styles.stampPill,
                {
                  borderColor: pal.stampColor,
                  backgroundColor: 'rgba(255, 255, 255, 0.96)',
                },
                stampAnimStyle,
              ]}
            >
              <View style={[styles.stampInnerBorder, { borderColor: pal.stampColor }]}>
                <AppText
                  variant="micro"
                  color={pal.stampColor}
                  style={styles.stampText}
                  numberOfLines={1}
                >
                  {effectiveStamp}
                </AppText>
              </View>
            </Animated.View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stageOuter: {
    width: '100%',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageBg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  closeNotchBay: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 54,
    height: 54,
    borderBottomLeftRadius: 26,
    borderTopRightRadius: 24,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  closeCircle: {
    width: 38,
    height: 38,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeHit: {
    width: 38,
    height: 38,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emblemWrap: {
    width: 176,
    height: 158,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbWrap: {
    position: 'absolute',
    width: 124,
    height: 124,
    borderRadius: 62,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docsAnchor: {
    width: 112,
    height: 118,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },
  docSheet: {
    position: 'absolute',
    backgroundColor: LightTheme.bgSurface,
    borderRadius: 10,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(15, 23, 42, 0.08)',
    boxShadow: '0px 6px 14px rgba(15, 23, 42, 0.12)',
  },
  docSheetBack: {
    width: 72,
    height: 94,
    backgroundColor: LightTheme.bgCanvas,
  },
  docSheetMid: {
    width: 76,
    height: 100,
    backgroundColor: '#FCFDFE',
  },
  docSheetFront: {
    width: 82,
    height: 106,
    padding: 10,
    gap: 8,
    justifyContent: 'flex-start',
  },
  docTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  docAvatar: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#E8ECF2',
  },
  docHeaderLines: {
    gap: 4,
    flex: 1,
  },
  docBlock: {
    width: '100%',
    height: 22,
    borderRadius: 5,
    backgroundColor: '#F1F4F9',
  },
  docBodyLines: {
    gap: 4,
  },
  docLine: {
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E5E9F0',
  },
  cornerBadge: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 8,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.85)',
    zIndex: 8,
  },
  cornerBadgeLeft: {
    left: 2,
    top: 30,
  },
  cornerBadgeBottomRight: {
    right: 2,
    bottom: 6,
  },
  stampPill: {
    position: 'absolute',
    right: -8,
    bottom: 8,
    padding: 2,
    borderRadius: 5,
    borderCurve: 'continuous',
    borderWidth: 1.4,
    boxShadow: '0px 4px 10px rgba(15, 23, 42, 0.14)',
    zIndex: 9,
  },
  stampInnerBorder: {
    borderWidth: 1,
    borderRadius: 3,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  stampText: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
});
