import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { PdfFileIcon } from '@/components/ui/file-type-icon';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { DatePickerField } from '@/components/ui/picker-fields';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import { ApprovalCardSkeleton, EmployeeRowSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { downloadAuthenticatedPdf } from '@/utils/file-download';
import { notifyError, notifySuccess } from '@/utils/haptics';
import { isEssSubTabEnabled } from '@/utils/permissions';
import { asNum, asStr, formatShortDate, statusTone, todayIsoDate } from './helpers';

export function EssPerformancePanel() {
  const theme = useAppTheme();
  const user = useAppStore((s) => s.user);
  const queryClient = useQueryClient();
  const appraisalsEnabled = isEssSubTabEnabled(user, 'appraisal-cycles');
  const [tab, setTab] = useState<'goals' | 'reviews' | 'cycles'>('goals');

  const okrsQuery = useQuery({
    queryKey: ['ess-goals'],
    queryFn: () => hrmsApi.getGoals(),
    enabled: tab === 'goals',
  });

  const perfGoalsQuery = useQuery({
    queryKey: ['ess-perf-goals'],
    queryFn: () => hrmsApi.getMyPerformanceGoals(),
    enabled: tab === 'goals',
  });

  const reviewsQuery = useQuery({
    queryKey: ['ess-perf-reviews'],
    queryFn: () => hrmsApi.getMyPerformanceReviews(),
    enabled: tab === 'reviews',
  });

  const cyclesQuery = useQuery({
    queryKey: ['ess-perf-cycles'],
    queryFn: () => hrmsApi.getMyPerformanceCycles(),
    enabled: tab === 'cycles',
  });

  const ackMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.acknowledgeMyReview(id),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-perf-reviews'] });
    },
    onError: () => {
      void notifyError();
    },
  });

  const combinedGoals = [...(okrsQuery.data || []), ...(perfGoalsQuery.data || [])];

  return (
    <View style={styles.stack}>
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { key: 'goals', label: 'OKRs & Goals' },
          ...(appraisalsEnabled ? [{ key: 'reviews' as const, label: 'Appraisals' }] : []),
          { key: 'cycles', label: 'Cycles' },
        ]}
      />

      <SwipeTabView
        tabs={appraisalsEnabled ? (['goals', 'reviews', 'cycles'] as const) : (['goals', 'cycles'] as const)}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'goals' ? (
        okrsQuery.isLoading && perfGoalsQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : combinedGoals.length === 0 ? (
          <EmptyState title="No Active Goals" message="Your quarterly OKRs and performance targets will appear here." />
        ) : (
          <GroupedSection header="Active Objectives">
            {combinedGoals.map((goal, idx) => {
              const progress = Math.min(100, Math.max(0, asNum(goal.progress ?? goal.completionPercent, 0)));
              return (
                <GroupedRow
                  key={asStr(goal.id) || String(idx)}
                  title={asStr(goal.title || goal.objective, 'Goal')}
                  subtitle={asStr(goal.period || goal.quarter || goal.description, `${progress}% completed`)}
                  leading={
                    <View style={[styles.iconTile, { backgroundColor: theme.bgBrandSoft }]}>
                      <AppSymbol name="target" size={18} color={theme.brandPrimary} weight="medium" />
                    </View>
                  }
                  trailing={<AppBadge label={`${progress}%`} tone={progress >= 75 ? 'success' : 'brand'} />}
                  isLast={idx === combinedGoals.length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'reviews' ? (
        reviewsQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : (reviewsQuery.data || []).length === 0 ? (
          <EmptyState title="No Appraisals Yet" message="Released performance reviews will appear here." />
        ) : (
          <GroupedSection header="Performance Reviews">
            {(reviewsQuery.data || []).map((rev, idx) => {
              const id = asStr(rev.id);
              const st = asStr(rev.status, 'PENDING').toUpperCase();
              const rating = rev.finalRating ?? rev.overallRating ?? rev.rating;
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={asStr((rev.cycle as Record<string, unknown> | undefined)?.name) || asStr(rev.title, 'Appraisal Review')}
                  subtitle={rating ? `Rating: ${rating} / 5` : asStr(rev.comments, 'Review record')}
                  trailing={
                    <View style={styles.trailingRow}>
                      <AppBadge label={st} tone={statusTone(st)} />
                      {id && !st.includes('ACKNOWLED') ? (
                        <Pressable
                          onPress={() => ackMutation.mutate(id)}
                          style={[styles.miniBtn, { backgroundColor: theme.bgBrandSoft }]}
                        >
                          <AppText variant="micro" color={theme.brandPrimary}>
                            Ack
                          </AppText>
                        </Pressable>
                      ) : null}
                    </View>
                  }
                  isLast={idx === (reviewsQuery.data || []).length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'cycles' ? (
        cyclesQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : (cyclesQuery.data || []).length === 0 ? (
          <EmptyState title="No Review Cycles" message="Appraisal cycles scheduled by HR will appear here." />
        ) : (
          <GroupedSection header="Appraisal Cycles">
            {(cyclesQuery.data || []).map((c, idx) => (
              <GroupedRow
                key={asStr(c.id) || String(idx)}
                title={asStr(c.name || c.title, 'Review Cycle')}
                subtitle={`${formatShortDate(c.startDate)} → ${formatShortDate(c.endDate)}`}
                trailing={<AppBadge label={asStr(c.status, 'ACTIVE').toUpperCase()} tone={statusTone(c.status)} />}
                isLast={idx === (cyclesQuery.data || []).length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}
      </SwipeTabView>
    </View>
  );
}

export function EssTrainingPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'my' | 'sessions' | 'certs'>('my');

  const trainingsQuery = useQuery({
    queryKey: ['ess-trainings'],
    queryFn: () => hrmsApi.getTrainings(),
    enabled: tab === 'my',
  });

  const sessionsQuery = useQuery({
    queryKey: ['ess-training-sessions'],
    queryFn: () => hrmsApi.getMyTrainingSessions(),
    enabled: tab === 'sessions',
  });

  const certsQuery = useQuery({
    queryKey: ['ess-certifications'],
    queryFn: () => hrmsApi.getMyCertifications(),
    enabled: tab === 'certs',
  });

  const registerMutation = useMutation({
    mutationFn: (sessionId: string) => hrmsApi.registerTrainingSession(sessionId),
    onSuccess: async () => {
      void notifySuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ess-training-sessions'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-trainings'] }),
      ]);
    },
    onError: () => {
      void notifyError();
    },
  });

  return (
    <View style={styles.stack}>
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { key: 'my', label: 'My Courses' },
          { key: 'sessions', label: 'Sessions' },
          { key: 'certs', label: 'Certificates' },
        ]}
      />

      <SwipeTabView
        tabs={['my', 'sessions', 'certs'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'my' ? (
        trainingsQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : (trainingsQuery.data || []).length === 0 ? (
          <EmptyState title="No Assigned Courses" message="Enroll in a training session from the Sessions tab." />
        ) : (
          <GroupedSection header="Assigned Courses">
            {(trainingsQuery.data || []).map((course, idx) => (
              <GroupedRow
                key={asStr(course.id) || String(idx)}
                title={asStr(course.title || course.name, 'Training Course')}
                subtitle={`Progress: ${asNum(course.progress ?? course.completionPercent, 0)}%`}
                leading={
                  <View style={[styles.iconTile, { backgroundColor: theme.bgInfoSoft }]}>
                    <AppSymbol name="book" size={18} color={theme.accentInfo} weight="medium" />
                  </View>
                }
                trailing={<AppBadge label={asStr(course.status, 'ASSIGNED').toUpperCase()} tone={statusTone(course.status)} />}
                isLast={idx === (trainingsQuery.data || []).length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}

      {tab === 'sessions' ? (
        sessionsQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : (sessionsQuery.data || []).length === 0 ? (
          <EmptyState title="No Open Sessions" message="Upcoming live training sessions will appear here." />
        ) : (
          <GroupedSection header="Upcoming Sessions">
            {(sessionsQuery.data || []).map((ses, idx) => {
              const id = asStr(ses.id);
              const registered = Boolean(ses.isRegistered || ses.registered);
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={asStr(ses.title || ses.name, 'Training Session')}
                  subtitle={`${formatShortDate(ses.startDate || ses.sessionDate)} · ${asStr(ses.location || ses.mode, 'Online')}`}
                  trailing={
                    registered ? (
                      <AppBadge label="ENROLLED" tone="success" />
                    ) : id ? (
                      <Pressable
                        onPress={() => registerMutation.mutate(id)}
                        style={[styles.miniBtn, { backgroundColor: theme.bgBrandSoft }]}
                      >
                        <AppText variant="micro" color={theme.brandPrimary}>
                          Enroll
                        </AppText>
                      </Pressable>
                    ) : null
                  }
                  isLast={idx === (sessionsQuery.data || []).length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'certs' ? (
        certsQuery.isLoading ? (
          <EmployeeRowSkeleton count={4} />
        ) : (certsQuery.data || []).length === 0 ? (
          <EmptyState title="No Certifications Yet" message="Completed course certificates will appear here." />
        ) : (
          <GroupedSection header="Earned Certifications">
            {(certsQuery.data || []).map((cert, idx) => (
              <GroupedRow
                key={asStr(cert.id) || String(idx)}
                title={asStr(cert.title || cert.name, 'Certificate')}
                subtitle={`Issued: ${formatShortDate(cert.issuedAt || cert.issueDate)}`}
                leading={
                  <View style={[styles.iconTile, { backgroundColor: theme.bgSuccessSoft }]}>
                    <AppSymbol name="award" size={18} color={theme.success} weight="medium" />
                  </View>
                }
                trailing={<AppBadge label="VERIFIED" tone="success" />}
                isLast={idx === (certsQuery.data || []).length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}
      </SwipeTabView>
    </View>
  );
}

export function EssLifecyclePanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'awards' | 'trips' | 'warnings' | 'transfers' | 'resignation' | 'complaints'>('awards');

  // Trip form
  const [tripPurpose, setTripPurpose] = useState('');
  const [tripDest, setTripDest] = useState('');
  const [tripStart, setTripStart] = useState(todayIsoDate);
  const [tripEnd, setTripEnd] = useState(todayIsoDate);
  const [tripErr, setTripErr] = useState<string | null>(null);

  // Warning appeal / response form
  const [appealingWarningId, setAppealingWarningId] = useState<string | null>(null);
  const [appealText, setAppealText] = useState('');
  const [appealErr, setAppealErr] = useState<string | null>(null);

  // Transfer request form
  const [transferReason, setTransferReason] = useState('');
  const [transferErr, setTransferErr] = useState<string | null>(null);

  // Resignation form
  const [resignReason, setResignReason] = useState('');
  const [resignDate, setResignDate] = useState(todayIsoDate);
  const [resignErr, setResignErr] = useState<string | null>(null);

  // Complaint form
  const [compSubject, setCompSubject] = useState('');
  const [compDesc, setCompDesc] = useState('');
  const [compErr, setCompErr] = useState<string | null>(null);

  const awardsQuery = useQuery({ queryKey: ['ess-awards'], queryFn: () => hrmsApi.getMyAwards(), enabled: tab === 'awards' });
  const promosQuery = useQuery({ queryKey: ['ess-promos'], queryFn: () => hrmsApi.getMyPromotions(), enabled: tab === 'awards' });
  const tripsQuery = useQuery({ queryKey: ['ess-trips'], queryFn: () => hrmsApi.getMyTrips(), enabled: tab === 'trips' });
  const resignQuery = useQuery({ queryKey: ['ess-resignation'], queryFn: () => hrmsApi.getMyResignation(), enabled: tab === 'resignation' });
  const exitQuery = useQuery({ queryKey: ['ess-exit-clearance'], queryFn: () => hrmsApi.getMyExitClearance(), enabled: tab === 'resignation' });
  const warningsQuery = useQuery({ queryKey: ['ess-warnings'], queryFn: () => hrmsApi.getMyWarnings(), enabled: tab === 'warnings' });
  const transfersQuery = useQuery({ queryKey: ['ess-transfers'], queryFn: () => hrmsApi.getMyTransfers(), enabled: tab === 'transfers' });
  const probationQuery = useQuery({ queryKey: ['ess-probation'], queryFn: () => hrmsApi.getMyProbation(), enabled: tab === 'transfers' });
  const complaintsQuery = useQuery({ queryKey: ['ess-complaints'], queryFn: () => hrmsApi.getMyComplaints(), enabled: tab === 'complaints' });

  const createTripMutation = useMutation({
    mutationFn: () =>
      hrmsApi.createMyTrip({
        purpose: tripPurpose.trim(),
        destination: tripDest.trim(),
        startDate: tripStart.trim(),
        endDate: tripEnd.trim(),
      }),
    onSuccess: async () => {
      setTripPurpose('');
      setTripDest('');
      setTripErr(null);
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-trips'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setTripErr(err instanceof Error ? err.message : 'Unable to submit business trip.');
    },
  });

  const submitResignMutation = useMutation({
    mutationFn: () =>
      hrmsApi.submitMyResignation({
        requestedLastWorkingDay: resignDate.trim(),
        reason: resignReason.trim(),
      }),
    onSuccess: async () => {
      setResignReason('');
      setResignErr(null);
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-resignation'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setResignErr(err instanceof Error ? err.message : 'Unable to submit resignation.');
    },
  });

  const ackWarningMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.acknowledgeMyWarning(id),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-warnings'] });
    },
    onError: () => void notifyError(),
  });

  const appealWarningMutation = useMutation({
    mutationFn: async ({ id, response }: { id: string; response: string }) => {
      const trimmed = response.trim();
      await Promise.allSettled([
        hrmsApi.submitWarningResponse(id, trimmed),
        hrmsApi.submitDisciplinaryAppeal({ warningId: id, reason: trimmed }),
      ]);
    },
    onSuccess: async () => {
      setAppealingWarningId(null);
      setAppealText('');
      setAppealErr(null);
      void notifySuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ess-warnings'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-disciplinary-appeals'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setAppealErr(err instanceof Error ? err.message : 'Unable to submit appeal response.');
    },
  });

  const withdrawResignMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.withdrawMyResignation(id),
    onSuccess: async () => {
      void notifySuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ess-resignation'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-exit-clearance'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setResignErr(err instanceof Error ? err.message : 'Unable to withdraw resignation.');
    },
  });

  const requestTransferMutation = useMutation({
    mutationFn: () => hrmsApi.requestMyTransfer({ reason: transferReason.trim() }),
    onSuccess: async () => {
      setTransferReason('');
      setTransferErr(null);
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-transfers'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setTransferErr(err instanceof Error ? err.message : 'Unable to submit transfer request.');
    },
  });

  const createComplaintMutation = useMutation({
    mutationFn: () =>
      hrmsApi.createMyComplaint({
        subject: compSubject.trim(),
        description: compDesc.trim(),
      }),
    onSuccess: async () => {
      setCompSubject('');
      setCompDesc('');
      setCompErr(null);
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-complaints'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setCompErr(err instanceof Error ? err.message : 'Unable to submit grievance.');
    },
  });

  return (
    <View style={styles.stack}>
      <SegmentedControl
        scrollable
        value={tab}
        onChange={setTab}
        options={[
          { key: 'awards', label: 'Awards & Growth' },
          { key: 'trips', label: 'Business Trips' },
          { key: 'warnings', label: 'Warnings' },
          { key: 'transfers', label: 'Probation & Moves' },
          { key: 'resignation', label: 'Exit & Resign' },
          { key: 'complaints', label: 'Grievances' },
        ]}
      />

      <SwipeTabView
        tabs={['awards', 'trips', 'warnings', 'transfers', 'resignation', 'complaints'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'awards' ? (
        awardsQuery.isLoading || promosQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : (awardsQuery.data || []).length === 0 && (promosQuery.data || []).length === 0 ? (
          <EmptyState title="No Milestones Yet" message="Awards, recognitions, and promotions will appear here." />
        ) : (
          <>
            {(awardsQuery.data || []).length > 0 ? (
              <GroupedSection header="Awards & Recognition">
                {(awardsQuery.data || []).map((aw, idx) => {
                  const awId = asStr(aw.id);
                  const awTitle = asStr(aw.title || aw.awardName, 'Employee Award');
                  return (
                    <GroupedRow
                      key={awId || String(idx)}
                      title={awTitle}
                      subtitle={formatShortDate(aw.awardDate || aw.createdAt)}
                      leading={
                        <View style={[styles.iconTile, { backgroundColor: theme.bgSuccessSoft }]}>
                          <AppSymbol name="trophy" size={18} color={theme.success} weight="medium" />
                        </View>
                      }
                      trailing={
                        <View style={styles.trailingRow}>
                          <AppBadge label="AWARD" tone="success" />
                          {awId ? (
                            <Pressable
                              accessibilityLabel={`Download ${awTitle} certificate PDF`}
                              onPress={async () => {
                                const res = await downloadAuthenticatedPdf(
                                  hrmsApi.getAwardCertificatePdfPath(awId),
                                  `Award-${awTitle.replace(/\s+/g, '-')}.pdf`
                                );
                                if (res.ok) void notifySuccess();
                                else void notifyError();
                              }}
                              style={[styles.miniBtn, { backgroundColor: theme.bgInfoSoft }]}
                            >
                              <PdfFileIcon size={14} />
                              <AppText variant="micro" color={theme.accentInfo}>
                                PDF
                              </AppText>
                            </Pressable>
                          ) : null}
                        </View>
                      }
                      isLast={idx === (awardsQuery.data || []).length - 1}
                    />
                  );
                })}
              </GroupedSection>
            ) : null}
            {(promosQuery.data || []).length > 0 ? (
              <GroupedSection header="Promotions & Career Moves">
                {(promosQuery.data || []).map((pr, idx) => (
                  <GroupedRow
                    key={asStr(pr.id) || String(idx)}
                    title={asStr(pr.newDesignation || pr.title, 'Promotion')}
                    subtitle={`Effective: ${formatShortDate(pr.effectiveDate || pr.createdAt)}`}
                    trailing={<AppBadge label={asStr(pr.status, 'APPROVED').toUpperCase()} tone={statusTone(pr.status)} />}
                    isLast={idx === (promosQuery.data || []).length - 1}
                  />
                ))}
              </GroupedSection>
            ) : null}
          </>
        )
      ) : null}

      {tab === 'trips' ? (
        <>
          <AppCard padding={16} style={styles.formCard}>
            <AppText variant="cardTitle">Request Business Trip</AppText>
            <TextInput
              value={tripPurpose}
              onChangeText={setTripPurpose}
              placeholder="Trip purpose"
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="next"
              style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            <TextInput
              value={tripDest}
              onChangeText={setTripDest}
              placeholder="Destination city"
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="addressCity"
              autoCapitalize="words"
              returnKeyType="next"
              style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            <View style={styles.rowGap}>
              <DatePickerField
                label="Start Date"
                value={tripStart}
                onChange={(iso) => {
                  setTripStart(iso);
                  if (!tripEnd || tripEnd < iso) setTripEnd(iso);
                }}
                style={styles.flex}
              />
              <DatePickerField
                label="End Date"
                value={tripEnd}
                minDate={tripStart}
                onChange={setTripEnd}
                style={styles.flex}
              />
            </View>
            {tripErr ? <AppText variant="caption" color={theme.danger}>{tripErr}</AppText> : null}
            <AppButton
              label={createTripMutation.isPending ? 'Submitting...' : 'Submit Trip Request'}
              variant="primary"
              loading={createTripMutation.isPending}
              disabled={!tripPurpose.trim() || !tripDest.trim()}
              onPress={() => createTripMutation.mutate()}
            />
          </AppCard>
          {(tripsQuery.data || []).length > 0 ? (
            <GroupedSection header="My Trips">
              {(tripsQuery.data || []).map((t, idx) => (
                <GroupedRow
                  key={asStr(t.id) || String(idx)}
                  title={`${asStr(t.destination, 'Trip')} · ${asStr(t.purpose)}`}
                  subtitle={`${formatShortDate(t.fromDate || t.startDate)} → ${formatShortDate(t.toDate || t.endDate)}`}
                  trailing={<AppBadge label={asStr(t.status, 'PENDING').toUpperCase()} tone={statusTone(t.status)} />}
                  isLast={idx === (tripsQuery.data || []).length - 1}
                />
              ))}
            </GroupedSection>
          ) : null}
        </>
      ) : null}

      {tab === 'warnings' ? (
        warningsQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : (warningsQuery.data || []).length === 0 ? (
          <EmptyState title="Clean Standing" message="You have no active warning notices on file." />
        ) : (
          <GroupedSection header="Disciplinary Warnings & Appeals">
            {(warningsQuery.data || []).map((w, idx) => {
              const id = asStr(w.id);
              const st = asStr(w.status, 'ISSUED').toUpperCase();
              const wtObj = w.warningType as Record<string, unknown> | undefined;
              const typeLabel = asStr(wtObj?.name || w.severity, 'Notice');
              const existingResponse = asStr(w.employeeResponse || w.response);
              const isAppealing = appealingWarningId === id;
              return (
                <React.Fragment key={id || String(idx)}>
                  <GroupedRow
                    title={asStr(w.subject || w.title, 'Notice')}
                    subtitle={`${typeLabel} · ${formatShortDate(w.warningDate || w.issuedDate || w.createdAt)}${w.description ? ` · ${asStr(w.description)}` : ''}`}
                    trailing={
                      <View style={styles.trailingRow}>
                        <AppBadge label={st} tone={statusTone(st)} />
                        {id && !st.includes('ACKNOWLED') ? (
                          <Pressable
                            onPress={() => ackWarningMutation.mutate(id)}
                            style={[styles.miniBtn, { backgroundColor: theme.bgBrandSoft }]}
                          >
                            <AppText variant="micro" color={theme.brandPrimary}>
                              Ack
                            </AppText>
                          </Pressable>
                        ) : null}
                        {id ? (
                          <Pressable
                            onPress={() => {
                              setAppealErr(null);
                              setAppealingWarningId(isAppealing ? null : id);
                              setAppealText(existingResponse);
                            }}
                            style={[styles.miniBtn, { backgroundColor: theme.bgWarningSoft }]}
                          >
                            <AppText variant="micro" color={theme.warning}>
                              {existingResponse ? 'View Appeal' : 'Appeal'}
                            </AppText>
                          </Pressable>
                        ) : null}
                      </View>
                    }
                    isLast={!isAppealing && idx === (warningsQuery.data || []).length - 1}
                  />
                  {isAppealing && id ? (
                    <GroupedRow isLast={idx === (warningsQuery.data || []).length - 1}>
                      <View style={styles.formCard}>
                        <AppText variant="captionSemiBold" color={theme.textSecondary}>
                          Formal Employee Response / Appeal Statement
                        </AppText>
                        <TextInput
                          value={appealText}
                          onChangeText={setAppealText}
                          placeholder="State your appeal reason and supporting facts for HR review..."
                          placeholderTextColor={theme.textMuted}
                          autoComplete="off"
                          textContentType="none"
                          autoCapitalize="sentences"
                          returnKeyType="done"
                          multiline
                          style={[styles.textArea, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                        />
                        {appealErr ? <AppText variant="caption" color={theme.danger}>{appealErr}</AppText> : null}
                        <AppButton
                          label={appealWarningMutation.isPending ? 'Submitting...' : 'Submit Written Appeal'}
                          variant="primary"
                          loading={appealWarningMutation.isPending}
                          disabled={!appealText.trim()}
                          onPress={() => appealWarningMutation.mutate({ id, response: appealText })}
                        />
                      </View>
                    </GroupedRow>
                  ) : null}
                </React.Fragment>
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'transfers' ? (
        transfersQuery.isLoading || probationQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : (
          <>
            {probationQuery.data && (probationQuery.data.id || probationQuery.data.status) ? (
              <AppCard padding={16} style={styles.formCard}>
                <View style={styles.rowBetween}>
                  <AppText variant="cardTitle">Probation Status</AppText>
                  <AppBadge
                    label={asStr(probationQuery.data.classification || probationQuery.data.status, 'ACTIVE').toUpperCase()}
                    tone={statusTone(probationQuery.data.status)}
                  />
                </View>
                <AppText variant="body" color={theme.textSecondary}>
                  Ends: {formatShortDate(probationQuery.data.endDate)} · {asNum(probationQuery.data.daysRemaining, 0)} days remaining
                </AppText>
              </AppCard>
            ) : null}

            <AppCard padding={16} style={styles.formCard}>
              <AppText variant="cardTitle">Request Branch / Department Transfer</AppText>
              <TextInput
                value={transferReason}
                onChangeText={setTransferReason}
                placeholder="Preferred branch/department and reason for transfer..."
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                autoCapitalize="sentences"
                returnKeyType="done"
                multiline
                style={[styles.textArea, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
              {transferErr ? <AppText variant="caption" color={theme.danger}>{transferErr}</AppText> : null}
              <AppButton
                label={requestTransferMutation.isPending ? 'Submitting...' : 'Submit Transfer Request'}
                variant="primary"
                loading={requestTransferMutation.isPending}
                disabled={!transferReason.trim()}
                onPress={() => requestTransferMutation.mutate()}
              />
            </AppCard>

            {(transfersQuery.data || []).length > 0 ? (
              <GroupedSection header="My Transfer History">
                {(transfersQuery.data || []).map((tr, idx) => (
                  <GroupedRow
                    key={asStr(tr.id) || String(idx)}
                    title={`${asStr(tr.fromDeptName, 'Current')} → ${asStr(tr.toDeptName, 'Requested')}`}
                    subtitle={`${formatShortDate(tr.effectiveDate)} · ${asStr(tr.reason, 'Transfer')}`}
                    trailing={<AppBadge label={asStr(tr.status, 'PENDING').toUpperCase()} tone={statusTone(tr.status)} />}
                    isLast={idx === (transfersQuery.data || []).length - 1}
                  />
                ))}
              </GroupedSection>
            ) : (
              <EmptyState title="No Transfer Requests" message="Your internal transfers and relocation requests will appear here." />
            )}
          </>
        )
      ) : null}

      {tab === 'resignation' ? (
        resignQuery.isLoading ? (
          <ApprovalCardSkeleton count={2} />
        ) : resignQuery.data && (resignQuery.data.id || resignQuery.data.status) ? (
          <>
            <AppCard padding={16} style={styles.formCard}>
              <View style={styles.rowBetween}>
                <AppText variant="cardTitle">Resignation Request</AppText>
                <AppBadge label={asStr(resignQuery.data.status, 'SUBMITTED').toUpperCase()} tone={statusTone(resignQuery.data.status)} />
              </View>
              <AppText variant="body" color={theme.textSecondary}>
                Last Working Date: {formatShortDate(resignQuery.data.lastWorkingDate || resignQuery.data.lastWorkingDay)}
              </AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                {asStr(resignQuery.data.reason, 'Submitted to HR')}
              </AppText>
              {resignErr ? <AppText variant="caption" color={theme.danger}>{resignErr}</AppText> : null}
              {resignQuery.data.id && !['withdrawn', 'completed', 'rejected'].includes(asStr(resignQuery.data.status).toLowerCase()) ? (
                <AppButton
                  label={withdrawResignMutation.isPending ? 'Withdrawing...' : 'Withdraw Resignation'}
                  variant="outline"
                  loading={withdrawResignMutation.isPending}
                  onPress={() => withdrawResignMutation.mutate(asStr(resignQuery.data?.id))}
                />
              ) : null}
            </AppCard>
            {Array.isArray(exitQuery.data?.clearanceTasks) && (exitQuery.data?.clearanceTasks as Record<string, unknown>[]).length > 0 ? (
              <GroupedSection header="Exit Clearance Checklist">
                {(exitQuery.data?.clearanceTasks as Record<string, unknown>[]).map((ct, idx, arr) => (
                  <GroupedRow
                    key={asStr(ct.id) || String(idx)}
                    title={asStr(ct.title || ct.item || ct.department, 'Clearance Step')}
                    subtitle={ct.signOffBy ? `Signed off by ${asStr(ct.signOffBy)}` : 'Pending sign-off'}
                    trailing={<AppBadge label={asStr(ct.status, 'PENDING').toUpperCase()} tone={statusTone(ct.status)} />}
                    isLast={idx === arr.length - 1}
                  />
                ))}
              </GroupedSection>
            ) : null}
          </>
        ) : (
          <AppCard padding={16} style={styles.formCard}>
            <AppText variant="cardTitle">Submit Resignation</AppText>
            <DatePickerField
              label="Proposed Last Working Date"
              value={resignDate}
              onChange={setResignDate}
            />
            <TextInput
              value={resignReason}
              onChangeText={setResignReason}
              placeholder="Reason for resignation..."
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="done"
              multiline
              style={[styles.textArea, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            {resignErr ? <AppText variant="caption" color={theme.danger}>{resignErr}</AppText> : null}
            <AppButton
              label={submitResignMutation.isPending ? 'Submitting...' : 'Submit Resignation'}
              variant="danger"
              loading={submitResignMutation.isPending}
              disabled={!resignReason.trim()}
              onPress={() => submitResignMutation.mutate()}
            />
          </AppCard>
        )
      ) : null}

      {tab === 'complaints' ? (
        <>
          <AppCard padding={16} style={styles.formCard}>
            <AppText variant="cardTitle">Log Workplace Grievance</AppText>
            <TextInput
              value={compSubject}
              onChangeText={setCompSubject}
              placeholder="Subject"
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="next"
              style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            <TextInput
              value={compDesc}
              onChangeText={setCompDesc}
              placeholder="Describe the concern confidentially..."
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="done"
              multiline
              style={[styles.textArea, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
            {compErr ? <AppText variant="caption" color={theme.danger}>{compErr}</AppText> : null}
            <AppButton
              label={createComplaintMutation.isPending ? 'Submitting...' : 'Submit Grievance'}
              variant="primary"
              loading={createComplaintMutation.isPending}
              disabled={!compSubject.trim() || !compDesc.trim()}
              onPress={() => createComplaintMutation.mutate()}
            />
          </AppCard>
          {(complaintsQuery.data || []).length > 0 ? (
            <GroupedSection header="My Grievances">
              {(complaintsQuery.data || []).map((c, idx) => (
                <GroupedRow
                  key={asStr(c.id) || String(idx)}
                  title={asStr(c.subject, 'Grievance')}
                  subtitle={formatShortDate(c.createdAt)}
                  trailing={<AppBadge label={asStr(c.status, 'OPEN').toUpperCase()} tone={statusTone(c.status)} />}
                  isLast={idx === (complaintsQuery.data || []).length - 1}
                />
              ))}
            </GroupedSection>
          ) : null}
        </>
      ) : null}
      </SwipeTabView>
    </View>
  );
}

export function EssRecruitmentPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'jobs' | 'interviews' | 'onboarding' | 'assessments'>('jobs');

  const jobsQuery = useQuery({ queryKey: ['ess-internal-jobs'], queryFn: () => hrmsApi.getInternalJobPostings(), enabled: tab === 'jobs' });
  const interviewsQuery = useQuery({ queryKey: ['ess-interviews'], queryFn: () => hrmsApi.getMyInterviews(), enabled: tab === 'interviews' });
  const onboardingQuery = useQuery({ queryKey: ['ess-onboarding'], queryFn: () => hrmsApi.getMyOnboarding(), enabled: tab === 'onboarding' });
  const assessmentsQuery = useQuery({ queryKey: ['ess-assessments'], queryFn: () => hrmsApi.getMyAssessments(), enabled: tab === 'assessments' });

  const applyMutation = useMutation({
    mutationFn: (jobId: string) => hrmsApi.applyInternalJob(jobId),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-internal-jobs'] });
    },
    onError: () => void notifyError(),
  });

  const onboardingTasks = Array.isArray(onboardingQuery.data?.tasks)
    ? (onboardingQuery.data?.tasks as Record<string, unknown>[])
    : [];

  return (
    <View style={styles.stack}>
      <SegmentedControl
        scrollable
        value={tab}
        onChange={setTab}
        options={[
          { key: 'jobs', label: 'Internal Jobs' },
          { key: 'interviews', label: 'Interviews' },
          { key: 'onboarding', label: 'Onboarding' },
          { key: 'assessments', label: 'Assessments' },
        ]}
      />

      <SwipeTabView
        tabs={['jobs', 'interviews', 'onboarding', 'assessments'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'jobs' ? (
        jobsQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : jobsQuery.isError ? (
          <ErrorState message="Unable to load internal job openings." onRetry={() => void jobsQuery.refetch()} />
        ) : (jobsQuery.data || []).length === 0 ? (
          <EmptyState title="No Open Internal Roles" message="Internal mobility postings will appear here when published." />
        ) : (
          <GroupedSection header="Internal Job Openings">
            {(jobsQuery.data || []).map((job, idx) => {
              const id = asStr(job.id);
              const applied = Boolean(job.hasApplied || job.applied);
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={asStr(job.title, 'Open Role')}
                  subtitle={`${asStr(job.departmentName || job.department, 'Department')} · ${asStr(job.location, 'Hybrid')}`}
                  leading={
                    <View style={[styles.iconTile, { backgroundColor: theme.bgWarningSoft }]}>
                      <AppSymbol name="briefcase" size={18} color={theme.warning} weight="medium" />
                    </View>
                  }
                  trailing={
                    applied ? (
                      <AppBadge label="APPLIED" tone="success" />
                    ) : id ? (
                      <Pressable
                        onPress={() => applyMutation.mutate(id)}
                        style={[styles.miniBtn, { backgroundColor: theme.bgBrandSoft }]}
                      >
                        <AppText variant="micro" color={theme.brandPrimary}>
                          Apply
                        </AppText>
                      </Pressable>
                    ) : null
                  }
                  isLast={idx === (jobsQuery.data || []).length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'interviews' ? (
        interviewsQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : (interviewsQuery.data || []).length === 0 ? (
          <EmptyState title="No Scheduled Interviews" message="Your panel or candidate interviews will appear here." />
        ) : (
          <GroupedSection header="Assigned Interviews">
            {(interviewsQuery.data || []).map((iv, idx) => (
              <GroupedRow
                key={asStr(iv.id) || String(idx)}
                title={asStr(iv.candidateName || iv.title, 'Interview')}
                subtitle={`${formatShortDate(iv.scheduledAt || iv.date)} · ${asStr(iv.roundName || iv.mode, 'Panel')}`}
                trailing={<AppBadge label={asStr(iv.status, 'SCHEDULED').toUpperCase()} tone={statusTone(iv.status)} />}
                isLast={idx === (interviewsQuery.data || []).length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}

      {tab === 'onboarding' ? (
        onboardingQuery.isLoading ? (
          <EmployeeRowSkeleton count={4} />
        ) : onboardingTasks.length === 0 ? (
          <EmptyState title="Onboarding Complete" message="You have no pending onboarding checklist items." />
        ) : (
          <>
            <AppCard padding={14} style={styles.formCard}>
              <View style={styles.rowBetween}>
                <AppText variant="cardTitle">Onboarding Progress</AppText>
                <AppBadge
                  label={`${onboardingTasks.filter((t) => ['completed', 'done'].includes(asStr(t.status).toLowerCase())).length} / ${onboardingTasks.length}`}
                  tone="info"
                />
              </View>
            </AppCard>
            <GroupedSection header="Onboarding Checklist">
              {onboardingTasks.map((t, idx) => (
                <GroupedRow
                  key={asStr(t.id) || String(idx)}
                  title={asStr(t.title || t.name, 'Checklist Item')}
                  subtitle={[asStr(t.category || t.description, 'Onboarding'), t.dueDate ? `Due ${formatShortDate(t.dueDate)}` : null].filter(Boolean).join(' · ')}
                  trailing={<AppBadge label={asStr(t.status, 'PENDING').toUpperCase()} tone={statusTone(t.status)} />}
                  isLast={idx === onboardingTasks.length - 1}
                />
              ))}
            </GroupedSection>
          </>
        )
      ) : null}

      {tab === 'assessments' ? (
        assessmentsQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : (assessmentsQuery.data || []).length === 0 ? (
          <EmptyState title="No Assigned Assessments" message="Skill tests and assessments will appear here." />
        ) : (
          <GroupedSection header="Skill Assessments">
            {(assessmentsQuery.data || []).map((a, idx) => (
              <GroupedRow
                key={asStr(a.id) || String(idx)}
                title={asStr(a.title || a.name, 'Assessment')}
                subtitle={asStr(a.dueDate ? `Due: ${formatShortDate(a.dueDate)}` : a.category, 'Skill test')}
                trailing={<AppBadge label={asStr(a.status, 'ASSIGNED').toUpperCase()} tone={statusTone(a.status)} />}
                isLast={idx === (assessmentsQuery.data || []).length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}
      </SwipeTabView>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  flex: { flex: 1 },
  formCard: { gap: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  trailingRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  iconTile: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    minHeight: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 16,
  },
  textArea: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 11,
    minHeight: 82,
    textAlignVertical: 'top',
    fontSize: 16,
  },
  miniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 44,
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
  },
});
