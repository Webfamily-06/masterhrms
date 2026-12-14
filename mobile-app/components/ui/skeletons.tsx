import React, { useEffect } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { AppCard } from '@/components/ui/app-card';
import { MotionPresence } from '@/components/ui/motion-primitives';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius } from '@/theme/tokens';

interface SkeletonBoxProps {
  width?: number | `${number}%`;
  height: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}

export function SkeletonBox({ width = '100%', height, radius = 8, style }: SkeletonBoxProps) {
  const theme = useAppTheme();
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(0.65);

  useEffect(() => {
    if (reducedMotion) {
      opacity.set(0.65);
      return;
    }
    opacity.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 700, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.45, { duration: 700, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      )
    );
  }, [opacity, reducedMotion]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
  }));

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: radius,
          borderCurve: 'continuous',
          backgroundColor: theme.bgSurfaceAlt,
        },
        animStyle,
        style,
      ]}
    />
  );
}

export function DashboardKpiSkeleton() {
  return (
    <View style={styles.stack}>
      <AppCard padding={16} style={styles.cardGap}>
        <View style={styles.rowGap}>
          <SkeletonBox width={46} height={46} radius={23} />
          <View style={styles.flexGap}>
            <SkeletonBox width="58%" height={16} />
            <SkeletonBox width="38%" height={12} />
          </View>
          <SkeletonBox width={78} height={32} radius={16} />
        </View>
        <SkeletonBox width="100%" height={44} radius={12} />
      </AppCard>
      <View style={styles.row3}>
        {[0, 1, 2].map((i) => (
          <AppCard key={i} padding={14} style={styles.kpiItem}>
            <SkeletonBox width={44} height={24} radius={8} />
            <SkeletonBox width="68%" height={11} />
          </AppCard>
        ))}
      </View>
    </View>
  );
}

export function WidgetChartSkeleton() {
  return (
    <AppCard padding={16} style={styles.cardGap}>
      <View style={styles.rowBetween}>
        <SkeletonBox width="45%" height={16} />
        <SkeletonBox width={68} height={22} radius={11} />
      </View>
      <View style={styles.barsRow}>
        {[58, 86, 44, 96, 70, 62, 78].map((h, i) => (
          <SkeletonBox key={i} width={22} height={h} radius={6} />
        ))}
      </View>
    </AppCard>
  );
}

export function EmployeeRowSkeleton({ count = 5 }: { count?: number }) {
  return (
    <AppCard padding={14} style={styles.cardGap}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={styles.rowGap}>
          <SkeletonBox width={40} height={40} radius={20} />
          <View style={styles.flexGap}>
            <SkeletonBox width="56%" height={14} />
            <SkeletonBox width="40%" height={11} />
          </View>
          <SkeletonBox width={30} height={30} radius={15} />
          <SkeletonBox width={30} height={30} radius={15} />
        </View>
      ))}
    </AppCard>
  );
}

export function AttendanceLogSkeleton({ count = 4 }: { count?: number }) {
  return (
    <View style={styles.stack}>
      <AppCard padding={16} style={styles.cardGap}>
        <View style={styles.rowGap}>
          <SkeletonBox width={74} height={74} radius={37} />
          <View style={styles.flexGap}>
            <SkeletonBox width="62%" height={16} />
            <SkeletonBox width="46%" height={12} />
            <SkeletonBox width="85%" height={36} radius={10} />
          </View>
        </View>
      </AppCard>
      <AppCard padding={14} style={styles.cardGap}>
        {Array.from({ length: count }).map((_, i) => (
          <View key={i} style={styles.rowBetween}>
            <View style={styles.flexGap}>
              <SkeletonBox width="42%" height={14} />
              <SkeletonBox width="60%" height={11} />
            </View>
            <SkeletonBox width={64} height={22} radius={11} />
          </View>
        ))}
      </AppCard>
    </View>
  );
}

export function ApprovalCardSkeleton({ count = 3 }: { count?: number }) {
  return (
    <View style={styles.stack}>
      {Array.from({ length: count }).map((_, i) => (
        <AppCard key={i} padding={14} style={styles.cardGap}>
          <View style={styles.rowGap}>
            <SkeletonBox width={38} height={38} radius={19} />
            <View style={styles.flexGap}>
              <SkeletonBox width="54%" height={14} />
              <SkeletonBox width="72%" height={11} />
            </View>
            <SkeletonBox width={62} height={22} radius={11} />
          </View>
          <View style={styles.rowGap}>
            <SkeletonBox width="48%" height={36} radius={10} />
            <SkeletonBox width="48%" height={36} radius={10} />
          </View>
        </AppCard>
      ))}
    </View>
  );
}

