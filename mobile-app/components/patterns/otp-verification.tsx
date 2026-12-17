import React, {
  useEffect,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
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
  type SharedValue,
} from 'react-native-reanimated';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, {
  Circle,
  Defs,
  LinearGradient as SvgLinearGradient,
  Path,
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

function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const target = amount < 0 ? 255 : 0;
  const p = Math.abs(amount);
  const c = (v: number) =>
    Math.round(v + (target - v) * p)
      .toString(16)
      .padStart(2, '0');
  return `#${c((n >> 16) & 255)}${c((n >> 8) & 255)}${c(n & 255)}`.toUpperCase();
}

// ─── Constants ──────────────────────────────────────────────────────────────

const CODE_LENGTH = 6;
const DEFAULT_RESEND_SECONDS = 45;
const ERROR_HOLD_MS = 680;
const NOTICE_MS = 2600;

const PAD: string[][] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['paste', '0', 'del'],
];

const TABULAR = { fontVariant: ['tabular-nums' as const] };
const NO_OUTLINE = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

// ─── Contract ───────────────────────────────────────────────────────────────

export type OtpVerificationData = {
  /** Where the code went, masked the way the screen shows it (email or phone). */
  destination: string;
  /** Optional subtitle shown once verified. */
  verifiedSubtitle?: string;
  /** Optional resend cooldown in seconds (default 45). */
  resendSeconds?: number;
  /** Optional label for the change action (default "Change"). */
  changeLabel?: string;
  /** Optional initial seconds remaining on mount (defaults to resendSeconds). */
  initialSecondsLeft?: number;
};

export type OtpVerificationActions = {
  /** Verify the 6-digit code; reject with an Error(message) when invalid. */
  verify?: (p: { code: string }) => void | Promise<void>;
  /** Request a fresh code; reject with an Error(message) on failure. */
  resend?: () => void | Promise<void>;
  /** Optional voice-call fallback (rendered only when provided). */
  callMe?: () => void | Promise<void>;
  /** Route back to change email/account/phone. */
  changeNumber?: () => void;
  /** Floating back chevron action. */
  back?: () => void;
};

export type OtpVerificationProps = {
  data?: OtpVerificationData;
  on?: OtpVerificationActions;
};

const DEFAULT_DATA: OtpVerificationData = {
  destination: 'your registered email',
  verifiedSubtitle: 'Identity confirmed. Opening your workspace.',
  resendSeconds: DEFAULT_RESEND_SECONDS,
  changeLabel: 'Change',
};

// ─── Theme Palette (follows MasterHRMS Light / Dark / System mode) ──────────

function usePalette() {
  const theme = useAppTheme();
  const dark = theme.mode === 'dark';
  const accent = dark ? ACCENT_DARK : ACCENT;

  return {
    dark,
    accent,
    bg: dark ? DarkTheme.bgCanvas : LightTheme.bgCanvas,
    fg: dark ? DarkTheme.textPrimary : LightTheme.textPrimary,
    muted: dark ? DarkTheme.textSecondary : LightTheme.textSecondary,
    faint: dark ? DarkTheme.textMuted : LightTheme.textMuted,
    field: dark ? DarkTheme.bgSurface : LightTheme.bgSurface,
    border: dark ? DarkTheme.border : LightTheme.border,
    press: dark ? DarkTheme.bgSurfaceAlt : LightTheme.bgSurfaceAlt,
    link: accent,
    filled: dark ? shade(ACCENT_DARK, 0.78) : shade(ACCENT, -0.92),
    filledBorder: dark ? shade(ACCENT_DARK, 0.5) : shade(ACCENT, -0.72),
    glow: dark ? tint(ACCENT_DARK, 0.28) : tint(ACCENT, 0.16),
    shimmer: dark ? tint(shade(ACCENT_DARK, -0.18), 0.34) : tint(ACCENT, 0.18),
    ok: dark ? DarkTheme.success : SUCCESS,
    okFill: dark ? DarkTheme.bgSuccessSoft : LightTheme.bgSuccessSoft,
    error: dark ? DarkTheme.danger : LightTheme.danger,
    errorFill: dark ? DarkTheme.bgDangerSoft : LightTheme.bgDangerSoft,
    bubble: dark ? DarkTheme.bgElevated : LightTheme.bgSurface,
    bubbleBorder: dark ? DarkTheme.border : shade(ACCENT, -0.84),
    rings: accent,
    bandTop: dark ? shade(ACCENT, 0.68) : shade(ACCENT, -0.84),
    bandMid: dark ? shade(ACCENT, 0.85) : shade(ACCENT, -0.92),
    bandEnd: dark ? DarkTheme.bgCanvas : LightTheme.bgCanvas,
  };
}

type Palette = ReturnType<typeof usePalette>;

// ─── Deterministic Entrance (Web + Native safe) ─────────────────────────────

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

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: interpolate(progress.value, [0, 1], [offsetY, 0]) }],
  }));

  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}

// ─── Background: soft accent band + concentric rings spreading from phone ───

const ART_SCALE = 1.2;
const ART_W = 96 * ART_SCALE;
const ART_H = 90 * ART_SCALE;

