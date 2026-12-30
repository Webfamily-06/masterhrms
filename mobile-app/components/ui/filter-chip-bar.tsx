import React from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { SpringPressable } from '@/components/ui/motion-primitives';
import { useAppTheme } from '@/hooks/use-app-theme';
import { DarkTheme, LightTheme, Radius } from '@/theme/tokens';
import { selectionTick } from '@/utils/haptics';

export interface FilterChipOption<T extends string = string> {
  value: T;
  label: string;
  count?: number;
  icon?: AppSymbolName;
}

export interface FilterChipBarProps<T extends string = string> {
  options: readonly FilterChipOption<T>[];
  value: T;
  onChange: (next: T) => void;
  contentContainerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Horizontal count-badged filter chip bar (minHeight: 44pt).
 * Used across Notifications, Holidays (months), Leave History, Unified Requests,
 * HR Helpdesk, Employee Directory, Tasks, and Project Activity feeds.
 */
export function FilterChipBar<T extends string = string>({
  options,
  value,
  onChange,
  contentContainerStyle,
  style,
  testID,
}: FilterChipBarProps<T>) {
  const theme = useAppTheme();
  const resolved = theme.mode === 'dark' ? DarkTheme : LightTheme;

  return (
    <ScrollView
      testID={testID}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={style}
      contentContainerStyle={[styles.row, contentContainerStyle]}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <SpringPressable
            key={opt.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={
              typeof opt.count === 'number' ? `${opt.label}, ${opt.count}` : opt.label
            }
            haptic={false}
            onPress={() => {
              if (!active) {
                selectionTick();
                onChange(opt.value);
              }
            }}
            style={[
              styles.chip,
              {
                backgroundColor: active ? resolved.brandPrimary : resolved.bgSurface,
                borderColor: active ? resolved.brandPrimary : resolved.border,
              },
            ]}
          >
            {opt.icon ? (
              <AppSymbol
                name={opt.icon}
                size={15}
                color={active ? resolved.textOnBrand : resolved.icon}
                weight="semibold"
              />
            ) : null}
            <AppText
              variant="captionSemiBold"
              color={active ? resolved.textOnBrand : resolved.textPrimary}
              numberOfLines={1}
            >
              {opt.label}
            </AppText>
            {typeof opt.count === 'number' ? (
              <View
                style={[
                  styles.countPill,
                  {
                    backgroundColor: active
                      ? 'rgba(255, 255, 255, 0.22)'
                      : resolved.bgSurfaceAlt,
                  },
                ]}
              >
                <AppText
                  variant="captionSemiBold"
                  color={active ? resolved.textOnBrand : resolved.textSecondary}
                  tabular
                >
                  {String(opt.count)}
                </AppText>
              </View>
            ) : null}
          </SpringPressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: Radius.full,
    borderWidth: 1,
    overflow: 'hidden',
  },
  countPill: {
    minWidth: 22,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
