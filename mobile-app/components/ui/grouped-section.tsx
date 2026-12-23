import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { ColorValue, Platform, Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Color } from 'expo-router';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import {
  LiquidGlassContainer,
  LiquidGlassSurface,
  type ListViewMode,
  ViewModeToggle,
} from '@/components/ui/liquid-glass';
import { IOS26_MOTION, SpringPressable } from '@/components/ui/motion-primitives';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius } from '@/theme/tokens';
import { APP_SYMBOLS, AppSymbol, type AppSymbolName } from './app-symbol';
import { AppText } from './app-text';

const GroupedSectionViewModeContext = createContext<ListViewMode>('list');

interface GroupedSectionProps {
  title?: string;
  header?: string;
  footer?: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  separatorInset?: number;
  /** Controlled view mode (optional). */
  viewMode?: ListViewMode;
  /** Default view mode when uncontrolled. */
  defaultViewMode?: ListViewMode;
  /** Callback when user toggles List ↔ Grid. */
  onViewModeChange?: (mode: ListViewMode) => void;
  /** Explicitly show/hide the List ↔ Grid toggle. Auto-enabled for structured data lists (>= 2 items) unless disabled. */
  allowViewToggle?: boolean;
  disableViewToggle?: boolean;
  /** Optional testID prefix for the List/Grid toggle pill. */
  toggleTestIDPrefix?: string;
  /** Optional custom right accessory in section header. */
  headerRight?: React.ReactNode;
}