function Backdrop({
  width,
  top,
  cy,
  pal,
}: {
  width: number;
  top: number;
  cy: number;
  pal: Palette;
}) {
  const height = top + 330;
  return (
    <View style={[styles.backdrop, { height }]} pointerEvents="none">
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <SvgLinearGradient id="otp-band" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={pal.bandTop} stopOpacity={1} />
            <Stop offset="0.52" stopColor={pal.bandMid} stopOpacity={1} />
            <Stop offset="1" stopColor={pal.bandEnd} stopOpacity={1} />
          </SvgLinearGradient>
          <SvgLinearGradient id="otp-veil" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={pal.bandEnd} stopOpacity={0} />
            <Stop offset="1" stopColor={pal.bandEnd} stopOpacity={1} />
          </SvgLinearGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill="url(#otp-band)" />
        {[62, 104, 152, 206, 266].map((r, i) => (
          <Circle
            key={r}
            cx={width / 2}
            cy={cy}
            r={r}
            fill="none"
            stroke={pal.rings}
            strokeWidth={1}
            strokeOpacity={Math.max(0.03, (pal.dark ? 0.24 : 0.17) - i * 0.035)}
          />
        ))}
        <Rect x={0} y={height - 170} width={width} height={170} fill="url(#otp-veil)" />
      </Svg>
    </View>
  );
}

// ─── Illustration: phone + message bubble typing → self-drawing green check ─

const AnimatedCircle = createAnimatedSvgComponent(Circle);
const AnimatedPath = createAnimatedSvgComponent(Path);

const SUCCESS_BEAT = 360;
const TICK_LENGTH = 20;

function TypingDot({
  index,
  wave,
  done,
  color,
}: {
  index: number;
  wave: SharedValue<number>;
  done: SharedValue<number>;
  color: string;
}) {
  const style = useAnimatedStyle(() => {
    const phase = (wave.value - index * 0.16 + 1) % 1;
    const lift = phase < 0.45 ? Math.sin((phase / 0.45) * Math.PI) : 0;
    return {
      opacity: (0.35 + 0.65 * lift) * interpolate(done.value, [0, 0.25], [1, 0], 'clamp'),
      transform: [{ translateY: -3 * lift }],
    };
  });
  return <Animated.View style={[styles.typingDot, { backgroundColor: color }, style]} />;
}

function Illustration({ verified, pal }: { verified: boolean; pal: Palette }) {
  const reduced = useReducedMotion();
  const wave = useSharedValue(0);
  const arrive = useSharedValue(reduced ? 1 : 0);
  const done = useSharedValue(verified ? 1 : 0);

  useEffect(() => {
    if (!reduced) {
      wave.value = withRepeat(withTiming(1, { duration: 1300, easing: Easing.linear }), -1);
      arrive.value = withDelay(
        260,
        withTiming(1, { duration: 420, easing: Easing.out(Easing.back(2.2)) })
      );
    } else {
      arrive.value = 1;
    }
    return () => cancelAnimation(wave);
  }, [wave, arrive, reduced]);

  useEffect(() => {
    if (reduced) {
      done.value = verified ? 1 : 0;
      return;
    }
    done.value = verified
      ? withDelay(
          SUCCESS_BEAT,
          withTiming(1, { duration: 560, easing: Easing.out(Easing.cubic) })
        )
      : withTiming(0, { duration: 240 });
  }, [verified, done, reduced]);

  const bubble = useAnimatedStyle(() => ({
    opacity: Math.max(0, Math.min(1, arrive.value * 1.6)),
    backgroundColor: interpolateColor(done.value, [0, 0.35], [pal.bubble, SUCCESS]),
    borderColor: interpolateColor(done.value, [0, 0.35], [pal.bubbleBorder, SUCCESS]),
    transform: [
      {
        scale:
          (0.5 + 0.5 * arrive.value) *
          interpolate(done.value, [0, 0.4, 1], [1, 1.14, 1]),
      },
    ],
  }));

  const tickLayer = useAnimatedStyle(() => ({
    opacity: interpolate(done.value, [0.25, 0.4], [0, 1], 'clamp'),
  }));

  const tick = useAnimatedProps(() => ({
    strokeDashoffset:
      TICK_LENGTH * (1 - interpolate(done.value, [0.3, 1], [0, 1], 'clamp')),
  }));

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={verified ? 'Code verified' : 'A verification message arriving on a phone'}
      style={styles.art}
    >
      <View style={styles.artCanvas}>
        <View style={[styles.phone, { shadowColor: ACCENT }]}>
          <View style={styles.phoneFace}>
            <Svg width={46} height={74} style={StyleSheet.absoluteFill}>
              <Defs>
                <SvgLinearGradient id="otp-phone-grad" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={shade(ACCENT, -0.31)} />
                  <Stop offset="1" stopColor={ACCENT} />
                </SvgLinearGradient>
              </Defs>
              <Rect width={46} height={74} rx={13} fill="url(#otp-phone-grad)" />
            </Svg>
            <View style={styles.phoneSpeaker} />
            <View style={[styles.phoneLine, styles.phoneLineFirst]} />
            <View style={styles.phoneLine} />
            <View style={[styles.phoneLine, styles.phoneLineShort]} />
          </View>
        </View>

        <Animated.View style={[styles.bubble, pal.dark ? styles.bubbleShadowDark : styles.bubbleShadowLight, bubble]}>
          <View style={styles.typing}>
            {[0, 1, 2].map((i) => (
              <TypingDot key={i} index={i} wave={wave} done={done} color={pal.link} />
            ))}
          </View>
          <Animated.View style={[StyleSheet.absoluteFill, styles.center, tickLayer]}>
            <Svg width={24} height={24} viewBox="0 0 24 24">
              <AnimatedPath
                d="M5.5 12.6 10 17 18.5 7.5"
                stroke="#FFFFFF"
                strokeWidth={2.8}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
                strokeDasharray={TICK_LENGTH}
                animatedProps={tick}
              />
            </Svg>
          </Animated.View>
        </Animated.View>
      </View>
    </View>
  );
}

