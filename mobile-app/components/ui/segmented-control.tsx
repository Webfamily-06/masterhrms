import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius } from '@/theme/tokens';
import { impactLight } from '@/utils/haptics';

export interface SegmentOption<T extends string = string> {
  key: T;
  label: string;
  count?: number;
}

interface SegmentedControlProps<T extends string = string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (next: T) => void;
  scrollable?: boolean;
}

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  scrollable = false,
}: SegmentedControlProps<T>) {
  const theme = useAppTheme();

  const content = options.map((opt) => {
    const active = opt.key === value;
    const text = typeof opt.count === 'number' && opt.count > 0 ? `${opt.label} (${opt.count})` : opt.label;
    return (
      <Pressable
        key={opt.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        onPress={() => {
          if (!active) {
            void impactLight();
            onChange(opt.key);
          }
        }}
        style={[
          styles.segment,
          !scrollable && styles.flexSegment,
          active && { backgroundColor: theme.bgSurface },
        ]}
      >
        <AppText
          variant="captionSemiBold"
          color={active ? theme.textPrimary : theme.textSecondary}
          numberOfLines={1}
        >
          {text}
        </AppText>
      </Pressable>
    );
  });

  if (scrollable) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[styles.trackScroll, { backgroundColor: theme.bgSurfaceAlt }]}
      >
        {content}
      </ScrollView>
    );
  }

  return <View style={[styles.track, { backgroundColor: theme.bgSurfaceAlt }]}>{content}</View>;
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    gap: 3,
  },
  trackScroll: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    gap: 4,
    minWidth: '100%',
  },
  segment: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexSegment: {
    flex: 1,
  },
});
