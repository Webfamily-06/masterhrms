import React, { useMemo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import {
  computeStepperSummary,
  type ApprovalStepItem,
  type ApprovalStepStatus,
  type StepperSummary,
} from '@/components/ui/approval-stepper-helpers';
import { useAppTheme } from '@/hooks/use-app-theme';
import { DarkTheme, LightTheme, Radius } from '@/theme/tokens';

export { computeStepperSummary };
export type { ApprovalStepItem, ApprovalStepStatus, StepperSummary };

export interface ApprovalStepperProps {
  steps: readonly ApprovalStepItem[];
  orientation?: 'vertical' | 'horizontal';
  showHeader?: boolean;
  title?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Reusable 3-step / 4-step Approval & Wizard Stepper.
 * Used across Attendance Regularization, Leave Details, Expense NEFT/IMPS Payout Timeline,
 * and Indian Tax Declaration Wizard (satisfies MasterHRMS Rule #10: Step Progress Visibility).
 */
export function ApprovalStepper({
  steps,
  orientation = 'vertical',
  showHeader = true,
  title,
  style,
  testID,
}: ApprovalStepperProps) {
  const theme = useAppTheme();
  const resolved = theme.mode === 'dark' ? DarkTheme : LightTheme;
  const summary = useMemo(() => computeStepperSummary(steps), [steps]);

  const resolveDotColors = (status: ApprovalStepStatus) => {
    switch (status) {
      case 'completed':
        return {
          bg: resolved.brandPrimary,
          border: resolved.brandPrimary,
          fg: resolved.textOnBrand,
          line: resolved.brandPrimary,
        };
      case 'current':
        return {
          bg: resolved.bgBrandSoft,
          border: resolved.brandPrimary,
          fg: resolved.brandPrimary,
          line: resolved.border,
        };
      case 'rejected':
        return {
          bg: resolved.bgDangerSoft,
          border: resolved.danger,
          fg: resolved.danger,
          line: resolved.danger,
        };
      case 'skipped':
      case 'pending':
      default:
        return {
          bg: resolved.bgSurfaceAlt,
          border: resolved.border,
          fg: resolved.textMuted,
          line: resolved.border,
        };
    }
  };

  if (orientation === 'horizontal') {
    return (
      <View testID={testID} style={[styles.container, style]}>
        {showHeader ? (
          <View style={styles.headerRow}>
            <AppText variant="cardTitle" color={theme.textPrimary}>
              {title || summary.progressLabel}
            </AppText>
            <View style={[styles.pillBadge, { backgroundColor: resolved.bgBrandSoft }]}>
              <AppText variant="captionSemiBold" color={resolved.brandPrimary} tabular>
                {summary.progressLabel}
              </AppText>
            </View>
          </View>
        ) : null}

        <View style={styles.horizontalRow}>
          {steps.map((step, index) => {
            const colors = resolveDotColors(step.status);
            const isLast = index === steps.length - 1;
            return (
              <View key={step.id} style={styles.horizontalItem}>
                <View style={styles.horizontalTop}>
                  <View
                    style={[
                      styles.stepDot,
                      { backgroundColor: colors.bg, borderColor: colors.border },
                    ]}
                  >
                    {step.status === 'completed' ? (
                      <AppSymbol name="checkmark" size={14} color={colors.fg} weight="bold" />
                    ) : step.status === 'rejected' ? (
                      <AppSymbol name="xmark" size={14} color={colors.fg} weight="bold" />
                    ) : (
                      <AppText variant="captionSemiBold" color={colors.fg} tabular>
                        {String(index + 1)}
                      </AppText>
                    )}
                  </View>
                  {!isLast ? (
                    <View
                      style={[
                        styles.horizontalConnector,
                        { backgroundColor: colors.line },
                      ]}
                    />
                  ) : null}
                </View>
                <AppText
                  variant="captionSemiBold"
                  color={step.status === 'pending' ? theme.textMuted : theme.textPrimary}
                  numberOfLines={2}
                  style={styles.horizontalLabel}
                >
                  {step.title}
                </AppText>
              </View>
            );
          })}
        </View>
      </View>
    );
  }

  return (
    <View testID={testID} style={[styles.container, style]}>
      {showHeader ? (
        <View style={styles.headerRow}>
          <AppText variant="cardTitle" color={theme.textPrimary}>
            {title || 'Approval Progress'}
          </AppText>
          <View
            style={[
              styles.pillBadge,
              {
                backgroundColor: summary.hasRejection
                  ? resolved.bgDangerSoft
                  : resolved.bgBrandSoft,
              },
            ]}
          >
            <AppText
              variant="captionSemiBold"
              color={summary.hasRejection ? resolved.danger : resolved.brandPrimary}
              tabular
            >
              {summary.progressLabel}
            </AppText>
          </View>
        </View>
      ) : null}

      <View style={styles.verticalList}>
        {steps.map((step, index) => {
          const colors = resolveDotColors(step.status);
          const isLast = index === steps.length - 1;
          return (
            <View key={step.id} style={styles.verticalRow}>
              <View style={styles.railCol}>
                <View
                  style={[
                    styles.stepDot,
                    { backgroundColor: colors.bg, borderColor: colors.border },
                  ]}
                >
                  {step.status === 'completed' ? (
                    <AppSymbol name="checkmark" size={14} color={colors.fg} weight="bold" />
                  ) : step.status === 'rejected' ? (
                    <AppSymbol name="xmark" size={14} color={colors.fg} weight="bold" />
                  ) : (
                    <AppText variant="captionSemiBold" color={colors.fg} tabular>
                      {String(index + 1)}
                    </AppText>
                  )}
                </View>
                {!isLast ? (
                  <View style={[styles.verticalConnector, { backgroundColor: colors.line }]} />
                ) : null}
              </View>

              <View style={[styles.contentCol, !isLast ? styles.contentColSpaced : null]}>
                <View style={styles.titleLine}>
                  <AppText
                    variant="bodySemiBold"
                    color={step.status === 'pending' ? theme.textSecondary : theme.textPrimary}
                    style={styles.flexOne}
                  >
                    {step.title}
                  </AppText>
                  {step.timestamp ? (
                    <AppText variant="caption" color={theme.textMuted} tabular>
                      {step.timestamp}
                    </AppText>
                  ) : null}
                </View>

                {step.actorName || step.actorRole || step.subtitle ? (
                  <AppText variant="caption" color={theme.textSecondary}>
                    {[step.actorName, step.actorRole, step.subtitle].filter(Boolean).join(' · ')}
                  </AppText>
                ) : null}

                {step.remarks ? (
                  <View
                    style={[
                      styles.remarksBox,
                      {
                        backgroundColor: resolved.bgSurfaceAlt,
                        borderColor: resolved.borderSubtle,
                      },
                    ]}
                  >
                    <AppText variant="caption" color={theme.textPrimary}>
                      {step.remarks}
                    </AppText>
                  </View>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  pillBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.full,
  },
  verticalList: {
    width: '100%',
  },
  verticalRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
  },
  railCol: {
    width: 28,
    alignItems: 'center',
  },
  stepDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  verticalConnector: {
    width: 2,
    flex: 1,
    minHeight: 22,
    marginVertical: 4,
    borderRadius: 1,
  },
  contentCol: {
    flex: 1,
    gap: 4,
    paddingTop: 2,
  },
  contentColSpaced: {
    paddingBottom: 18,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  flexOne: {
    flex: 1,
  },
  remarksBox: {
    marginTop: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
  },
  horizontalRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    width: '100%',
  },
  horizontalItem: {
    flex: 1,
    gap: 6,
  },
  horizontalTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  horizontalConnector: {
    flex: 1,
    height: 2,
    marginHorizontal: 6,
    borderRadius: 1,
  },
  horizontalLabel: {
    paddingRight: 6,
  },
});
