import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RefreshControl,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Href, Stack, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, formatShortDate } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskStatusPill,
  type PaydeskStatusTone,
} from '@/components/payroll-ui';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MorphActionButton,
  type MorphButtonState,
  MorphSegmentedControl,
  MotionLayoutView,
  MotionPresence,
  SharedElementSource,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { CalendarSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { paydeskApi } from '@/services/paydesk-api';
import { FontFamily, Radius, Spacing } from '@/theme/tokens';
import { notifyError } from '@/utils/haptics';

interface CalendarMonthItem {
  month: number;
  year: number;
  label: string;
  cutoffDate: string;
  approvalDate: string;
  scheduledPayDate: string;
  adjustedPayDate: string;
  shiftedForHolidayOrWeekend: boolean;
  runStatus: string;
  runId: string | null;
  totalNet: number;
  employeeCount: number;
  offCycleEvents: Array<Record<string, unknown>>;
}

function resolveCalendarStatus(raw: string): { label: string; tone: PaydeskStatusTone } {
  const s = raw.toLowerCase();
  if (s.includes('paid') || s.includes('publish') || s.includes('complet') || s.includes('approv')) {
    return { label: 'Paid', tone: 'ready' };
  }
  if (s.includes('review') || s.includes('draft') || s.includes('pend') || s.includes('progress')) {
    return { label: 'Review', tone: 'warning' };
  }
  return { label: 'Scheduled', tone: 'pending' };
}

export default function PayCalendarScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const baseYear = Math.max(2026, new Date().getFullYear());
  const yearOptions = useMemo(() => [baseYear - 1, baseYear, baseYear + 1], [baseYear]);
  const [selectedYear, setSelectedYear] = useState<number>(baseYear);
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'review' | 'scheduled'>('all');

  const [showForm, setShowForm] = useState(false);
  const [scheduleName, setScheduleName] = useState('Monthly Salaried Payroll');
  const [frequency, setFrequency] = useState<'monthly' | 'biweekly' | 'weekly'>('monthly');
  const [cutoffDayInput, setCutoffDayInput] = useState('22');
  const [approvalDayInput, setApprovalDayInput] = useState('25');
  const [payDayInput, setPayDayInput] = useState('28');
  const [holidayRule, setHolidayRule] = useState<'previous_business_day' | 'next_business_day'>(
    'previous_business_day'
  );
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const lastNoticeRef = useRef<{ tone: 'success' | 'danger'; text: string } | null>(null);
  if (notice) lastNoticeRef.current = notice;
  const [saveBtnState, setSaveBtnState] = useState<MorphButtonState>('idle');
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  const calendarQuery = useQuery({
    queryKey: ['paydesk-pay-calendar', selectedYear],
    queryFn: () => paydeskApi.getPayCalendars(selectedYear),
    staleTime: 30_000,
  });

  const saveMutation = useMutation({
    mutationFn: (payload: Record<string, unknown>) => paydeskApi.savePayCalendar(payload),
    onMutate: () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      setSaveBtnState('loading');
    },
    onSuccess: async () => {
      setSaveBtnState('success');
      saveTimerRef.current = setTimeout(() => {
        setSaveBtnState('idle');
        setShowForm(false);
      }, 900);
      setNotice({ tone: 'success', text: 'Pay calendar schedule saved and applied.' });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-pay-calendar'] });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-payroll-home'] });
    },
    onError: (err: unknown) => {
      setSaveBtnState('error');
      saveTimerRef.current = setTimeout(() => setSaveBtnState('idle'), 2400);
      setNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to save pay calendar schedule.',
      });
    },
  });

  const data = (calendarQuery.data || {}) as Record<string, unknown>;
  const activeCalendar = (data.activeCalendar as Record<string, unknown> | undefined) || {};
  const currency = asStr(activeCalendar.currencyCode, 'INR');
  const holidays = Array.isArray(data.holidays)
    ? (data.holidays as Array<Record<string, unknown>>)
    : [];

  const schedule = useMemo<CalendarMonthItem[]>(() => {
    const raw = Array.isArray(data.schedule)
      ? (data.schedule as Array<Record<string, unknown>>)
      : [];
    return raw.map((row, idx) => ({
      month: asNum(row.month, idx + 1),
      year: asNum(row.year, selectedYear),
      label: asStr(row.label, `Month ${idx + 1} ${selectedYear}`),
      cutoffDate: formatShortDate(row.cutoffDate, '—'),
      approvalDate: formatShortDate(row.approvalDate, '—'),
      scheduledPayDate: formatShortDate(row.scheduledPayDate, '—'),
      adjustedPayDate: formatShortDate(row.adjustedPayDate ?? row.scheduledPayDate, '—'),
      shiftedForHolidayOrWeekend: Boolean(row.shiftedForHolidayOrWeekend),
      runStatus: asStr(row.runStatus, 'scheduled'),
      runId: asStr(row.runId) || null,
      totalNet: asNum(row.totalNet, 0),
      employeeCount: asNum(row.employeeCount, 0),
      offCycleEvents: Array.isArray(row.offCycleEvents)
        ? (row.offCycleEvents as Array<Record<string, unknown>>)
        : [],
    }));
  }, [data.schedule, selectedYear]);

  const counts = useMemo(() => {
    let paid = 0;
    let review = 0;
    let scheduled = 0;
    let shifted = 0;
    for (const m of schedule) {
      const st = resolveCalendarStatus(m.runStatus);
      if (st.label === 'Paid') paid += 1;
      else if (st.label === 'Review') review += 1;
      else scheduled += 1;
      if (m.shiftedForHolidayOrWeekend) shifted += 1;
    }
    return { paid, review, scheduled, shifted };
  }, [schedule]);

  const filteredSchedule = useMemo(() => {
    if (statusFilter === 'all') return schedule;
    return schedule.filter((item) => {
      const label = resolveCalendarStatus(item.runStatus).label.toLowerCase();
      return label === statusFilter;
    });
  }, [schedule, statusFilter]);

  const openEditorWithCurrent = () => {
    setNotice(null);
    if (!showForm) {
      setScheduleName(asStr(activeCalendar.name, 'Monthly Salaried Payroll'));
      const freq = asStr(activeCalendar.frequency, 'monthly').toLowerCase();
      setFrequency(freq === 'biweekly' || freq === 'weekly' ? freq : 'monthly');
      setCutoffDayInput(String(asNum(activeCalendar.cutoffDay, 22)));
      setApprovalDayInput(String(asNum(activeCalendar.approvalDay, 25)));
      setPayDayInput(String(asNum(activeCalendar.payDay, 28)));
      setHolidayRule(
        asStr(activeCalendar.holidayShiftRule) === 'next_business_day'
          ? 'next_business_day'
          : 'previous_business_day'
      );
    }
    setShowForm((prev) => !prev);
  };

  const handleSaveSchedule = () => {
    const cutoffDay = Math.max(1, Math.min(31, Number(cutoffDayInput) || 22));
    const approvalDay = Math.max(1, Math.min(31, Number(approvalDayInput) || 25));
    const payDay = Math.max(1, Math.min(31, Number(payDayInput) || 28));
    if (!scheduleName.trim()) {
      notifyError();
      setNotice({ tone: 'danger', text: 'Please enter a schedule name.' });
      return;
    }
    setNotice(null);
    saveMutation.mutate({
      name: scheduleName.trim(),
      frequency,
      cutoffDay,
      approvalDay,
      payDay,
      holidayShiftRule: holidayRule,
      currencyCode: currency,
      countryCode: asStr(activeCalendar.countryCode, 'IN'),
      isDefault: true,
    });
  };

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'Pay Calendar', headerLargeTitleEnabled: false }} />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={calendarQuery.isRefetching}
            onRefresh={() => void calendarQuery.refetch()}
            tintColor={theme.brandPrimary}
          />
        }
      >
        {/* Filterable Year Pills + Action */}
        <StaggerReveal index={0}>
          <View style={styles.yearBarRow}>
            <View style={styles.yearPills}>
              {yearOptions.map((yr) => {
                const active = yr === selectedYear;
                return (
                  <SpringPressable
                    key={yr}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`Filter year ${yr}`}
                    onPress={() => setSelectedYear(yr)}
                    style={[
                      styles.pillChip,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={active ? theme.textOnBrand : theme.textPrimary}
                      tabular
                    >
                      {yr}
                    </AppText>
                  </SpringPressable>
                );
              })}
            </View>

            <SpringPressable
              accessibilityRole="button"
              accessibilityLabel={showForm ? 'Close schedule form' : 'Add or update schedule'}
              onPress={openEditorWithCurrent}
              style={[
                styles.addSchedulePill,
                {
                  backgroundColor: theme.bgInfoSoft,
                  borderColor: theme.border,
                },
              ]}
            >
              <AppSymbol
                name={showForm ? 'xmark' : 'plus'}
                size={13}
                color={theme.accentInfo}
                weight="semibold"
              />
              <AppText variant="captionSemiBold" color={theme.accentInfo}>
                {showForm ? 'Close' : 'Schedule'}
              </AppText>
            </SpringPressable>
          </View>
        </StaggerReveal>

        <MotionPresence visible={Boolean(notice)}>
          {lastNoticeRef.current ? (
            <ExplainabilityNote
              tone={lastNoticeRef.current.tone === 'success' ? 'success' : 'danger'}
              message={lastNoticeRef.current.text}
              actionLabel="Dismiss"
              onActionPress={() => setNotice(null)}
            />
          ) : null}
        </MotionPresence>

        {/* Inline Quick Add / Update Schedule Form */}
        <MotionPresence visible={showForm}>
          <PaydeskSectionCard
            title="Update Pay Schedule"
            subtitle="Configure default cut-off, approval, and holiday shift rules"
            icon="calendar.badge.clock"
          >
            <View style={styles.formField}>
              <AppText variant="captionSemiBold" color={theme.textSecondary}>
                Schedule Name
              </AppText>
              <TextInput
                value={scheduleName}
                onChangeText={setScheduleName}
                placeholder="e.g. Monthly Salaried Payroll"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                keyboardType="default"
                autoCapitalize="words"
                returnKeyType="next"
                style={[
                  styles.textInput,
                  {
                    backgroundColor: theme.bgSurfaceAlt,
                    borderColor: theme.border,
                    color: theme.textPrimary,
                  },
                ]}
              />
            </View>

            <View style={styles.formField}>
              <AppText variant="captionSemiBold" color={theme.textSecondary}>
                Frequency
              </AppText>
              <MorphSegmentedControl<'monthly' | 'biweekly' | 'weekly'>
                value={frequency}
                onChange={setFrequency}
                options={[
                  { value: 'monthly', label: 'Monthly' },
                  { value: 'biweekly', label: 'Bi-Weekly' },
                  { value: 'weekly', label: 'Weekly' },
                ]}
              />
            </View>

            <View style={styles.dayInputsRow}>
              <View style={styles.dayInputCol}>
                <AppText variant="micro" color={theme.textSecondary}>
                  CUT-OFF DAY
                </AppText>
                <TextInput
                  value={cutoffDayInput}
                  onChangeText={setCutoffDayInput}
                  placeholder="22"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="number-pad"
                  autoCapitalize="none"
                  returnKeyType="next"
                  maxLength={2}
                  style={[
                    styles.textInput,
                    styles.centeredInput,
                    {
                      backgroundColor: theme.bgSurfaceAlt,
                      borderColor: theme.border,
                      color: theme.textPrimary,
                    },
                  ]}
                />
              </View>

              <View style={styles.dayInputCol}>
                <AppText variant="micro" color={theme.textSecondary}>
                  APPROVAL DAY
                </AppText>
                <TextInput
                  value={approvalDayInput}
                  onChangeText={setApprovalDayInput}
                  placeholder="25"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="number-pad"
                  autoCapitalize="none"
                  returnKeyType="next"
                  maxLength={2}
                  style={[
                    styles.textInput,
                    styles.centeredInput,
                    {
                      backgroundColor: theme.bgSurfaceAlt,
                      borderColor: theme.border,
                      color: theme.textPrimary,
                    },
                  ]}
                />
              </View>

              <View style={styles.dayInputCol}>
                <AppText variant="micro" color={theme.textSecondary}>
                  PAY DAY
                </AppText>
                <TextInput
                  value={payDayInput}
                  onChangeText={setPayDayInput}
                  placeholder="28"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="number-pad"
                  autoCapitalize="none"
                  returnKeyType="done"
                  maxLength={2}
                  style={[
                    styles.textInput,
                    styles.centeredInput,
                    {
                      backgroundColor: theme.bgSurfaceAlt,
                      borderColor: theme.border,
                      color: theme.textPrimary,
                    },
                  ]}
                />
              </View>
            </View>

            <View style={styles.formField}>
              <AppText variant="captionSemiBold" color={theme.textSecondary}>
                Weekend & Holiday Shift Rule
              </AppText>
              <MorphSegmentedControl<'previous_business_day' | 'next_business_day'>
                value={holidayRule}
                onChange={setHolidayRule}
                options={[
                  { value: 'previous_business_day', label: 'Previous Biz Day' },
                  { value: 'next_business_day', label: 'Next Biz Day' },
                ]}
              />
            </View>

            <MorphActionButton
              state={saveBtnState}
              idleLabel="Save Schedule"
              loadingLabel="Saving Schedule…"
              successLabel="Schedule Saved"
              errorLabel="Retry Save"
              icon="checkmark"
              onPress={handleSaveSchedule}
            />
          </PaydeskSectionCard>
        </MotionPresence>

        <SkeletonCrossfade isLoading={calendarQuery.isLoading} skeleton={<CalendarSkeleton />}>
          {calendarQuery.isError ? (
            <ErrorState
              message="Unable to load pay calendar schedules."
              onRetry={() => void calendarQuery.refetch()}
            />
          ) : (
            <View style={styles.contentStack}>
              {/* Summary KPIs */}
              <StaggerReveal index={1}>
                <View style={styles.kpiRow}>
                  <PaydeskKpiTile
                    label="Paid Cycles"
                    value={String(counts.paid)}
                    subtitle={`${selectedYear} completed`}
                    icon="checkmark.circle"
                    iconTone="ready"
                  />
                  <PaydeskKpiTile
                    label="Scheduled"
                    value={String(counts.scheduled + counts.review)}
                    subtitle={`${counts.shifted} holiday-shifted`}
                    icon="calendar"
                    iconTone="pending"
                  />
                </View>
              </StaggerReveal>

              {/* Active Schedule Rules Banner */}
              <StaggerReveal index={2}>
                <ExplainabilityNote
                  tone="info"
                  icon="calendar.badge.clock"
                  title={asStr(activeCalendar.name, 'Monthly Salaried Payroll')}
                  message={`Cut-off day ${asNum(activeCalendar.cutoffDay, 22)} · Approval day ${asNum(activeCalendar.approvalDay, 25)} · Pay day ${asNum(activeCalendar.payDay, 28)} · ${holidays.length} bank holiday${holidays.length === 1 ? '' : 's'} tracked in ${selectedYear}.`}
                />
              </StaggerReveal>

              {/* Status Filter Segmented Control */}
              <StaggerReveal index={3}>
                <MorphSegmentedControl<'all' | 'paid' | 'review' | 'scheduled'>
                  value={statusFilter}
                  onChange={setStatusFilter}
                  options={[
                    { value: 'all', label: `All (${schedule.length})` },
                    { value: 'paid', label: `Paid (${counts.paid})` },
                    { value: 'review', label: `Rev (${counts.review})` },
                    { value: 'scheduled', label: `Sched (${counts.scheduled})` },
                  ]}
                />
              </StaggerReveal>

              {/* Scrollable Month Cards */}
              {filteredSchedule.length === 0 ? (
                <EmptyState
                  compact
                  appearance="filled"
                  accent="primary"
                  backdrop="floor"
                  illustration="appointments"
                  title="No Matching Cycles"
                  message="Try switching the status filter or selecting another year."
                />
              ) : (
                <MotionLayoutView style={styles.monthList}>
                  {filteredSchedule.map((item, idx) => {
                    const pill = resolveCalendarStatus(item.runStatus);
                    const canOpenRun = Boolean(item.runId);

                    const cardBody = (
                      <View
                        style={[
                          styles.monthCard,
                          {
                            backgroundColor: theme.bgSurface,
                            borderColor: theme.border,
                          },
                        ]}
                      >
                        <View style={styles.monthTopRow}>
                          <View style={styles.monthTitleCol}>
                            <AppText variant="cardTitle" color={theme.textPrimary}>
                              {item.label}
                            </AppText>
                            {item.employeeCount > 0 || item.totalNet > 0 ? (
                              <AppText variant="caption" color={theme.textSecondary} tabular>
                                Net {formatCompactCurrency(item.totalNet, currency)} ·{' '}
                                {item.employeeCount} staff
                              </AppText>
                            ) : (
                              <AppText variant="caption" color={theme.textMuted}>
                                Regular monthly payroll cycle
                              </AppText>
                            )}
                          </View>
                          <View style={styles.monthRightRow}>
                            <PaydeskStatusPill label={pill.label} tone={pill.tone} />
                            {canOpenRun ? (
                              <AppSymbol
                                name="chevron.right"
                                size={13}
                                color={theme.textMuted}
                                weight="semibold"
                              />
                            ) : null}
                          </View>
                        </View>

                        <View style={styles.dateChipsRow}>
                          <View
                            style={[
                              styles.dateChip,
                              {
                                backgroundColor: theme.bgSurfaceAlt,
                                borderColor: theme.borderSubtle,
                              },
                            ]}
                          >
                            <AppText variant="micro" color={theme.textMuted}>
                              CUT-OFF
                            </AppText>
                            <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
                              {item.cutoffDate}
                            </AppText>
                          </View>

                          <View
                            style={[
                              styles.dateChip,
                              { backgroundColor: theme.bgInfoSoft, borderColor: theme.borderSubtle },
                            ]}
                          >
                            <AppText variant="micro" color={theme.accentInfo}>
                              APPROVAL
                            </AppText>
                            <AppText variant="captionSemiBold" color={theme.accentInfo} tabular>
                              {item.approvalDate}
                            </AppText>
                          </View>

                          <View
                            style={[
                              styles.dateChip,
                              {
                                backgroundColor: theme.bgSuccessSoft,
                                borderColor: theme.borderSubtle,
                              },
                            ]}
                          >
                            <AppText variant="micro" color={theme.success}>
                              PAY DAY
                            </AppText>
                            <AppText variant="captionSemiBold" color={theme.success} tabular>
                              {item.adjustedPayDate}
                            </AppText>
                          </View>
                        </View>

                        {item.shiftedForHolidayOrWeekend || item.offCycleEvents.length > 0 ? (
                          <View style={styles.metaFooterRow}>
                            {item.shiftedForHolidayOrWeekend ? (
                              <View style={styles.shiftNote}>
                                <AppSymbol name="info.circle" size={12} color={theme.warning} />
                                <AppText variant="micro" color={theme.warning}>
                                  Shifted from {item.scheduledPayDate} (weekend/holiday)
                                </AppText>
                              </View>
                            ) : null}
                            {item.offCycleEvents.length > 0 ? (
                              <PaydeskStatusPill
                                label={`${item.offCycleEvents.length} Off-Cycle`}
                                tone="pending"
                              />
                            ) : null}
                          </View>
                        ) : null}
                      </View>
                    );

                    return (
                      <StaggerReveal key={`${item.year}-${item.month}`} index={Math.min(idx, 8)}>
                        {canOpenRun && item.runId ? (
                          <SharedElementSource
                            tag={`payrun-${item.runId}`}
                            borderRadius={Radius.lg}
                            accessibilityLabel={`Open ${item.label} payroll run`}
                            onPress={() => router.push(`/hr/payroll/runs/${item.runId}` as Href)}
                            style={styles.monthTapWrap}
                          >
                            {cardBody}
                          </SharedElementSource>
                        ) : (
                          cardBody
                        )}
                      </StaggerReveal>
                    );
                  })}
                </MotionLayoutView>
              )}
            </View>
          )}
        </SkeletonCrossfade>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  scroll: {
    padding: Spacing.lg,
    paddingBottom: 36,
    gap: Spacing.md,
  },
  contentStack: {
    gap: Spacing.md,
  },
  yearBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  yearPills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pillChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexChip: {
    flex: 1,
  },
  addSchedulePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  monthList: {
    gap: 10,
  },
  monthTapWrap: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
  },
  monthCard: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 12,
  },
  monthTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  monthTitleCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  monthRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateChipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dateChip: {
    flex: 1,
    paddingHorizontal: 9,
    paddingVertical: 8,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  metaFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  shiftNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  formField: {
    gap: 6,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dayInputsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  dayInputCol: {
    flex: 1,
    gap: 5,
  },
  textInput: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FontFamily.regular,
    fontSize: 16,
  },
  centeredInput: {
    textAlign: 'center',
  },
});
