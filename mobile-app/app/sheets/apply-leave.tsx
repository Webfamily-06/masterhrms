import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, todayIsoDate } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { DatePickerField } from '@/components/ui/picker-fields';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { pickProofAttachment, type PickedProofAttachment } from '@/utils/attachment-picker';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

export default function ApplyLeaveSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [startDate, setStartDate] = useState(todayIsoDate());
  const [endDate, setEndDate] = useState(todayIsoDate());
  const [halfDay, setHalfDay] = useState(false);
  const [halfDaySession, setHalfDaySession] = useState<'first_half' | 'second_half'>('first_half');
  const [reason, setReason] = useState('');
  const [travellingAbroad, setTravellingAbroad] = useState(false);
  const [abroadLocation, setAbroadLocation] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [attachment, setAttachment] = useState<PickedProofAttachment | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const catalogQuery = useQuery({
    queryKey: ['ess-leave-catalog'],
    queryFn: () => hrmsApi.getLeaveCatalog(),
  });

  const leaveTypes = useMemo(() => {
    const raw = catalogQuery.data || {};
    const list = (raw.leaveTypes || raw.types || raw.balances || []) as Record<string, unknown>[];
    return Array.isArray(list) ? list : [];
  }, [catalogQuery.data]);

  useEffect(() => {
    if (!leaveTypeId && leaveTypes.length > 0) {
      const firstId = asStr(leaveTypes[0].id || leaveTypes[0].leaveTypeId);
      if (firstId) setLeaveTypeId(firstId);
    }
  }, [leaveTypeId, leaveTypes]);

  const effectiveEndDate = halfDay ? startDate : endDate || startDate;

  const dryRunQuery = useQuery({
    queryKey: ['ess-leave-dry-run', leaveTypeId, startDate, effectiveEndDate, halfDay, halfDaySession],
    queryFn: () =>
      hrmsApi.dryRunLeaveApplication({
        leaveTypeId,
        startDate,
        endDate: effectiveEndDate,
        halfDay,
        halfDaySession: halfDay ? halfDaySession : undefined,
      }),
    enabled: Boolean(leaveTypeId && startDate && effectiveEndDate),
    retry: false,
    staleTime: 10_000,
  });

  const composeFullReason = () => {
    const parts = [reason.trim()];
    if (travellingAbroad && abroadLocation.trim()) {
      parts.push(`Travel Abroad: ${abroadLocation.trim()}`);
    }
    if (emergencyContact.trim() || emergencyPhone.trim()) {
      parts.push(
        `Emergency Contact: ${[emergencyContact.trim(), emergencyPhone.trim()].filter(Boolean).join(' · ')}`
      );
    }
    return parts.filter(Boolean).join(' | ');
  };

  const applyMutation = useMutation({
    mutationFn: () =>
      hrmsApi.applyLeave({
        leaveTypeId,
        startDate: startDate.trim(),
        endDate: effectiveEndDate.trim(),
        halfDay,
        halfDaySession: halfDay ? halfDaySession : undefined,
        reason: composeFullReason(),
        attachmentUrl: attachment?.dataUrl,
      }),
    onSuccess: async () => {
      void notifySuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['me-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['me-leaves'] }),
        queryClient.invalidateQueries({ queryKey: ['me-dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-leave-catalog'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-leave-balance'] }),
      ]);
      router.back();
    },
    onError: (err: unknown) => {
      void notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit leave request.');
    },
  });

  const handleAttachProof = async () => {
    try {
      impactLight();
      const picked = await pickProofAttachment('library');
      if (picked) {
        setAttachment(picked);
        setErrorMsg(null);
      }
    } catch (err: unknown) {
      void notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to attach supporting document.');
    }
  };

  const handleSubmit = () => {
    if (!leaveTypeId) {
      void notifyError();
      setErrorMsg('Select a leave type.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate.trim())) {
      void notifyError();
      setErrorMsg('Enter start date as YYYY-MM-DD.');
      return;
    }
    if (!reason.trim()) {
      void notifyError();
      setErrorMsg('Please enter a brief reason for your leave.');
      return;
    }
    setErrorMsg(null);
    applyMutation.mutate();
  };

  const previewDays = dryRunQuery.data
    ? asNum(dryRunQuery.data.workingDays ?? dryRunQuery.data.days ?? dryRunQuery.data.totalDays, 0)
    : null;

  return (
    <BottomSheetFrame
      title="Apply for Leave"
      variant="sheet"
      onClose={() => router.back()}
      rightAction={{
        icon: 'checkmark',
        accessibilityLabel: 'Submit Leave',
        disabled: applyMutation.isPending,
        onPress: handleSubmit,
      }}
    >
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
        {catalogQuery.isLoading ? (
          <ApprovalCardSkeleton count={2} />
        ) : catalogQuery.isError ? (
          <ErrorState
            message="Unable to load leave types and balances."
            onRetry={() => void catalogQuery.refetch()}
          />
        ) : leaveTypes.length === 0 ? (
          <EmptyState
            illustration="leave-requests"
            title="No Leave Types Available"
            message="Ask HR to configure leave types for your organization before applying."
          />
        ) : (
          <>
            <GroupedSection header="Leave Type" disableViewToggle>
              <GroupedRow isLast>
                <View style={styles.chipWrap}>
                  {leaveTypes.map((lt, idx) => {
                    const id = asStr(lt.id || lt.leaveTypeId, String(idx));
                    const name = asStr(lt.name || lt.leaveTypeName, 'Leave');
                    const rem = lt.remaining ?? lt.available ?? lt.balance;
                    const active = leaveTypeId === id;
                    return (
                      <Pressable
                        key={id}
                        onPress={() => setLeaveTypeId(id)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText
                          variant="captionSemiBold"
                          color={active ? theme.textOnBrand : theme.textPrimary}
                        >
                          {name}
                          {rem !== undefined ? ` (${asNum(rem, 0)})` : ''}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </GroupedRow>
            </GroupedSection>

            <GroupedSection header="Dates & Duration" disableViewToggle>
              <GroupedRow>
                <View style={styles.switchRow}>
                  <View style={styles.flex}>
                    <AppText variant="bodySemiBold">Half-Day Leave</AppText>
                    <AppText variant="caption" color={theme.textSecondary}>
                      Apply for first half or second half of a single day
                    </AppText>
                  </View>
                  <Switch
                    value={halfDay}
                    onValueChange={(next) => {
                      impactLight();
                      setHalfDay(next);
                      if (next) setEndDate(startDate);
                    }}
                    trackColor={{ false: theme.border, true: theme.brandPrimary }}
                  />
                </View>
              </GroupedRow>
              {halfDay ? (
                <GroupedRow>
                  <SegmentedControl
                    value={halfDaySession}
                    onChange={setHalfDaySession}
                    options={[
                      { key: 'first_half', label: 'First Half (AM)' },
                      { key: 'second_half', label: 'Second Half (PM)' },
                    ]}
                  />
                </GroupedRow>
              ) : null}
              <GroupedRow>
                <DatePickerField
                  testID="leave-start-date-picker"
                  label={halfDay ? 'Leave Date' : 'Start Date'}
                  value={startDate}
                  onChange={(iso) => {
                    setStartDate(iso);
                    if (halfDay || !endDate || endDate < iso) setEndDate(iso);
                  }}
                />
              </GroupedRow>
              {!halfDay ? (
                <GroupedRow>
                  <DatePickerField
                    testID="leave-end-date-picker"
                    label="End Date"
                    value={endDate}
                    minDate={startDate}
                    onChange={setEndDate}
                  />
                </GroupedRow>
              ) : null}
              {previewDays !== null ? (
                <GroupedRow isLast>
                  <View style={styles.previewRow}>
                    <AppSymbol name="calendar" size={16} color={theme.brandPrimary} weight="semibold" />
                    <AppText variant="captionSemiBold" color={theme.textPrimary} style={styles.flex}>
                      Calculated Duration: {previewDays} {previewDays === 1 ? 'day' : 'days'}
                    </AppText>
                    <AppBadge
                      label={halfDay ? 'HALF DAY' : 'WORKING DAYS'}
                      tone="info"
                    />
                  </View>
                </GroupedRow>
              ) : null}
            </GroupedSection>

            <GroupedSection header="Reason, Proof & Contact" disableViewToggle>
              <GroupedRow>
                <AppText variant="captionSemiBold">Reason</AppText>
                <TextInput
                  value={reason}
                  onChangeText={setReason}
                  placeholder="Brief reason for your manager"
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  autoCapitalize="sentences"
                  returnKeyType="next"
                  multiline
                  style={[styles.textarea, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </GroupedRow>
              <GroupedRow>
                <View style={styles.switchRow}>
                  <View style={styles.flex}>
                    <AppText variant="bodySemiBold">Supporting Proof</AppText>
                    <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                      {attachment ? attachment.name : 'Medical certificate or document (optional)'}
                    </AppText>
                  </View>
                  <View style={styles.inlineActions}>
                    <Pressable
                      onPress={() => void handleAttachProof()}
                      style={[styles.pillBtn, { backgroundColor: theme.bgBrandSoft }]}
                    >
                      <AppSymbol name="arrow.up.doc" size={14} color={theme.brandPrimary} weight="semibold" />
                      <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                        {attachment ? 'Change' : 'Attach'}
                      </AppText>
                    </Pressable>
                    {attachment ? (
                      <Pressable
                        onPress={() => setAttachment(null)}
                        style={[styles.pillBtn, { backgroundColor: theme.bgDangerSoft }]}
                      >
                        <AppSymbol name="xmark" size={13} color={theme.danger} weight="semibold" />
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              </GroupedRow>
              <GroupedRow>
                <View style={styles.switchRow}>
                  <View style={styles.flex}>
                    <AppText variant="bodySemiBold">Travelling Abroad</AppText>
                    <AppText variant="caption" color={theme.textSecondary}>
                      Notify HR of international travel destination
                    </AppText>
                  </View>
                  <Switch
                    value={travellingAbroad}
                    onValueChange={setTravellingAbroad}
                    trackColor={{ false: theme.border, true: theme.brandPrimary }}
                  />
                </View>
              </GroupedRow>
              {travellingAbroad ? (
                <GroupedRow>
                  <AppText variant="captionSemiBold">Destination</AppText>
                  <TextInput
                    value={abroadLocation}
                    onChangeText={setAbroadLocation}
                    placeholder="Country / City"
                    placeholderTextColor={theme.textMuted}
                    autoComplete="off"
                    textContentType="addressCity"
                    autoCapitalize="words"
                    returnKeyType="next"
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </GroupedRow>
              ) : null}
              <GroupedRow isLast>
                <AppText variant="captionSemiBold">Emergency Contact (Optional)</AppText>
                <View style={styles.rowGap}>
                  <TextInput
                    value={emergencyContact}
                    onChangeText={setEmergencyContact}
                    placeholder="Contact name"
                    placeholderTextColor={theme.textMuted}
                    autoComplete="name"
                    textContentType="name"
                    autoCapitalize="words"
                    returnKeyType="next"
                    style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                  <TextInput
                    value={emergencyPhone}
                    onChangeText={setEmergencyPhone}
                    placeholder="Phone"
                    placeholderTextColor={theme.textMuted}
                    autoComplete="tel"
                    textContentType="telephoneNumber"
                    keyboardType="phone-pad"
                    returnKeyType="done"
                    style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
              </GroupedRow>
            </GroupedSection>

            {errorMsg ? <AppBadge label={errorMsg} tone="danger" /> : null}

            <AppButton
              label="Submit Leave Application"
              variant="primary"
              loading={applyMutation.isPending}
              onPress={handleSubmit}
            />
          </>
        )}
      </KeyboardAwareScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: 16, paddingBottom: 32, gap: 14 },
  flex: { flex: 1 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inlineActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radius.full,
  },
  rowGap: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  input: {
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 15,
    marginTop: 4,
  },
  textarea: {
    minHeight: 84,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    textAlignVertical: 'top',
    marginTop: 4,
  },
});
