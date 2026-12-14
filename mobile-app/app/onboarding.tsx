import React, { useCallback, useEffect, useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AppSymbol } from '@/components/ui/app-symbol';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Extrapolation,
  interpolate,
  SharedValue,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { AnimatedCtaButton } from '@/components/ui/animated-cta-button';
import { AppText } from '@/components/ui/app-text';
import { LottiePlayer } from '@/components/ui/lottie-player';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAppStore } from '@/store/app-store';
import { BrandColors, FontFamily, Radius } from '@/theme/tokens';

const SLIDES = [
  {
    key: 'insights',
    title: 'Live Shift &\nWorkforce Insights',
    description:
      'Monitor your shift schedule, logged hours, attendance metrics, and daily KPIs in real time from one smart hub.',
    cta: 'Continue',
    lottie: require('../assets/lottie/isometric_data_analysis.json'),
  },
  {
    key: 'profiles',
    title: 'Digital Employee ID\n& Team Profiles',
    description:
      'Access your verified employee card, explore colleague directories, and manage leave or HR requests effortlessly.',
    cta: 'Continue',
    lottie: require('../assets/lottie/profile_user_card.json'),
  },
  {
    key: 'enterprise',
    title: 'Your Enterprise\nWorkspace Connected',
    description:
      'Connect with your organization across office, field, and remote locations—with payslips and 5 daily apps built in.',
    cta: 'Set Permissions',
    lottie: require('../assets/lottie/city_skyline_building.json'),
  },
] as const;

