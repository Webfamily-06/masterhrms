import React, { useEffect } from 'react';
import {
  ColorValue,
  Platform,
  Pressable,
  ScrollView,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { Color } from 'expo-router';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import {
  MotionLayoutView,
  RollingNumber,
  SharedElementSource,
  SpringPressable,
  SpringToggle,
} from '@/components/ui/motion-primitives';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius, Spacing, type ThemePalette } from '@/theme/tokens';
import { impactLight } from '@/utils/haptics';
import { HatchedBar, type HatchedBarSegment, type HatchedBarTone } from './HatchedBar';

export type PaydeskStatusTone = 'ready' | 'pending' | 'warning' | 'blocked' | 'neutral';

interface ResolvedToneColors {
  fg: ColorValue;
  bg: ColorValue;
  border: ColorValue;
}

export function resolvePaydeskStatusTone(
  tone: PaydeskStatusTone,
  theme: ThemePalette
): ResolvedToneColors {
  switch (tone) {
    case 'ready':
      return {
        fg: theme.success,
        bg: theme.bgSuccessSoft,
        border: theme.border,
      };
    case 'pending':
      return {
        fg: theme.accentInfo,
        bg: theme.bgInfoSoft,
        border: theme.border,
      };
    case 'warning':
      return {
        fg: theme.warning,
        bg: theme.bgWarningSoft,
        border: theme.border,
      };
    case 'blocked':
      return {
        fg: theme.danger,
        bg: theme.bgDangerSoft,
        border: theme.border,
      };
    case 'neutral':
    default:
      return {
        fg: theme.textSecondary,
        bg: theme.bgSurfaceAlt,
        border: theme.border,
      };
  }
}

/* -------------------------------------------------------------------------- */
/* PaydeskStatusDot                                                           */
/* -------------------------------------------------------------------------- */

export interface PaydeskStatusDotProps {
  tone?: PaydeskStatusTone;
  size?: number;
  pulse?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function PaydeskStatusDot({
  tone = 'neutral',
  size = 8,
  pulse = false,
  style,
}: PaydeskStatusDotProps) {
  const theme = useAppTheme();
  const reducedMotion = useReducedMotion() ?? false;
  const colors = resolvePaydeskStatusTone(tone, theme);
  const pulseOpacity = useSharedValue(0.5);
  const pulseScale = useSharedValue(1);

  useEffect(() => {
    if (!pulse || reducedMotion) {
      pulseOpacity.value = 0;
      pulseScale.value = 1;
      return;
    }
    pulseOpacity.value = withRepeat(
      withSequence(
        withTiming(0.45, { duration: 150 }),
        withTiming(0, { duration: 1350, easing: Easing.out(Easing.cubic) })
      ),
      -1,
      false
    );
    pulseScale.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 150 }),
        withTiming(2.1, { duration: 1350, easing: Easing.out(Easing.cubic) })
      ),
      -1,
      false
    );
  }, [pulse, pulseOpacity, pulseScale, reducedMotion]);

  const haloStyle = useAnimatedStyle(() => ({
    opacity: pulseOpacity.value,
    transform: [{ scale: pulseScale.value }],
  }));

  return (
    <View
      style={[
        styles.dotWrap,
        { width: size, height: size },
        style,
      ]}
    >
      {pulse && !reducedMotion ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.dotHalo,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: colors.fg,
            },
            haloStyle,
          ]}
        />
      ) : null}
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.fg,
        }}
      />
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* PaydeskStatusPill                                                          */
/* -------------------------------------------------------------------------- */

export interface PaydeskStatusPillProps {
  label: string;
  tone?: PaydeskStatusTone;
  icon?: AppSymbolName;
  iconNode?: React.ReactNode;
  showDot?: boolean;
  pulseDot?: boolean;
  pulse?: boolean;
  size?: 'sm' | 'md';
  style?: StyleProp<ViewStyle>;
}

