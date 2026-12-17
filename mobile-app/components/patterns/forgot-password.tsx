import React, {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type Ref,
} from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  interpolateColor,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { openMailInbox } from '@/utils/external-links';
import Svg, {
  Circle,
  Defs,
  LinearGradient as SvgLinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { createAnimatedSvgComponent } from '@/components/ui/animated-svg';
import { AppSymbol } from '@/components/ui/app-symbol';
import { useAppTheme } from '@/hooks/use-app-theme';
import { DarkTheme, FontFamily, LightTheme } from '@/theme/tokens';

// ─── Brand & Colour Helpers ─────────────────────────────────────────────────

const ACCENT = LightTheme.accentInfo; // #2563EB (MasterHRMS accent info blue)
const ACCENT_DARK = DarkTheme.accentInfo; // #60A5FA
const ON_ACCENT = '#FFFFFF';
const SUCCESS = LightTheme.success; // #10B981

function tint(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function spin(hex: string, deg: number, light = 0, sat = 0) {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const s = Math.min(
    1,
    Math.max(0, (d === 0 ? 0 : d / (1 - Math.abs(max + min - 1))) + sat)
  );
  const l = Math.min(1, Math.max(0, (max + min) / 2 + light));
  const h0 =
    d === 0
      ? 0
      : max === r
        ? ((g - b) / d + 6) % 6
        : max === g
          ? (b - r) / d + 2
          : (r - g) / d + 4;
  const h = (((h0 * 60 + deg) % 360) + 360) % 360;
  const a = s * Math.min(l, 1 - l);
  const f = (m: number) => {
    const k = (m + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
}

function tone(hex: string, deg: number, lightness: number, sat = 0) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return spin(
    hex,
    deg,
    lightness - (Math.max(r, g, b) + Math.min(r, g, b)) / 510,
    sat
  );
}

// ─── Defaults & Helpers ─────────────────────────────────────────────────────

const DEFAULT_RESEND_SECONDS = 30;
const DEFAULT_LINK_MINUTES = 60; // Matches MasterHRMS backend expiryMinutes = 60
const SEND_MS = 900;

function maskEmail(email: string) {
  const trimmed = email.trim();
  const at = trimmed.indexOf('@');
  if (at <= 0) return trimmed;
  const name = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);
  return `${name.slice(0, 1)}•••@${domain}`;
}

const formatClock = (s: number) =>
  `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

const SPRING = { damping: 16, stiffness: 200, mass: 0.7 };
const TAP_SPRING = { damping: 18, stiffness: 260, mass: 0.7 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TABULAR = { fontVariant: ['tabular-nums' as const] };

// ─── Contract ───────────────────────────────────────────────────────────────

export type ForgotPasswordData = {
  /** Initial email address (e.g. passed from sign-in). */
  email?: string;
  /** How long the reset link stays valid, in minutes (matches backend: 60). */
  linkMinutes?: number;
  /** Cooldown seconds before Resend link becomes active (default: 30). */
  resendSeconds?: number;
};

export type ForgotPasswordActions = {
  /** Send (or resend) the password reset link / instructions. */
  sendLink?: (p: { email: string }) => void | Promise<void>;
  /** Open the user's mail client. Defaults to Linking.openURL('mailto:'). */
  openMailApp?: () => void | Promise<void>;
  /** Open support / helpdesk screen or mailto. */
  contactSupport?: () => void;
  /** Floating back chevron action. */
  back?: () => void;
  /** "Back to sign in" link action. */
  openSignIn?: () => void;
};

export type ForgotPasswordProps = {
  data?: ForgotPasswordData;
  on?: ForgotPasswordActions;
};

// ─── Theme Palette (follows MasterHRMS Light / Dark / System mode) ──────────

function usePalette() {
  const theme = useAppTheme();
  const dark = theme.mode === 'dark';
  return {
    dark,
    bg: dark ? DarkTheme.bgCanvas : LightTheme.bgCanvas,
    fg: dark ? DarkTheme.textPrimary : LightTheme.textPrimary,
    muted: dark ? DarkTheme.textSecondary : LightTheme.textSecondary,
    faint: dark ? DarkTheme.textMuted : LightTheme.textMuted,
    field: dark ? DarkTheme.bgSurface : LightTheme.bgSurface,
    border: dark ? DarkTheme.border : LightTheme.border,
    error: dark ? DarkTheme.danger : LightTheme.danger,
    link: dark ? ACCENT_DARK : ACCENT,
    ok: dark ? DarkTheme.success : '#047857',
    off: dark ? DarkTheme.bgSurfaceAlt : '#E3E8F1',
    offText: dark ? DarkTheme.textMuted : '#8E98AD',
    disc: dark ? tone(ACCENT, 2, 0.16, -0.24) : tone(ACCENT, 2, 0.931),
    ring: dark ? ACCENT_DARK : ACCENT,
    shackle: dark ? tone(ACCENT, 1.5, 0.831) : tone(ACCENT, 3.5, 0.284, -0.248),
    glow: dark ? 0.34 : 0.14,
    ripple: dark ? ACCENT_DARK : SUCCESS,
  };
}

type Palette = ReturnType<typeof usePalette>;

// ─── Small Animation Helpers (Web + Native safe) ────────────────────────────

function FadeSlideIn({
  delay = 0,
  offsetY = 10,
  duration = 360,
  style,
  children,
}: {
  delay?: number;
  offsetY?: number;
  duration?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    if (reduced) {
      progress.value = 1;
      return;
    }
    progress.value = withDelay(
      delay,
      withTiming(1, { duration, easing: Easing.out(Easing.cubic) })
    );
  }, [delay, duration, progress, reduced]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: interpolate(progress.value, [0, 1], [offsetY, 0]) }],
  }));

  return <Animated.View style={[style, animStyle]}>{children}</Animated.View>;
}

function PopBadge({
  visible,
  style,
  children,
}: {
  visible: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const s = useSharedValue(visible ? 1 : 0);
  useEffect(() => {
    s.value = visible
      ? withSpring(1, { damping: 14, stiffness: 260, mass: 0.7 })
      : withTiming(0, { duration: 140 });
  }, [visible, s]);

  const anim = useAnimatedStyle(() => ({
    opacity: s.value,
    transform: [{ scale: 0.5 + 0.5 * s.value }],
  }));

  if (!visible) return null;
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

function useShake() {
  const x = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const shake = () => {
    x.value = withSequence(
      withTiming(-8, { duration: 50 }),
      withTiming(8, { duration: 60 }),
      withTiming(-5, { duration: 60 }),
      withTiming(5, { duration: 60 }),
      withTiming(0, { duration: 50 })
    );
  };
  return { style, shake };
}

function Tap({
  children,
  label,
  onPress,
  to = 0.92,
  disabled,
  hitSlop = 6,
  style,
  testID,
}: {
  children: ReactNode;
  label: string;
  onPress?: () => void;
  to?: number;
  disabled?: boolean;
  hitSlop?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const scale = useSharedValue(1);
  const pressed = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={hitSlop}
      onPressIn={() => {
        scale.value = withSpring(to, TAP_SPRING);
      }}
      onPressOut={() => {
        scale.value = withSpring(1, TAP_SPRING);
      }}
      style={style}
      testID={testID}
    >
      <Animated.View style={pressed}>{children}</Animated.View>
    </Pressable>
  );
}

// ─── Illustration: rocking padlock that morphs into a sealed ticked envelope ─

const AnimatedPath = createAnimatedSvgComponent(Path);
const AnimatedCircle = createAnimatedSvgComponent(Circle);

const STAGE = 168;
const LOCK = { w: 66, h: 54, r: 17 };
const MAIL = { w: 94, h: 66, r: 15 };
const LOCK_DROP = 13;
const TICK_LEN = 14;
const GLOW = 360;
const DISC = 136;

function Halo({
  size,
  delay,
  opacity,
  color,
}: {
  size: number;
  delay: number;
  opacity: number;
  color: string;
}) {
  const reduced = useReducedMotion();
  const t = useSharedValue(0);

  useEffect(() => {
    if (reduced) return;
    t.value = withDelay(
      delay,
      withRepeat(
        withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.sin) }),
        -1,
        true
      )
    );
    return () => cancelAnimation(t);
  }, [delay, t, reduced]);

  const style = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 1], [opacity, opacity * 0.35]),
    transform: [{ scale: interpolate(t.value, [0, 1], [1, 1.07]) }],
  }));

  const offset = (STAGE - size) / 2;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.halo,
        {
          left: offset,
          top: offset,
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: color,
        },
        style,
      ]}
    />
  );
}

function Illustration({
  sent,
  pulse,
  pal,
}: {
  sent: boolean;
  pulse: number;
  pal: Palette;
}) {
  const reduced = useReducedMotion();
  const rock = useSharedValue(reduced ? 0 : -1);
  const open = useSharedValue(sent ? 1 : 0);
  const morph = useSharedValue(sent ? 1 : 0);
  const badge = useSharedValue(sent ? 1 : 0);
  const tick = useSharedValue(sent ? 1 : 0);
  const ripple = useSharedValue(0);

  useEffect(() => {
    if (reduced) {
      rock.value = 0;
      return;
    }
    rock.value = withRepeat(
      withTiming(1, { duration: 1900, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
    return () => cancelAnimation(rock);
  }, [rock, reduced]);

  useEffect(() => {
    if (reduced) {
      open.value = sent ? 1 : 0;
      morph.value = sent ? 1 : 0;
      badge.value = sent ? 1 : 0;
      tick.value = sent ? 1 : 0;
      return;
    }
    if (sent) {
      open.value = withTiming(1, {
        duration: 200,
        easing: Easing.out(Easing.back(2.5)),
      });
      morph.value = withDelay(
        170,
        withTiming(1, { duration: 460, easing: Easing.inOut(Easing.cubic) })
      );
      badge.value = withDelay(
        540,
        withTiming(1, { duration: 320, easing: Easing.out(Easing.back(2.2)) })
      );
      tick.value = withDelay(
        740,
        withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) })
      );
      ripple.value = 0;
      ripple.value = withDelay(
        480,
        withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) })
      );
    } else {
      tick.value = withTiming(0, { duration: 120 });
      badge.value = withTiming(0, { duration: 160 });
      morph.value = withDelay(
        80,
        withTiming(0, { duration: 380, easing: Easing.inOut(Easing.cubic) })
      );
      open.value = withDelay(
        400,
        withTiming(0, { duration: 220, easing: Easing.out(Easing.back(2)) })
      );
    }
  }, [sent, open, morph, badge, tick, ripple, reduced]);

  useEffect(() => {
    if (!pulse || reduced) return;
    badge.value = withSequence(
      withTiming(0.8, { duration: 110 }),
      withTiming(1, { duration: 300, easing: Easing.out(Easing.back(3)) })
    );
    tick.value = 0;
    tick.value = withDelay(
      140,
      withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) })
    );
    ripple.value = 0;
    ripple.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [pulse, badge, tick, ripple, reduced]);

  const sway = useAnimatedStyle(() => ({
    transform: [
      { translateY: rock.value * 2.5 * morph.value },
      { rotate: `${rock.value * 4 * (1 - morph.value)}deg` },
    ],
  }));

  const body = useAnimatedStyle(() => ({
    width: interpolate(morph.value, [0, 1], [LOCK.w, MAIL.w]),
    height: interpolate(morph.value, [0, 1], [LOCK.h, MAIL.h]),
    borderRadius: interpolate(morph.value, [0, 1], [LOCK.r, MAIL.r]),
    transform: [{ translateY: interpolate(morph.value, [0, 1], [LOCK_DROP, 0]) }],
  }));

  const face = useAnimatedStyle(() => ({
    borderRadius: interpolate(morph.value, [0, 1], [LOCK.r, MAIL.r]),
  }));

  const shackle = useAnimatedStyle(() => ({
    opacity: interpolate(morph.value, [0.35, 0.75], [1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: -7 * open.value + 40 * morph.value }],
  }));

  const keyhole = useAnimatedStyle(() => ({
    opacity: interpolate(morph.value, [0, 0.4], [1, 0], Extrapolation.CLAMP),
    transform: [
      { scale: interpolate(morph.value, [0, 0.4], [1, 0.6], Extrapolation.CLAMP) },
    ],
  }));

  const flap = useAnimatedStyle(() => ({
    opacity: interpolate(morph.value, [0.55, 1], [0, 1], Extrapolation.CLAMP),
    transform: [
      { translateY: interpolate(morph.value, [0.55, 1], [-6, 0], Extrapolation.CLAMP) },
    ],
  }));

  const badgeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(badge.value, [0, 0.3], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: badge.value }],
  }));

  const tickProps = useAnimatedProps(() => ({
    strokeDashoffset: TICK_LEN * (1 - tick.value),
  }));

  const rippleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(ripple.value, [0, 0.15, 1], [0, 0.55, 0]),
    transform: [{ scale: interpolate(ripple.value, [0, 1], [0.8, 1.55]) }],
  }));

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={
        sent ? 'An envelope with a checkmark: the reset link is on its way' : 'A closed padlock'
      }
      style={styles.stage}
    >
      {/* Accent radial glow */}
      <View style={styles.glow} pointerEvents="none">
        <Svg width={GLOW} height={GLOW}>
          <Defs>
            <RadialGradient id="forgot-glow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={ACCENT} stopOpacity={pal.glow} />
              <Stop offset="1" stopColor={ACCENT} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={GLOW} height={GLOW} fill="url(#forgot-glow)" />
        </Svg>
      </View>

      <Halo size={204} delay={500} opacity={pal.dark ? 0.2 : 0.16} color={pal.ring} />
      <Halo size={170} delay={0} opacity={pal.dark ? 0.38 : 0.32} color={pal.ring} />
      <Animated.View
        pointerEvents="none"
        style={[styles.disc, styles.ripple, { borderColor: pal.ripple }, rippleStyle]}
      />
      <View style={[styles.disc, { backgroundColor: pal.disc }]} />

      <Animated.View style={[StyleSheet.absoluteFill, styles.center, sway]}>
        {/* Padlock shackle */}
        <Animated.View style={[styles.shackle, shackle]}>
          <Svg width={46} height={40}>
            <Path
              d="M9 40 V21 a14 14 0 0 1 28 0 V40"
              stroke={pal.shackle}
              strokeWidth={8.5}
              strokeLinecap="round"
              fill="none"
            />
          </Svg>
        </Animated.View>

        {/* Morphing lock body → envelope */}
        <Animated.View style={[pal.dark ? styles.bodyDark : styles.bodyLight, body]}>
          <Animated.View style={[StyleSheet.absoluteFill, styles.face, face]}>
            <Svg
              width={MAIL.w}
              height={MAIL.h}
              preserveAspectRatio="none"
              style={StyleSheet.absoluteFill}
            >
              <Defs>
                <SvgLinearGradient id="forgot-face-grad" x1="0.1" y1="0" x2="0.9" y2="1">
                  <Stop offset="0" stopColor={spin(ACCENT, -2.5, 0.147)} />
                  <Stop offset="0.5" stopColor={ACCENT} />
                  <Stop offset="1" stopColor={spin(ACCENT, 1.5, -0.1, -0.091)} />
                </SvgLinearGradient>
              </Defs>
              <Rect width={MAIL.w} height={MAIL.h} fill="url(#forgot-face-grad)" />
            </Svg>

            <Animated.View style={[StyleSheet.absoluteFill, styles.center, keyhole]}>
              <View style={styles.keyholeTop} />
              <View style={styles.keyholeSlot} />
            </Animated.View>

            <Animated.View style={[StyleSheet.absoluteFill, styles.center, flap]}>
              <Svg width={MAIL.w} height={MAIL.h}>
                <Path
                  d="M7 59 L34 38 M87 59 L60 38"
                  stroke={ON_ACCENT}
                  strokeOpacity={0.4}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  fill="none"
                />
                <Path
                  d="M6 11 L42 38 Q47 41.5 52 38 L88 11"
                  stroke={ON_ACCENT}
                  strokeOpacity={0.95}
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              </Svg>
            </Animated.View>
          </Animated.View>
        </Animated.View>

        {/* Green checkmark corner badge */}
        <Animated.View
          style={[styles.badge, { borderColor: pal.disc }, badgeStyle]}
        >
          <Svg width={18} height={18} viewBox="0 0 16 16">
            <AnimatedPath
              d="M3.4 8.4 6.6 11.5 12.6 4.9"
              stroke="#FFFFFF"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={`${TICK_LEN} ${TICK_LEN * 2}`}
              animatedProps={tickProps}
              fill="none"
            />
          </Svg>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

// ─── Floating-Label Field ───────────────────────────────────────────────────

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  error?: string | null;
  nudge?: number;
  valid?: boolean;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  onFocusChange?: (focused: boolean) => void;
  pal: Palette;
} & Omit<TextInputProps, 'value' | 'onChangeText' | 'onFocus' | 'onBlur'>;

function Field({
  label,
  value,
  onChangeText,
  error,
  nudge = 0,
  valid,
  inputRef,
  onFocusChange,
  pal,
  ...input
}: FieldProps) {
  const [focused, setFocused] = useState(false);
  const lift = useSharedValue(value ? 1 : 0);
  const ring = useSharedValue(0);
  const { style: shakeStyle, shake } = useShake();

  useEffect(() => {
    lift.value = withTiming(focused || value ? 1 : 0, {
      duration: 180,
      easing: Easing.out(Easing.cubic),
    });
    ring.value = withTiming(focused ? 1 : 0, { duration: 180 });
  }, [focused, value, lift, ring]);

  useEffect(() => {
    if (error) shake();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error, nudge]);

  const labelStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(lift.value, [0, 1], [0, -11]) },
      { scale: interpolate(lift.value, [0, 1], [1, 0.8]) },
    ],
  }));

  const boxStyle = useAnimatedStyle(() => ({
    borderColor: error ? pal.error : interpolateColor(ring.value, [0, 1], [pal.border, ACCENT]),
    shadowOpacity: ring.value * 0.18,
  }));

  const setFocus = (next: boolean) => {
    setFocused(next);
    onFocusChange?.(next);
  };

  return (
    <Animated.View style={shakeStyle}>
      <Animated.View style={[styles.field, { backgroundColor: pal.field }, boxStyle]}>
        <View style={styles.fieldBody}>
          <Animated.Text
            style={[
              styles.fieldLabel,
              { color: error ? pal.error : focused ? pal.link : pal.muted },
              labelStyle,
            ]}
          >
            {label}
          </Animated.Text>
          <TextInput
            ref={inputRef}
            {...input}
            value={value}
            onChangeText={onChangeText}
            onFocus={() => setFocus(true)}
            onBlur={() => setFocus(false)}
            accessibilityLabel={label}
            placeholderTextColor={pal.faint}
            selectionColor={ACCENT}
            style={[
              styles.fieldInput,
              { color: pal.fg },
              Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null,
            ]}
          />
        </View>
        <PopBadge visible={!!valid} style={styles.validTick}>
          <AppSymbol name="checkmark" size={12} color={ON_ACCENT} weight="bold" />
        </PopBadge>
      </Animated.View>

      {error ? (
        <Text
          accessibilityRole="alert"
          testID="forgot-email-error"
          style={[styles.fieldError, { color: pal.error }]}
        >
          {error}
        </Text>
      ) : null}
    </Animated.View>
  );
}

// ─── Primary Button: locked → ready swell → spinner ─────────────────────────

function Spinner() {
  const r = useSharedValue(0);
  useEffect(() => {
    r.value = withRepeat(withTiming(360, { duration: 800, easing: Easing.linear }), -1);
    return () => cancelAnimation(r);
  }, [r]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return <Animated.View style={[styles.spinner, style]} />;
}

function PrimaryButton({
  label,
  icon,
  busy = false,
  ready = true,
  onPress,
  testID,
  pal,
}: {
  label: string;
  icon: ReactNode;
  busy?: boolean;
  ready?: boolean;
  onPress?: () => void;
  testID?: string;
  pal: Palette;
}) {
  const on = useSharedValue(ready ? 1 : 0);
  const scale = useSharedValue(1);
  const first = useRef(true);

  useEffect(() => {
    on.value = withTiming(ready ? 1 : 0, {
      duration: 320,
      easing: Easing.out(Easing.cubic),
    });
    if (first.current) {
      first.current = false;
      return;
    }
    if (ready) {
      scale.value = withSequence(
        withTiming(1.035, { duration: 150, easing: Easing.out(Easing.quad) }),
        withTiming(1, { duration: 280, easing: Easing.out(Easing.back(2)) })
      );
    }
  }, [ready, on, scale]);

  const edge = [tint(ON_ACCENT, 0), tint(ON_ACCENT, 0.28)];
  const box = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.value, [0, 1], [pal.off, ACCENT]),
    borderTopColor: interpolateColor(on.value, [0, 1], edge),
    shadowOpacity: 0.35 * on.value,
    transform: [{ scale: scale.value }],
  }));
  const text = useAnimatedStyle(() => ({
    color: interpolateColor(on.value, [0, 1], [pal.offText, ON_ACCENT]),
  }));
  const arrow = useAnimatedStyle(() => ({
    width: on.value * 26,
    opacity: on.value,
  }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy }}
      disabled={busy}
      onPress={onPress}
      testID={testID}
      onPressIn={() => {
        if (ready) scale.value = withSpring(0.97, SPRING);
      }}
      onPressOut={() => {
        if (ready) scale.value = withSpring(1, SPRING);
      }}
    >
      <Animated.View style={[styles.primary, box]}>
        {busy ? (
          <Spinner />
        ) : (
          <View style={styles.primaryContent}>
            <Animated.Text style={[styles.primaryLabel, text]}>{label}</Animated.Text>
            <Animated.View style={[styles.primaryArrow, arrow]}>{icon}</Animated.View>
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
}

// ─── Resend: draining ring → Resend link → "Sent again" ─────────────────────

const DIAL = 18;
const DIAL_R = 7;
const DIAL_LEN = 2 * Math.PI * DIAL_R;

function Dial({
  left,
  total,
  pal,
}: {
  left: number;
  total: number;
  pal: Palette;
}) {
  const t = useSharedValue(total > 0 ? left / total : 0);
  useEffect(() => {
    if (left > 0) {
      t.value = withTiming(0, { duration: left * 1000, easing: Easing.linear });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const arc = useAnimatedProps(() => ({
    strokeDashoffset: DIAL_LEN * (1 - Math.max(0, Math.min(1, t.value))),
  }));
  return (
    <Svg width={DIAL} height={DIAL} style={styles.dial}>
      <Circle
        cx={DIAL / 2}
        cy={DIAL / 2}
        r={DIAL_R}
        stroke={pal.border}
        strokeWidth={2}
        fill="none"
      />
      <AnimatedCircle
        cx={DIAL / 2}
        cy={DIAL / 2}
        r={DIAL_R}
        stroke={pal.link}
        strokeWidth={2}
        strokeLinecap="round"
        strokeDasharray={`${DIAL_LEN} ${DIAL_LEN * 2}`}
        animatedProps={arc}
        fill="none"
      />
    </Svg>
  );
}

function ResendRow({
  left,
  total,
  again,
  onResend,
  pal,
}: {
  left: number;
  total: number;
  again: boolean;
  onResend: () => void;
  pal: Palette;
}) {
  return (
    <View accessibilityLiveRegion="polite" style={styles.resend}>
      {again ? (
        <View style={styles.resendRow}>
          <View style={styles.resendTick}>
            <AppSymbol name="checkmark" size={10} color="#FFFFFF" weight="bold" />
          </View>
          <Text style={[styles.resendAction, { color: pal.ok }]}>Sent again</Text>
        </View>
      ) : left > 0 ? (
        <View style={styles.resendRow}>
          <Dial left={left} total={total} pal={pal} />
          <Text style={[styles.resendWait, { color: pal.muted }]}>
            Resend in{' '}
            <Text style={[styles.strong, { color: pal.fg }, TABULAR]}>
              {formatClock(left)}
            </Text>
          </Text>
        </View>
      ) : (
        <Tap label="Resend link" to={0.96} onPress={onResend} testID="forgot-resend">
          <View style={[styles.resendRow, styles.resendButton]}>
            <AppSymbol name="arrow.clockwise" size={15} color={pal.link} weight="semibold" />
            <Text style={[styles.resendAction, { color: pal.link }]}>Resend link</Text>
          </View>
        </Tap>
      )}
    </View>
  );
}

// ─── Screen ─────────────────────────────────────────────────────────────────

type Step = 'request' | 'sent';

function act<P>(
  handler: ((params: P) => unknown) | undefined,
  params: P,
  ms = 0
): Promise<void> {
  if (handler) return Promise.resolve(handler(params)).then(() => undefined);
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function messageOf(error: unknown): string {
  return error instanceof Error
    ? error.message
    : typeof error === 'string'
      ? error
      : 'Something went wrong. Try again.';
}

export default function ForgotPasswordScreen({
  data = {},
  on = {},
}: ForgotPasswordProps) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const resendSeconds = data.resendSeconds ?? DEFAULT_RESEND_SECONDS;
  const linkMinutes = data.linkMinutes ?? DEFAULT_LINK_MINUTES;

  const [email, setEmail] = useState(data.email ?? '');
  const [error, setError] = useState<string | null>(null);
  const [nudge, setNudge] = useState(0);
  const [busy, setBusy] = useState(false);
  const [art, setArt] = useState<Step>('request');
  const [step, setStep] = useState<Step>('request');
  const [left, setLeft] = useState(resendSeconds);
  const [again, setAgain] = useState(false);
  const [pulse, setPulse] = useState(0);
  const [resendError, setResendError] = useState<string | null>(null);

  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const fade = useSharedValue(1);
  const shift = useSharedValue(0);

  const swap = useAnimatedStyle(() => ({
    opacity: fade.value,
    transform: [{ translateX: shift.value }],
  }));

  const later = (fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    if (step !== 'sent' || left <= 0) return;
    const id = setTimeout(() => setLeft((l) => Math.max(0, l - 1)), 1000);
    return () => clearTimeout(id);
  }, [step, left]);

  const emailValid = EMAIL_RE.test(email.trim());

  const go = (next: Step) => {
    const dir = next === 'sent' ? 1 : -1;
    setArt(next);
    fade.value = withTiming(0, { duration: 160 });
    shift.value = withTiming(-18 * dir, { duration: 160, easing: Easing.in(Easing.quad) });
    later(() => {
      setStep(next);
      setBusy(false);
      setAgain(false);
      setResendError(null);
      setLeft(resendSeconds);
      shift.value = 18 * dir;
      shift.value = withTiming(0, { duration: 360, easing: Easing.out(Easing.cubic) });
      fade.value = withTiming(1, { duration: 300 });
      if (next === 'request') {
        later(() => inputRef.current?.focus(), 380);
      }
    }, 170);
  };

  const submit = () => {
    if (!emailValid) {
      setError(
        email.trim()
          ? 'Enter a valid email, like name@company.com.'
          : 'Enter your work email address.'
      );
      setNudge((n) => n + 1);
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
          () => {}
        );
      }
      return;
    }

    setError(null);
    setBusy(true);
    inputRef.current?.blur();

    act(on.sendLink, { email: email.trim().toLowerCase() }, SEND_MS).then(
      () => {
        if (Platform.OS !== 'web') {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
            () => {}
          );
        }
        go('sent');
      },
      (e) => {
        setBusy(false);
        setError(messageOf(e));
        setNudge((n) => n + 1);
        if (Platform.OS !== 'web') {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
            () => {}
          );
        }
      }
    );
  };

  const resend = () => {
    setResendError(null);
    act(on.sendLink, { email: email.trim().toLowerCase() }).then(
      () => {
        setLeft(resendSeconds);
        setAgain(true);
        setPulse((p) => p + 1);
        if (Platform.OS !== 'web') {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
            () => {}
          );
        }
        later(() => setAgain(false), 2200);
      },
      (e) => setResendError(messageOf(e))
    );
  };

  const handleOpenMailApp = () => {
    if (on.openMailApp) {
      void Promise.resolve(on.openMailApp()).catch(() => {});
      return;
    }
    void openMailInbox();
  };

  const isWide = width > 600;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.screen, { backgroundColor: c.bg }]}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          isWide && styles.contentWide,
          { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 },
        ]}
      >
        {/* Illustration first so its radial glow sits behind the floating back button */}
        <FadeSlideIn delay={0} offsetY={0} duration={400} style={styles.art}>
          <Illustration sent={art === 'sent'} pulse={pulse} pal={c} />
        </FadeSlideIn>

        <FadeSlideIn delay={40} style={[styles.backSlot, { top: insets.top + 8 }]}>
          <Tap label="Back" to={0.9} onPress={on.back} testID="forgot-back">
            <View
              style={[
                styles.back,
                { backgroundColor: c.field, borderColor: c.border },
              ]}
            >
              <AppSymbol name="arrow.left" size={18} color={c.fg} weight="semibold" />
            </View>
          </Tap>
        </FadeSlideIn>

        {/* Two-step sliding body */}
        <FadeSlideIn delay={100} style={styles.body}>
          <Animated.View style={swap}>
            {step === 'request' ? (
              <View>
                <Text accessibilityRole="header" style={[styles.title, { color: c.fg }]}>
                  Forgot your password?
                </Text>
                <Text style={[styles.subtitle, { color: c.muted }]}>
                  Enter your work email and we'll send a reset link.
                </Text>

                <View style={styles.fieldSlot}>
                  <Field
                    inputRef={inputRef}
                    testID="forgot-email-input"
                    label="Email"
                    value={email}
                    onChangeText={(v) => {
                      setEmail(v);
                      if (error) setError(null);
                    }}
                    onFocusChange={(focused) => {
                      if (!focused && !busy) {
                        setError(
                          email.trim() && !emailValid
                            ? 'Enter a valid email, like name@company.com.'
                            : null
                        );
                      }
                    }}
                    valid={emailValid}
                    error={error}
                    nudge={nudge}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    textContentType="emailAddress"
                    returnKeyType="send"
                    onSubmitEditing={submit}
                    pal={c}
                  />
                </View>

                <View style={styles.sendSlot}>
                  <PrimaryButton
                    label="Send reset link"
                    icon={
                      <AppSymbol
                        name="arrow.right"
                        size={17}
                        color={ON_ACCENT}
                        weight="semibold"
                      />
                    }
                    busy={busy}
                    ready={emailValid}
                    onPress={submit}
                    testID="forgot-send-link"
                    pal={c}
                  />
                </View>
              </View>
            ) : (
              <View>
                <Text accessibilityRole="header" style={[styles.title, { color: c.fg }]}>
                  Check your inbox
                </Text>
                <Text style={[styles.subtitle, { color: c.muted }]}>
                  We sent a link to{' '}
                  <Text style={[styles.strong, { color: c.fg }]}>
                    {maskEmail(email)}
                  </Text>
                  {`\nIt works for the next ${linkMinutes} minutes.`}
                </Text>

                <View style={styles.openSlot}>
                  <PrimaryButton
                    label="Open mail app"
                    icon={
                      <AppSymbol
                        name="arrow.up.right"
                        size={17}
                        color={ON_ACCENT}
                        weight="semibold"
                      />
                    }
                    onPress={handleOpenMailApp}
                    testID="forgot-open-mail"
                    pal={c}
                  />
                </View>

                <View style={styles.resendSlot}>
                  <ResendRow
                    left={left}
                    total={resendSeconds}
                    again={again}
                    onResend={resend}
                    pal={c}
                  />
                  {resendError ? (
                    <Text
                      accessibilityRole="alert"
                      style={[styles.resendError, { color: c.error }]}
                    >
                      {resendError}
                    </Text>
                  ) : null}
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Use a different email"
                  onPress={() => go('request')}
                  hitSlop={4}
                  testID="forgot-different-email"
                  style={({ pressed }) => [
                    styles.differentEmail,
                    { opacity: pressed ? 0.65 : 1 },
                  ]}
                >
                  <Text style={[styles.resendAction, { color: c.fg }]}>
                    Use a different email
                  </Text>
                </Pressable>
              </View>
            )}
          </Animated.View>
        </FadeSlideIn>

        <View style={styles.spacer} />

        {/* Quiet exits, identical in both steps */}
        <FadeSlideIn delay={160}>
          <Tap
            label="Contact support"
            to={0.98}
            onPress={on.contactSupport}
            testID="forgot-contact-support"
          >
            <View
              style={[
                styles.support,
                { borderColor: c.border, backgroundColor: c.field },
              ]}
            >
              <View style={[styles.supportIcon, { backgroundColor: c.disc }]}>
                <AppSymbol
                  name="lifepreserver"
                  size={17}
                  color={c.link}
                  weight="medium"
                />
              </View>
              <Text style={[styles.supportHint, { color: c.muted }]}>Still stuck?</Text>
              <Text style={[styles.resendAction, { color: c.fg }]}>Contact support</Text>
              <AppSymbol
                name="chevron.right"
                size={15}
                color={c.faint}
                weight="semibold"
                style={styles.supportChevron}
              />
            </View>
          </Tap>

          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Back to sign in"
            onPress={on.openSignIn}
            hitSlop={4}
            style={({ pressed }) => [styles.signIn, { opacity: pressed ? 0.65 : 1 }]}
            testID="forgot-open-sign-in"
          >
            <AppSymbol name="arrow.backward" size={15} color={c.fg} weight="semibold" />
            <Text style={[styles.signInLabel, { color: c.fg }]}>Back to sign in</Text>
          </Pressable>
        </FadeSlideIn>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ─── Styles ─────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 24, width: '100%' },
  contentWide: { maxWidth: 500, alignSelf: 'center' },
  art: { marginTop: 44 + 34 },
  backSlot: { position: 'absolute', left: 24, height: 44, justifyContent: 'center' },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { marginTop: 34 },
  title: {
    fontFamily: FontFamily.bold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.7,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: FontFamily.regular,
    marginTop: 8,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  strong: { fontFamily: FontFamily.semiBold },
  fieldSlot: { marginTop: 28 },
  sendSlot: { marginTop: 14 },
  openSlot: { marginTop: 26 },
  resendSlot: { marginTop: 12 },
  differentEmail: {
    alignSelf: 'center',
    height: 40,
    paddingHorizontal: 10,
    justifyContent: 'center',
  },
  spacer: { flex: 1, minHeight: 24 },

  // Illustration
  stage: { width: STAGE, height: STAGE, alignSelf: 'center' },
  glow: {
    position: 'absolute',
    left: (STAGE - GLOW) / 2,
    top: (STAGE - GLOW) / 2,
  },
  halo: { position: 'absolute', borderWidth: 1.5 },
  disc: {
    position: 'absolute',
    left: (STAGE - DISC) / 2,
    top: (STAGE - DISC) / 2,
    width: DISC,
    height: DISC,
    borderRadius: DISC / 2,
  },
  ripple: { borderWidth: 2 },
  center: { alignItems: 'center', justifyContent: 'center' },
  shackle: { position: 'absolute', left: (STAGE - 46) / 2, top: 41 },
  bodyLight: {
    backgroundColor: ACCENT,
    borderCurve: 'continuous',
    shadowColor: ACCENT,
    shadowOpacity: 0.36,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  bodyDark: {
    backgroundColor: ACCENT,
    borderCurve: 'continuous',
    shadowColor: ACCENT,
    shadowOpacity: 0.52,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  face: {
    overflow: 'hidden',
    borderCurve: 'continuous',
    borderTopWidth: 1,
    borderTopColor: tint(ON_ACCENT, 0.4),
  },
  keyholeTop: {
    width: 13,
    height: 13,
    borderRadius: 6.5,
    backgroundColor: ON_ACCENT,
  },
  keyholeSlot: {
    width: 5,
    height: 11,
    borderRadius: 2.5,
    backgroundColor: ON_ACCENT,
    marginTop: -3,
  },
  badge: {
    position: 'absolute',
    left: 107,
    top: 93,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: SUCCESS,
    borderWidth: 3.5,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Floating-label field
  field: {
    height: 58,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: ACCENT,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 0 },
  },
  fieldBody: { flex: 1, height: '100%', justifyContent: 'center' },
  fieldLabel: {
    position: 'absolute',
    left: 0,
    fontFamily: FontFamily.medium,
    fontSize: 15.5,
    transformOrigin: 'left center',
    pointerEvents: 'none',
  },
  fieldInput: {
    paddingTop: 18,
    height: '100%',
    fontFamily: FontFamily.regular,
    fontSize: 15.5,
  },
  validTick: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: ACCENT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldError: {
    fontFamily: FontFamily.medium,
    fontSize: 13,
    marginTop: 6,
    marginLeft: 4,
  },

  // Primary button
  spinner: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2.5,
    borderColor: tint(ON_ACCENT, 0.35),
    borderTopColor: ON_ACCENT,
  },
  primary: {
    height: 56,
    borderRadius: 16,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    shadowColor: ACCENT,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    borderTopWidth: 1,
  },
  primaryContent: { flexDirection: 'row', alignItems: 'center' },
  primaryLabel: { fontFamily: FontFamily.semiBold, fontSize: 16 },
  primaryArrow: {
    height: 18,
    overflow: 'hidden',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },

  // Resend
  dial: { transform: [{ rotate: '-90deg' }] },
  resend: { height: 40, alignItems: 'center', justifyContent: 'center' },
  resendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  resendButton: { height: 40, paddingHorizontal: 10 },
  resendTick: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: SUCCESS,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resendAction: { fontFamily: FontFamily.semiBold, fontSize: 15 },
  resendWait: { fontFamily: FontFamily.regular, fontSize: 15 },
  resendError: { fontFamily: FontFamily.medium, fontSize: 13, textAlign: 'center' },

  // Quiet exits
  support: {
    height: 54,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 12,
    paddingRight: 14,
    gap: 12,
  },
  supportIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  supportHint: { flex: 1, fontFamily: FontFamily.regular, fontSize: 14.5 },
  supportChevron: { marginLeft: -6 },
  signIn: {
    alignSelf: 'center',
    marginTop: 8,
    height: 44,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  signInLabel: { fontFamily: FontFamily.bold, fontSize: 15 },
});