export function PayrollSkeleton() {
  return (
    <View style={styles.stack}>
      <AppCard padding={18} style={styles.cardGap}>
        <SkeletonBox width="36%" height={12} />
        <SkeletonBox width="58%" height={32} radius={10} />
        <SkeletonBox width="44%" height={12} />
      </AppCard>
      <AppCard padding={14} style={styles.cardGap}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={styles.rowBetween}>
            <View style={styles.flexGap}>
              <SkeletonBox width="48%" height={14} />
              <SkeletonBox width="32%" height={11} />
            </View>
            <SkeletonBox width={76} height={16} />
          </View>
        ))}
      </AppCard>
    </View>
  );
}

export function ProfileSkeleton() {
  return (
    <View style={styles.stack}>
      <AppCard padding={16} style={styles.cardGap}>
        <View style={styles.rowGap}>
          <SkeletonBox width={58} height={58} radius={29} />
          <View style={styles.flexGap}>
            <SkeletonBox width="56%" height={17} />
            <SkeletonBox width="42%" height={12} />
            <SkeletonBox width="35%" height={11} />
          </View>
        </View>
      </AppCard>
      <AppCard padding={14} style={styles.cardGap}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={styles.rowGap}>
            <SkeletonBox width={34} height={34} radius={Radius.sm} />
            <View style={styles.flexGap}>
              <SkeletonBox width="52%" height={14} />
              <SkeletonBox width="68%" height={11} />
            </View>
          </View>
        ))}
      </AppCard>
    </View>
  );
}

export function CalendarSkeleton() {
  return (
    <View style={styles.stack}>
      <AppCard padding={14} style={styles.cardGap}>
        <View style={styles.rowBetween}>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <SkeletonBox key={i} width={38} height={52} radius={12} />
          ))}
        </View>
      </AppCard>
      <AppCard padding={14} style={styles.cardGap}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={styles.rowGap}>
            <SkeletonBox width={4} height={44} radius={2} />
            <View style={styles.flexGap}>
              <SkeletonBox width="64%" height={14} />
              <SkeletonBox width="40%" height={11} />
            </View>
          </View>
        ))}
      </AppCard>
    </View>
  );
}

export function ChatThreadSkeleton({ count = 6 }: { count?: number }) {
  return (
    <View style={styles.stack}>
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={[styles.rowGap, styles.chatRow]}>
          <SkeletonBox width={44} height={44} radius={22} />
          <View style={styles.flexGap}>
            <View style={styles.rowBetween}>
              <SkeletonBox width="44%" height={14} />
              <SkeletonBox width={36} height={10} />
            </View>
            <SkeletonBox width="78%" height={11} />
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Skeleton → Live Data morph transition for Mobile screens.
 * Skeleton exits faster (150ms) as live content settles smoothly into view (280ms);
 * swaps to a calm opacity crossfade when Reduce Motion is enabled.
 */
export function SkeletonCrossfade({
  isLoading,
  skeleton,
  children,
  style,
}: {
  isLoading: boolean;
  skeleton: React.ReactNode;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={style}>
      <MotionPresence visible={isLoading}>{skeleton}</MotionPresence>
      <MotionPresence visible={!isLoading}>{children}</MotionPresence>
    </View>
  );
}

export function DetailHeroSkeleton() {
  return (
    <View style={styles.stack}>
      <AppCard padding={18} style={styles.cardGap}>
        <View style={styles.rowGap}>
          <SkeletonBox width={54} height={54} radius={27} />
          <View style={styles.flexGap}>
            <SkeletonBox width="62%" height={18} />
            <SkeletonBox width="44%" height={12} />
          </View>
        </View>
        <View style={styles.row3}>
          {[0, 1, 2].map((i) => (
            <SkeletonBox key={i} width="31%" height={44} radius={12} />
          ))}
        </View>
      </AppCard>
      <AppCard padding={14} style={styles.cardGap}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={styles.rowBetween}>
            <SkeletonBox width="42%" height={13} />
            <SkeletonBox width="28%" height={13} />
          </View>
        ))}
      </AppCard>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  cardGap: { gap: 12 },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  row3: { flexDirection: 'row', gap: 10 },
  kpiItem: { flex: 1, alignItems: 'center', gap: 8 },
  flexGap: { flex: 1, gap: 6 },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 104,
    paddingTop: 8,
  },
  chatRow: { paddingHorizontal: 14, paddingVertical: 6 },
});