function AnimatedPagerDot({
  idx,
  scrollX,
  width,
  isLastActive,
  onPress,
}: {
  idx: number;
  scrollX: SharedValue<number>;
  width: number;
  isLastActive: boolean;
  onPress: () => void;
}) {
  const animStyle = useAnimatedStyle(() => {
    const input = [(idx - 1) * width, idx * width, (idx + 1) * width];
    const dotWidth = interpolate(scrollX.get(), input, [7, 24, 7], Extrapolation.CLAMP);
    const opacity = interpolate(scrollX.get(), input, [0.45, 1, 0.45], Extrapolation.CLAMP);
    return {
      width: dotWidth,
      opacity,
    };
  });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Slide ${idx + 1}`}
      onPress={onPress}
      hitSlop={10}
    >
      <Animated.View
        style={[
          styles.dot,
          { backgroundColor: isLastActive ? BrandColors.orange : BrandColors.blue },
          animStyle,
        ]}
      />
    </Pressable>
  );
}

export default function OnboardingScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ slide?: string }>();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const completeOnboarding = useAppStore((s) => s.completeOnboarding);
  const token = useAppStore((s) => s.token);
  const isLocked = useAppStore((s) => s.isLocked);
  const permissionsDone = useAppStore((s) => s.permissionsDone);
  const hasLoggedInBefore = useAppStore((s) => s.hasLoggedInBefore);

  const initialSlide = Math.max(
    0,
    Math.min(SLIDES.length - 1, Number.parseInt(params.slide ?? '0', 10) || 0)
  );

  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const scrollX = useSharedValue(initialSlide * width);
  const [index, setIndex] = useState(initialSlide);
  const [secondaryReady, setSecondaryReady] = useState(initialSlide > 0);

  // Defer mounting slides 2 & 3 by 1 frame so slide 1 paints instantaneously
  useEffect(() => {
    if (secondaryReady) return;
    const id = setTimeout(() => setSecondaryReady(true), 60);
    return () => clearTimeout(id);
  }, [secondaryReady]);

  // If returning from Permissions screen to Slide 3, snap ScrollView cleanly to target slide
  useEffect(() => {
    if (initialSlide > 0 && width > 0) {
      const id = setTimeout(() => {
        scrollRef.current?.scrollTo({ x: initialSlide * width, animated: false });
        scrollX.set(initialSlide * width);
      }, 20);
      return () => clearTimeout(id);
    }
  }, [initialSlide, scrollRef, scrollX, width]);

  const stageWidth = Math.max(260, width - 32);
  const stageHeight = Math.min(390, Math.max(240, Math.round(height * 0.42)));

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollX.set(event.contentOffset.x);
    },
  });

  const handleMomentumEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const next = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width));
      const clamped = Math.max(0, Math.min(SLIDES.length - 1, next));
      setIndex(clamped);
    },
    [width]
  );

  const goToSlide = useCallback(
    (target: number) => {
      const clamped = Math.max(0, Math.min(SLIDES.length - 1, target));
      setIndex(clamped);
      scrollRef.current?.scrollTo({ x: clamped * width, animated: true });
    },
    [scrollRef, width]
  );

  const handleSkipOrFinish = useCallback(async () => {
    await completeOnboarding();
    if (token && isLocked) {
      router.replace('/auth/biometric-unlock');
    } else if (token) {
      router.replace('/loading');
    } else if (hasLoggedInBefore || permissionsDone) {
      router.replace('/auth/login');
    } else {
      router.replace('/permissions');
    }
  }, [completeOnboarding, hasLoggedInBefore, isLocked, permissionsDone, router, token]);

  const handleNext = () => {
    if (index < SLIDES.length - 1) {
      goToSlide(index + 1);
    } else {
      void handleSkipOrFinish();
    }
  };

  const handleLeftAction = () => {
    if (index === 0) {
      void handleSkipOrFinish();
    } else {
      goToSlide(index - 1);
    }
  };

  const isLast = index === SLIDES.length - 1;
  const slide = SLIDES[index];

  return (
    <View style={[styles.root, { backgroundColor: theme.bgCanvas }]}>
      <StatusBar hidden />

      <View
        style={[
          styles.container,
          {
            paddingTop: Math.max(insets.top + 24, 52),
            paddingBottom: Math.max(insets.bottom + 16, 28),
          },
        ]}
      >
        {/* Horizontal Swipeable Pager (Left / Right Gestures) */}
        <Animated.ScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          bounces
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          scrollEventThrottle={16}
          onScroll={scrollHandler}
          onScrollEndDrag={handleMomentumEnd}
          onMomentumScrollEnd={handleMomentumEnd}
          style={styles.pager}
          contentContainerStyle={styles.pagerContent}
        >
          {SLIDES.map((item, i) => {
            const shouldMountLottie = i === 0 || secondaryReady;
            return (
              <View key={item.key} style={[styles.page, { width }]}>
                <View style={styles.copyBlock}>
                  <AppText variant="display" color={theme.textPrimary} style={styles.titleText}>
                    {item.title}
                  </AppText>
                  <AppText variant="body" color={theme.textSecondary} style={styles.descText}>
                    {item.description}
                  </AppText>
                </View>

                <View style={styles.stageWrap}>
                  {shouldMountLottie ? (
                    <LottiePlayer
                      source={item.lottie}
                      style={{ width: stageWidth, height: stageHeight }}
                      autoPlay
                      loop
                      active={index === i}
                    />
                  ) : (
                    <View style={{ width: stageWidth, height: stageHeight }} />
                  )}
                </View>
              </View>
            );
          })}
        </Animated.ScrollView>

        {/* Bottom Dock */}
        <View style={styles.bottomDock}>
          <View style={styles.dotsRow}>
            {SLIDES.map((s, i) => (
              <AnimatedPagerDot
                key={s.key}
                idx={i}
                scrollX={scrollX}
                width={width}
                isLastActive={index === SLIDES.length - 1 && i === index}
                onPress={() => goToSlide(i)}
              />
            ))}
          </View>

          <View style={[styles.divider, { backgroundColor: theme.borderSubtle }]} />

          <View style={styles.btnRow}>
            <Pressable
              accessibilityRole="button"
              onPress={handleLeftAction}
              style={({ pressed }) => [
                styles.secondaryPill,
                { backgroundColor: theme.bgSurfaceAlt },
                pressed ? styles.pressed : undefined,
              ]}
            >
              {index > 0 ? (
                <View style={styles.backInner}>
                  <AppSymbol name="arrow.left" size={16} color={theme.textPrimary} weight="semibold" />
                  <AppText variant="bodySemiBold" color={theme.textPrimary} style={styles.secLabel}>
                    Back
                  </AppText>
                </View>
              ) : (
                <AppText variant="bodySemiBold" color={theme.textSecondary} style={styles.secLabel}>
                  Skip
                </AppText>
              )}
            </Pressable>

            <AnimatedCtaButton
              testID="onboarding-next-btn"
              label={slide.cta}
              isFinal={isLast}
              variant={isLast ? 'brand-tri' : 'blue-violet'}
              onPress={handleNext}
              style={styles.primaryFlex}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  container: {
    flex: 1,
    justifyContent: 'space-between',
  },
  pager: {
    flex: 1,
  },
  pagerContent: {
    alignItems: 'stretch',
  },
  page: {
    flex: 1,
    paddingHorizontal: 20,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  copyBlock: {
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 8,
  },
  titleText: {
    fontFamily: FontFamily.bold,
    fontSize: 29,
    lineHeight: 34,
    letterSpacing: -0.75,
    textAlign: 'center',
  },
  descText: {
    fontFamily: FontFamily.regular,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    maxWidth: 320,
  },
  stageWrap: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomDock: {
    width: '100%',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 24,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dot: {
    height: 7,
    borderRadius: Radius.full,
  },
  divider: {
    width: '100%',
    height: 1,
    backgroundColor: '#F1F5F9',
  },
  btnRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  secondaryPill: {
    height: 54,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
    borderWidth: 1.2,
  },
  skipPill: {
    minWidth: 96,
    backgroundColor: '#F8FAFC',
    borderColor: '#E2E8F0',
  },
  backPill: {
    minWidth: 108,
    backgroundColor: '#F1F5F9',
    borderColor: '#E2E8F0',
  },
  backInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  secLabel: {
    fontFamily: FontFamily.semiBold,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  primaryFlex: {
    flex: 1,
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.97 }],
  },
});
