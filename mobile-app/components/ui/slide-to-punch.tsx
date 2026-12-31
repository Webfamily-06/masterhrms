import React, { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useAppTheme } from '@/hooks/use-app-theme';
import { concentricRadius, Motion } from '@/theme/tokens';
import { AppSymbol } from './app-symbol';
import { AppText } from './app-text';

interface SlideToPunchProps {
  checkedIn: boolean;
  loading?: boolean;
  onPunch: () => void | boolean | Promise<void | boolean>;
  testID?: string;
}

const TRACK_HEIGHT = 56;
const TRACK_PADDING = 4;
const THUMB_SIZE = TRACK_HEIGHT - TRACK_PADDING * 2; // 48pt >= 44pt HIG
const TRACK_RADIUS = 26;
const THUMB_RADIUS = concentricRadius(TRACK_RADIUS, TRACK_PADDING); // 22pt exact concentric

/**
 * Tactile In-Place Slide-to-Punch control:
 * - Concentric geometry (R_inner = R_outer - padding = 26 - 4 = 22)
 * - Replaces dead gray "Processing..." spinners with an optimistic, spring-animated
 *   in-place emerald confirmation morph while syncing with the server.
 */
export function SlideToPunch({ checkedIn, loading = false, onPunch, testID }: SlideToPunchProps) {
  const theme = useAppTheme();
  const reducedMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(300);
  const [submitting, setSubmitting] = useState(false);
  const [morphConfirmed, setMorphConfirmed] = useState(false);
  const [confirmedLabel, setConfirmedLabel] = useState<string>('');
  const maxSlide = Math.max(120, trackWidth - THUMB_SIZE - TRACK_PADDING * 2);

  const translateX = useSharedValue(0);
  const confirmProgress = useSharedValue(0);

  const isBusy = loading || submitting;

  useEffect(() => {
    const active = isBusy || morphConfirmed;
    if (reducedMotion) {
      confirmProgress.set(withTiming(active ? 1 : 0, { duration: 140 }));
      return;
    }
    confirmProgress.set(
      withSpring(active ? 1 : 0, { damping: 18, stiffness: 260, mass: 0.8 })
    );
  }, [confirmProgress, isBusy, morphConfirmed, reducedMotion]);

  useEffect(() => {
    if (!isBusy && morphConfirmed) {
      const t = setTimeout(() => setMorphConfirmed(false), 1150);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [isBusy, morphConfirmed]);

  // P4-HR09-017: Drive green confirmation strictly from settled onPunch() success;
  // never flash an optimistic green confirmed banner before rejection or error.
  const triggerCommit = useCallback(() => {
    if (isBusy || morphConfirmed) return;
    const actionLabel = checkedIn ? 'Clocked Out' : 'Clocked In';
    setSubmitting(true);
    void Promise.resolve()
      .then(() => onPunch())
      .then((outcome) => {
        if (outcome === false) return;
        if (Platform.OS !== 'web') {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
        const stamp = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        setConfirmedLabel(`${actionLabel} · ${stamp}`);
        setMorphConfirmed(true);
      })
      .catch(() => {
        // Error is surfaced by caller; never show green confirmed banner
        setMorphConfirmed(false);
      })
      .finally(() => {
        setSubmitting(false);
      });
  }, [checkedIn, isBusy, morphConfirmed, onPunch]);

  const pan = Gesture.Pan()
    .enabled(!isBusy && !morphConfirmed)
    .onUpdate((e) => {
      const clamped = Math.max(0, Math.min(maxSlide, e.translationX));
      translateX.set(clamped);
    })
    .onEnd((e) => {
      if (translateX.get() > maxSlide * 0.7) {
        translateX.set(withSpring(0, Motion.springBounce));
        scheduleOnRN(triggerCommit);
      } else {
        translateX.set(
          withSpring(0, { duration: 350, dampingRatio: 0.85, velocity: e.velocityX })
        );
      }
    });

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.get() },
      { scale: interpolate(confirmProgress.get(), [0, 1], [1, 0.85]) },
    ],
    opacity: interpolate(confirmProgress.get(), [0, 0.7], [1, 0]),
  }));

  const dragFillStyle = useAnimatedStyle(() => ({
    width: Math.max(THUMB_SIZE + TRACK_PADDING * 2, translateX.get() + THUMB_SIZE + TRACK_PADDING * 2),
    opacity: interpolate(translateX.get(), [0, 12], [0, 0.22]),
  }));

  const emeraldOverlayStyle = useAnimatedStyle(() => {
    const p = confirmProgress.get();
    return {
      opacity: p,
      transform: [{ scale: 0.94 + p * 0.06 }],
    };
  });

  const fillColor = checkedIn ? theme.danger : theme.brandPrimary;
  const trackBg = checkedIn ? theme.bgDangerSoft : theme.bgBrandSoft;
  const isConfirming = isBusy || morphConfirmed;

  return (
    <View style={styles.outer}>
      <GestureDetector gesture={pan}>
        <Pressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={checkedIn ? 'Slide or tap to Punch Out' : 'Slide or tap to Punch In'}
          accessibilityState={{ busy: isBusy }}
          onPress={triggerCommit}
          disabled={isConfirming}
          onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
          style={[
            styles.track,
            {
              backgroundColor: trackBg,
              borderColor: morphConfirmed ? theme.success : fillColor,
            },
          ]}
        >
          {/* Live tactile drag trail */}
          <Animated.View
            pointerEvents="none"
            style={[
              styles.dragFill,
              { backgroundColor: fillColor },
              dragFillStyle,
            ]}
          />

          {/* Draggable Concentric Thumb */}
          <Animated.View
            style={[
              styles.thumb,
              { backgroundColor: fillColor },
              thumbStyle,
            ]}
          >
            {checkedIn ? (
              <AppSymbol name="logout" size={19} color={theme.textOnBrand} weight="semibold" />
            ) : (
              <AppSymbol name="arrow.right" size={19} color={theme.textOnBrand} weight="semibold" />
            )}
          </Animated.View>

          <View style={styles.labelWrap} pointerEvents="none">
            <AppText variant="bodySemiBold" color={fillColor}>
              {checkedIn ? 'Slide to Clock Out' : 'Slide to Clock In'}
            </AppText>
          </View>

          <View style={styles.rightIcon} pointerEvents="none">
            <AppSymbol name="checkmark" size={16} color={fillColor} weight="semibold" />
          </View>

          {/* In-Place Spring Overlay Pill (Neutral/Brand while recording; Emerald only after settled success) */}
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              styles.emeraldMorph,
              { backgroundColor: morphConfirmed ? theme.success : fillColor },
              emeraldOverlayStyle,
            ]}
          >
            {morphConfirmed ? (
              <View style={styles.emeraldCheckCircle}>
                <AppSymbol name="checkmark" size={16} color="#047857" weight="bold" />
              </View>
            ) : (
              <AppSymbol name="clock" size={16} color="#FFFFFF" weight="semibold" />
            )}
            <AppText variant="bodySemiBold" color="#FFFFFF" numberOfLines={1}>
              {isBusy
                ? checkedIn
                  ? 'Recording Clock-Out...'
                  : 'Recording Clock-In...'
                : confirmedLabel || 'Confirmed'}
            </AppText>
          </Animated.View>
        </Pressable>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    width: '100%',
  },
  track: {
    height: TRACK_HEIGHT,
    borderRadius: TRACK_RADIUS,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    padding: TRACK_PADDING,
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  dragFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: TRACK_RADIUS,
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_RADIUS,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  labelWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingRight: 28,
  },
  rightIcon: {
    position: 'absolute',
    right: 16,
    opacity: 0.55,
  },
  emeraldMorph: {
    borderRadius: TRACK_RADIUS - 1,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    zIndex: 4,
  },
  emeraldCheckCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
