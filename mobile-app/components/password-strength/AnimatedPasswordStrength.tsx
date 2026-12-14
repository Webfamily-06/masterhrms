import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, {
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { AppSymbol } from '@/components/ui/app-symbol';
import { useAppTheme } from '@/hooks/use-app-theme';
import { DarkTheme, FontFamily, LightTheme, Radius } from '@/theme/tokens';
import {
  SCRAMBLE_NOISE,
  alphaHex,
  estimatePasswordStrength,
  getPasswordRules,
  normalizeHex,
  suggestStrongPassword,
} from '../starloom/color';
import { FluidTubeSvg } from './FluidTubeSvg';
import { LockSvg } from './LockSvg';

export interface AnimatedMobilePasswordStrengthProps {
  value: string;
  onChangeText: (password: string) => void;
  /** Called after "Suggest strong" resolves so caller can optionally auto-fill Confirm Password. */
  onSuggest?: (password: string) => void;
  label?: string;
  placeholder?: string;
  minLength?: number;
  showVaultHero?: boolean;
  showLock?: boolean;
  showSuggest?: boolean;
  testID?: string;
}

export function AnimatedMobilePasswordStrength({
  value,
  onChangeText,
  onSuggest,
  label = 'New Password',
  placeholder = 'Create a strong password',
  minLength = 8,
  showVaultHero = false,
  showLock = true,
  showSuggest = true,
  testID,
}: AnimatedMobilePasswordStrengthProps) {
  const theme = useAppTheme();
  const reduced = useReducedMotion();
  const isDark = theme.mode === 'dark';
  const hexPalette = isDark ? DarkTheme : LightTheme;
  const accentHex = normalizeHex(hexPalette.accentInfo || '#246BFD', '#246BFD');

  const [revealed, setRevealed] = useState(false);
  const [focused, setFocused] = useState(false);
  const [scrambling, setScrambling] = useState(false);
  const [shudderCount, setShudderCount] = useState(0);
  const scrambleTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const rulesList = useMemo(() => getPasswordRules(minLength), [minLength]);
  const strength = useMemo(
    () => estimatePasswordStrength(value, minLength, accentHex),
    [value, minLength, accentHex],
  );
  const locked = strength.level === 4;

  const prevLocked = useRef(false);
  const prevCommon = useRef(false);
  const fieldShake = useSharedValue(0);

  useEffect(() => {
    if (locked && !prevLocked.current) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    prevLocked.current = locked;
  }, [locked]);

  useEffect(() => {
    if (strength.common && !prevCommon.current) {
      setShudderCount((c) => c + 1);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      if (!reduced) {
        fieldShake.value = withSequence(
          withTiming(-6, { duration: 55 }),
          withTiming(5, { duration: 55 }),
          withTiming(-3, { duration: 55 }),
          withTiming(0, { duration: 55 }),
        );
      }
    }
    prevCommon.current = strength.common;
  }, [strength.common, reduced, fieldShake]);

  useEffect(
    () => () => {
      if (scrambleTimerRef.current) clearInterval(scrambleTimerRef.current);
    },
    [],
  );

  const handleSuggest = () => {
    if (scrambling) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const target = suggestStrongPassword();
    setRevealed(true);

    if (reduced) {
      onChangeText(target);
      onSuggest?.(target);
      return;
    }

    setScrambling(true);
    let resolved = 0;
    let tick = 0;
    if (scrambleTimerRef.current) clearInterval(scrambleTimerRef.current);
    scrambleTimerRef.current = setInterval(() => {
      tick++;
      if (tick >= 3) resolved = Math.min(target.length, resolved + 1);
      let scrambled = target.slice(0, resolved);
      for (let i = resolved; i < target.length; i++) {
        scrambled += SCRAMBLE_NOISE[(i * 7 + tick * 13) % SCRAMBLE_NOISE.length];
      }
      onChangeText(scrambled);
      if (resolved >= target.length) {
        if (scrambleTimerRef.current) clearInterval(scrambleTimerRef.current);
        scrambleTimerRef.current = null;
        setScrambling(false);
        onChangeText(target);
        onSuggest?.(target);
      }
    }, 38);
  };

  const fieldAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: fieldShake.value }],
  }));

  const statusText = strength.common
    ? 'Too common — easy to guess'
    : value.length > 0
      ? `Time to crack · ${strength.crack}`
      : `Use ${minLength}+ characters with mixed case, number & symbol.`;

  return (
    <Animated.View
      testID={testID}
      layout={LinearTransition.springify().damping(22).stiffness(260)}
      style={styles.root}
    >
      {/* Optional Vault Hero Panel */}
      {showVaultHero && (
        <View
          style={[
            styles.vaultHero,
            {
              backgroundColor: alphaHex(strength.color, isDark ? 0.14 : 0.08),
              borderColor: alphaHex(strength.color, 0.28),
            },
          ]}
        >
          <LockSvg color={strength.color} locked={locked} shudderSignal={shudderCount} size={86} />
          <Text style={[styles.vaultLabel, { color: value.length ? strength.color : theme.textMuted }]}>
            {value.length ? strength.label : 'Waiting for a password'}
          </Text>
          <Text style={[styles.vaultSub, { color: theme.textSecondary }]}>
            {value.length
              ? strength.common
                ? 'Found in common password lists'
                : `Would take ${strength.crack} to crack`
              : 'Your strength read-out appears here'}
          </Text>
        </View>
      )}

      {/* Header Row: compact padlock + label + Suggest Strong */}
      <View style={styles.labelRow}>
        <View style={styles.labelLeft}>
          {!showVaultHero && showLock && (
            <LockSvg color={strength.color} locked={locked} shudderSignal={shudderCount} size={28} />
          )}
          <Text style={[styles.label, { color: theme.textPrimary }]}>{label}</Text>
        </View>
        {showSuggest && (
          <Pressable
            onPress={handleSuggest}
            disabled={scrambling}
            style={({ pressed }) => [styles.suggestBtn, pressed && { opacity: 0.7 }]}
          >
            <AppSymbol name="key" size={13} color={accentHex} weight="semibold" />
            <Text style={[styles.suggestText, { color: accentHex }]}>
              {scrambling ? 'Generating…' : 'Suggest strong'}
            </Text>
          </Pressable>
        )}
      </View>

      {/* Glowing Animated Password Input */}
      <Animated.View
        style={[
          styles.field,
          {
            backgroundColor: theme.bgSurfaceAlt,
            borderColor: focused ? strength.color : theme.border,
            borderWidth: focused ? 1.8 : 1,
          },
          fieldAnimStyle,
        ]}
      >
        <View style={[styles.keyBadge, { backgroundColor: strength.color }]}>
          <AppSymbol name="key" size={14} color="#FFFFFF" weight="semibold" />
        </View>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          secureTextEntry={!revealed}
          autoComplete="new-password"
          textContentType="newPassword"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="next"
          placeholder={placeholder}
          placeholderTextColor={theme.textMuted}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.input, { color: theme.textPrimary }]}
        />
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            setRevealed((r) => !r);
          }}
          hitSlop={8}
          accessibilityLabel={revealed ? 'Hide password' : 'Show password'}
          style={styles.eyeBtn}
        >
          <AppSymbol name={revealed ? 'eye.slash' : 'eye'} size={18} color={theme.textSecondary} weight="medium" />
        </Pressable>
      </Animated.View>

      {/* Strength Label + Glass FluidTube + Crack Time */}
      <View style={styles.meterBlock}>
        <View style={styles.meterHeader}>
          <Text style={[styles.meterTitle, { color: theme.textSecondary }]}>Password strength</Text>
          <Text style={[styles.meterValue, { color: value.length ? strength.color : theme.textMuted }]}>
            {value.length ? strength.label : '—'}
          </Text>
        </View>
        <FluidTubeSvg fill={strength.fill} color={strength.color} isDark={isDark} height={17} />
        <View style={styles.statusRow}>
          <AppSymbol
            name={strength.common ? 'exclamationmark.triangle' : value.length ? 'clock' : 'info.circle'}
            size={13}
            color={strength.common ? '#D97706' : theme.textMuted}
            weight="medium"
          />
          <Text
            style={[
              styles.statusText,
              { color: strength.common ? '#D97706' : theme.textSecondary },
            ]}
          >
            {statusText}
          </Text>
        </View>
      </View>

      {/* 4-Rule Animated Checklist */}
      <View style={styles.checklistGrid}>
        {rulesList.map((rule) => {
          const met = strength.rules[rule.id];
          return (
            <View key={rule.id} style={styles.ruleItem}>
              <View
                style={[
                  styles.tickCircle,
                  {
                    backgroundColor: met ? strength.color : 'transparent',
                    borderColor: met ? strength.color : theme.border,
                  },
                ]}
              >
                {met ? <AppSymbol name="checkmark" size={10} color="#FFFFFF" weight="bold" /> : null}
              </View>
              <Text
                style={[
                  styles.ruleLabel,
                  {
                    color: met ? theme.textPrimary : theme.textMuted,
                    fontFamily: met ? FontFamily.semiBold : FontFamily.regular,
                  },
                ]}
              >
                {rule.label}
              </Text>
            </View>
          );
        })}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    gap: 10,
  },
  vaultHero: {
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: 1,
    alignItems: 'center',
    paddingVertical: 20,
    paddingHorizontal: 16,
    gap: 6,
    marginBottom: 4,
  },
  vaultLabel: {
    fontFamily: FontFamily.bold,
    fontSize: 22,
    letterSpacing: -0.4,
    marginTop: 6,
  },
  vaultSub: {
    fontFamily: FontFamily.regular,
    fontSize: 13,
    textAlign: 'center',
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  labelLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  label: {
    fontFamily: FontFamily.semiBold,
    fontSize: 13.5,
  },
  suggestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  suggestText: {
    fontFamily: FontFamily.semiBold,
    fontSize: 12.5,
  },
  field: {
    height: 50,
    borderRadius: 15,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 10,
  },
  keyBadge: {
    width: 28,
    height: 28,
    borderRadius: 9,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    fontFamily: FontFamily.medium,
    fontSize: 15.5,
    paddingVertical: 0,
  },
  eyeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meterBlock: {
    gap: 7,
    marginTop: 2,
  },
  meterHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  meterTitle: {
    fontFamily: FontFamily.medium,
    fontSize: 12.5,
  },
  meterValue: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusText: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    flex: 1,
  },
  checklistGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 8,
    columnGap: 12,
    marginTop: 2,
  },
  ruleItem: {
    width: '47%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  tickCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ruleLabel: {
    fontSize: 12.5,
  },
});
