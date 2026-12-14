import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { AnimatedMobileOtp } from '@/components/otp-verification';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius } from '@/theme/tokens';

export interface OtpInputProps {
  value: string;
  onChange: (val: string) => void;
  status: 'idle' | 'verified' | 'error';
  shakeKey?: number;
  testID?: string;
  title?: string;
  subtitle?: string;
  autoFocus?: boolean;
}

export function OtpInput({
  value,
  onChange,
  status,
  shakeKey = 0,
  testID,
  title = 'Verification code',
  subtitle = 'Enter the 6-digit verification code.',
  autoFocus = false,
}: OtpInputProps) {
  const theme = useAppTheme();
  const reduced = useReducedMotion();
  const translateX = useSharedValue(0);

  useEffect(() => {
    if (status === 'error' && shakeKey > 0 && !reduced) {
      translateX.set(
        withSequence(
          withTiming(-10, { duration: 55, easing: Easing.out(Easing.quad) }),
          withTiming(10, { duration: 60 }),
          withTiming(-6, { duration: 55 }),
          withTiming(6, { duration: 55 }),
          withTiming(0, { duration: 45 })
        )
      );
    }
  }, [status, shakeKey, reduced, translateX]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }],
  }));

  return (
    <Animated.View style={[styles.container, animStyle]}>
      <AnimatedMobileOtp
        embedded
        showShield={false}
        showSubmitButton={false}
        showResend={false}
        title={status === 'verified' ? 'Code verified' : title}
        subtitle={
          status === 'verified' ? 'Verification code accepted.' : subtitle
        }
        value={value}
        onChange={onChange}
        autoFocus={autoFocus}
        errorMessage={status === 'error' ? 'Invalid code' : null}
        testID={testID}
      />

      {status === 'verified' ? (
        <View
          style={[
            styles.verifiedBadge,
            { backgroundColor: theme.bgSuccessSoft, borderColor: theme.success },
          ]}
        >
          <AppSymbol
            name="checkmark.circle"
            size={14}
            color={theme.success}
            weight="semibold"
            filled
          />
          <AppText variant="captionSemiBold" color={theme.success}>
            Code verified
          </AppText>
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
    gap: 8,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
