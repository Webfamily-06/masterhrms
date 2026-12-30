import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { SpringPressable } from '@/components/ui/motion-primitives';
import { useAppTheme } from '@/hooks/use-app-theme';
import { concentricRadius, DarkTheme, LightTheme, Radius } from '@/theme/tokens';
import { selectionTick } from '@/utils/haptics';

const CARD_RADIUS = Radius.lg;
const CARD_PADDING = 14;
const ICON_RADIUS = concentricRadius(CARD_RADIUS, CARD_PADDING);

export interface RadioCardProps {
  title: string;
  subtitle?: string;
  icon?: AppSymbolName;
  badgeText?: string;
  selected: boolean;
  selectionMode?: 'single' | 'multiple';
  disabled?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Full-width touch-friendly selection card (minHeight >= 56pt).
 * Supports single-select radio cards (Biometrics, Regularization type, Appearance, Date Format)
 * and multi-select checkbox cards (Clear Cache, Tax Declarations, Member Picker).
 */
export function RadioCard({
  title,
  subtitle,
  icon,
  badgeText,
  selected,
  selectionMode = 'single',
  disabled = false,
  onPress,
  style,
  testID,
}: RadioCardProps) {
  const theme = useAppTheme();
  const resolved = theme.mode === 'dark' ? DarkTheme : LightTheme;

  return (
    <SpringPressable
      testID={testID}
      accessibilityRole={selectionMode === 'single' ? 'radio' : 'checkbox'}
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      accessibilityState={{
        selected: selectionMode === 'single' ? selected : undefined,
        checked: selectionMode === 'multiple' ? selected : undefined,
        disabled,
      }}
      disabled={disabled}
      haptic={false}
      onPress={() => {
        selectionTick();
        onPress();
      }}
      style={[
        styles.card,
        {
          backgroundColor: selected ? resolved.bgBrandSoft : resolved.bgSurface,
          borderColor: selected ? resolved.brandPrimary : resolved.border,
          opacity: disabled ? 0.55 : 1,
        },
        style,
      ]}
    >
      {icon ? (
        <View
          style={[
            styles.iconTile,
            {
              backgroundColor: selected ? resolved.brandPrimary : resolved.bgSurfaceAlt,
            },
          ]}
        >
          <AppSymbol
            name={icon}
            size={20}
            color={selected ? resolved.textOnBrand : resolved.icon}
            weight="semibold"
          />
        </View>
      ) : null}

      <View style={styles.copyWrap}>
        <View style={styles.titleRow}>
          <AppText variant="bodySemiBold" color={theme.textPrimary} style={styles.flexOne}>
            {title}
          </AppText>
          {badgeText ? (
            <View style={[styles.badge, { backgroundColor: resolved.bgSurfaceAlt }]}>
              <AppText variant="captionSemiBold" color={theme.textSecondary} tabular>
                {badgeText}
              </AppText>
            </View>
          ) : null}
        </View>
        {subtitle ? (
          <AppText variant="caption" color={theme.textSecondary} numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
      </View>

      {selectionMode === 'single' ? (
        <View
          style={[
            styles.radioOuter,
            {
              borderColor: selected ? resolved.brandPrimary : resolved.border,
            },
          ]}
        >
          {selected ? (
            <View style={[styles.radioInner, { backgroundColor: resolved.brandPrimary }]} />
          ) : null}
        </View>
      ) : (
        <View
          style={[
            styles.checkboxOuter,
            {
              borderColor: selected ? resolved.brandPrimary : resolved.border,
              backgroundColor: selected ? resolved.brandPrimary : 'transparent',
            },
          ]}
        >
          {selected ? (
            <AppSymbol name="checkmark" size={13} color={resolved.textOnBrand} weight="bold" />
          ) : null}
        </View>
      )}
    </SpringPressable>
  );
}

export interface RadioCardOption<T extends string = string> {
  value: T;
  title: string;
  subtitle?: string;
  icon?: AppSymbolName;
  badgeText?: string;
  disabled?: boolean;
}

export interface RadioCardGroupProps<T extends string = string> {
  options: readonly RadioCardOption<T>[];
  value: T;
  onChange: (next: T) => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function RadioCardGroup<T extends string = string>({
  options,
  value,
  onChange,
  style,
  testID,
}: RadioCardGroupProps<T>) {
  return (
    <View testID={testID} accessibilityRole="radiogroup" style={[styles.group, style]}>
      {options.map((opt) => (
        <RadioCard
          key={opt.value}
          title={opt.title}
          subtitle={opt.subtitle}
          icon={opt.icon}
          badgeText={opt.badgeText}
          disabled={opt.disabled}
          selected={opt.value === value}
          selectionMode="single"
          onPress={() => onChange(opt.value)}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    width: '100%',
    gap: 10,
  },
  card: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: CARD_PADDING,
    borderRadius: CARD_RADIUS,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  iconTile: {
    width: 42,
    height: 42,
    borderRadius: ICON_RADIUS,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  copyWrap: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  flexOne: {
    flex: 1,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  checkboxOuter: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
