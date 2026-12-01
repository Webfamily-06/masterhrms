import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { ArrowRight, Check, LogOut } from 'lucide-react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Motion, Radius } from '@/theme/tokens';
import { AppText } from './app-text';

interface SlideToPunchProps {
  checkedIn: boolean;
  loading?: boolean;
  onPunch: () => void;
  testID?: string;
}

const THUMB_SIZE = 46;

export function SlideToPunch({ checkedIn, loading = false, onPunch, testID }: SlideToPunchProps) {
  const theme = useAppTheme();
  const [trackWidth, setTrackWidth] = useState(300);
  const maxSlide = Math.max(120, trackWidth - THUMB_SIZE - 8);
  const translateX = useSharedValue(0);

  const triggerCommit = useCallback(() => {
    if (loading) return;
    if (Platform.OS !== 'web') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    onPunch();
  }, [loading, onPunch]);

  const pan = Gesture.Pan()
    .enabled(!loading)
    .onUpdate((e) => {
      const clamped = Math.max(0, Math.min(maxSlide, e.translationX));
      translateX.set(clamped);
    })
    .onEnd((e) => {
      if (translateX.get() > maxSlide * 0.72) {
        translateX.set(withSpring(0, Motion.springBounce));
        scheduleOnRN(triggerCommit);
      } else {
        translateX.set(
          withSpring(0, { duration: 350, dampingRatio: 0.85, velocity: e.velocityX })
        );
      }
    });

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }],
  }));

  const fillColor = checkedIn ? theme.danger : theme.brandPrimary;
  const trackBg = checkedIn ? theme.bgDangerSoft : theme.bgBrandSoft;

  return (
    <View style={styles.outer}>
      <GestureDetector gesture={pan}>
        <Pressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={checkedIn ? 'Slide or tap to Punch Out' : 'Slide or tap to Punch In'}
          onPress={triggerCommit}
          disabled={loading}
          onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
          style={[
            styles.track,
            {
              backgroundColor: trackBg,
              borderColor: fillColor,
            },
          ]}
        >
          <Animated.View
            style={[
              styles.thumb,
              { backgroundColor: fillColor },
              thumbStyle,
            ]}
          >
            {loading ? (
              <ActivityIndicator size="small" color={theme.textOnBrand} />
            ) : checkedIn ? (
              <LogOut size={20} color={theme.textOnBrand} />
            ) : (
              <ArrowRight size={20} color={theme.textOnBrand} />
            )}
          </Animated.View>

          <View style={styles.labelWrap} pointerEvents="none">
            <AppText variant="bodySemiBold" color={fillColor}>
              {loading
                ? 'Processing Punch...'
                : checkedIn
                  ? 'Slide or Tap to Punch Out'
                  : 'Slide or Tap to Punch In'}
            </AppText>
          </View>

          <View style={styles.rightIcon} pointerEvents="none">
            <Check size={16} color={fillColor} />
          </View>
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
    height: 54,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    padding: 4,
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  thumb: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: Radius.md,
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
});
