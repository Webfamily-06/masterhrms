import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Stop, Text as SvgText } from 'react-native-svg';
import { AppText } from '@/components/ui/app-text';
import { OpeningOrbitalStage } from '@/components/ui/opening-orbital-stage';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAppStore } from '@/store/app-store';
import { FontFamily, Motion, Radius, Shadows } from '@/theme/tokens';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function OpeningScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ manual?: string }>();
  const insets = useSafeAreaInsets();
  const hydrated = useAppStore((s) => s.hydrated);
  const token = useAppStore((s) => s.token);
  const isLocked = useAppStore((s) => s.isLocked);
  const onboardingDone = useAppStore((s) => s.onboardingDone);
  const permissionsDone = useAppStore((s) => s.permissionsDone);
  const hasLoggedInBefore = useAppStore((s) => s.hasLoggedInBefore);
  const isManualReturn = params.manual === '1';
  const [stageBox, setStageBox] = useState<{ width: number; height: number } | null>(null);

  const copyOpacity = useSharedValue(1);
  const copyTranslateY = useSharedValue(6);
  const btnScale = useSharedValue(1);

  const resolveNextRoute = () => {
    if (token && isLocked) return '/auth/biometric-unlock' as const;
    if (token) return '/loading' as const;
    if (hasLoggedInBefore || (onboardingDone && permissionsDone)) {
      return '/auth/login' as const;
    }
    if (onboardingDone && !permissionsDone) {
      return '/permissions' as const;
    }
    return '/onboarding' as const;
  };

  useEffect(() => {
    copyTranslateY.set(withSpring(0, Motion.springSettle));
  }, [copyTranslateY]);

  useEffect(() => {
    if (!hydrated || isManualReturn) return;
    const delay = token ? 1050 : 1350;
    const target = token
      ? isLocked
        ? '/auth/biometric-unlock'
        : '/loading'
      : hasLoggedInBefore || (onboardingDone && permissionsDone)
        ? '/auth/login'
        : onboardingDone && !permissionsDone
          ? '/permissions'
          : '/onboarding';

    const timer = setTimeout(() => {
      router.replace(target);
    }, delay);
    return () => clearTimeout(timer);
  }, [hydrated, isLocked, isManualReturn, hasLoggedInBefore, onboardingDone, permissionsDone, router, token]);

  const handleGetStarted = () => {
    if (!hydrated) return;
    router.replace(resolveNextRoute());
  };

  const copyStyle = useAnimatedStyle(() => ({
    opacity: copyOpacity.get(),
    transform: [{ translateY: copyTranslateY.get() }],
  }));

  const btnAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: btnScale.get() }],
  }));

  return (
    <View style={[styles.root, { backgroundColor: theme.bgCanvas }]}>
      <StatusBar hidden />

      <View style={[styles.content, { paddingTop: Math.max(insets.top, 20), paddingBottom: Math.max(insets.bottom, 24) }]}>
        <View
          style={styles.stageWrap}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            if (width > 0 && height > 0) {
              setStageBox((prev) =>
                prev && Math.abs(prev.width - width) < 2 && Math.abs(prev.height - height) < 2
                  ? prev
                  : { width, height }
              );
            }
          }}
        >
          <OpeningOrbitalStage availableWidth={stageBox?.width} availableHeight={stageBox?.height} />
        </View>

        <Animated.View style={[styles.bottomBlock, copyStyle]}>
          <View style={styles.copyGroup}>
            <AppText variant="bodySemiBold" color={theme.textMuted} style={styles.eyebrow}>
              Master HRMS
            </AppText>
            <AppText variant="display" color={theme.textPrimary} style={styles.headline}>
              Smart Workforce
            </AppText>
            <Svg width={240} height={40} viewBox="0 0 240 40">
              <Defs>
                <LinearGradient id="startsHereGrad" x1="0" y1="0" x2="240" y2="0" gradientUnits="userSpaceOnUse">
                  <Stop offset="0%" stopColor="#0D6EFD" />
                  <Stop offset="48%" stopColor="#7C3AED" />
                  <Stop offset="100%" stopColor="#FF6B00" />
                </LinearGradient>
              </Defs>
              <SvgText
                x={120}
                y={30}
                textAnchor="middle"
                fontSize={32}
                fontWeight="800"
                fontFamily={FontFamily.extraBold}
                fill="url(#startsHereGrad)"
              >
                Starts Here
              </SvgText>
            </Svg>
          </View>

          <AnimatedPressable
            testID="opening-get-started-btn"
            accessibilityRole="button"
            accessibilityLabel={token ? 'Continue to Workspace' : 'Get Started'}
            onPress={handleGetStarted}
            onPressIn={() => {
              btnScale.set(withTiming(Motion.pressScale, { duration: Motion.pressDuration }));
            }}
            onPressOut={() => {
              btnScale.set(withTiming(1, { duration: Motion.pressDuration }));
            }}
            style={[
              styles.ctaBtn,
              { backgroundColor: theme.brandPrimary },
              Shadows.elevatedMd,
              btnAnimStyle,
            ]}
          >
            <AppText variant="bodySemiBold" color={theme.textOnBrand} style={styles.ctaText}>
              {token ? 'Continue' : 'Get Started'}
            </AppText>
          </AnimatedPressable>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  },
  content: {
    flex: 1,
    width: '100%',
    justifyContent: 'space-between',
  },
  stageWrap: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomBlock: {
    width: '100%',
    paddingHorizontal: 24,
    alignItems: 'center',
    gap: 24,
    paddingBottom: 12,
  },
  copyGroup: {
    alignItems: 'center',
    gap: 4,
  },
  eyebrow: {
    fontSize: 16,
    letterSpacing: -0.2,
    marginBottom: 2,
  },
  headline: {
    fontSize: 32,
    lineHeight: 37,
    letterSpacing: -0.8,
    textAlign: 'center',
  },
  ctaBtn: {
    width: '100%',
    height: 54,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
});
