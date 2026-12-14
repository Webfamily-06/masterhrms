import * as Haptics from 'expo-haptics';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  ZoomIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { AppSymbol } from '@/components/ui/app-symbol';
import { useAppTheme } from '@/hooks/use-app-theme';
import { DarkTheme, FontFamily, LightTheme, Radius } from '@/theme/tokens';
import { alphaHex, normalizeHex } from '../starloom/color';
import { ShieldSvg, type ShieldStage } from './ShieldSvg';

const SLOT_COUNT = 6;
const GREEN = '#22C55E';
const RED = '#EF4444';

export type MobileOtpVerifyResult = boolean | { ok: boolean; error?: string } | void;

export interface AnimatedMobileOtpProps {
  title?: string;
  subtitle?: string;
  verifiedTitle?: string;
  verifiedSubtitle?: string;
  submitLabel?: string;
  continueLabel?: string;
  embedded?: boolean;
  showShield?: boolean;
  showSubmitButton?: boolean;
  showResend?: boolean;
  autoFocus?: boolean;
  value?: string;
  onChange?: (code: string) => void;
  onVerify?: (code: string) => Promise<MobileOtpVerifyResult> | MobileOtpVerifyResult;
  onResend?: () => Promise<void> | void;
  onContinue?: () => void;
  initialResendSeconds?: number;
  errorMessage?: string | null;
  testID?: string;
}