// ─── Small UI Primitives ────────────────────────────────────────────────────

const TAP_SPRING = { damping: 18, stiffness: 260, mass: 0.7 };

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

function BackButton({ onPress, pal }: { onPress?: () => void; pal: Palette }) {
  return (
    <Tap label="Back" to={0.9} onPress={onPress} style={styles.backPress} testID="otp-back">
      <View
        style={[
          styles.back,
          { backgroundColor: pal.field, borderColor: pal.border },
        ]}
      >
        <AppSymbol name="arrow.left" size={18} color={pal.fg} weight="semibold" />
      </View>
    </Tap>
  );
}

function Layer({
  on,
  delay = 0,
  children,
}: {
  on: boolean;
  delay?: number;
  children: ReactNode;
}) {
  const t = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    t.value = withDelay(
      delay + (on ? 130 : 0),
      withTiming(on ? 1 : 0, {
        duration: on ? 280 : 150,
        easing: Easing.out(Easing.cubic),
      })
    );
  }, [on, delay, t]);
  const style = useAnimatedStyle(() => ({
    opacity: t.value,
    transform: [{ translateY: interpolate(t.value, [0, 1], [8, 0]) }],
  }));
  return (
    <Animated.View
      pointerEvents={on ? 'auto' : 'none'}
      accessibilityElementsHidden={!on}
      style={[StyleSheet.absoluteFill, styles.center, style]}
    >
      {children}
    </Animated.View>
  );
}

