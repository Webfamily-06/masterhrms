import React from 'react';
import { Platform, Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Color } from 'expo-router';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius } from '@/theme/tokens';
import { AppSymbol } from './app-symbol';
import { AppText } from './app-text';

interface GroupedSectionProps {
  title?: string;
  header?: string;
  footer?: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  separatorInset?: number;
}

const rowLayout = LinearTransition.duration(220);

export function GroupedSection({
  title,
  header,
  footer,
  children,
  style,
  contentStyle,
  separatorInset = 16,
}: GroupedSectionProps) {
  const theme = useAppTheme();
  const heading = title ?? header;
  const items = React.Children.toArray(children).filter(Boolean);

  return (
    <View style={[styles.wrap, style]}>
      {heading ? (
        <AppText variant="micro" color={theme.textSecondary} style={styles.header}>
          {heading.toUpperCase()}
        </AppText>
      ) : null}

      <Animated.View
        layout={rowLayout}
        style={[
          styles.surface,
          { backgroundColor: theme.bgSurface },
          contentStyle,
        ]}
      >
        {items.map((child, index) => (
          <Animated.View
            key={(React.isValidElement(child) && child.key) || index}
            entering={FadeIn.duration(180)}
            layout={rowLayout}
          >
            {index > 0 ? (
              <View
                style={[
                  styles.separator,
                  {
                    backgroundColor: theme.border,
                    marginLeft: separatorInset,
                  },
                ]}
              />
            ) : null}
            {child}
          </Animated.View>
        ))}
      </Animated.View>

      {footer ? (
        <AppText variant="caption" color={theme.textSecondary} style={styles.footer}>
          {footer}
        </AppText>
      ) : null}
    </View>
  );
}

interface GroupedRowProps {
  children?: React.ReactNode;
  title?: string;
  subtitle?: string;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  showChevron?: boolean;
  isLast?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function GroupedRow({
  children,
  title,
  subtitle,
  leading,
  trailing,
  showChevron = false,
  onPress,
  accessibilityLabel,
  style,
}: GroupedRowProps) {
  const theme = useAppTheme();
  const highlightColor =
    Platform.OS === 'ios' ? Color.ios.systemFill : theme.bgSurfaceAlt;

  const content =
    children !== undefined ? (
      children
    ) : (
      <View style={styles.structuredRow}>
        {leading ? <View style={styles.leadingWrap}>{leading}</View> : null}
        <View style={styles.textWrap}>
          {title ? (
            <AppText variant="bodySemiBold" color={theme.textPrimary} numberOfLines={2}>
              {title}
            </AppText>
          ) : null}
          {subtitle ? (
            <AppText variant="caption" color={theme.textSecondary} numberOfLines={2}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
        {trailing ? <View style={styles.trailingWrap}>{trailing}</View> : null}
        {showChevron ? (
          <AppSymbol name="chevron.right" size={14} color={theme.textMuted} weight="semibold" />
        ) : null}
      </View>
    );

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || title}
        onPress={onPress}
        style={({ pressed }) => [
          styles.row,
          pressed ? { backgroundColor: highlightColor } : undefined,
          style,
        ]}
      >
        {content}
      </Pressable>
    );
  }

  return <View style={[styles.row, style]}>{content}</View>;
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  header: {
    paddingHorizontal: 14,
  },
  footer: {
    paddingHorizontal: 14,
  },
  surface: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
  },
  row: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 6,
  },
  structuredRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  leadingWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  trailingWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
});
