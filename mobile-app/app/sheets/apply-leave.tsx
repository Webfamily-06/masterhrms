import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, todayIsoDate } from '@/components/ess/helpers';
import { AnimatedMobileFileUpload } from '@/components/file-upload';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppInput } from '@/components/ui/app-input';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { CircularProgress } from '@/components/ui/circular-progress';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { DatePickerField } from '@/components/ui/picker-fields';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { showSuccessToast } from '@/components/ui/toast-host';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { type PickedProofAttachment } from '@/utils/attachment-picker';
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
  const [reasonError, setReasonError] = useState<string | null>(null);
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

  const selectedLeaveType = useMemo(
    () => leaveTypes.find((lt) => asStr(lt.id || lt.leaveTypeId) === leaveTypeId) || null,
    [leaveTypeId, leaveTypes]
  );

  const selectedRemaining = selectedLeaveType
    ? asNum(selectedLeaveType.remaining ?? selectedLeaveType.available ?? selectedLeaveType.balance, 0)
    : null;
  const selectedTotal = selectedLeaveType
    ? asNum(
        selectedLeaveType.total ??
          selectedLeaveType.allocated ??
          selectedLeaveType.annualQuota ??
          selectedRemaining ??
          12,
        12
      )
    : 12;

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
    mutationFn: async () => {
      let uploadedAttachmentUrl: string | undefined;
      if (attachment) {
        const uploaded = await hrmsApi.uploadProofAttachment(attachment);
        uploadedAttachmentUrl = uploaded.fileUrl;
      }
      return hrmsApi.applyLeave({
        leaveTypeId,
        startDate: startDate.trim(),
        endDate: effectiveEndDate.trim(),
        halfDay,
        halfDaySession: halfDay ? halfDaySession : undefined,
        reason: composeFullReason(),
        ...(uploadedAttachmentUrl ? { attachmentUrl: uploadedAttachmentUrl } : {}),
      });
    },
    onSuccess: async () => {
      notifySuccess();
      showSuccessToast('Leave application submitted', 'Your reporting manager has been notified.');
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
      notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit leave request.');
    },
  });

  const handleSubmit = () => {
    setErrorMsg(null);
    setReasonError(null);

    if (!leaveTypeId) {
      notifyError();
      setErrorMsg('Select a leave type.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate.trim())) {
      notifyError();
      setErrorMsg('Enter start date as YYYY-MM-DD.');
      return;
    }
    if (!halfDay && effectiveEndDate < startDate) {
      notifyError();
      setErrorMsg('End date must be on or after the start date.');
      return;
    }
    if (reason.trim().length < 3) {
      notifyError();
      setReasonError('Please enter at least 3 characters for your leave reason.');
      return;
    }
    applyMutation.mutate();
  };

  const previewDays = dryRunQuery.data
    ? asNum(dryRunQuery.data.workingDays ?? dryRunQuery.data.days ?? dryRunQuery.data.totalDays, 0)
    : null;
  const exceedsBalance =
    previewDays !== null && selectedRemaining !== null && selectedRemaining >= 0 && previewDays > selectedRemaining;
  const balanceRatio =
    selectedRemaining !== null && selectedTotal > 0
      ? Math.max(0, Math.min(1, selectedRemaining / selectedTotal))
      : 0;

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
            {/* Live Selected Leave Balance Ring (Reference 6.21.26 PM) */}
            {selectedLeaveType ? (
              <AppCard padding={14}>
                <View style={styles.balanceHeroRow}>
                  <CircularProgress
                    progress={balanceRatio}
                    size={68}
                    strokeWidth={7}
                    color={exceedsBalance ? theme.danger : theme.brandPrimary}
                    accessibilityLabel={`Available balance ${selectedRemaining ?? 0} of ${selectedTotal} days`}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={exceedsBalance ? theme.danger : theme.brandPrimary}
                      tabular
                    >
                      {String(selectedRemaining ?? 0)}
                    </AppText>
                  </CircularProgress>
                  <View style={styles.flex}>
                    <AppText variant="cardTitle" color={theme.textPrimary}>
                      {asStr(selectedLeaveType.name || selectedLeaveType.leaveTypeName, 'Leave')}
                    </AppText>
                    <AppText variant="caption" color={theme.textSecondary} tabular>
                      {`${selectedRemaining ?? 0} days available out of ${selectedTotal} allocated`}
                    </AppText>
                    {exceedsBalance ? (
                      <AppText variant="captionSemiBold" color={theme.danger}>
                        Requested days exceed available balance (may be marked LOP).
                      </AppText>
                    ) : null}
                  </View>
                </View>
              </AppCard>
            ) : null}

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
                        onPress={() => {
                          impactLight();
                          setLeaveTypeId(id);
                        }}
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
                <GroupedRow isLast={previewDays === null}>
                  <DatePickerField
                    testID="leave-end-date-picker"
                    label="End Date"
                    value={endDate}
                    minDate={startDate}
                    onChange={setEndDate}
                  />
                </GroupedRow>
              ) : null}
              {dryRunQuery.isError ? (
                <GroupedRow isLast>
                  <View style={styles.previewRow}>
                    <AppSymbol name="exclamationmark.triangle" size={16} color={theme.danger} weight="semibold" />
                    <AppText variant="captionSemiBold" color={theme.danger} style={styles.flex}>
                      {dryRunQuery.error instanceof Error
                        ? dryRunQuery.error.message
                        : 'Selected leave dates conflict with policy or existing requests.'}
                    </AppText>
                  </View>
                </GroupedRow>
              ) : previewDays !== null ? (
                <GroupedRow isLast>
                  <View style={styles.previewRow}>
                    <AppSymbol name="calendar" size={16} color={theme.brandPrimary} weight="semibold" />
                    <AppText variant="captionSemiBold" color={theme.textPrimary} style={styles.flex} tabular>
                      {`Calculated Duration: ${previewDays} ${previewDays === 1 ? 'day' : 'days'}`}
                    </AppText>
                    <AppBadge
                      label={halfDay ? 'HALF DAY' : 'WORKING DAYS'}
                      tone={exceedsBalance ? 'warning' : 'info'}
                    />
                  </View>
                </GroupedRow>
              ) : null}
            </GroupedSection>

            <View style={styles.formStack}>
              <AppInput
                testID="leave-reason-input"
                label="Reason"
                required
                variant="multiline"
                value={reason}
                onChangeText={(txt) => {
                  setReason(txt);
                  if (reasonError) setReasonError(null);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Brief reason for your manager"
                maxLength={200}
                showCounter
                error={reasonError}
                autoComplete="off"
                textContentType="none"
                autoCapitalize="sentences"
                returnKeyType="next"
              />

              <AnimatedMobileFileUpload
                compact
                title="Supporting document"
                subtitle="Medical note, ticket or PDF"
                attachment={attachment}
                onAttach={(file) => {
                  setAttachment(file);
                  setErrorMsg(null);
                }}
                onRemove={() => setAttachment(null)}
                sources={['library', 'camera', 'document']}
              />

              <GroupedSection header="Travel & Emergency Contact" disableViewToggle>
                <GroupedRow isLast={!travellingAbroad}>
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
                  <GroupedRow isLast>
                    <AppInput
                      label="Destination"
                      value={abroadLocation}
                      onChangeText={setAbroadLocation}
                      placeholder="Country / City"
                      maxLength={80}
                      clearable
                      autoComplete="off"
                      textContentType="addressCity"
                      autoCapitalize="words"
                    />
                  </GroupedRow>
                ) : null}
              </GroupedSection>

              <AppInput
                label="Emergency Contact Name (Optional)"
                value={emergencyContact}
                onChangeText={setEmergencyContact}
                placeholder="Contact name"
                maxLength={80}
                clearable
                autoComplete="name"
                textContentType="name"
                autoCapitalize="words"
              />

              <AppInput
                label="Emergency Contact Phone (Optional)"
                variant="phone"
                countryCode="IN"
                dialCode="+91"
                value={emergencyPhone}
                onChangeText={(txt) => setEmergencyPhone(txt.replace(/[^\d\s-]/g, '').slice(0, 15))}
                placeholder="98765 43210"
                clearable
              />
            </View>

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
  balanceHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    justifyContent: 'center',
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
  formStack: {
    gap: 14,
  },
});
