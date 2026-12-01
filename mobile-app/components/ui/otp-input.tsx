import React, { ComponentRef, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius } from '@/theme/tokens';
import { AppText } from './app-text';

interface OtpInputProps {
  value: string;
  onChange: (val: string) => void;
  status: 'idle' | 'verified' | 'error';
  shakeKey?: number;
  testID?: string;
}

export function OtpInput({ value, onChange, status, shakeKey = 0, testID }: OtpInputProps) {
  const theme = useAppTheme();
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const translateX = useSharedValue(0);

  useEffect(() => {
    if (status === 'error' && shakeKey > 0) {
      translateX.set(
        withSequence(
          withTiming(-12, { duration: 55, easing: Easing.out(Easing.quad) }),
          withTiming(12, { duration: 60 }),
          withTiming(-8, { duration: 55 }),
          withTiming(8, { duration: 55 }),
          withTiming(-4, { duration: 45 }),
          withTiming(0, { duration: 45 })
        )
      );
    }
  }, [status, shakeKey, translateX]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }],
  }));

  const digits = value.replace(/\D/g, '').slice(0, 6);

  return (
    <View style={styles.container}>
      <TextInput
        ref={inputRef}
        testID={testID}
        value={digits}
        onChangeText={(txt) => onChange(txt.replace(/\D/g, '').slice(0, 6))}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={6}
        accessibilityLabel="6-digit verification code"
        style={styles.hiddenInput}
      />
      <Animated.View style={[styles.row, animStyle]}>
        {[0, 1, 2, 3, 4, 5].map((index) => {
          const ch = digits[index] || '';
          const isActive = status === 'idle' && index === Math.min(digits.length, 5);
          const bg =
            status === 'verified'
              ? theme.bgSuccessSoft
              : status === 'error'
                ? theme.bgDangerSoft
                : isActive
                  ? theme.bgInfoSoft
                  : theme.bgSurface;
          const border =
            status === 'verified'
              ? theme.success
              : status === 'error'
                ? theme.danger
                : isActive
                  ? theme.accentInfo
                  : ch
                    ? theme.textPrimary
                    : theme.border;
          const fg =
            status === 'verified'
              ? theme.success
              : status === 'error'
                ? theme.danger
                : isActive
                  ? theme.accentInfo
                  : theme.textPrimary;

          return (
            <Pressable
              key={index}
              onPress={() => inputRef.current?.focus()}
              style={[
                styles.cell,
                {
                  backgroundColor: bg,
                  borderColor: border,
                  borderWidth: isActive || status !== 'idle' ? 1.8 : 1.2,
                },
              ]}
            >
              <AppText variant="h2" color={fg} tabular>
                {ch || (isActive ? '|' : '')}
              </AppText>
            </Pressable>
          );
        })}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    width: '100%',
    alignItems: 'center',
  },
  hiddenInput: {
    position: 'absolute',
    width: '100%',
    height: 58,
    opacity: 0.02,
    zIndex: 2,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
  },
  cell: {
    width: 48,
    height: 56,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