export function PaydeskStatusPill({
  label,
  tone = 'neutral',
  icon,
  iconNode,
  showDot = true,
  pulseDot = false,
  pulse = false,
  size = 'sm',
  style,
}: PaydeskStatusPillProps) {
  const theme = useAppTheme();
  const colors = resolvePaydeskStatusTone(tone, theme);
  const isMd = size === 'md';

  return (
    <View
      style={[
        styles.statusPill,
        isMd ? styles.statusPillMd : styles.statusPillSm,
        { backgroundColor: colors.bg },
        style,
      ]}
    >
      {iconNode ? (
        iconNode
      ) : icon ? (
        <AppSymbol name={icon} size={isMd ? 13 : 11} color={colors.fg} weight="semibold" />
      ) : showDot ? (
        <PaydeskStatusDot tone={tone} size={isMd ? 7 : 6} pulse={pulseDot || pulse} />
      ) : null}
      <AppText
        variant={isMd ? 'captionSemiBold' : 'micro'}
        color={colors.fg}
        numberOfLines={1}
      >
        {label}
      </AppText>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* PaydeskSectionCard                                                         */
/* -------------------------------------------------------------------------- */

export interface PaydeskSectionCardProps {
  title?: string;
  subtitle?: string;
  icon?: AppSymbolName;
  iconNode?: React.ReactNode;
  statusPill?: { label: string; tone?: PaydeskStatusTone; pulse?: boolean } | React.ReactNode;
  actionLabel?: string;
  onActionPress?: () => void;
  actionIcon?: AppSymbolName;
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  /** Disable inner body padding (ideal when stacking flush PaydeskDetailRow/PaydeskSettingRow items). */
  noPadding?: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

export function PaydeskSectionCard({
  title,
  subtitle,
  icon,
  iconNode,
  statusPill,
  actionLabel,
  onActionPress,
  actionIcon = 'chevron.right',
  headerRight,
  footer,
  noPadding = false,
  children,
  style,
  contentStyle,
}: PaydeskSectionCardProps) {
  const theme = useAppTheme();
  const hasHeader = Boolean(title || subtitle || statusPill || actionLabel || headerRight);
  const highlightColor = Platform.OS === 'ios' ? Color.ios.systemFill : theme.bgSurfaceAlt;

  const renderStatusPill = () => {
    if (!statusPill) return null;
    if (React.isValidElement(statusPill)) return statusPill;
    if (typeof statusPill === 'object' && statusPill !== null && 'label' in statusPill) {
      const pill = statusPill as { label: string; tone?: PaydeskStatusTone; pulse?: boolean };
      return <PaydeskStatusPill label={pill.label} tone={pill.tone} pulseDot={pill.pulse} />;
    }
    return null;
  };

  return (
    <MotionLayoutView
      style={[
        styles.sectionCard,
        {
          backgroundColor: theme.bgSurface,
          borderColor: theme.border,
        },
        style,
      ]}
    >
      {hasHeader ? (
        <>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionHeaderLeft}>
              {iconNode ? (
                <View style={[styles.sectionIconBadge, { backgroundColor: theme.bgSurfaceAlt }]}>
                  {iconNode}
                </View>
              ) : icon ? (
                <View style={[styles.sectionIconBadge, { backgroundColor: theme.bgSurfaceAlt }]}>
                  <AppSymbol name={icon} size={16} color={theme.textPrimary} weight="semibold" />
                </View>
              ) : null}
              <View style={styles.sectionTitleGroup}>
                <View style={styles.sectionTitleLine}>
                  {title ? (
                    <AppText
                      variant="cardTitle"
                      color={theme.textPrimary}
                      numberOfLines={1}
                      style={styles.flexShrink}
                    >
                      {title}
                    </AppText>
                  ) : null}
                  {renderStatusPill()}
                </View>
                {subtitle ? (
                  <AppText variant="caption" color={theme.textSecondary} numberOfLines={2}>
                    {subtitle}
                  </AppText>
                ) : null}
              </View>
            </View>

            {headerRight ? (
              <View style={styles.sectionHeaderRight}>{headerRight}</View>
            ) : actionLabel && onActionPress ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={actionLabel}
                onPress={() => {
                  impactLight();
                  onActionPress();
                }}
                style={({ pressed }) => [
                  styles.sectionActionBtn,
                  pressed ? { backgroundColor: highlightColor } : undefined,
                ]}
              >
                <AppText variant="captionSemiBold" color={theme.accentInfo}>
                  {actionLabel}
                </AppText>
                <AppSymbol name={actionIcon} size={12} color={theme.accentInfo} weight="semibold" />
              </Pressable>
            ) : null}
          </View>
          <View style={[styles.hairlineDivider, { backgroundColor: theme.borderSubtle }]} />
        </>
      ) : null}

      <View style={[noPadding ? styles.sectionBodyFlush : styles.sectionBody, contentStyle]}>
        {children}
      </View>

      {footer ? (
        <>
          <View style={[styles.hairlineDivider, { backgroundColor: theme.borderSubtle }]} />
          <View style={styles.sectionFooter}>{footer}</View>
        </>
      ) : null}
    </MotionLayoutView>
  );
}

/* -------------------------------------------------------------------------- */
/* PaydeskKpiTile                                                             */
/* -------------------------------------------------------------------------- */

export interface PaydeskKpiTileProps {
  label: string;
  value: string;
  subtitle?: string;
  icon?: AppSymbolName;
  iconNode?: React.ReactNode;
  iconTone?: PaydeskStatusTone;
  deltaLabel?: string;
  deltaTone?: 'positive' | 'negative' | 'neutral';
  progress?: number;
  progressMax?: number;
  progressTone?: HatchedBarTone;
  progressSegments?: HatchedBarSegment[];
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function PaydeskKpiTile({
  label,
  value,
  subtitle,
  icon,
  iconNode,
  iconTone = 'neutral',
  deltaLabel,
  deltaTone = 'neutral',
  progress,
  progressMax = 100,
  progressTone = 'primary',
  progressSegments,
  onPress,
  style,
}: PaydeskKpiTileProps) {
  const theme = useAppTheme();
  const iconColors = resolvePaydeskStatusTone(iconTone, theme);

  const deltaFg =
    deltaTone === 'positive'
      ? theme.success
      : deltaTone === 'negative'
        ? theme.danger
        : theme.textSecondary;
  const deltaBg =
    deltaTone === 'positive'
      ? theme.bgSuccessSoft
      : deltaTone === 'negative'
        ? theme.bgDangerSoft
        : theme.bgSurfaceAlt;
  const deltaIcon: AppSymbolName | undefined =
    deltaTone === 'positive'
      ? 'chart.line.uptrend'
      : deltaTone === 'negative'
        ? 'chart.line.downtrend'
        : undefined;

  const hasBar = progress !== undefined || (progressSegments && progressSegments.length > 0);

  const inner = (
    <View
      style={[
        styles.kpiTile,
        {
          backgroundColor: theme.bgSurface,
          borderColor: theme.border,
        },
        style,
      ]}
    >
      <View style={styles.kpiTopRow}>
        <View style={styles.kpiLabelWrap}>
          {iconNode ? (
            <View style={[styles.kpiIconBadge, { backgroundColor: iconColors.bg }]}>
              {iconNode}
            </View>
          ) : icon ? (
            <View style={[styles.kpiIconBadge, { backgroundColor: iconColors.bg }]}>
              <AppSymbol name={icon} size={13} color={iconColors.fg} weight="semibold" />
            </View>
          ) : null}
          <AppText
            variant="caption"
            color={theme.textSecondary}
            numberOfLines={1}
            style={styles.flexShrink}
          >
            {label}
          </AppText>
        </View>
        {onPress ? (
          <AppSymbol name="chevron.right" size={12} color={theme.textMuted} weight="semibold" />
        ) : null}
      </View>

      <View style={styles.kpiValueRow}>
        {/\d/.test(value) ? (
          <RollingNumber
            formatted={value}
            variant={value.length > 12 ? 'cardTitle' : value.length > 9 ? 'h3' : 'h2'}
            color={theme.textPrimary}
            style={styles.kpiValueText}
          />
        ) : (
          <AppText
            variant="h2"
            color={theme.textPrimary}
            tabular
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.82}
            style={styles.kpiValueText}
          >
            {value}
          </AppText>
        )}
        {deltaLabel ? (
          <View style={[styles.deltaBadge, { backgroundColor: deltaBg }]}>
            {deltaIcon ? (
              <AppSymbol name={deltaIcon} size={11} color={deltaFg} weight="semibold" />
            ) : null}
            <AppText variant="micro" color={deltaFg} tabular numberOfLines={1}>
              {deltaLabel}
            </AppText>
          </View>
        ) : null}
      </View>

      {subtitle ? (
        <AppText variant="caption" color={theme.textMuted} numberOfLines={1}>
          {subtitle}
        </AppText>
      ) : null}

      {hasBar ? (
        <View style={styles.kpiBarWrap}>
          <HatchedBar
            value={progress}
            max={progressMax}
            tone={progressTone}
            segments={progressSegments}
            height={7}
          />
        </View>
      ) : null}
    </View>
  );

  if (onPress) {
    return (
      <SpringPressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        onPress={onPress}
        pressScale={0.975}
        style={styles.kpiPressableWrap}
      >
        {inner}
      </SpringPressable>
    );
  }

  return inner;
}

/* -------------------------------------------------------------------------- */
/* ExplainabilityNote                                                         */
/* -------------------------------------------------------------------------- */

export type ExplainabilityTone = 'info' | 'success' | 'warning' | 'danger' | 'neutral';

export interface ExplainabilityNoteProps {
  title?: string;
  message: string;
  tone?: ExplainabilityTone;
  icon?: AppSymbolName;
  actionLabel?: string;
  onActionPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function ExplainabilityNote({
  title,
  message,
  tone = 'info',
  icon,
  actionLabel,
  onActionPress,
  style,
}: ExplainabilityNoteProps) {
  const theme = useAppTheme();

  const resolved = (() => {
    switch (tone) {
      case 'success':
        return {
          bg: theme.bgSuccessSoft,
          fg: theme.success,
          defaultIcon: 'checkmark.circle' as AppSymbolName,
        };
      case 'warning':
        return {
          bg: theme.bgWarningSoft,
          fg: theme.warning,
          defaultIcon: 'exclamationmark.triangle' as AppSymbolName,
        };
      case 'danger':
        return {
          bg: theme.bgDangerSoft,
          fg: theme.danger,
          defaultIcon: 'exclamationmark.circle' as AppSymbolName,
        };
      case 'neutral':
        return {
          bg: theme.bgSurfaceAlt,
          fg: theme.textSecondary,
          defaultIcon: 'info.circle' as AppSymbolName,
        };
      case 'info':
      default:
        return {
          bg: theme.bgInfoSoft,
          fg: theme.accentInfo,
          defaultIcon: 'info.circle' as AppSymbolName,
        };
    }
  })();

  const highlightColor = Platform.OS === 'ios' ? Color.ios.systemFill : theme.bgSurface;

  return (
    <View
      style={[
        styles.noteCard,
        {
          backgroundColor: resolved.bg,
          borderColor: theme.border,
        },
        style,
      ]}
    >
      <View style={styles.noteIconWrap}>
        <AppSymbol
          name={icon ?? resolved.defaultIcon}
          size={17}
          color={resolved.fg}
          weight="semibold"
          filled
        />
      </View>

      <View style={styles.noteBody}>
        {title ? (
          <AppText variant="captionSemiBold" color={theme.textPrimary}>
            {title}
          </AppText>
        ) : null}
        <AppText variant="caption" color={theme.textSecondary} style={styles.noteMessage}>
          {message}
        </AppText>

        {actionLabel && onActionPress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            onPress={() => {
              impactLight();
              onActionPress();
            }}
            style={({ pressed }) => [
              styles.noteActionPill,
              {
                backgroundColor: pressed ? highlightColor : theme.bgSurface,
                borderColor: theme.border,
              },
            ]}
          >
            <AppText variant="micro" color={resolved.fg}>
              {actionLabel}
            </AppText>
            <AppSymbol name="arrow.right" size={11} color={resolved.fg} weight="semibold" />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* PayRunStagePillBar                                                         */
/* -------------------------------------------------------------------------- */

export type PayRunStageKey = 'prepare' | 'inputs' | 'review' | 'pay' | 'payslips';

export interface PayRunStageItem {
  key: PayRunStageKey;
  label: string;
  countBadge?: string | number;
}

export const DEFAULT_PAY_RUN_STAGES: PayRunStageItem[] = [
  { key: 'prepare', label: 'Prepare' },
  { key: 'inputs', label: 'Inputs' },
  { key: 'review', label: 'Review' },
  { key: 'pay', label: 'Pay' },
  { key: 'payslips', label: 'Payslips' },
];

export interface PayRunStagePillBarProps {
  activeStage: PayRunStageKey;
  completedStages?: PayRunStageKey[];
  stages?: PayRunStageItem[];
  onSelectStage?: (stage: PayRunStageKey) => void;
  style?: StyleProp<ViewStyle>;
}

export function PayRunStagePillBar({
  activeStage,
  completedStages = [],
  stages = DEFAULT_PAY_RUN_STAGES,
  onSelectStage,
  style,
}: PayRunStagePillBarProps) {
  const theme = useAppTheme();
  const activeIndex = stages.findIndex((s) => s.key === activeStage);
  const completedSet = new Set(completedStages);
  const highlightColor = Platform.OS === 'ios' ? Color.ios.systemFill : theme.bgSurfaceAlt;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.stageBarContent}
      style={[styles.stageBarScroll, style]}
    >
      {stages.map((stage, idx) => {
        const isActive = stage.key === activeStage;
        const isCompleted = completedSet.has(stage.key) || (activeIndex > idx && completedStages.length === 0);

        const bg = isActive
          ? theme.brandPrimary
          : isCompleted
            ? theme.bgSuccessSoft
            : theme.bgSurface;
        const borderColor = isActive
          ? theme.brandPrimary
          : isCompleted
            ? theme.border
            : theme.border;
        const labelColor = isActive
          ? theme.textOnBrand
          : isCompleted
            ? theme.success
            : theme.textSecondary;

        return (
          <React.Fragment key={stage.key}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={`Stage ${idx + 1}: ${stage.label}`}
              disabled={!onSelectStage}
              onPress={() => {
                if (!onSelectStage) return;
                impactLight();
                onSelectStage(stage.key);
              }}
              style={({ pressed }) => [
                styles.stagePill,
                {
                  backgroundColor: pressed && !isActive ? highlightColor : bg,
                  borderColor,
                },
              ]}
            >
              {isCompleted && !isActive ? (
                <AppSymbol name="checkmark.circle" size={13} color={theme.success} filled />
              ) : (
                <View
                  style={[
                    styles.stageStepBubble,
                    {
                      backgroundColor: isActive ? theme.bgSurface : theme.bgSurfaceAlt,
                    },
                  ]}
                >
                  <AppText
                    variant="micro"
                    color={isActive ? theme.textPrimary : theme.textSecondary}
                    tabular
                  >
                    {idx + 1}
                  </AppText>
                </View>
              )}

              <AppText variant="captionSemiBold" color={labelColor} numberOfLines={1}>
                {stage.label}
              </AppText>

              {stage.countBadge !== undefined ? (
                <View
                  style={[
                    styles.stageCountChip,
                    {
                      backgroundColor: isActive ? theme.bgSurfaceAlt : theme.bgSurfaceAlt,
                    },
                  ]}
                >
                  <AppText variant="micro" color={theme.textPrimary} tabular>
                    {stage.countBadge}
                  </AppText>
                </View>
              ) : null}
            </Pressable>

            {idx < stages.length - 1 ? (
              <View
                style={[
                  styles.stageConnector,
                  {
                    backgroundColor: isCompleted ? theme.success : theme.border,
                  },
                ]}
              />
            ) : null}
          </React.Fragment>
        );
      })}
    </ScrollView>
  );
}

/* -------------------------------------------------------------------------- */
/* PaydeskDetailRow                                                           */
/* -------------------------------------------------------------------------- */

export interface PaydeskDetailRowProps {
  title: string;
  subtitle?: string;
  value?: string | React.ReactNode;
  valueTone?: PaydeskStatusTone;
  leading?: React.ReactNode;
  icon?: AppSymbolName;
  iconNode?: React.ReactNode;
  iconTone?: PaydeskStatusTone;
  statusPill?: { label: string; tone?: PaydeskStatusTone };
  trailing?: React.ReactNode;
  showChevron?: boolean;
  showSeparator?: boolean;
  separatorInset?: number;
  /** Optional shared-element transition tag; wraps pressable row in `SharedElementSource`. */
  sharedTag?: string;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function PaydeskDetailRow({
  title,
  subtitle,
  value,
  valueTone,
  leading,
  icon,
  iconNode,
  iconTone = 'neutral',
  statusPill,
  trailing,
  showChevron,
  showSeparator = true,
  separatorInset,
  sharedTag,
  onPress,
  disabled = false,
  accessibilityLabel,
  style,
}: PaydeskDetailRowProps) {
  const theme = useAppTheme();
  const highlightColor = Platform.OS === 'ios' ? Color.ios.systemFill : theme.bgSurfaceAlt;
  const iconColors = resolvePaydeskStatusTone(iconTone, theme);
  const valueColor = valueTone ? resolvePaydeskStatusTone(valueTone, theme).fg : theme.textPrimary;
  const effectiveInset = separatorInset ?? (icon || iconNode || leading ? 56 : 16);
  const displayChevron = showChevron ?? Boolean(onPress);

  const rowContent = (
    <View style={styles.detailRowInner}>
      {leading ? (
        <View style={styles.rowLeading}>{leading}</View>
      ) : iconNode ? (
        <View style={[styles.rowIconBox, { backgroundColor: iconColors.bg }]}>
          {iconNode}
        </View>
      ) : icon ? (
        <View style={[styles.rowIconBox, { backgroundColor: iconColors.bg }]}>
          <AppSymbol name={icon} size={16} color={iconColors.fg} weight="semibold" />
        </View>
      ) : null}

      <View style={styles.rowTextWrap}>
        <AppText variant="bodySemiBold" color={theme.textPrimary} numberOfLines={2}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" color={theme.textSecondary} numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
      </View>

      <View style={styles.rowTrailingGroup}>
        {statusPill ? (
          <PaydeskStatusPill label={statusPill.label} tone={statusPill.tone} />
        ) : null}
        {value !== undefined ? (
          typeof value === 'string' ? (
            <AppText variant="bodySemiBold" color={valueColor} tabular numberOfLines={1}>
              {value}
            </AppText>
          ) : (
            value
          )
        ) : null}
        {trailing}
        {displayChevron ? (
          <AppSymbol name="chevron.right" size={13} color={theme.textMuted} weight="semibold" />
        ) : null}
      </View>
    </View>
  );

  return (
    <View style={styles.rowOuter}>
      {onPress && sharedTag ? (
        <SharedElementSource
          tag={sharedTag}
          borderRadius={Radius.md}
          disabled={disabled}
          accessibilityLabel={accessibilityLabel ?? title}
          onPress={onPress}
          pressScale={0.985}
          style={[
            styles.rowTouchable,
            disabled ? styles.rowDisabled : undefined,
            style,
          ]}
        >
          {rowContent}
        </SharedElementSource>
      ) : onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel ?? title}
          disabled={disabled}
          onPress={() => {
            impactLight();
            onPress();
          }}
          style={({ pressed }) => [
            styles.rowTouchable,
            pressed && !disabled ? { backgroundColor: highlightColor } : undefined,
            disabled ? styles.rowDisabled : undefined,
            style,
          ]}
        >
          {rowContent}
        </Pressable>
      ) : (
        <View style={[styles.rowTouchable, style]}>{rowContent}</View>
      )}
      {showSeparator ? (
        <View
          style={[
            styles.rowSeparator,
            {
              marginLeft: effectiveInset,
              backgroundColor: theme.borderSubtle,
            },
          ]}
        />
      ) : null}
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* PaydeskSettingRow                                                          */
/* -------------------------------------------------------------------------- */

export interface PaydeskSettingRowProps {
  title: string;
  subtitle?: string;
  icon?: AppSymbolName;
  iconNode?: React.ReactNode;
  iconTone?: PaydeskStatusTone;
  leading?: React.ReactNode;
  badge?: { label: string; tone?: PaydeskStatusTone };
  value?: boolean;
  onValueChange?: (next: boolean) => void;
  disabled?: boolean;
  trailing?: React.ReactNode;
  showChevron?: boolean;
  showSeparator?: boolean;
  separatorInset?: number;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function PaydeskSettingRow({
  title,
  subtitle,
  icon,
  iconNode,
  iconTone = 'pending',
  leading,
  badge,
  value,
  onValueChange,
  disabled = false,
  trailing,
  showChevron,
  showSeparator = true,
  separatorInset,
  onPress,
  style,
}: PaydeskSettingRowProps) {
  const theme = useAppTheme();
  const highlightColor = Platform.OS === 'ios' ? Color.ios.systemFill : theme.bgSurfaceAlt;
  const iconColors = resolvePaydeskStatusTone(iconTone, theme);
  const effectiveInset = separatorInset ?? (icon || iconNode || leading ? 56 : 16);
  const hasSwitch = typeof value === 'boolean' && typeof onValueChange === 'function';
  const displayChevron = showChevron ?? (!hasSwitch && Boolean(onPress));

  const inner = (
    <View style={styles.detailRowInner}>
      {leading ? (
        <View style={styles.rowLeading}>{leading}</View>
      ) : iconNode ? (
        <View style={[styles.rowIconBox, { backgroundColor: iconColors.bg }]}>
          {iconNode}
        </View>
      ) : icon ? (
        <View style={[styles.rowIconBox, { backgroundColor: iconColors.bg }]}>
          <AppSymbol name={icon} size={16} color={iconColors.fg} weight="semibold" />
        </View>
      ) : null}

      <View style={styles.rowTextWrap}>
        <View style={styles.settingTitleRow}>
          <AppText
            variant="bodySemiBold"
            color={theme.textPrimary}
            numberOfLines={2}
            style={styles.flexShrink}
          >
            {title}
          </AppText>
          {badge ? <PaydeskStatusPill label={badge.label} tone={badge.tone} /> : null}
        </View>
        {subtitle ? (
          <AppText variant="caption" color={theme.textSecondary} numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
      </View>

      <View style={styles.rowTrailingGroup}>
        {trailing}
        {hasSwitch ? (
          <SpringToggle
            value={value}
            disabled={disabled}
            onValueChange={onValueChange}
            accessibilityLabel={title}
          />
        ) : null}
        {displayChevron ? (
          <AppSymbol name="chevron.right" size={13} color={theme.textMuted} weight="semibold" />
        ) : null}
      </View>
    </View>
  );

  return (
    <View style={styles.rowOuter}>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={title}
          disabled={disabled}
          onPress={() => {
            impactLight();
            onPress();
          }}
          style={({ pressed }) => [
            styles.rowTouchable,
            pressed && !disabled ? { backgroundColor: highlightColor } : undefined,
            disabled ? styles.rowDisabled : undefined,
            style,
          ]}
        >
          {inner}
        </Pressable>
      ) : (
        <View style={[styles.rowTouchable, disabled ? styles.rowDisabled : undefined, style]}>
          {inner}
        </View>
      )}
      {showSeparator ? (
        <View
          style={[
            styles.rowSeparator,
            {
              marginLeft: effectiveInset,
              backgroundColor: theme.borderSubtle,
            },
          ]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flexShrink: {
    flexShrink: 1,
  },
  dotWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotHalo: {
    position: 'absolute',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.full,
    gap: 5,
    alignSelf: 'flex-start',
  },
  statusPillSm: {
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusPillMd: {
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  sectionCard: {
    width: '100%',
    minWidth: 0,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 13,
  },
  sectionHeaderLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  sectionIconBadge: {
    width: 30,
    height: 30,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitleGroup: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  sectionTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: Spacing.xs + 2,
  },
  sectionHeaderRight: {
    flexShrink: 0,
  },
  sectionActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
  },
  hairlineDivider: {
    height: StyleSheet.hairlineWidth,
    width: '100%',
  },
  sectionBody: {
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  sectionBodyFlush: {
    padding: 0,
  },
  sectionFooter: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  kpiPressableWrap: {
    flex: 1,
    minWidth: 0,
  },
  kpiTile: {
    flex: 1,
    minWidth: 0,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 6,
  },
  kpiTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.xs,
  },
  kpiLabelWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  kpiIconBadge: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  kpiValueText: {
    flexShrink: 1,
  },
  deltaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  kpiBarWrap: {
    marginTop: 4,
  },
  noteCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  noteIconWrap: {
    paddingTop: 1,
  },
  noteBody: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  noteMessage: {
    lineHeight: 17,
  },
  noteActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    marginTop: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  stageBarScroll: {
    flexGrow: 0,
  },
  stageBarContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 2,
    paddingHorizontal: 2,
  },
  stagePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  stageStepBubble: {
    width: 17,
    height: 17,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageCountChip: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: Radius.full,
  },
  stageConnector: {
    width: 14,
    height: 1.5,
    marginHorizontal: 3,
    borderRadius: Radius.full,
  },
  rowOuter: {
    width: '100%',
    minWidth: 0,
  },
  rowTouchable: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: 12,
  },
  rowDisabled: {
    opacity: 0.5,
  },
  detailRowInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  rowLeading: {
    flexShrink: 0,
  },
  rowIconBox: {
    width: 32,
    height: 32,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  settingTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  rowTrailingGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  rowSeparator: {
    height: StyleSheet.hairlineWidth,
  },
});