export function AnimatedMobileOtp({
  title = 'Verification code',
  subtitle = 'Enter the 6-digit code sent to your device.',
  verifiedTitle = 'Identity verified',
  verifiedSubtitle = 'Your verification code was accepted.',
  submitLabel = 'Verify identity',
  continueLabel = 'Continue',
  embedded = false,
  showShield = true,
  showSubmitButton = true,
  showResend = true,
  autoFocus = false,
  value,
  onChange,
  onVerify,
  onResend,
  onContinue,
  initialResendSeconds = 30,
  errorMessage,
  testID,
}: AnimatedMobileOtpProps) {
  const theme = useAppTheme();
  const reduced = useReducedMotion();
  const { width: screenWidth } = useWindowDimensions();
  const isDark = theme.mode === 'dark';
  const hexPalette = isDark ? DarkTheme : LightTheme;
  const accentHex = normalizeHex(hexPalette.accentInfo || '#246BFD', '#246BFD');

  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const isControlled = value !== undefined;
  const [internalCode, setInternalCode] = useState('');
  const code = isControlled ? value.replace(/\D/g, '').slice(0, SLOT_COUNT) : internalCode;

  const [stage, setStage] = useState<ShieldStage>('entry');
  const [focused, setFocused] = useState(false);
  const [failureText, setFailureText] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(initialResendSeconds);
  const [resending, setResending] = useState(false);

  const rowShake = useSharedValue(0);
  const ringX = useSharedValue(0);
  const caretOpacity = useSharedValue(1);

  const maxRowWidth = Math.min(324, Math.max(256, screenWidth - (embedded ? 56 : 76)));
  const slotGap = 8;
  const slotW = Math.floor((maxRowWidth - slotGap * (SLOT_COUNT - 1)) / SLOT_COUNT);
  const slotH = Math.round(slotW * 1.24);
  const totalRowWidth = slotW * SLOT_COUNT + slotGap * (SLOT_COUNT - 1);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  useEffect(() => {
    if (autoFocus) {
      const t = setTimeout(() => inputRef.current?.focus(), 180);
      return () => clearTimeout(t);
    }
  }, [autoFocus]);

  useEffect(() => {
    if (reduced) {
      caretOpacity.value = 1;
      return;
    }
    caretOpacity.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 480 }),
        withTiming(0, { duration: 120 }),
        withTiming(0, { duration: 360 }),
        withTiming(1, { duration: 120 }),
      ),
      -1,
      false,
    );
  }, [reduced, caretOpacity]);

  const activeIndex = Math.min(code.length, SLOT_COUNT - 1);
  useEffect(() => {
    const targetX = activeIndex * (slotW + slotGap);
    ringX.value = reduced ? targetX : withSpring(targetX, { damping: 22, stiffness: 320, mass: 0.85 });
  }, [activeIndex, slotW, slotGap, reduced, ringX]);

  const editable = stage === 'entry' || stage === 'retry';

  const applyCode = (raw: string) => {
    const clean = raw.replace(/\D/g, '').slice(0, SLOT_COUNT);
    if (clean.length > code.length) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    if (!isControlled) setInternalCode(clean);
    onChange?.(clean);
  };

  const triggerFailure = (msg: string) => {
    setFailureText(msg);
    setStage('failure');
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    if (!reduced) {
      rowShake.value = withSequence(
        withTiming(-12, { duration: 55 }),
        withTiming(11, { duration: 60 }),
        withTiming(-8, { duration: 60 }),
        withTiming(5, { duration: 55 }),
        withTiming(0, { duration: 55 }),
      );
    }
    // Drain digits right-to-left then return to retry
    setTimeout(() => {
      applyCode('');
      setStage('retry');
      inputRef.current?.focus();
    }, 1050);
  };

  useEffect(() => {
    if (errorMessage) triggerFailure(errorMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [errorMessage]);

  const handleSubmit = async () => {
    if (stage === 'verified') {
      onContinue?.();
      return;
    }
    if (code.length < SLOT_COUNT || !editable || !onVerify) return;
    setStage('verifying');
    setFailureText(null);
    inputRef.current?.blur();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

    try {
      const res = await onVerify(code);
      const ok = res === undefined ? true : typeof res === 'boolean' ? res : res.ok;
      if (ok) {
        setStage('success');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        setTimeout(() => {
          setStage('verified');
        }, 900);
      } else {
        const err = typeof res === 'object' && res?.error ? res.error : 'Incorrect verification code. Try again.';
        triggerFailure(err);
      }
    } catch (err: any) {
      triggerFailure(err?.message || 'Verification failed. Please try again.');
    }
  };

  const handleResendPress = async () => {
    if (resendIn > 0 || resending) return;
    setResending(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      await onResend?.();
      setResendIn(30);
    } finally {
      setResending(false);
    }
  };

  const rowAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: rowShake.value }],
  }));

  const focusRingStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: ringX.value }],
  }));

  const caretStyle = useAnimatedStyle(() => ({
    opacity: caretOpacity.value,
  }));

  const showFocusRing = focused && editable && code.length < SLOT_COUNT;
  const ready = code.length === SLOT_COUNT;
  const btnBg =
    stage === 'success' || stage === 'verified'
      ? GREEN
      : stage === 'failure'
        ? RED
        : accentHex;

  const heading =
    stage === 'verified' ? verifiedTitle : stage === 'failure' || stage === 'retry' ? 'Incorrect code' : title;
  const subcopy =
    stage === 'verified'
      ? verifiedSubtitle
      : stage === 'failure'
        ? 'Double-check the code and try again.'
        : subtitle;

  return (
    <View
      testID={testID}
      style={[
        styles.container,
        !embedded && [
          styles.card,
          { backgroundColor: theme.bgSurface, borderColor: theme.border },
        ],
      ]}
    >
      {showShield && (
        <View style={styles.shieldWrap}>
          <ShieldSvg accent={accentHex} stage={stage} size={86} />
        </View>
      )}

      {/* Copy placed above input */}
      <View style={styles.copyWrap}>
        <Text style={[styles.title, { color: theme.textPrimary }]}>{heading}</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>{subcopy}</Text>
      </View>

      {/* 6 Animated Glass Slots + Single Overlaid one-time-code TextInput */}
      <View style={[styles.slotsOuter, { width: totalRowWidth, height: slotH }]}>
        {stage === 'verified' ? (
          <Animated.View
            entering={reduced ? undefined : FadeIn.duration(360)}
            style={[
              styles.verifiedPill,
              {
                height: slotH,
                backgroundColor: isDark ? '#12301F' : '#E9FBF0',
                borderColor: alphaHex(GREEN, 0.55),
              },
            ]}
          >
            <View style={styles.verifiedDot}>
              <AppSymbol name="checkmark" size={14} color="#FFFFFF" weight="bold" />
            </View>
            <Text style={[styles.verifiedText, { color: isDark ? '#4ADE80' : '#15803D' }]}>
              Code accepted · {code.slice(0, 3)} {code.slice(3)}
            </Text>
          </Animated.View>
        ) : (
          <Animated.View style={[styles.slotsRow, { gap: slotGap }, rowAnimStyle]}>
            {Array.from({ length: SLOT_COUNT }, (_, i) => {
              const digit = code[i] || '';
              const isSuccess = stage === 'success';
              const isErr = stage === 'failure';
              const borderColor = isSuccess
                ? GREEN
                : isErr
                  ? RED
                  : theme.border;
              const slotBg = isSuccess
                ? isDark ? '#12301F' : '#E9FBF0'
                : isErr
                  ? isDark ? '#3A1618' : '#FEF0F0'
                  : theme.bgSurfaceAlt;

              return (
                <Pressable
                  key={i}
                  onPress={() => editable && inputRef.current?.focus()}
                  style={[
                    styles.slot,
                    {
                      width: slotW,
                      height: slotH,
                      backgroundColor: slotBg,
                      borderColor,
                    },
                  ]}
                >
                  {digit ? (
                    <Animated.Text
                      key={`${i}-${digit}`}
                      entering={reduced ? undefined : ZoomIn.springify().damping(16).stiffness(320)}
                      style={[
                        styles.digit,
                        {
                          color: isSuccess
                            ? isDark ? '#4ADE80' : '#15803D'
                            : isErr
                              ? isDark ? '#F87171' : '#B91C1C'
                              : theme.textPrimary,
                        },
                      ]}
                    >
                      {digit}
                    </Animated.Text>
                  ) : showFocusRing && i === code.length ? (
                    <Animated.View
                      style={[
                        styles.caret,
                        { backgroundColor: accentHex },
                        caretStyle,
                      ]}
                    />
                  ) : null}
                </Pressable>
              );
            })}

            {/* Sliding Animated Focus Ring */}
            {showFocusRing && (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.focusRing,
                  {
                    width: slotW,
                    height: slotH,
                    borderColor: accentHex,
                  },
                  focusRingStyle,
                ]}
              />
            )}

            <TextInput
              ref={inputRef}
              value={code}
              onChangeText={applyCode}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              autoCapitalize="none"
              returnKeyType="done"
              maxLength={SLOT_COUNT}
              editable={editable}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onSubmitEditing={() => void handleSubmit()}
              accessibilityLabel="6-digit verification code"
              style={styles.hiddenInput}
              caretHidden
            />
          </Animated.View>
        )}
      </View>

      {/* Status / Error / Resend Line */}
      <View style={styles.statusWrap}>
        {stage === 'verifying' ? (
          <Text style={[styles.statusMuted, { color: theme.textSecondary }]}>Checking your code securely…</Text>
        ) : stage === 'verified' ? (
          <View style={styles.statusInline}>
            <AppSymbol name="shield.checkmark" size={14} color={GREEN} weight="semibold" />
            <Text style={[styles.statusMuted, { color: theme.textSecondary }]}>Protected by two-step verification</Text>
          </View>
        ) : failureText ? (
          <View style={styles.statusInline}>
            <AppSymbol name="exclamationmark.circle" size={14} color={RED} weight="semibold" />
            <Text style={[styles.statusError, { color: RED }]}>{failureText}</Text>
          </View>
        ) : showResend ? (
          <View style={styles.statusInline}>
            <Text style={[styles.statusMuted, { color: theme.textSecondary }]}>Didn’t get a code? </Text>
            <Pressable onPress={() => void handleResendPress()} disabled={resendIn > 0 || resending}>
              <Text
                style={[
                  styles.resendLink,
                  { color: resendIn > 0 ? theme.textMuted : accentHex },
                ]}
              >
                {resending ? 'Sending…' : resendIn > 0 ? `Resend in 0:${String(resendIn).padStart(2, '0')}` : 'Resend code'}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      {/* Morphing Action Button */}
      {showSubmitButton && (
        <Pressable
          onPress={() => void handleSubmit()}
          disabled={(!ready && stage !== 'verified') || stage === 'verifying' || stage === 'failure'}
          style={({ pressed }) => [
            styles.ctaButton,
            {
              width: stage === 'verifying' || stage === 'failure' ? 52 : totalRowWidth,
              backgroundColor: btnBg,
              opacity: ready || stage === 'verified' || stage === 'verifying' || stage === 'failure' ? (pressed ? 0.92 : 1) : 0.45,
            },
          ]}
        >
          {stage === 'verifying' || stage === 'success' ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : stage === 'failure' ? (
            <AppSymbol name="xmark" size={20} color="#FFFFFF" weight="bold" />
          ) : stage === 'verified' ? (
            <View style={styles.ctaInline}>
              <Text style={styles.ctaText}>{continueLabel}</Text>
              <AppSymbol name="arrow.right" size={16} color="#FFFFFF" weight="bold" />
            </View>
          ) : (
            <Text style={styles.ctaText}>{submitLabel}</Text>
          )}
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    width: '100%',
  },
  card: {
    borderRadius: Radius.xxl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingVertical: 26,
  },
  shieldWrap: {
    marginBottom: 14,
  },
  copyWrap: {
    alignItems: 'center',
    gap: 5,
    marginBottom: 20,
  },
  title: {
    fontFamily: FontFamily.bold,
    fontSize: 21,
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
  },
  slotsOuter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotsRow: {
    flexDirection: 'row',
    position: 'relative',
  },
  slot: {
    borderRadius: 15,
    borderCurve: 'continuous',
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusRing: {
    position: 'absolute',
    top: 0,
    left: 0,
    borderRadius: 15,
    borderCurve: 'continuous',
    borderWidth: 2.2,
  },
  digit: {
    fontFamily: FontFamily.bold,
    fontSize: 24,
    fontVariant: ['tabular-nums'],
  },
  caret: {
    width: 2.5,
    height: 22,
    borderRadius: 2,
  },
  hiddenInput: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.01,
    fontSize: 16,
  },
  verifiedPill: {
    width: '100%',
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  verifiedDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: GREEN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedText: {
    fontFamily: FontFamily.semiBold,
    fontSize: 14.5,
  },
  statusWrap: {
    marginTop: 14,
    minHeight: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statusMuted: {
    fontFamily: FontFamily.regular,
    fontSize: 12.5,
  },
  statusError: {
    fontFamily: FontFamily.semiBold,
    fontSize: 12.5,
  },
  resendLink: {
    fontFamily: FontFamily.semiBold,
    fontSize: 12.5,
  },
  ctaButton: {
    marginTop: 18,
    height: 50,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ctaText: {
    fontFamily: FontFamily.semiBold,
    fontSize: 15.5,
    color: '#FFFFFF',
  },
});