function Spinner({ color, track }: { color: string; track: string }) {
  const r = useSharedValue(0);
  useEffect(() => {
    r.value = withRepeat(withTiming(360, { duration: 700, easing: Easing.linear }), -1);
    return () => cancelAnimation(r);
  }, [r]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return (
    <Animated.View
      style={[styles.spinner, { borderColor: track, borderTopColor: color }, style]}
    />
  );
}

function CountdownRing({
  left,
  color,
  track,
}: {
  left: SharedValue<number>;
  color: string;
  track: string;
}) {
  const radius = 6.6;
  const length = 2 * Math.PI * radius;
  const arc = useAnimatedProps(() => ({
    strokeDashoffset: length * (1 - Math.max(0, Math.min(1, left.value))),
  }));
  return (
    <View style={styles.countdownRing}>
      <Svg width={18} height={18} viewBox="0 0 18 18">
        <Circle cx={9} cy={9} r={radius} stroke={track} strokeWidth={2.4} fill="none" />
        <AnimatedCircle
          cx={9}
          cy={9}
          r={radius}
          stroke={color}
          strokeWidth={2.4}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={length}
          animatedProps={arc}
        />
      </Svg>
    </View>
  );
}

// ─── Code Boxes: 6 boxes painted over one hidden input ──────────────────────

type Status = 'idle' | 'checking' | 'success' | 'error';

const BOX_H = 60;
const BOX_RADIUS = 15;
const BOX_GAP = 8;
const DASH_W = 26;
const SHIMMER_W = 90;

function Caret({ color }: { color: string }) {
  const on = useSharedValue(1);
  useEffect(() => {
    on.value = withRepeat(
      withSequence(
        withDelay(700, withTiming(0.2, { duration: 160 })),
        withDelay(180, withTiming(1, { duration: 160 }))
      ),
      -1
    );
    return () => cancelAnimation(on);
  }, [on]);
  const style = useAnimatedStyle(() => ({ opacity: on.value }));
  return <Animated.View style={[styles.caret, { backgroundColor: color }, style]} />;
}

type BoxProps = {
  index: number;
  digit?: string;
  active: boolean;
  status: Status;
  delay: number;
  width: number;
  x: number;
  rowWidth: number;
  sweep: SharedValue<number>;
  pal: Palette;
};

function CodeBox({
  index,
  digit,
  active,
  status,
  delay,
  width,
  x,
  rowWidth,
  sweep,
  pal,
}: BoxProps) {
  const [glyph, setGlyph] = useState(digit ?? '');
  const pop = useSharedValue(digit ? 1 : 0);
  const ring = useSharedValue(active ? 1 : 0);
  const tone = useSharedValue(0); // -1 error, 0 neutral, 1 success
  const hop = useSharedValue(0);
  const busy = useSharedValue(0);

  useEffect(() => {
    if (digit) {
      setGlyph(digit);
      pop.value = withDelay(
        delay,
        withTiming(1, { duration: 240, easing: Easing.out(Easing.back(2.6)) })
      );
    } else {
      pop.value = withTiming(0, { duration: 140, easing: Easing.in(Easing.quad) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [digit]);

  useEffect(() => {
    ring.value = withTiming(active ? 1 : 0, { duration: 170 });
  }, [active, ring]);

  useEffect(() => {
    busy.value = withTiming(status === 'checking' ? 1 : 0, { duration: 160 });
    if (status === 'success') {
      tone.value = withDelay(index * 70, withTiming(1, { duration: 220 }));
      hop.value = withDelay(
        index * 70,
        withSequence(
          withTiming(-7, { duration: 130, easing: Easing.out(Easing.quad) }),
          withTiming(0, { duration: 300, easing: Easing.out(Easing.back(2.4)) })
        )
      );
    } else if (status === 'error') {
      tone.value = withTiming(-1, { duration: 110 });
    } else {
      tone.value = withTiming(0, { duration: 260 });
    }
  }, [status, index, busy, tone, hop]);

  const body = useAnimatedStyle(() => ({ transform: [{ translateY: hop.value }] }));
  const filled = useAnimatedStyle(() => ({
    opacity: Math.max(0, Math.min(1, pop.value)),
  }));
  const focus = useAnimatedStyle(() => ({
    opacity: ring.value,
    transform: [{ scale: interpolate(ring.value, [0, 1], [1.08, 1]) }],
  }));
  const good = useAnimatedStyle(() => ({ opacity: Math.max(0, tone.value) }));
  const bad = useAnimatedStyle(() => ({ opacity: Math.max(0, -tone.value) }));
  const band = useAnimatedStyle(() => ({
    opacity: busy.value,
    transform: [
      { translateX: interpolate(sweep.value, [0, 1], [-SHIMMER_W, rowWidth]) - x },
    ],
  }));
  const text = useAnimatedStyle(() => ({
    opacity: Math.max(0, Math.min(1, pop.value * 1.6)),
    color: interpolateColor(tone.value, [-1, 0, 1], [pal.error, pal.fg, pal.ok]),
    transform: [{ translateY: (1 - pop.value) * 8 }, { scale: 0.4 + 0.6 * pop.value }],
  }));

  const layer = [StyleSheet.absoluteFill, styles.boxLayer];
  return (
    <Animated.View style={[styles.box, { width }, body]}>
      <View style={[layer, { backgroundColor: pal.field, borderColor: pal.border }]} />
      <Animated.View
        style={[
          layer,
          { backgroundColor: pal.filled, borderColor: pal.filledBorder },
          filled,
        ]}
      />
      <Animated.View
        style={[layer, { backgroundColor: pal.okFill, borderColor: pal.ok }, good]}
      />
      <Animated.View
        style={[layer, { backgroundColor: pal.errorFill, borderColor: pal.error }, bad]}
      />
      <View style={[StyleSheet.absoluteFill, styles.boxClip]}>
        <Animated.View style={[styles.shimmer, band]}>
          <Svg width={SHIMMER_W} height={BOX_H}>
            <Defs>
              <SvgLinearGradient id={`otp-shimmer-${index}`} x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={pal.accent} stopOpacity={0} />
                <Stop offset="0.5" stopColor={pal.accent} stopOpacity={pal.dark ? 0.34 : 0.22} />
                <Stop offset="1" stopColor={pal.accent} stopOpacity={0} />
              </SvgLinearGradient>
            </Defs>
            <Rect width={SHIMMER_W} height={BOX_H} fill={`url(#otp-shimmer-${index})`} />
          </Svg>
        </Animated.View>
      </View>
      <Animated.View
        style={[
          layer,
          styles.boxFocus,
          { borderColor: pal.accent, shadowColor: pal.accent },
          focus,
        ]}
      />
      <Animated.Text style={[styles.digit, TABULAR, text]}>{glyph}</Animated.Text>
      {active ? <Caret color={pal.accent} /> : null}
    </Animated.View>
  );
}

// ─── Number Pad ─────────────────────────────────────────────────────────────

function PadKey({
  value,
  height,
  onPress,
  onLongPress,
  pal,
}: {
  value: string;
  height: number;
  onPress: () => void;
  onLongPress?: () => void;
  pal: Palette;
}) {
  const glow = useSharedValue(0);
  const style = useAnimatedStyle(() => ({
    opacity: glow.value,
    transform: [{ scale: 0.8 + glow.value * 0.2 }],
  }));
  const size = Math.min(72, height + 6);
  const label = value === 'del' ? 'Delete' : value === 'paste' ? 'Paste code' : value;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={`otp-key-${value}`}
      onPress={() => {
        if (Platform.OS !== 'web') {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        }
        onPress();
      }}
      onLongPress={onLongPress}
      onPressIn={() => {
        glow.value = 1;
      }}
      onPressOut={() => {
        glow.value = withTiming(0, { duration: 360, easing: Easing.out(Easing.quad) });
      }}
      style={[styles.padKey, { height }, NO_OUTLINE]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.padGlow,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: pal.press,
          },
          style,
        ]}
      />
      {value === 'del' ? (
        <AppSymbol name="delete.left" size={24} color={pal.fg} weight="medium" />
      ) : value === 'paste' ? (
        <Text style={[styles.padPaste, { color: pal.link }]}>Paste</Text>
      ) : (
        <Text style={[styles.padDigit, { color: pal.fg }, TABULAR]}>{value}</Text>
      )}
    </Pressable>
  );
}

// ─── Screen ─────────────────────────────────────────────────────────────────

type Notice = 'sent' | 'calling' | 'empty-clipboard' | null;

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

export default function OtpVerificationScreen({
  data = DEFAULT_DATA,
  on = {},
}: OtpVerificationProps) {
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const resendTotal = data.resendSeconds ?? DEFAULT_RESEND_SECONDS;
  const initialLeft = data.initialSecondsLeft ?? resendTotal;

  const [code, setCode] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const [failed, setFailed] = useState('');
  const [notice, setNotice] = useState<Notice>(null);
  const [deadline, setDeadline] = useState(() => Date.now() + initialLeft * 1000);
  const [secondsLeft, setSecondsLeft] = useState(initialLeft);

  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const verified = status === 'success';
  const busy = status !== 'idle';

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    []
  );

  const later = (ms: number, run: () => void) => {
    timers.current.push(setTimeout(run, ms));
  };

  // ── Verifying ──

  const shake = useSharedValue(0);
  const sweep = useSharedValue(0);
  const rowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shake.value }],
  }));

  useEffect(() => {
    if (status !== 'checking') return;
    sweep.value = 0;
    sweep.value = withRepeat(
      withTiming(1, { duration: 820, easing: Easing.inOut(Easing.quad) }),
      -1
    );
    return () => cancelAnimation(sweep);
  }, [status, sweep]);

  const verify = (value: string) => {
    setStatus('checking');
    setFailed('');
    act(on.verify, { code: value }, 700).then(
      () => {
        setStatus('success');
        if (Platform.OS !== 'web') {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
            () => {}
          );
        }
      },
      (e) => {
        setStatus('error');
        setFailed(messageOf(e));
        if (Platform.OS !== 'web') {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
            () => {}
          );
        }
        shake.value = withSequence(
          withTiming(-10, { duration: 50 }),
          withTiming(10, { duration: 60 }),
          withTiming(-7, { duration: 60 }),
          withTiming(7, { duration: 60 }),
          withTiming(-3, { duration: 50 }),
          withTiming(0, { duration: 50 })
        );
        later(ERROR_HOLD_MS, () => {
          setCode('');
          setStatus('idle');
        });
      }
    );
  };

  const flash = (next: Notice) => {
    setNotice(next);
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), NOTICE_MS);
  };

  const enter = (raw: string) => {
    if (busy) return;
    const next = raw.replace(/\D/g, '').slice(0, CODE_LENGTH);
    if (next === code) return;
    setCode(next);
    if (next) setFailed('');
    if (next.length === CODE_LENGTH) verify(next);
  };

  const handlePaste = async () => {
    if (busy) return;
    try {
      let text = '';
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
        text = await navigator.clipboard.readText();
      } else {
        text = await Clipboard.getStringAsync();
      }
      const digits = (text || '').replace(/\D/g, '').slice(0, CODE_LENGTH);
      if (digits.length > 0) {
        enter(digits);
      } else {
        flash('empty-clipboard');
      }
    } catch {
      flash('empty-clipboard');
    }
  };

  const press = (key: string) => {
    if (key === 'paste') {
      void handlePaste();
      return;
    }
    enter(key === 'del' ? code.slice(0, -1) : code + key);
  };

  // Web hardware keyboard support
  const pressRef = useRef(press);
  useEffect(() => {
    pressRef.current = press;
  });
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.metaKey || e.ctrlKey || e.altKey || tag === 'INPUT' || tag === 'TEXTAREA') {
        return;
      }
      if (/^\d$/.test(e.key)) pressRef.current(e.key);
      else if (e.key === 'Backspace') pressRef.current('del');
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // ── Resend Countdown ──

  const drain = useSharedValue(resendTotal > 0 ? initialLeft / resendTotal : 0);
  useEffect(() => {
    const leftMs = Math.max(0, deadline - Date.now());
    const ratio = resendTotal > 0 ? leftMs / (resendTotal * 1000) : 0;
    drain.value = ratio;
    if (leftMs > 0) {
      drain.value = withTiming(0, { duration: leftMs, easing: Easing.linear });
    }
    const id = setInterval(() => {
      const s = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(s);
      if (s === 0) clearInterval(id);
    }, 250);
    return () => clearInterval(id);
  }, [deadline, drain, resendTotal]);

  const resend = () => {
    if (busy) return;
    setFailed('');
    act(on.resend, {}).then(
      () => {
        setDeadline(Date.now() + resendTotal * 1000);
        setSecondsLeft(resendTotal);
        setCode('');
        setFailed('');
        flash('sent');
        if (Platform.OS !== 'web') {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
            () => {}
          );
        }
      },
      (e) => {
        setFailed(messageOf(e));
        if (Platform.OS !== 'web') {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
            () => {}
          );
        }
      }
    );
  };

  const callMe = () => {
    if (busy || !on.callMe) return;
    act(on.callMe, {}).then(
      () => flash('calling'),
      (e) => setFailed(messageOf(e))
    );
  };

  // ── Responsive Layout (centred 500pt column on tablet/web > 600pt) ──

  const isWide = width > 600;
  const colWidth = isWide ? Math.min(width, 500) : width;
  const rowWidth = Math.min(colWidth, 440) - 48;
  const boxWidth = (rowWidth - BOX_GAP * 4 - DASH_W) / CODE_LENGTH;
  const boxX = (i: number) => i * (boxWidth + BOX_GAP) + (i >= 3 ? DASH_W - BOX_GAP : 0);
  const keyHeight = Math.max(
    46,
    Math.min(64, Math.floor((height - insets.top - insets.bottom - 450) / 4))
  );
  const [artTop, setArtTop] = useState(() =>
    Math.max(0, (height - insets.top - insets.bottom - 60 - keyHeight * 4 - 368) / 2)
  );

  const booted = useRef(false);
  const lastLength = useRef(0);
  const delayFor = (i: number) =>
    (booted.current ? 0 : 220) + Math.max(0, i - lastLength.current) * 45;
  useEffect(() => {
    booted.current = true;
    lastLength.current = code.length;
  }, [code]);

  const padOpacity = useSharedValue(busy ? 0.32 : 1);
  const resendOpacity = useSharedValue(verified ? 0 : 1);

  useEffect(() => {
    padOpacity.set(withTiming(busy ? 0.32 : 1, { duration: 220 }));
  }, [busy, padOpacity]);

  useEffect(() => {
    resendOpacity.set(
      withDelay(
        verified ? SUCCESS_BEAT : 0,
        withTiming(verified ? 0 : 1, { duration: 220 })
      )
    );
  }, [resendOpacity, verified]);

  const padStyle = useAnimatedStyle(() => ({ opacity: padOpacity.get() }));
  const resendStyle = useAnimatedStyle(() => ({ opacity: resendOpacity.get() }));

  const timer = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`;

  const box = (i: number) => (
    <CodeBox
      key={i}
      index={i}
      digit={code[i]}
      active={status === 'idle' && i === code.length}
      status={status}
      delay={delayFor(i)}
      width={boxWidth}
      x={boxX(i)}
      rowWidth={rowWidth}
      sweep={sweep}
      pal={c}
    />
  );

  return (
    <View style={[styles.screen, { backgroundColor: c.bg }]}>
      <Backdrop
        width={width}
        top={insets.top}
        cy={insets.top + 52 + artTop + ART_H / 2}
        pal={c}
      />

      <View style={[styles.column, isWide && styles.columnWide]}>
        <View style={[styles.body, { paddingTop: insets.top + 8 }]}>
          {/* Top bar */}
          <FadeSlideIn delay={30} style={styles.topBar}>
            <BackButton onPress={on.back} pal={c} />
          </FadeSlideIn>

          <View style={styles.main}>
            <View onLayout={(e: LayoutChangeEvent) => setArtTop(e.nativeEvent.layout.y)}>
              <FadeSlideIn delay={80}>
                <Illustration verified={verified} pal={c} />
              </FadeSlideIn>
            </View>

            {/* Cross-fading headline + subtitle */}
            <FadeSlideIn delay={130} style={styles.heading}>
              <View style={styles.titleSlot}>
                <Layer on={!verified} delay={verified ? SUCCESS_BEAT : 0}>
                  <Text accessibilityRole="header" style={[styles.title, { color: c.fg }]}>
                    Enter the code
                  </Text>
                </Layer>
                <Layer on={verified} delay={verified ? SUCCESS_BEAT : 0}>
                  <Text accessibilityRole="header" style={[styles.title, { color: c.fg }]}>
                    Verified
                  </Text>
                </Layer>
              </View>

              <View style={styles.subtitleSlot}>
                <Layer on={!verified} delay={verified ? SUCCESS_BEAT + 60 : 0}>
                  <Text numberOfLines={1} style={[styles.subtitle, { color: c.muted }]}>
                    Sent to{' '}
                    <Text style={[styles.strong, { color: c.fg }, TABULAR]}>
                      {data.destination}
                    </Text>
                    {on.changeNumber ? (
                      <>
                        {'  '}
                        <Text
                          accessibilityRole="link"
                          accessibilityLabel="Change account"
                          onPress={on.changeNumber}
                          style={[styles.strong, { color: c.link }]}
                          testID="otp-change-account"
                        >
                          {data.changeLabel || 'Change'}
                        </Text>
                      </>
                    ) : null}
                  </Text>
                </Layer>
                <Layer on={verified} delay={verified ? SUCCESS_BEAT + 60 : 0}>
                  <Text numberOfLines={1} style={[styles.subtitle, { color: c.muted }]}>
                    {data.verifiedSubtitle || 'Identity confirmed. Opening your workspace.'}
                  </Text>
                </Layer>
              </View>
            </FadeSlideIn>

            {/* 6-digit boxes over hidden autofill TextInput */}
            <FadeSlideIn delay={180} style={styles.codeSlot}>
              <Animated.View
                style={[styles.code, { width: rowWidth }, rowStyle]}
                testID="otp-code-row"
              >
                <View style={styles.row} accessibilityElementsHidden>
                  <View style={styles.boxGroup}>{[0, 1, 2].map(box)}</View>
                  <View style={styles.dashSlot}>
                    <View style={[styles.dash, { backgroundColor: c.faint }]} />
                  </View>
                  <View style={styles.boxGroup}>{[3, 4, 5].map(box)}</View>
                </View>

                <TextInput
                  ref={inputRef}
                  testID="otp-code-input"
                  value={code}
                  onChangeText={enter}
                  editable={!busy}
                  keyboardType="number-pad"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  maxLength={CODE_LENGTH}
                  selection={{ start: code.length, end: code.length }}
                  caretHidden
                  accessibilityLabel="Verification code"
                  style={[StyleSheet.absoluteFill, styles.hiddenInput, NO_OUTLINE]}
                />
              </Animated.View>
            </FadeSlideIn>

            {/* Live status line */}
            <View accessibilityLiveRegion="polite" style={styles.status}>
              {status === 'checking' ? (
                <View style={styles.statusRowWide}>
                  <Spinner color={c.link} track={c.border} />
                  <Text style={[styles.quiet, { color: c.muted }]}>Checking code</Text>
                </View>
              ) : failed ? (
                <View accessibilityRole="alert" style={styles.statusRow} testID="otp-error">
                  <AppSymbol
                    name="exclamationmark.circle"
                    size={15}
                    color={c.error}
                    weight="semibold"
                  />
                  <Text
                    numberOfLines={2}
                    style={[styles.statusText, { color: c.error }]}
                  >
                    {failed}
                  </Text>
                </View>
              ) : notice && !verified ? (
                <View style={styles.statusRow}>
                  {notice === 'sent' ? (
                    <AppSymbol
                      name="checkmark.circle"
                      size={15}
                      color={c.ok}
                      weight="semibold"
                    />
                  ) : notice === 'calling' ? (
                    <AppSymbol name="phone" size={14} color={c.link} weight="semibold" />
                  ) : (
                    <AppSymbol
                      name="info.circle"
                      size={14}
                      color={c.muted}
                      weight="semibold"
                    />
                  )}
                  <Text
                    style={[
                      styles.statusText,
                      {
                        color:
                          notice === 'sent'
                            ? c.ok
                            : notice === 'calling'
                              ? c.link
                              : c.muted,
                      },
                    ]}
                  >
                    {notice === 'sent'
                      ? 'New code sent'
                      : notice === 'calling'
                        ? 'Calling you with the code'
                        : 'No verification digits found in clipboard'}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Resend countdown / action */}
            <FadeSlideIn delay={230} style={styles.resendSlot}>
              <Animated.View
                pointerEvents={verified ? 'none' : 'auto'}
                accessibilityElementsHidden={verified}
                style={[styles.resend, resendStyle]}
              >
                <View style={styles.resendLine}>
                  {secondsLeft > 0 ? (
                    <View style={styles.statusRowWide}>
                      <CountdownRing left={drain} color={c.link} track={c.border} />
                      <Text style={[styles.resendWait, { color: c.muted }]}>
                        Resend code in{' '}
                        <Text style={[styles.strong, { color: c.fg }, TABULAR]}>
                          {timer}
                        </Text>
                      </Text>
                    </View>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Resend code"
                      onPress={resend}
                      hitSlop={10}
                      style={({ pressed }) => [
                        styles.resendButton,
                        { opacity: pressed ? 0.6 : 1 },
                      ]}
                      testID="otp-resend"
                    >
                      <AppSymbol
                        name="arrow.clockwise"
                        size={15}
                        color={c.link}
                        weight="semibold"
                      />
                      <Text style={[styles.resendLabel, { color: c.link }]}>
                        Resend code
                      </Text>
                    </Pressable>
                  )}
                </View>

                {on.callMe ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Call me instead"
                    onPress={callMe}
                    hitSlop={6}
                    style={({ pressed }) => [
                      styles.resendLine,
                      { opacity: pressed ? 0.6 : 1 },
                    ]}
                    testID="otp-call-me"
                  >
                    <Text style={[styles.quiet, { color: c.muted }]}>
                      Call me instead
                    </Text>
                  </Pressable>
                ) : null}
              </Animated.View>
            </FadeSlideIn>
          </View>
        </View>

        {/* On-screen number pad */}
        <FadeSlideIn
          delay={260}
          offsetY={16}
          style={[styles.padSlot, { paddingBottom: insets.bottom + 8 }]}
        >
          <Animated.View
            pointerEvents={busy ? 'none' : 'auto'}
            style={[styles.pad, padStyle]}
          >
            {PAD.map((row) => (
              <View key={row[0]} style={styles.padRow}>
                {row.map((k) => (
                  <PadKey
                    key={k}
                    value={k}
                    height={keyHeight}
                    onPress={() => press(k)}
                    onLongPress={k === 'del' ? () => enter('') : undefined}
                    pal={c}
                  />
                ))}
              </View>
            ))}
          </Animated.View>
        </FadeSlideIn>
      </View>
    </View>
  );
}

// ─── Styles ─────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: { flex: 1, overflow: 'hidden' },
  column: { flex: 1, width: '100%' },
  columnWide: { maxWidth: 500, alignSelf: 'center' },
  center: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  body: { flex: 1, paddingHorizontal: 24 },
  topBar: { height: 44, justifyContent: 'center' },
  main: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  backPress: { alignSelf: 'flex-start' },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Background
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
  },

  // Illustration
  art: { width: ART_W, height: ART_H },
  artCanvas: {
    width: 96,
    height: 90,
    transformOrigin: 'left top',
    transform: [{ scale: ART_SCALE }],
  },
  phone: {
    position: 'absolute',
    left: 6,
    top: 14,
    width: 46,
    height: 74,
    borderRadius: 13,
    borderCurve: 'continuous',
    transform: [{ rotate: '-8deg' }],
    shadowOpacity: 0.34,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  phoneFace: {
    flex: 1,
    borderRadius: 13,
    borderCurve: 'continuous',
    overflow: 'hidden',
    borderTopWidth: 1,
    borderTopColor: tint(ON_ACCENT, 0.45),
    alignItems: 'center',
  },
  phoneSpeaker: {
    marginTop: 6,
    width: 14,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: tint(ON_ACCENT, 0.6),
  },
  phoneLine: {
    marginTop: 6,
    width: 26,
    height: 4,
    borderRadius: 2,
    backgroundColor: tint(ON_ACCENT, 0.24),
  },
  phoneLineFirst: { marginTop: 17, backgroundColor: tint(ON_ACCENT, 0.42) },
  phoneLineShort: { width: 16, alignSelf: 'flex-start', marginLeft: 10 },
  bubble: {
    position: 'absolute',
    left: 40,
    top: 0,
    width: 56,
    height: 38,
    borderRadius: 19,
    borderBottomLeftRadius: 6,
    borderCurve: 'continuous',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    transformOrigin: 'left bottom',
  },
  bubbleShadowLight: {
    shadowColor: shade(ACCENT, 0.38),
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  bubbleShadowDark: {
    shadowColor: '#000000',
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  typing: { flexDirection: 'row', gap: 5 },
  typingDot: { width: 6, height: 6, borderRadius: 3 },

  // Heading
  heading: { marginTop: 14, alignSelf: 'stretch' },
  titleSlot: { height: 38 },
  title: {
    fontFamily: FontFamily.bold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: -0.7,
    textAlign: 'center',
  },
  subtitleSlot: { height: 24, marginTop: 4 },
  subtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
  },
  strong: { fontFamily: FontFamily.semiBold },

  // Code boxes
  codeSlot: { marginTop: 24 },
  code: { height: BOX_H },
  boxGroup: { flexDirection: 'row', gap: BOX_GAP },
  dashSlot: { width: DASH_W, alignItems: 'center' },
  dash: { width: 10, height: 3, borderRadius: 2 },
  hiddenInput: { opacity: 0, fontSize: 16, color: 'transparent' },
  box: { height: BOX_H, alignItems: 'center', justifyContent: 'center' },
  boxLayer: {
    borderRadius: BOX_RADIUS,
    borderCurve: 'continuous',
    borderWidth: 1.5,
  },
  boxClip: {
    borderRadius: BOX_RADIUS,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  shimmer: { width: SHIMMER_W, height: '100%' },
  boxFocus: {
    borderWidth: 2,
    shadowOpacity: 0.24,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
  },
  digit: {
    fontFamily: FontFamily.semiBold,
    fontSize: 27,
    lineHeight: 34,
  },
  caret: { position: 'absolute', width: 2.5, height: 26, borderRadius: 2 },

  // Status & Resend
  status: { minHeight: 24, marginTop: 12, justifyContent: 'center', paddingHorizontal: 8 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusRowWide: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusText: { fontFamily: FontFamily.semiBold, fontSize: 13.5, flexShrink: 1 },
  quiet: { fontFamily: FontFamily.medium, fontSize: 14 },
  spinner: { width: 15, height: 15, borderRadius: 8, borderWidth: 2 },
  resendSlot: { marginTop: 6 },
  resend: { alignItems: 'center' },
  resendLine: { height: 30, justifyContent: 'center' },
  resendWait: { fontFamily: FontFamily.regular, fontSize: 14.5 },
  resendButton: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  resendLabel: { fontFamily: FontFamily.semiBold, fontSize: 14.5 },
  countdownRing: {
    width: 18,
    height: 18,
    transform: [{ scaleX: -1 }, { rotate: '-90deg' }],
  },

  // Number pad
  padSlot: { paddingHorizontal: 24 },
  pad: { alignSelf: 'center', width: '100%', maxWidth: 392 },
  padRow: { flexDirection: 'row' },
  padKey: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  padGlow: { position: 'absolute' },
  padPaste: { fontFamily: FontFamily.semiBold, fontSize: 15.5 },
  padDigit: { fontFamily: FontFamily.medium, fontSize: 27 },
});