export function GroupedSection({
  title,
  header,
  footer,
  children,
  style,
  contentStyle,
  separatorInset = 16,
  viewMode: controlledMode,
  defaultViewMode = 'list',
  onViewModeChange,
  allowViewToggle,
  disableViewToggle = false,
  toggleTestIDPrefix,
  headerRight,
}: GroupedSectionProps) {
  const theme = useAppTheme();
  const reducedMotion = useReducedMotion();
  const heading = title ?? header;
  const items = React.Children.toArray(children).filter(Boolean);

  const [internalMode, setInternalMode] = useState<ListViewMode>(defaultViewMode);
  const effectiveMode = controlledMode ?? internalMode;

  const handleModeChange = (next: ListViewMode) => {
    if (controlledMode === undefined) {
      setInternalMode(next);
    }
    onViewModeChange?.(next);
  };

  // Auto-detect structured data lists (>= 2 GroupedRows with title & no custom children)
  const canAutoGrid = useMemo(() => {
    if (disableViewToggle) return false;
    if (allowViewToggle === true) return items.length >= 1;
    if (allowViewToggle === false) return false;
    if (items.length < 2) return false;
    return items.every((child) => {
      if (!React.isValidElement(child)) return false;
      const p = child.props as Record<string, unknown> | undefined;
      return Boolean(p && typeof p.title === 'string' && p.children === undefined);
    });
  }, [allowViewToggle, disableViewToggle, items]);

  const showToggle = canAutoGrid && !headerRight;
  const isGrid = (canAutoGrid || controlledMode === 'grid') && effectiveMode === 'grid';

  const morphOpacity = useSharedValue(1);
  const morphScale = useSharedValue(1);
  const morphY = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) return;
    morphOpacity.set(0.76);
    morphScale.set(0.984);
    morphY.set(6);
    morphOpacity.set(withTiming(1, { duration: IOS26_MOTION.attentionRevealDuration, easing: IOS26_MOTION.easeOutCurve }));
    morphScale.set(withTiming(1, { duration: IOS26_MOTION.attentionRevealDuration, easing: IOS26_MOTION.easeOutCurve }));
    morphY.set(withTiming(0, { duration: IOS26_MOTION.attentionRevealDuration, easing: IOS26_MOTION.easeOutCurve }));
  }, [isGrid, morphOpacity, morphScale, morphY, reducedMotion]);

  const morphStyle = useAnimatedStyle(() => ({
    opacity: morphOpacity.get(),
    transform: [{ translateY: morphY.get() }, { scale: morphScale.get() }],
  }));

  const slug = useMemo(() => {
    if (toggleTestIDPrefix) return toggleTestIDPrefix;
    if (!heading) return 'section-view';
    return `section-${heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
  }, [heading, toggleTestIDPrefix]);

  return (
    <View style={[styles.wrap, style]}>
      {heading || showToggle || headerRight ? (
        <View style={styles.headerRow}>
          {heading ? (
            <AppText variant="micro" color={theme.textSecondary} style={styles.header} numberOfLines={1}>
              {heading.toUpperCase()}
            </AppText>
          ) : (
            <View style={styles.flex} />
          )}
          {headerRight ? (
            headerRight
          ) : showToggle ? (
            <ViewModeToggle
              value={effectiveMode}
              onChange={handleModeChange}
              testIDPrefix={slug}
            />
          ) : null}
        </View>
      ) : null}

      <GroupedSectionViewModeContext.Provider value={isGrid ? 'grid' : 'list'}>
        {isGrid ? (
          <Animated.View
            key="grid-container"
            style={[morphStyle, contentStyle]}
          >
            <LiquidGlassContainer spacing={12} style={styles.gridWrap}>
              {items.map((child, index) => (
                <View
                  key={(React.isValidElement(child) && child.key) || index}
                  style={styles.gridSlot}
                >
                  {child}
                </View>
              ))}
            </LiquidGlassContainer>
          </Animated.View>
        ) : (
          <Animated.View
            key="list-container"
            style={[morphStyle, contentStyle]}
          >
            <LiquidGlassSurface variant="card" glassEffectStyle="regular" style={styles.surface}>
              {items.map((child, index) => (
                <View key={(React.isValidElement(child) && child.key) || index}>
                  {index > 0 ? (
                    <View
                      style={[
                        styles.separator,
                        {
                          backgroundColor: theme.borderSubtle,
                          marginLeft: separatorInset,
                        },
                      ]}
                    />
                  ) : null}
                  {child}
                </View>
              ))}
            </LiquidGlassSurface>
          </Animated.View>
        )}
      </GroupedSectionViewModeContext.Provider>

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
  icon?: AppSymbolName | (string & {});
  iconBg?: ColorValue;
  iconColor?: ColorValue;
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
  icon,
  iconBg,
  iconColor,
  trailing,
  showChevron = false,
  onPress,
  accessibilityLabel,
  style,
}: GroupedRowProps) {
  const theme = useAppTheme();
  const viewMode = useContext(GroupedSectionViewModeContext);
  const highlightColor =
    Platform.OS === 'ios' ? Color.ios.systemFill : theme.bgSurfaceAlt;

  const resolvedIconName: AppSymbolName | null =
    typeof icon === 'string' && icon in APP_SYMBOLS ? (icon as AppSymbolName) : icon ? 'circle' : null;
  const resolvedLeading =
    leading ??
    (resolvedIconName ? (
      <View style={[styles.iconBadge, { backgroundColor: iconBg ?? theme.bgBrandSoft }]}>
        <AppSymbol
          name={resolvedIconName}
          size={18}
          color={iconColor ?? theme.brandPrimary}
          weight="semibold"
        />
      </View>
    ) : undefined);

  if (viewMode === 'grid') {
    const gridInner =
      children !== undefined ? (
        children
      ) : (
        <View style={styles.gridCardInner}>
          <View style={styles.gridTopRow}>
            {resolvedLeading ? (
              <View style={styles.leadingWrap}>{resolvedLeading}</View>
            ) : (
              <View style={[styles.gridDotPlaceholder, { backgroundColor: theme.bgBrandSoft }]}>
                <View style={[styles.gridDotInner, { backgroundColor: theme.brandPrimary }]} />
              </View>
            )}
            {showChevron ? (
              <AppSymbol name="chevron.right" size={13} color={theme.textMuted} weight="semibold" />
            ) : null}
          </View>

          <View style={styles.gridTextWrap}>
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

          {trailing ? <View style={styles.gridTrailingWrap}>{trailing}</View> : null}
        </View>
      );

    if (onPress) {
      return (
        <LiquidGlassSurface
          variant="tile"
          glassEffectStyle="regular"
          isInteractive
          style={[styles.gridCard, style]}
        >
          <SpringPressable
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel || title}
            onPress={onPress}
            pressScale={0.972}
            style={styles.flex}
          >
            {gridInner}
          </SpringPressable>
        </LiquidGlassSurface>
      );
    }

    return (
      <LiquidGlassSurface variant="tile" glassEffectStyle="regular" style={[styles.gridCard, style]}>
        {gridInner}
      </LiquidGlassSurface>
    );
  }

  const content =
    children !== undefined ? (
      children
    ) : (
      <View style={styles.structuredRow}>
        {resolvedLeading ? <View style={styles.leadingWrap}>{resolvedLeading}</View> : null}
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
    width: '100%',
    minWidth: 0,
    gap: 8,
  },
  flex: {
    flex: 1,
    minWidth: 0,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 6,
  },
  header: {
    flex: 1,
    paddingHorizontal: 8,
  },
  footer: {
    paddingHorizontal: 14,
  },
  surface: {
    width: '100%',
    minWidth: 0,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  gridWrap: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  gridSlot: {
    width: '48.4%',
    minWidth: 0,
  },
  gridCard: {
    flex: 1,
    minWidth: 0,
    minHeight: 132,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    padding: 13,
    overflow: 'hidden',
  },
  gridCardInner: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 10,
  },
  gridTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 6,
  },
  gridDotPlaceholder: {
    width: 28,
    height: 28,
    borderRadius: 9,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridDotInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  gridTextWrap: {
    minWidth: 0,
    gap: 3,
  },
  gridTrailingWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
  },
  row: {
    minHeight: 56,
    paddingHorizontal: 18,
    paddingVertical: 15,
    gap: 8,
    justifyContent: 'center',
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
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  trailingWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 6,
  },
});
