import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr } from '@/components/ess/helpers';
import {
  ExplainabilityNote,
  formatCompactCurrency,
  formatCurrency,
  HatchedBar,
  type HatchedBarSegment,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
  PaydeskSettingRow,
  PaydeskStatusDot,
  PaydeskStatusPill,
} from '@/components/payroll-ui';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MorphActionButton,
  type MorphButtonState,
  MotionLayoutView,
  MotionPresence,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { PayrollSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { paydeskApi } from '@/services/paydesk-api';
import { FontFamily, Radius, Spacing } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

interface ShiftRuleDraft {
  id?: string;
  name: string;
  version: number;
  isActive: boolean;
  departmentsJson: string[];
  shiftWindow: string;
  shiftStart: string;
  shiftEnd: string;
  ratePerShift: string;
  monthlyCap: string;
  minDaysWorked: string;
  excludeEmploymentTypes: string[];
  taxable: boolean;
  includeInPf: boolean;
  includeInBonusBase: boolean;
  prorateByShifts: boolean;
}

const SHIFT_WINDOWS = [
  { key: 'night', label: 'Night Shift', start: '22:00', end: '06:00', icon: 'moon' as const },
  { key: 'evening', label: 'Evening Shift', start: '14:00', end: '22:00', icon: 'clock' as const },
  { key: 'weekend', label: 'Weekend Shift', start: '09:00', end: '18:00', icon: 'calendar' as const },
  { key: 'early', label: 'Early Morning', start: '05:00', end: '13:00', icon: 'sun' as const },
] as const;

const EXCLUDE_TYPES = [
  { key: 'intern', label: 'Interns' },
  { key: 'contract', label: 'Contractors' },
  { key: 'part_time', label: 'Part-time' },
  { key: 'probation', label: 'Probation' },
] as const;

const RATE_PRESETS = [250, 350, 500, 750] as const;

function createEmptyDraft(): ShiftRuleDraft {
  return {
    name: 'Night Shift Allowance',
    version: 1,
    isActive: true,
    departmentsJson: [],
    shiftWindow: 'night',
    shiftStart: '22:00',
    shiftEnd: '06:00',
    ratePerShift: '350',
    monthlyCap: '7500',
    minDaysWorked: '3',
    excludeEmploymentTypes: ['intern'],
    taxable: true,
    includeInPf: false,
    includeInBonusBase: false,
    prorateByShifts: true,
  };
}

function recordToDraft(r: Record<string, unknown>): ShiftRuleDraft {
  const depts = Array.isArray(r.departmentsJson)
    ? (r.departmentsJson as unknown[]).map((d) => String(d))
    : [];
  const excluded = Array.isArray(r.excludeEmploymentTypes)
    ? (r.excludeEmploymentTypes as unknown[]).map((e) => String(e))
    : [];
  return {
    id: asStr(r.id) || undefined,
    name: asStr(r.name, 'Shift Allowance Rule'),
    version: asNum(r.version, 1),
    isActive: r.isActive !== false,
    departmentsJson: depts,
    shiftWindow: asStr(r.shiftWindow, 'night'),
    shiftStart: asStr(r.shiftStart, '22:00'),
    shiftEnd: asStr(r.shiftEnd, '06:00'),
    ratePerShift: String(asNum(r.ratePerShift, 350)),
    monthlyCap: r.monthlyCap !== null && r.monthlyCap !== undefined ? String(asNum(r.monthlyCap, 0)) : '',
    minDaysWorked: String(asNum(r.minDaysWorked, 0)),
    excludeEmploymentTypes: excluded,
    taxable: r.taxable !== false,
    includeInPf: Boolean(r.includeInPf),
    includeInBonusBase: Boolean(r.includeInBonusBase),
    prorateByShifts: r.prorateByShifts !== false,
  };
}

export default function ShiftAllowanceRulesScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();

  const currency = 'INR';

  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);
  const [draftOverrides, setDraftOverrides] = useState<Record<string, ShiftRuleDraft>>({});
  const [previewData, setPreviewData] = useState<Record<string, unknown> | null>(null);
  const [deletedBackup, setDeletedBackup] = useState<ShiftRuleDraft | null>(null);
  const [notice, setNotice] = useState<{
    tone: 'success' | 'warning' | 'danger';
    message: string;
  } | null>(null);
  const lastNoticeRef = useRef(notice);
  if (notice) lastNoticeRef.current = notice;

  const [saveBtnState, setSaveBtnState] = useState<MorphButtonState>('idle');
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    },
    []
  );

  const rulesQuery = useQuery({
    queryKey: ['paydesk-shift-rules'],
    queryFn: () => paydeskApi.getShiftRules(),
    staleTime: 15_000,
  });

  const orgQuery = useQuery({
    queryKey: ['hr-org-structure-shift-rules'],
    queryFn: () => hrmsApi.getHrOrgStructure(),
    retry: false,
    staleTime: 60_000,
  });

  const rules = useMemo(() => rulesQuery.data ?? [], [rulesQuery.data]);

  const departments = useMemo<{ id: string; name: string }[]>(() => {
    const raw = (orgQuery.data || {}) as Record<string, unknown>;
    const list = Array.isArray(raw.departments)
      ? (raw.departments as Record<string, unknown>[])
      : [];
    return list
      .map((d) => ({ id: asStr(d.id), name: asStr(d.name) }))
      .filter((d) => Boolean(d.id && d.name));
  }, [orgQuery.data]);

  const activeRuleId = useMemo(() => {
    if (selectedRuleId !== null) return selectedRuleId;
    if (rules.length > 0) return asStr(rules[0].id, '__NEW__');
    return '__NEW__';
  }, [rules, selectedRuleId]);

  const baseDraft = useMemo<ShiftRuleDraft>(() => {
    if (activeRuleId === '__NEW__') return createEmptyDraft();
    const match = rules.find((r) => asStr(r.id) === activeRuleId);
    return match ? recordToDraft(match) : createEmptyDraft();
  }, [activeRuleId, rules]);

  const draft = draftOverrides[activeRuleId] ?? baseDraft;

  const updateDraft = (updater: (prev: ShiftRuleDraft) => ShiftRuleDraft) => {
    setDraftOverrides((prev) => ({
      ...prev,
      [activeRuleId]: updater(prev[activeRuleId] ?? baseDraft),
    }));
  };

  const parsedRate = Math.max(0, Number(draft.ratePerShift.replace(/[^0-9.]/g, '')) || 0);
  const parsedCap = draft.monthlyCap.trim()
    ? Math.max(0, Number(draft.monthlyCap.replace(/[^0-9.]/g, '')) || 0)
    : null;
  const parsedMinDays = Math.max(0, Math.round(Number(draft.minDaysWorked.replace(/[^0-9]/g, '')) || 0));

  const previewMutation = useMutation({
    mutationFn: () =>
      paydeskApi.previewShiftRule({
        name: draft.name,
        shiftWindow: draft.shiftWindow,
        shiftStart: draft.shiftStart,
        shiftEnd: draft.shiftEnd,
        ratePerShift: parsedRate,
        monthlyCap: parsedCap,
        minDaysWorked: parsedMinDays,
        departmentsJson: draft.departmentsJson.length > 0 ? draft.departmentsJson : null,
        excludeEmploymentTypes:
          draft.excludeEmploymentTypes.length > 0 ? draft.excludeEmploymentTypes : null,
      }),
    onSuccess: (res) => {
      setPreviewData(res);
    },
  });

  useEffect(() => {
    if (rulesQuery.isLoading) return;
    const timer = setTimeout(() => {
      previewMutation.mutate();
    }, 280);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    rulesQuery.isLoading,
    activeRuleId,
    draft.shiftWindow,
    parsedRate,
    parsedCap,
    parsedMinDays,
    draft.departmentsJson,
    draft.excludeEmploymentTypes,
  ]);

  const saveMutation = useMutation({
    mutationFn: (ruleDraft: ShiftRuleDraft) =>
      paydeskApi.saveShiftRule({
        id: ruleDraft.id,
        name: ruleDraft.name.trim() || 'Shift Allowance Rule',
        isActive: ruleDraft.isActive,
        departmentsJson: ruleDraft.departmentsJson.length > 0 ? ruleDraft.departmentsJson : null,
        shiftWindow: ruleDraft.shiftWindow,
        shiftStart: ruleDraft.shiftStart,
        shiftEnd: ruleDraft.shiftEnd,
        ratePerShift: Math.max(0, Number(ruleDraft.ratePerShift.replace(/[^0-9.]/g, '')) || 0),
        monthlyCap: ruleDraft.monthlyCap.trim()
          ? Math.max(0, Number(ruleDraft.monthlyCap.replace(/[^0-9.]/g, '')) || 0)
          : null,
        minDaysWorked: Math.max(
          0,
          Math.round(Number(ruleDraft.minDaysWorked.replace(/[^0-9]/g, '')) || 0)
        ),
        excludeEmploymentTypes:
          ruleDraft.excludeEmploymentTypes.length > 0 ? ruleDraft.excludeEmploymentTypes : null,
        taxable: ruleDraft.taxable,
        includeInPf: ruleDraft.includeInPf,
        includeInBonusBase: ruleDraft.includeInBonusBase,
        prorateByShifts: ruleDraft.prorateByShifts,
      }),
    onSuccess: async (saved) => {
      setSaveBtnState('success');
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => setSaveBtnState('idle'), 2200);
      const savedId = asStr(saved.id);
      if (savedId) {
        setSelectedRuleId(savedId);
        setDraftOverrides((prev) => ({ ...prev, [savedId]: recordToDraft(saved) }));
      }
      setDeletedBackup(null);
      setNotice({
        tone: 'success',
        message: `Rule "${asStr(saved.name, draft.name)}" saved (v${asNum(saved.version, 1)}).`,
      });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-shift-rules'] });
    },
    onError: (err: unknown) => {
      setSaveBtnState('error');
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => setSaveBtnState('idle'), 2200);
      setNotice({
        tone: 'danger',
        message: err instanceof Error ? err.message : 'Unable to save shift allowance rule.',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => paydeskApi.deleteShiftRule(id),
    onSuccess: async () => {
      void notifySuccess();
      const backup = { ...draft, id: undefined };
      setDeletedBackup(backup);
      setSelectedRuleId('__NEW__');
      setDraftOverrides((prev) => ({ ...prev, __NEW__: createEmptyDraft() }));
      setNotice({
        tone: 'warning',
        message: `Deleted "${backup.name}". Tap Undo to restore it as a new rule.`,
      });
      await queryClient.invalidateQueries({ queryKey: ['paydesk-shift-rules'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setNotice({
        tone: 'danger',
        message: err instanceof Error ? err.message : 'Unable to delete shift rule.',
      });
    },
  });

  const toggleDept = (deptId: string) => {
    updateDraft((prev) => {
      const exists = prev.departmentsJson.includes(deptId);
      return {
        ...prev,
        departmentsJson: exists
          ? prev.departmentsJson.filter((d) => d !== deptId)
          : [...prev.departmentsJson, deptId],
      };
    });
  };

  const toggleExcludedType = (typeKey: string) => {
    updateDraft((prev) => {
      const exists = prev.excludeEmploymentTypes.includes(typeKey);
      return {
        ...prev,
        excludeEmploymentTypes: exists
          ? prev.excludeEmploymentTypes.filter((t) => t !== typeKey)
          : [...prev.excludeEmploymentTypes, typeKey],
      };
    });
  };

  const handleSave = () => {
    if (!draft.name.trim()) {
      void notifyError();
      setNotice({ tone: 'danger', message: 'Enter a descriptive name for this shift rule.' });
      return;
    }
    if (parsedRate <= 0) {
      void notifyError();
      setNotice({ tone: 'danger', message: 'Rate per shift must be greater than zero.' });
      return;
    }
    setNotice(null);
    setSaveBtnState('loading');
    saveMutation.mutate(draft);
  };

  const eligibleCount = asNum(previewData?.eligibleEmployeesCount, 0);
  const cappedCount = asNum(previewData?.cappedCount, 0);
  const estPayout = asNum(previewData?.estimatedTotalPayout, 0);
  const previewEmployees = useMemo(
    () =>
      Array.isArray(previewData?.employees)
        ? (previewData?.employees as Record<string, unknown>[])
        : [],
    [previewData?.employees]
  );

  const previewSegments = useMemo<HatchedBarSegment[]>(() => {
    const uncapped = Math.max(0, eligibleCount - cappedCount);
    if (eligibleCount === 0) return [];
    return [
      { id: 'sh-uncapped', value: uncapped, tone: 'primary', label: 'Within Cap' },
      { id: 'sh-capped', value: cappedCount, tone: 'amber', label: 'At Monthly Cap' },
    ];
  }, [cappedCount, eligibleCount]);

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: 'Shift Allowances', headerLargeTitleEnabled: false }} />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={rulesQuery.isRefetching}
            onRefresh={() => void rulesQuery.refetch()}
            tintColor={theme.brandPrimary}
          />
        }
      >
        <SkeletonCrossfade isLoading={rulesQuery.isLoading} skeleton={<PayrollSkeleton />}>
          {rulesQuery.isError ? (
            <ErrorState
              message="Unable to load shift allowance rules."
              onRetry={() => void rulesQuery.refetch()}
            />
          ) : (
            <View style={styles.contentStack}>
              {/* Rule Selector Strip + New Rule */}
              <StaggerReveal index={0}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.ruleStrip}
                >
                  {rules.map((r) => {
                    const rId = asStr(r.id);
                    const selected = activeRuleId === rId;
                    return (
                      <SpringPressable
                        key={rId}
                        haptic
                        pressScale={0.96}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => {
                          setNotice(null);
                          setSelectedRuleId(rId);
                        }}
                        style={[
                          styles.rulePill,
                          {
                            backgroundColor: selected ? theme.brandPrimary : theme.bgSurface,
                            borderColor: selected ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <PaydeskStatusDot
                          tone={r.isActive !== false ? 'ready' : 'neutral'}
                          size={7}
                        />
                        <AppText
                          variant="captionSemiBold"
                          color={selected ? theme.textOnBrand : theme.textPrimary}
                          numberOfLines={1}
                        >
                          {asStr(r.name, 'Shift Rule')}
                        </AppText>
                        <AppText
                          variant="micro"
                          color={selected ? theme.textOnBrand : theme.textMuted}
                          tabular
                        >
                          v{asNum(r.version, 1)}
                        </AppText>
                      </SpringPressable>
                    );
                  })}

                  <SpringPressable
                    haptic
                    pressScale={0.96}
                    accessibilityRole="button"
                    accessibilityState={{ selected: activeRuleId === '__NEW__' }}
                    onPress={() => {
                      setNotice(null);
                      setSelectedRuleId('__NEW__');
                      setDraftOverrides((prev) => ({ ...prev, __NEW__: createEmptyDraft() }));
                    }}
                    style={[
                      styles.rulePill,
                      {
                        backgroundColor:
                          activeRuleId === '__NEW__' ? theme.brandPrimary : theme.bgBrandSoft,
                        borderColor: activeRuleId === '__NEW__' ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppSymbol
                      name="plus"
                      size={13}
                      color={activeRuleId === '__NEW__' ? theme.textOnBrand : theme.brandPrimary}
                      weight="bold"
                    />
                    <AppText
                      variant="captionSemiBold"
                      color={activeRuleId === '__NEW__' ? theme.textOnBrand : theme.brandPrimary}
                    >
                      New Rule
                    </AppText>
                  </SpringPressable>
                </ScrollView>
              </StaggerReveal>

              <MotionPresence visible={Boolean(notice)}>
                {lastNoticeRef.current ? (
                  <ExplainabilityNote
                    tone={lastNoticeRef.current.tone}
                    message={lastNoticeRef.current.message}
                    actionLabel={deletedBackup ? 'Undo Delete' : 'Dismiss'}
                    onActionPress={() => {
                      if (deletedBackup) {
                        setSaveBtnState('loading');
                        saveMutation.mutate(deletedBackup);
                      } else {
                        setNotice(null);
                      }
                    }}
                  />
                ) : null}
              </MotionPresence>

              {/* Rule Identity */}
              <StaggerReveal index={1}>
                <PaydeskSectionCard
                  title="Visual Rule Builder"
                  subtitle="Define IF / AND / THEN / EXCEPT payout clauses"
                  icon="slider.horizontal.3"
                  statusPill={{
                    label: draft.id ? `v${draft.version}` : 'Draft',
                    tone: draft.isActive ? 'ready' : 'neutral',
                  }}
                >
                  <View style={styles.fieldGroup}>
                    <AppText variant="captionSemiBold" color={theme.textSecondary}>
                      Rule Name
                    </AppText>
                    <TextInput
                      value={draft.name}
                      onChangeText={(text) => updateDraft((p) => ({ ...p, name: text }))}
                      placeholder="Night Shift Differential"
                      placeholderTextColor={theme.textMuted}
                      autoComplete="off"
                      textContentType="none"
                      keyboardType="default"
                      autoCapitalize="words"
                      returnKeyType="done"
                      style={[
                        styles.input,
                        {
                          backgroundColor: theme.bgCanvas,
                          borderColor: theme.border,
                          color: theme.textPrimary,
                        },
                      ]}
                    />
                  </View>

                  {/* CLAUSE 1: IF Department */}
                  <View
                    style={[
                      styles.clauseCard,
                      { backgroundColor: theme.bgCanvas, borderColor: theme.borderSubtle },
                    ]}
                  >
                    <View style={styles.clauseHeader}>
                      <PaydeskStatusPill label="IF" tone="pending" showDot={false} />
                      <AppText variant="bodySemiBold" color={theme.textPrimary}>
                        Department matches
                      </AppText>
                    </View>

                    <View style={styles.pillGrid}>
                      <SpringPressable
                        haptic
                        pressScale={0.95}
                        accessibilityRole="button"
                        accessibilityState={{ selected: draft.departmentsJson.length === 0 }}
                        onPress={() => updateDraft((p) => ({ ...p, departmentsJson: [] }))}
                        style={[
                          styles.clauseChip,
                          {
                            backgroundColor:
                              draft.departmentsJson.length === 0
                                ? theme.brandPrimary
                                : theme.bgSurface,
                            borderColor:
                              draft.departmentsJson.length === 0
                                ? theme.brandPrimary
                                : theme.border,
                          },
                        ]}
                      >
                        <AppText
                          variant="captionSemiBold"
                          color={
                            draft.departmentsJson.length === 0
                              ? theme.textOnBrand
                              : theme.textPrimary
                          }
                        >
                          All Departments
                        </AppText>
                      </SpringPressable>

                      {departments.slice(0, 10).map((dept) => {
                        const active = draft.departmentsJson.includes(dept.id);
                        return (
                          <SpringPressable
                            key={dept.id}
                            haptic
                            pressScale={0.95}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() => toggleDept(dept.id)}
                            style={[
                              styles.clauseChip,
                              {
                                backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                                borderColor: active ? theme.brandPrimary : theme.border,
                              },
                            ]}
                          >
                            <AppText
                              variant="captionSemiBold"
                              color={active ? theme.textOnBrand : theme.textPrimary}
                            >
                              {dept.name}
                            </AppText>
                          </SpringPressable>
                        );
                      })}
                    </View>
                  </View>

                  {/* CLAUSE 2: AND Shift */}
                  <View
                    style={[
                      styles.clauseCard,
                      { backgroundColor: theme.bgCanvas, borderColor: theme.borderSubtle },
                    ]}
                  >
                    <View style={styles.clauseHeader}>
                      <PaydeskStatusPill label="AND" tone="pending" showDot={false} />
                      <AppText variant="bodySemiBold" color={theme.textPrimary}>
                        Shift window & minimum days
                      </AppText>
                    </View>

                    <View style={styles.pillGrid}>
                      {SHIFT_WINDOWS.map((w) => {
                        const active = draft.shiftWindow === w.key;
                        return (
                          <SpringPressable
                            key={w.key}
                            haptic
                            pressScale={0.95}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            onPress={() => {
                              updateDraft((p) => ({
                                ...p,
                                shiftWindow: w.key,
                                shiftStart: w.start,
                                shiftEnd: w.end,
                              }));
                            }}
                            style={[
                              styles.clauseChip,
                              {
                                backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                                borderColor: active ? theme.brandPrimary : theme.border,
                              },
                            ]}
                          >
                            <AppSymbol
                              name={w.icon}
                              size={12}
                              color={active ? theme.textOnBrand : theme.textSecondary}
                              weight="semibold"
                            />
                            <AppText
                              variant="captionSemiBold"
                              color={active ? theme.textOnBrand : theme.textPrimary}
                            >
                              {w.label}
                            </AppText>
                          </SpringPressable>
                        );
                      })}
                    </View>

                    <View style={styles.threeColRow}>
                      <View style={[styles.fieldGroup, styles.flex]}>
                        <AppText variant="micro" color={theme.textMuted}>
                          START
                        </AppText>
                        <TextInput
                          value={draft.shiftStart}
                          onChangeText={(t) => updateDraft((p) => ({ ...p, shiftStart: t }))}
                          placeholder="22:00"
                          placeholderTextColor={theme.textMuted}
                          autoComplete="off"
                          textContentType="none"
                          keyboardType="numbers-and-punctuation"
                          autoCapitalize="none"
                          returnKeyType="next"
                          style={[
                            styles.compactInput,
                            {
                              backgroundColor: theme.bgSurface,
                              borderColor: theme.border,
                              color: theme.textPrimary,
                            },
                          ]}
                        />
                      </View>
                      <View style={[styles.fieldGroup, styles.flex]}>
                        <AppText variant="micro" color={theme.textMuted}>
                          END
                        </AppText>
                        <TextInput
                          value={draft.shiftEnd}
                          onChangeText={(t) => updateDraft((p) => ({ ...p, shiftEnd: t }))}
                          placeholder="06:00"
                          placeholderTextColor={theme.textMuted}
                          autoComplete="off"
                          textContentType="none"
                          keyboardType="numbers-and-punctuation"
                          autoCapitalize="none"
                          returnKeyType="next"
                          style={[
                            styles.compactInput,
                            {
                              backgroundColor: theme.bgSurface,
                              borderColor: theme.border,
                              color: theme.textPrimary,
                            },
                          ]}
                        />
                      </View>
                      <View style={[styles.fieldGroup, styles.flex]}>
                        <AppText variant="micro" color={theme.textMuted}>
                          MIN DAYS
                        </AppText>
                        <TextInput
                          value={draft.minDaysWorked}
                          onChangeText={(t) => updateDraft((p) => ({ ...p, minDaysWorked: t }))}
                          placeholder="3"
                          placeholderTextColor={theme.textMuted}
                          autoComplete="off"
                          textContentType="none"
                          keyboardType="number-pad"
                          autoCapitalize="none"
                          returnKeyType="done"
                          style={[
                            styles.compactInput,
                            {
                              backgroundColor: theme.bgSurface,
                              borderColor: theme.border,
                              color: theme.textPrimary,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  </View>

                  {/* CLAUSE 3: THEN PAY */}
                  <View
                    style={[
                      styles.clauseCard,
                      { backgroundColor: theme.bgCanvas, borderColor: theme.borderSubtle },
                    ]}
                  >
                    <View style={styles.clauseHeader}>
                      <PaydeskStatusPill label="THEN PAY" tone="ready" showDot={false} />
                      <AppText variant="bodySemiBold" color={theme.textPrimary} tabular>
                        {formatCurrency(parsedRate, currency)} / shift
                        {parsedCap ? ` · capped at ${formatCurrency(parsedCap, currency)}` : ''}
                      </AppText>
                    </View>

                    <View style={styles.twoColRow}>
                      <View style={[styles.fieldGroup, styles.flex]}>
                        <AppText variant="micro" color={theme.textMuted}>
                          RATE PER SHIFT ({currency})
                        </AppText>
                        <TextInput
                          value={draft.ratePerShift}
                          onChangeText={(t) => updateDraft((p) => ({ ...p, ratePerShift: t }))}
                          placeholder="350"
                          placeholderTextColor={theme.textMuted}
                          autoComplete="off"
                          textContentType="none"
                          keyboardType="number-pad"
                          autoCapitalize="none"
                          returnKeyType="next"
                          style={[
                            styles.compactInput,
                            {
                              backgroundColor: theme.bgSurface,
                              borderColor: theme.border,
                              color: theme.textPrimary,
                            },
                          ]}
                        />
                      </View>
                      <View style={[styles.fieldGroup, styles.flex]}>
                        <AppText variant="micro" color={theme.textMuted}>
                          MONTHLY CAP ({currency})
                        </AppText>
                        <TextInput
                          value={draft.monthlyCap}
                          onChangeText={(t) => updateDraft((p) => ({ ...p, monthlyCap: t }))}
                          placeholder="No cap"
                          placeholderTextColor={theme.textMuted}
                          autoComplete="off"
                          textContentType="none"
                          keyboardType="number-pad"
                          autoCapitalize="none"
                          returnKeyType="done"
                          style={[
                            styles.compactInput,
                            {
                              backgroundColor: theme.bgSurface,
                              borderColor: theme.border,
                              color: theme.textPrimary,
                            },
                          ]}
                        />
                      </View>
                    </View>

                    <View style={styles.pillGrid}>
                      {RATE_PRESETS.map((rate) => {
                        const active = parsedRate === rate;
                        return (
                          <SpringPressable
                            key={`rate-${rate}`}
                            haptic
                            pressScale={0.94}
                            accessibilityRole="button"
                            onPress={() =>
                              updateDraft((p) => ({ ...p, ratePerShift: String(rate) }))
                            }
                            style={[
                              styles.miniChip,
                              {
                                backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                                borderColor: active ? theme.brandPrimary : theme.border,
                              },
                            ]}
                          >
                            <AppText
                              variant="micro"
                              color={active ? theme.textOnBrand : theme.textSecondary}
                              tabular
                            >
                              {formatCurrency(rate, currency)}
                            </AppText>
                          </SpringPressable>
                        );
                      })}
                    </View>
                  </View>

                  {/* CLAUSE 4: EXCEPT */}
                  <View
                    style={[
                      styles.clauseCard,
                      { backgroundColor: theme.bgCanvas, borderColor: theme.borderSubtle },
                    ]}
                  >
                    <View style={styles.clauseHeader}>
                      <PaydeskStatusPill label="EXCEPT" tone="warning" showDot={false} />
                      <AppText variant="bodySemiBold" color={theme.textPrimary}>
                        Exclude employment types
                      </AppText>
                    </View>

                    <View style={styles.pillGrid}>
                      {EXCLUDE_TYPES.map((t) => {
                        const excluded = draft.excludeEmploymentTypes.includes(t.key);
                        return (
                          <SpringPressable
                            key={t.key}
                            haptic
                            pressScale={0.95}
                            accessibilityRole="button"
                            accessibilityState={{ selected: excluded }}
                            onPress={() => toggleExcludedType(t.key)}
                            style={[
                              styles.clauseChip,
                              {
                                backgroundColor: excluded ? theme.bgWarningSoft : theme.bgSurface,
                                borderColor: excluded ? theme.warning : theme.border,
                              },
                            ]}
                          >
                            <AppSymbol
                              name={excluded ? 'nosign' : 'circle'}
                              size={12}
                              color={excluded ? theme.warning : theme.textMuted}
                              weight="semibold"
                            />
                            <AppText
                              variant="captionSemiBold"
                              color={excluded ? theme.warning : theme.textSecondary}
                            >
                              {t.label}
                            </AppText>
                          </SpringPressable>
                        );
                      })}
                    </View>
                  </View>
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Qualifying Headcount Preview Card */}
              <StaggerReveal index={2}>
                <PaydeskSectionCard
                  title="Qualifying Headcount Preview"
                  subtitle="Live simulation against current month shift rosters"
                  icon="person.2"
                  headerRight={
                    previewMutation.isPending ? (
                      <PaydeskStatusPill label="Simulating…" tone="pending" pulse size="sm" />
                    ) : (
                      <PaydeskStatusPill
                        label={`${eligibleCount} Qualifying`}
                        tone={eligibleCount > 0 ? 'ready' : 'neutral'}
                      />
                    )
                  }
                >
                  <View style={styles.kpiRow}>
                    <PaydeskKpiTile
                      label="Eligible Staff"
                      value={String(eligibleCount)}
                      subtitle={`${cappedCount} hit monthly cap`}
                      icon="person.check"
                      iconTone="pending"
                    />
                    <PaydeskKpiTile
                      label="Est. Monthly Payout"
                      value={formatCompactCurrency(estPayout, currency)}
                      subtitle="Next pay run impact"
                      icon="banknote"
                      iconTone="ready"
                    />
                  </View>

                  <HatchedBar
                    segments={previewSegments.length > 0 ? previewSegments : undefined}
                    value={previewSegments.length > 0 ? undefined : 0}
                    max={Math.max(1, eligibleCount)}
                    tone="primary"
                    height={10}
                    accessibilityLabel="Qualifying vs capped shift allowance preview"
                  />

                  {previewEmployees.length > 0 ? (
                    <MotionLayoutView
                      style={[
                        styles.previewBox,
                        { backgroundColor: theme.bgCanvas, borderColor: theme.borderSubtle },
                      ]}
                    >
                      {previewEmployees.slice(0, 5).map((e, idx) => (
                        <PaydeskDetailRow
                          key={asStr(e.employeeId, `pe-${idx}`)}
                          icon="person"
                          iconTone={e.capped ? 'warning' : 'ready'}
                          title={asStr(e.employeeName, 'Employee')}
                          subtitle={`${asStr(e.departmentName, 'General')} · ${asNum(e.qualifyingShifts, 0)} shifts`}
                          value={formatCurrency(asNum(e.amount, 0), currency)}
                          statusPill={e.capped ? { label: 'Capped', tone: 'warning' } : undefined}
                          showSeparator={idx < Math.min(5, previewEmployees.length) - 1}
                        />
                      ))}
                    </MotionLayoutView>
                  ) : (
                    <EmptyState
                      compact
                      appearance="filled"
                      accent="primary"
                      backdrop="floor"
                      illustration="shifts"
                      title="No Rostered Shifts Matched"
                      message="No employees matched this shift window in the current month roster yet. Saving keeps the rule active for upcoming rosters."
                    />
                  )}
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Tax, PF & Bonus Treatment Switches */}
              <StaggerReveal index={3}>
                <PaydeskSectionCard
                  title="Tax, PF & Bonus Treatment"
                  subtitle="Statutory calculation flags applied on payslips"
                  icon="shield.checkmark"
                  noPadding
                >
                  <PaydeskSettingRow
                    icon="bolt"
                    iconTone="ready"
                    title="Rule Active"
                    subtitle="Automatically evaluate during monthly pay runs"
                    value={draft.isActive}
                    onValueChange={(v) => updateDraft((p) => ({ ...p, isActive: v }))}
                  />
                  <PaydeskSettingRow
                    icon="doc.badge.ellipsis"
                    iconTone="warning"
                    title="Taxable (Include in TDS)"
                    subtitle="Add shift allowance to taxable gross income"
                    value={draft.taxable}
                    onValueChange={(v) => updateDraft((p) => ({ ...p, taxable: v }))}
                  />
                  <PaydeskSettingRow
                    icon="shield.checkmark"
                    iconTone="pending"
                    title="Include in EPF / PF Wage Base"
                    subtitle="Count shift allowance toward statutory PF ceiling"
                    value={draft.includeInPf}
                    onValueChange={(v) => updateDraft((p) => ({ ...p, includeInPf: v }))}
                  />
                  <PaydeskSettingRow
                    icon="award"
                    iconTone="neutral"
                    title="Include in Statutory Bonus Base"
                    subtitle="Factor allowance into annual bonus calculations"
                    value={draft.includeInBonusBase}
                    onValueChange={(v) => updateDraft((p) => ({ ...p, includeInBonusBase: v }))}
                  />
                  <PaydeskSettingRow
                    icon="clock"
                    iconTone="pending"
                    title="Prorate by Completed Shifts"
                    subtitle="Pay strictly per verified biometric shift attended"
                    value={draft.prorateByShifts}
                    onValueChange={(v) => updateDraft((p) => ({ ...p, prorateByShifts: v }))}
                    showSeparator={false}
                  />
                </PaydeskSectionCard>
              </StaggerReveal>

              {/* Save & Delete Footer Actions */}
              <StaggerReveal index={4}>
                <View style={styles.actionRow}>
                  {draft.id ? (
                    <AppButton
                      label="Delete"
                      variant="danger"
                      loading={deleteMutation.isPending}
                      disabled={saveMutation.isPending}
                      icon={<AppSymbol name="trash" size={15} color={theme.textOnBrand} />}
                      onPress={() => {
                        if (draft.id) deleteMutation.mutate(draft.id);
                      }}
                      style={styles.deleteBtn}
                    />
                  ) : null}
                  <MorphActionButton
                    state={saveBtnState}
                    idleLabel="Save Rule"
                    loadingLabel="Saving Rule…"
                    successLabel="Rule Saved"
                    errorLabel="Retry Save"
                    icon="checkmark"
                    disabled={deleteMutation.isPending}
                    onPress={handleSave}
                    style={styles.flex}
                  />
                </View>
              </StaggerReveal>
            </View>
          )}
        </SkeletonCrossfade>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1, minWidth: 0 },
  scroll: { padding: Spacing.lg, paddingBottom: 44, gap: 14 },
  contentStack: { gap: 14 },
  ruleStrip: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  rulePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  fieldGroup: {
    gap: 6,
  },
  input: {
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontFamily: FontFamily.medium,
    fontSize: 16,
  },
  compactInput: {
    height: 44,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    fontFamily: FontFamily.semiBold,
    fontSize: 16,
  },
  clauseCard: {
    padding: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  clauseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  pillGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  clauseChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  miniChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  twoColRow: { flexDirection: 'row', gap: 10 },
  threeColRow: { flexDirection: 'row', gap: 8 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  previewBox: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  deleteBtn: {
    minWidth: 104,
  },
});
