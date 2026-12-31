import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Href, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, employeeDisplayName, formatShortDate, statusTone } from '@/components/ess/helpers';
import { DocumentPreviewModal } from '@/components/ess/payroll-expense-widgets';
import {
  formatCompactCurrency,
  formatCurrency,
  HatchedBar,
  PaydeskDetailRow,
  PaydeskKpiTile,
  PaydeskSectionCard,
  StackedCostBarsSvg,
  type StackedCostMonth,
} from '@/components/payroll-ui';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import {
  CanonicalFileIcon,
  DocFileIcon,
  ExcelFileIcon,
  PdfFileIcon,
  resolveCanonicalFileKind,
} from '@/components/ui/file-type-icon';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import {
  MorphActionButton,
  type MorphButtonState,
  MorphSegmentedControl,
  MotionLayoutView,
  MotionPresence,
  RollingNumber,
  SpringDraggableCard,
  SpringPressable,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import {
  ApprovalCardSkeleton,
  DashboardKpiSkeleton,
  EmployeeRowSkeleton,
  SkeletonCrossfade,
  WidgetChartSkeleton,
} from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { paydeskApi } from '@/services/paydesk-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';
import { canAccessHrModule } from '@/utils/permissions';

const REPORT_MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const RECRUITMENT_STAGES = ['APPLIED', 'SCREENING', 'INTERVIEW', 'OFFER', 'HIRED'] as const;
type RecruitmentStage = (typeof RECRUITMENT_STAGES)[number];

function normalizeCandidateStage(raw: unknown): RecruitmentStage {
  const s = asStr(raw, 'APPLIED').toUpperCase();
  if (s.includes('HIRE')) return 'HIRED';
  if (s.includes('OFFER')) return 'OFFER';
  if (s.includes('INTERVIEW')) return 'INTERVIEW';
  if (s.includes('SCREEN') || s.includes('SHORTLIST')) return 'SCREENING';
  return 'APPLIED';
}

export function HrRecruitmentPanel() {
  const theme = useAppTheme();
  const [tab, setTab] = useState<'jobs' | 'candidates' | 'interviews' | 'offers'>('jobs');
  const [stageOverrides, setStageOverrides] = useState<Record<string, RecruitmentStage>>({});
  const [stageNotice, setStageNotice] = useState<{ id: string; prev: RecruitmentStage; text: string } | null>(null);
  const [advanceBtnState, setAdvanceBtnState] = useState<MorphButtonState>('idle');

  const jobsQuery = useQuery({ queryKey: ['hr-jobs'], queryFn: () => hrmsApi.getHrJobPostings(), enabled: tab === 'jobs' });
  const candQuery = useQuery({ queryKey: ['hr-candidates'], queryFn: () => hrmsApi.getHrCandidates(), enabled: tab === 'candidates' });
  const ivQuery = useQuery({ queryKey: ['hr-interviews'], queryFn: () => hrmsApi.getHrInterviews(), enabled: tab === 'interviews' });
  const offQuery = useQuery({ queryKey: ['hr-offers'], queryFn: () => hrmsApi.getHrOffers(), enabled: tab === 'offers' });

  const candidates = useMemo(() => (candQuery.data || []).slice(0, 40), [candQuery.data]);

  const stepCandidateStage = (candidate: Record<string, unknown>, dir: 1 | -1) => {
    const id = asStr(candidate.id);
    if (!id) return;
    const current = stageOverrides[id] ?? normalizeCandidateStage(candidate.stage || candidate.status);
    const idx = RECRUITMENT_STAGES.indexOf(current);
    const nextIdx = Math.max(0, Math.min(RECRUITMENT_STAGES.length - 1, idx + dir));
    const nextStage = RECRUITMENT_STAGES[nextIdx];
    if (nextStage === current) return;
    setStageOverrides((prev) => ({ ...prev, [id]: nextStage }));
    void notifySuccess();
    setStageNotice({
      id,
      prev: current,
      text: `${asStr(candidate.fullName || candidate.name, 'Candidate')} moved to ${nextStage}`,
    });
  };

  const handleAdvanceFirstCandidate = () => {
    const target = candidates.find((c) => {
      const id = asStr(c.id);
      if (!id) return false;
      const cur = stageOverrides[id] ?? normalizeCandidateStage(c.stage || c.status);
      return cur !== 'HIRED';
    });
    if (!target) return;
    setAdvanceBtnState('loading');
    setTimeout(() => {
      stepCandidateStage(target, 1);
      setAdvanceBtnState('success');
      setTimeout(() => setAdvanceBtnState('idle'), 1200);
    }, 180);
  };

  return (
    <MotionLayoutView style={styles.stack}>
      <MorphSegmentedControl<'jobs' | 'candidates' | 'interviews' | 'offers'>
        testID="hr-recruitment-segmented"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'jobs', label: 'Jobs' },
          { value: 'candidates', label: 'Candidates' },
          { value: 'interviews', label: 'Interviews' },
          { value: 'offers', label: 'Offers' },
        ]}
      />

      <MotionPresence visible={Boolean(stageNotice)}>
        {stageNotice ? (
          <View style={[styles.stageNoticeBar, { backgroundColor: theme.bgSuccessSoft, borderColor: theme.border }]}>
            <AppSymbol name="checkmark.circle" filled size={15} color={theme.success} />
            <AppText variant="captionSemiBold" color={theme.success} numberOfLines={1} style={styles.flexShrink}>
              {stageNotice.text}
            </AppText>
            <SpringPressable
              onPress={() => {
                setStageOverrides((prev) => ({ ...prev, [stageNotice.id]: stageNotice.prev }));
                setStageNotice(null);
              }}
              pressScale={0.94}
              style={[styles.miniBtn, { backgroundColor: theme.bgSurface }]}
            >
              <AppText variant="micro" color={theme.textPrimary}>Undo</AppText>
            </SpringPressable>
          </View>
        ) : null}
      </MotionPresence>

      <SwipeTabView
        tabs={['jobs', 'candidates', 'interviews', 'offers'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'jobs' ? (
        <SkeletonCrossfade isLoading={jobsQuery.isLoading} skeleton={<ApprovalCardSkeleton count={3} />}>
          {jobsQuery.isError ? (
            <ErrorState message="Unable to load job postings." onRetry={() => void jobsQuery.refetch()} />
          ) : (jobsQuery.data || []).length === 0 ? (
            <EmptyState illustration="job-openings" title="No Job Postings" message="Published requisitions will appear here." />
          ) : (
            <GroupedSection header="Job Postings">
              {(jobsQuery.data || []).map((j, idx) => (
                <StaggerReveal key={asStr(j.id) || String(idx)} index={Math.min(idx, 7)}>
                  <GroupedRow
                    title={asStr(j.title, 'Job Requisition')}
                    subtitle={`${asStr(j.departmentName || j.department, 'Department')} · ${asNum(j.openings ?? j.positions, 1)} open`}
                    trailing={<AppBadge label={asStr(j.status, 'OPEN').toUpperCase()} tone={statusTone(j.status)} />}
                    isLast={idx === (jobsQuery.data || []).length - 1}
                  />
                </StaggerReveal>
              ))}
            </GroupedSection>
          )}
        </SkeletonCrossfade>
      ) : null}

      {tab === 'candidates' ? (
        <SkeletonCrossfade isLoading={candQuery.isLoading} skeleton={<EmployeeRowSkeleton count={5} />}>
          {candQuery.isError ? (
            <ErrorState message="Unable to load candidate pipeline." onRetry={() => void candQuery.refetch()} />
          ) : candidates.length === 0 ? (
            <EmptyState illustration="candidates" title="No Candidates" message="Applicants in the ATS pipeline will appear here." />
          ) : (
            <MotionLayoutView style={styles.stack}>
              <StaggerReveal index={0}>
                <AppCard padding={12} style={styles.stageActionCard}>
                  <AppText variant="micro" color={theme.textSecondary}>
                    Swipe right to advance ATS stage · swipe left to move back
                  </AppText>
                  <MorphActionButton
                    testID="hr-recruitment-advance-btn"
                    state={advanceBtnState}
                    idleLabel="Advance Next Candidate"
                    loadingLabel="Advancing…"
                    successLabel="Stage Updated"
                    icon="arrow.right"
                    onPress={handleAdvanceFirstCandidate}
                  />
                </AppCard>
              </StaggerReveal>
              <GroupedSection header="Candidates Pipeline">
                {candidates.map((c, idx) => {
                  const cid = asStr(c.id) || String(idx);
                  const currentStage = stageOverrides[cid] ?? normalizeCandidateStage(c.stage || c.status);
                  return (
                    <StaggerReveal key={cid} index={Math.min(idx, 7)} layout>
                      <SpringDraggableCard
                        onSwipeRight={() => stepCandidateStage(c, 1)}
                        onSwipeLeft={() => stepCandidateStage(c, -1)}
                      >
                        <GroupedRow
                          title={asStr(c.fullName || c.name, 'Candidate')}
                          subtitle={asStr(c.jobTitle || c.email, 'Applicant')}
                          trailing={<AppBadge label={currentStage} tone={statusTone(currentStage)} />}
                          isLast={idx === candidates.length - 1}
                        />
                      </SpringDraggableCard>
                    </StaggerReveal>
                  );
                })}
              </GroupedSection>
            </MotionLayoutView>
          )}
        </SkeletonCrossfade>
      ) : null}

      {tab === 'interviews' ? (
        <SkeletonCrossfade isLoading={ivQuery.isLoading} skeleton={<ApprovalCardSkeleton count={3} />}>
          {ivQuery.isError ? (
            <ErrorState message="Unable to load scheduled interviews." onRetry={() => void ivQuery.refetch()} />
          ) : (ivQuery.data || []).length === 0 ? (
            <EmptyState illustration="appointments" title="No Scheduled Interviews" message="Candidate interviews will appear here." />
          ) : (
            <GroupedSection header="Scheduled Interviews">
              {(ivQuery.data || []).map((iv, idx) => (
                <StaggerReveal key={asStr(iv.id) || String(idx)} index={Math.min(idx, 7)}>
                  <GroupedRow
                    title={asStr(iv.candidateName || iv.title, 'Interview')}
                    subtitle={`${formatShortDate(iv.scheduledAt || iv.date)} · ${asStr(iv.roundName || iv.mode, 'Panel')}`}
                    trailing={<AppBadge label={asStr(iv.status, 'SCHEDULED').toUpperCase()} tone={statusTone(iv.status)} />}
                    isLast={idx === (ivQuery.data || []).length - 1}
                  />
                </StaggerReveal>
              ))}
            </GroupedSection>
          )}
        </SkeletonCrossfade>
      ) : null}

      {tab === 'offers' ? (
        <SkeletonCrossfade isLoading={offQuery.isLoading} skeleton={<ApprovalCardSkeleton count={3} />}>
          {offQuery.isError ? (
            <ErrorState message="Unable to load candidate offers." onRetry={() => void offQuery.refetch()} />
          ) : (offQuery.data || []).length === 0 ? (
            <EmptyState illustration="applications" title="No Offers Issued" message="Candidate offer letters will appear here." />
          ) : (
            <GroupedSection header="Candidate Offers">
              {(offQuery.data || []).map((of, idx) => (
                <StaggerReveal key={asStr(of.id) || String(idx)} index={Math.min(idx, 7)}>
                  <GroupedRow
                    title={asStr(of.candidateName || of.title, 'Offer')}
                    subtitle={`Joining: ${formatShortDate(of.joiningDate || of.createdAt)}`}
                    trailing={<AppBadge label={asStr(of.status, 'SENT').toUpperCase()} tone={statusTone(of.status)} />}
                    isLast={idx === (offQuery.data || []).length - 1}
                  />
                </StaggerReveal>
              ))}
            </GroupedSection>
          )}
        </SkeletonCrossfade>
      ) : null}
      </SwipeTabView>
    </MotionLayoutView>
  );
}

export function HrPerformancePanel() {
  const [tab, setTab] = useState<'cycles' | 'reviews'>('cycles');
  const cyclesQuery = useQuery({ queryKey: ['hr-perf-cycles'], queryFn: () => hrmsApi.getHrPerformanceCycles(), enabled: tab === 'cycles' });
  const reviewsQuery = useQuery({ queryKey: ['hr-perf-reviews'], queryFn: () => hrmsApi.getHrPerformanceReviews(), enabled: tab === 'reviews' });

  return (
    <View style={styles.stack}>
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { key: 'cycles', label: 'Cycles' },
          { key: 'reviews', label: 'Reviews' },
        ]}
      />
      <SwipeTabView
        tabs={['cycles', 'reviews'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'cycles' ? (
        cyclesQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : cyclesQuery.isError ? (
          <ErrorState message="Unable to load appraisal cycles." onRetry={() => void cyclesQuery.refetch()} />
        ) : (cyclesQuery.data || []).length === 0 ? (
          <EmptyState title="No Appraisal Cycles" message="Performance review cycles will appear here." />
        ) : (
          <GroupedSection header="Appraisal Cycles">
            {(cyclesQuery.data || []).map((c, idx) => (
              <GroupedRow
                key={asStr(c.id) || String(idx)}
                title={asStr(c.name || c.title, 'Cycle')}
                subtitle={`${formatShortDate(c.startDate)} → ${formatShortDate(c.endDate)}`}
                trailing={<AppBadge label={asStr(c.status, 'ACTIVE').toUpperCase()} tone={statusTone(c.status)} />}
                isLast={idx === (cyclesQuery.data || []).length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : reviewsQuery.isLoading ? (
        <EmployeeRowSkeleton count={5} />
      ) : reviewsQuery.isError ? (
        <ErrorState message="Unable to load employee reviews." onRetry={() => void reviewsQuery.refetch()} />
      ) : (reviewsQuery.data || []).length === 0 ? (
        <EmptyState title="No Reviews" message="Employee appraisals will appear here." />
      ) : (
        <GroupedSection header="Employee Reviews">
          {(reviewsQuery.data || []).slice(0, 40).map((r, idx) => (
            <GroupedRow
              key={asStr(r.id) || String(idx)}
              title={employeeDisplayName(r)}
              subtitle={r.finalRating ? `Rating: ${r.finalRating} / 5` : asStr(r.cycleName, 'Appraisal')}
              trailing={<AppBadge label={asStr(r.status, 'PENDING').toUpperCase()} tone={statusTone(r.status)} />}
              isLast={idx === Math.min((reviewsQuery.data || []).length, 40) - 1}
            />
          ))}
        </GroupedSection>
      )}
      </SwipeTabView>
    </View>
  );
}

export function HrTrainingPanel() {
  const [tab, setTab] = useState<'programs' | 'sessions'>('programs');
  const progQuery = useQuery({ queryKey: ['hr-train-programs'], queryFn: () => hrmsApi.getHrTrainingPrograms(), enabled: tab === 'programs' });
  const sesQuery = useQuery({ queryKey: ['hr-train-sessions'], queryFn: () => hrmsApi.getHrTrainingSessions(), enabled: tab === 'sessions' });

  return (
    <View style={styles.stack}>
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { key: 'programs', label: 'Programs' },
          { key: 'sessions', label: 'Sessions' },
        ]}
      />
      <SwipeTabView
        tabs={['programs', 'sessions'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'programs' ? (
        progQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : progQuery.isError ? (
          <ErrorState message="Unable to load training programs." onRetry={() => void progQuery.refetch()} />
        ) : (progQuery.data || []).length === 0 ? (
          <EmptyState title="No Training Programs" message="L&D catalog programs will appear here." />
        ) : (
          <GroupedSection header="Training Programs">
            {(progQuery.data || []).map((p, idx) => (
              <GroupedRow
                key={asStr(p.id) || String(idx)}
                title={asStr(p.title || p.name, 'Program')}
                subtitle={asStr(p.category || p.description, 'L&D Program')}
                trailing={<AppBadge label={asStr(p.status, 'ACTIVE').toUpperCase()} tone={statusTone(p.status)} />}
                isLast={idx === (progQuery.data || []).length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : sesQuery.isLoading ? (
        <ApprovalCardSkeleton count={3} />
      ) : sesQuery.isError ? (
        <ErrorState message="Unable to load training sessions." onRetry={() => void sesQuery.refetch()} />
      ) : (sesQuery.data || []).length === 0 ? (
        <EmptyState title="No Sessions" message="Scheduled training sessions will appear here." />
      ) : (
        <GroupedSection header="Training Sessions">
          {(sesQuery.data || []).map((s, idx) => (
            <GroupedRow
              key={asStr(s.id) || String(idx)}
              title={asStr(s.title || s.name, 'Session')}
              subtitle={`${formatShortDate(s.startDate || s.sessionDate)} · ${asStr(s.location || s.mode, 'Online')}`}
              trailing={<AppBadge label={asStr(s.status, 'SCHEDULED').toUpperCase()} tone={statusTone(s.status)} />}
              isLast={idx === (sesQuery.data || []).length - 1}
            />
          ))}
        </GroupedSection>
      )}
      </SwipeTabView>
    </View>
  );
}

export function HrLifecyclePanel() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'resignations' | 'probation' | 'trips' | 'complaints'>('resignations');

  const resQuery = useQuery({ queryKey: ['hr-resignations'], queryFn: () => hrmsApi.getHrResignations(), enabled: tab === 'resignations' });
  const probQuery = useQuery({ queryKey: ['hr-probation'], queryFn: () => hrmsApi.getHrProbations(), enabled: tab === 'probation' });
  const tripsQuery = useQuery({ queryKey: ['hr-trips'], queryFn: () => hrmsApi.getHrTrips(), enabled: tab === 'trips' });
  const compQuery = useQuery({ queryKey: ['hr-complaints'], queryFn: () => hrmsApi.getHrComplaints(), enabled: tab === 'complaints' });

  const resignMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) => hrmsApi.actionHrResignation(id, status),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['hr-resignations'] });
    },
    onError: () => void notifyError(),
  });

  const confirmProbMut = useMutation({
    mutationFn: (id: string) => hrmsApi.confirmHrProbation(id),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['hr-probation'] });
    },
    onError: () => void notifyError(),
  });

  const approveTripMut = useMutation({
    mutationFn: (id: string) => hrmsApi.approveHrTrip(id),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['hr-trips'] });
    },
    onError: () => void notifyError(),
  });

  return (
    <View style={styles.stack}>
      <PaydeskSectionCard noPadding>
        <PaydeskDetailRow
          title="Final Pay (F&F) Settlement"
          subtitle="Proration, leave encashment, gratuity & exit payout approval"
          icon="banknote"
          iconTone="warning"
          statusPill={{ label: 'F&F', tone: 'warning' }}
          onPress={() => router.push('/hr/payroll/final-pay' as Href)}
          showSeparator={false}
        />
      </PaydeskSectionCard>

      <SegmentedControl
        scrollable
        value={tab}
        onChange={setTab}
        options={[
          { key: 'resignations', label: 'Resignations' },
          { key: 'probation', label: 'Probation' },
          { key: 'trips', label: 'Trips' },
          { key: 'complaints', label: 'Grievances' },
        ]}
      />

      <SwipeTabView
        tabs={['resignations', 'probation', 'trips', 'complaints'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'resignations' ? (
        resQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : resQuery.isError ? (
          <ErrorState message="Unable to load resignation queue." onRetry={() => void resQuery.refetch()} />
        ) : (resQuery.data || []).length === 0 ? (
          <EmptyState title="No Active Resignations" message="Employee exit notices will appear here." />
        ) : (
          <GroupedSection header="Resignation Queue">
            {(resQuery.data || []).map((r, idx) => {
              const id = asStr(r.id);
              const st = asStr(r.status, 'PENDING').toUpperCase();
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={employeeDisplayName(r)}
                  subtitle={`LWD: ${formatShortDate(r.lastWorkingDate)} · ${asStr(r.reason, 'Separation')}`}
                  trailing={
                    st === 'PENDING' && id ? (
                      <View style={styles.actionRow}>
                        <Pressable
                          onPress={() => resignMut.mutate({ id, status: 'approved' })}
                          style={[styles.miniBtn, { backgroundColor: theme.bgSuccessSoft }]}
                        >
                          <AppText variant="micro" color={theme.success}>Accept</AppText>
                        </Pressable>
                        <Pressable
                          onPress={() => resignMut.mutate({ id, status: 'rejected' })}
                          style={[styles.miniBtn, { backgroundColor: theme.bgDangerSoft }]}
                        >
                          <AppText variant="micro" color={theme.danger}>Reject</AppText>
                        </Pressable>
                      </View>
                    ) : (
                      <AppBadge label={st} tone={statusTone(st)} />
                    )
                  }
                  isLast={idx === (resQuery.data || []).length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'probation' ? (
        probQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : probQuery.isError ? (
          <ErrorState message="Unable to load probation reviews." onRetry={() => void probQuery.refetch()} />
        ) : (probQuery.data || []).length === 0 ? (
          <EmptyState title="No Probation Reviews" message="Employees under probation will appear here." />
        ) : (
          <GroupedSection header="Probation Tracking">
            {(probQuery.data || []).map((p, idx) => {
              const id = asStr(p.id);
              const st = asStr(p.status, 'IN_PROGRESS').toUpperCase();
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={employeeDisplayName(p)}
                  subtitle={`Ends: ${formatShortDate(p.endDate || p.probationEndDate)}`}
                  trailing={
                    !st.includes('CONFIRM') && id ? (
                      <Pressable
                        onPress={() => confirmProbMut.mutate(id)}
                        style={[styles.miniBtn, { backgroundColor: theme.bgBrandSoft }]}
                      >
                        <AppText variant="micro" color={theme.brandPrimary}>Confirm</AppText>
                      </Pressable>
                    ) : (
                      <AppBadge label={st} tone={statusTone(st)} />
                    )
                  }
                  isLast={idx === (probQuery.data || []).length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'trips' ? (
        tripsQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : tripsQuery.isError ? (
          <ErrorState message="Unable to load business trips." onRetry={() => void tripsQuery.refetch()} />
        ) : (tripsQuery.data || []).length === 0 ? (
          <EmptyState title="No Business Trips" message="Employee travel requests will appear here." />
        ) : (
          <GroupedSection header="Business Trips">
            {(tripsQuery.data || []).map((t, idx) => {
              const id = asStr(t.id);
              const st = asStr(t.status, 'PENDING').toUpperCase();
              return (
                <GroupedRow
                  key={id || String(idx)}
                  title={`${employeeDisplayName(t)} · ${asStr(t.destination, 'Travel')}`}
                  subtitle={`${formatShortDate(t.fromDate || t.startDate)} → ${formatShortDate(t.toDate || t.endDate)}`}
                  trailing={
                    st === 'PENDING' && id ? (
                      <Pressable
                        onPress={() => approveTripMut.mutate(id)}
                        style={[styles.miniBtn, { backgroundColor: theme.bgSuccessSoft }]}
                      >
                        <AppText variant="micro" color={theme.success}>Approve</AppText>
                      </Pressable>
                    ) : (
                      <AppBadge label={st} tone={statusTone(st)} />
                    )
                  }
                  isLast={idx === (tripsQuery.data || []).length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'complaints' ? (
        compQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : compQuery.isError ? (
          <ErrorState message="Unable to load workplace grievances." onRetry={() => void compQuery.refetch()} />
        ) : (compQuery.data || []).length === 0 ? (
          <EmptyState title="No Open Grievances" message="Employee complaints and escalations will appear here." />
        ) : (
          <GroupedSection header="Workplace Grievances">
            {(compQuery.data || []).map((c, idx) => (
              <GroupedRow
                key={asStr(c.id) || String(idx)}
                title={asStr(c.subject, 'Grievance')}
                subtitle={`${c.isAnonymous ? 'Anonymous' : employeeDisplayName(c)} · ${formatShortDate(c.createdAt)}`}
                trailing={<AppBadge label={asStr(c.status, 'OPEN').toUpperCase()} tone={statusTone(c.status)} />}
                isLast={idx === (compQuery.data || []).length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}
      </SwipeTabView>
    </View>
  );
}

export function HrAssetsPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'inventory' | 'requests'>('inventory');

  const assetsQuery = useQuery({ queryKey: ['hr-assets'], queryFn: () => hrmsApi.getHrAssets(), enabled: tab === 'inventory' });
  const reqsQuery = useQuery({ queryKey: ['hr-asset-reqs'], queryFn: () => hrmsApi.getHrAssetRequests(), enabled: tab === 'requests' });

  const reviewMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) => hrmsApi.reviewHrAssetRequest(id, status),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['hr-asset-reqs'] });
    },
    onError: () => void notifyError(),
  });

  const requests = useMemo(() => {
    const raw = reqsQuery.data || {};
    return Array.isArray(raw.requests) ? (raw.requests as Record<string, unknown>[]) : [];
  }, [reqsQuery.data]);

  return (
    <View style={styles.stack}>
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { key: 'inventory', label: 'Asset Register' },
          { key: 'requests', label: 'Requests' },
        ]}
      />
      <SwipeTabView
        tabs={['inventory', 'requests'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'inventory' ? (
        assetsQuery.isLoading ? (
          <EmployeeRowSkeleton count={5} />
        ) : assetsQuery.isError ? (
          <ErrorState message="Unable to load asset inventory." onRetry={() => void assetsQuery.refetch()} />
        ) : (assetsQuery.data || []).length === 0 ? (
          <EmptyState title="No Assets Registered" message="Company IT equipment will appear here." />
        ) : (
          <GroupedSection header="IT & Office Assets">
            {(assetsQuery.data || []).slice(0, 40).map((a, idx) => (
              <GroupedRow
                key={asStr(a.id) || String(idx)}
                title={asStr(a.name, 'Asset')}
                subtitle={`Tag: ${asStr(a.assetTag || a.serialNumber, '—')}`}
                trailing={<AppBadge label={asStr(a.status, 'AVAILABLE').toUpperCase()} tone={statusTone(a.status)} />}
                isLast={idx === Math.min((assetsQuery.data || []).length, 40) - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : reqsQuery.isLoading ? (
        <ApprovalCardSkeleton count={3} />
      ) : reqsQuery.isError ? (
        <ErrorState message="Unable to load asset requests." onRetry={() => void reqsQuery.refetch()} />
      ) : requests.length === 0 ? (
        <EmptyState title="No Pending Asset Requests" message="Equipment and repair requests will appear here." />
      ) : (
        <GroupedSection header="Asset & Maintenance Requests">
          {requests.map((r, idx) => {
            const id = asStr(r.id);
            const st = asStr(r.status, 'PENDING').toUpperCase();
            return (
              <GroupedRow
                key={id || String(idx)}
                title={`${employeeDisplayName(r)} · ${asStr(r.assetType || r.title, 'Asset')}`}
                subtitle={asStr(r.reason, formatShortDate(r.createdAt))}
                trailing={
                  st === 'PENDING' && id ? (
                    <View style={styles.actionRow}>
                      <Pressable
                        onPress={() => reviewMut.mutate({ id, status: 'approved' })}
                        style={[styles.miniBtn, { backgroundColor: theme.bgSuccessSoft }]}
                      >
                        <AppText variant="micro" color={theme.success}>Approve</AppText>
                      </Pressable>
                      <Pressable
                        onPress={() => reviewMut.mutate({ id, status: 'rejected' })}
                        style={[styles.miniBtn, { backgroundColor: theme.bgDangerSoft }]}
                      >
                        <AppText variant="micro" color={theme.danger}>Reject</AppText>
                      </Pressable>
                    </View>
                  ) : (
                    <AppBadge label={st} tone={statusTone(st)} />
                  )
                }
                isLast={idx === requests.length - 1}
              />
            );
          })}
        </GroupedSection>
      )}
      </SwipeTabView>
    </View>
  );
}

export function HrDocumentsPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'docs' | 'requests' | 'contracts' | 'letters'>('docs');
  const [previewDocs, setPreviewDocs] = useState<Record<string, unknown>[]>([]);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [docNotice, setDocNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  const docsQuery = useQuery({ queryKey: ['hr-docs'], queryFn: () => hrmsApi.getHrDocuments(), enabled: tab === 'docs' });
  const reqsQuery = useQuery({ queryKey: ['hr-doc-requests'], queryFn: () => hrmsApi.getHrDocumentRequests(), enabled: tab === 'requests' });
  const contractsQuery = useQuery({ queryKey: ['hr-contracts'], queryFn: () => hrmsApi.getHrContracts(), enabled: tab === 'contracts' });
  const lettersQuery = useQuery({ queryKey: ['hr-letters'], queryFn: () => hrmsApi.getHrLetters(), enabled: tab === 'letters' });

  const verifyDocMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'published' | 'rejected' }) =>
      hrmsApi.updateHrDocumentStatus(id, status),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      setDocNotice({
        tone: 'success',
        text: vars.status === 'published' ? 'Document verified & published.' : 'Document marked rejected.',
      });
      await queryClient.invalidateQueries({ queryKey: ['hr-docs'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setDocNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to update document status.',
      });
    },
  });

  const resolveReqMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ISSUED' | 'REJECTED' }) =>
      hrmsApi.resolveHrDocumentRequest(id, status),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      setDocNotice({
        tone: 'success',
        text: vars.status === 'ISSUED' ? 'HR letter request approved & issued.' : 'HR letter request rejected.',
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['hr-doc-requests'] }),
        queryClient.invalidateQueries({ queryKey: ['hr-letters'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setDocNotice({
        tone: 'danger',
        text: err instanceof Error ? err.message : 'Unable to resolve letter request.',
      });
    },
  });

  const openPreview = (list: Record<string, unknown>[], index: number) => {
    setPreviewDocs(list);
    setPreviewIndex(index);
  };

  return (
    <View style={styles.stack}>
      <SegmentedControl
        scrollable
        value={tab}
        onChange={(next) => {
          setDocNotice(null);
          setTab(next);
        }}
        options={[
          { key: 'docs', label: 'Documents' },
          { key: 'requests', label: 'Letter Queue' },
          { key: 'contracts', label: 'Contracts' },
          { key: 'letters', label: 'Issued Letters' },
        ]}
      />

      {docNotice ? (
        <AppCard
          padding={12}
          style={{
            backgroundColor: docNotice.tone === 'success' ? theme.bgSuccessSoft : theme.bgDangerSoft,
          }}
        >
          <AppText
            variant="captionSemiBold"
            color={docNotice.tone === 'success' ? theme.success : theme.danger}
          >
            {docNotice.text}
          </AppText>
        </AppCard>
      ) : null}

      <SwipeTabView
        tabs={['docs', 'requests', 'contracts', 'letters'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'docs' ? (
        docsQuery.isLoading ? (
          <EmployeeRowSkeleton count={5} />
        ) : docsQuery.isError ? (
          <ErrorState message="Unable to load HR documents." onRetry={() => void docsQuery.refetch()} />
        ) : (docsQuery.data || []).length === 0 ? (
          <EmptyState title="No Documents" message="Uploaded HR documents will appear here." />
        ) : (
          <GroupedSection header="HR Document Vault">
            {(docsQuery.data || []).slice(0, 40).map((d, idx, arr) => {
              const docId = asStr(d.id);
              const rawStatus = asStr(d.status, 'ACTIVE').toLowerCase();
              const needsVerification = rawStatus === 'pending_verification' || rawStatus === 'pending';
              const kind = resolveCanonicalFileKind(
                asStr(d.fileName || d.fileUrl || d.title || d.name)
              );
              return (
                <GroupedRow
                  key={docId || String(idx)}
                  title={asStr(d.title || d.name, 'Document')}
                  subtitle={asStr(d.category, formatShortDate(d.createdAt))}
                  onPress={() => openPreview(arr, idx)}
                  leading={
                    <View style={[styles.docIconTile, { backgroundColor: theme.bgBrandSoft }]}>
                      <CanonicalFileIcon kind={kind ?? 'doc'} size={22} />
                    </View>
                  }
                  trailing={
                    needsVerification && docId ? (
                      <View style={styles.actionRow}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Verify document"
                          disabled={verifyDocMut.isPending}
                          onPress={() => verifyDocMut.mutate({ id: docId, status: 'published' })}
                          style={[styles.miniBtn, { minHeight: 44, justifyContent: 'center', backgroundColor: theme.bgSuccessSoft }]}
                        >
                          <AppText variant="micro" color={theme.success}>Verify</AppText>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Reject document"
                          disabled={verifyDocMut.isPending}
                          onPress={() => verifyDocMut.mutate({ id: docId, status: 'rejected' })}
                          style={[styles.miniBtn, { minHeight: 44, justifyContent: 'center', backgroundColor: theme.bgDangerSoft }]}
                        >
                          <AppText variant="micro" color={theme.danger}>Reject</AppText>
                        </Pressable>
                      </View>
                    ) : (
                      <AppBadge label={rawStatus.replace(/_/g, ' ').toUpperCase()} tone={statusTone(d.status)} />
                    )
                  }
                  isLast={idx === arr.length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'requests' ? (
        reqsQuery.isLoading ? (
          <ApprovalCardSkeleton count={4} />
        ) : reqsQuery.isError ? (
          <ErrorState
            message="Unable to load employee letter requests."
            onRetry={() => void reqsQuery.refetch()}
          />
        ) : (reqsQuery.data || []).length === 0 ? (
          <EmptyState
            title="No Letter Requests"
            message="Employee NOC, verification, and certificate requests appear here for HR approval."
          />
        ) : (
          <GroupedSection header={`Letter Approval Queue (${(reqsQuery.data || []).length})`}>
            {(reqsQuery.data || []).slice(0, 40).map((r, idx, arr) => {
              const reqId = asStr(r.id);
              const st = asStr(r.status, 'PENDING').toUpperCase();
              const isPending = st === 'PENDING';
              return (
                <GroupedRow
                  key={reqId || String(idx)}
                  title={`${employeeDisplayName(r)} · ${asStr(r.letterType || r.title || r.documentType, 'HR Letter')}`}
                  subtitle={[asStr(r.notes || r.purpose), formatShortDate(r.createdAt)].filter(Boolean).join(' · ')}
                  trailing={
                    isPending && reqId ? (
                      <View style={styles.actionRow}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Approve and issue letter"
                          disabled={resolveReqMut.isPending}
                          onPress={() => resolveReqMut.mutate({ id: reqId, status: 'ISSUED' })}
                          style={[styles.miniBtn, { minHeight: 44, justifyContent: 'center', backgroundColor: theme.bgSuccessSoft }]}
                        >
                          <AppText variant="micro" color={theme.success}>Issue</AppText>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Reject letter request"
                          disabled={resolveReqMut.isPending}
                          onPress={() => resolveReqMut.mutate({ id: reqId, status: 'REJECTED' })}
                          style={[styles.miniBtn, { minHeight: 44, justifyContent: 'center', backgroundColor: theme.bgDangerSoft }]}
                        >
                          <AppText variant="micro" color={theme.danger}>Reject</AppText>
                        </Pressable>
                      </View>
                    ) : (
                      <AppBadge label={st} tone={statusTone(st)} />
                    )
                  }
                  isLast={idx === arr.length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'contracts' ? (
        contractsQuery.isLoading ? (
          <EmployeeRowSkeleton count={4} />
        ) : contractsQuery.isError ? (
          <ErrorState message="Unable to load contracts." onRetry={() => void contractsQuery.refetch()} />
        ) : (contractsQuery.data || []).length === 0 ? (
          <EmptyState title="No Contracts" message="Employee and vendor contracts will appear here." />
        ) : (
          <GroupedSection header="Contracts">
            {(contractsQuery.data || []).map((c, idx, arr) => {
              const kind = resolveCanonicalFileKind(
                asStr(c.fileName || c.fileUrl || c.title || c.contractName)
              );
              return (
                <GroupedRow
                  key={asStr(c.id) || String(idx)}
                  title={asStr(c.title || c.contractName, 'Contract')}
                  subtitle={`${formatShortDate(c.startDate)} → ${formatShortDate(c.endDate, 'Ongoing')}`}
                  onPress={() => openPreview(arr, idx)}
                  leading={
                    <View style={[styles.docIconTile, { backgroundColor: theme.bgInfoSoft }]}>
                      <CanonicalFileIcon kind={kind ?? 'pdf'} size={22} />
                    </View>
                  }
                  trailing={<AppBadge label={asStr(c.status, 'ACTIVE').toUpperCase()} tone={statusTone(c.status)} />}
                  isLast={idx === arr.length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}

      {tab === 'letters' ? (
        lettersQuery.isLoading ? (
          <EmployeeRowSkeleton count={4} />
        ) : lettersQuery.isError ? (
          <ErrorState message="Unable to load HR letters." onRetry={() => void lettersQuery.refetch()} />
        ) : (lettersQuery.data || []).length === 0 ? (
          <EmptyState title="No Letters Generated" message="Issued HR letters and NOCs will appear here." />
        ) : (
          <GroupedSection header="Issued HR Letters">
            {(lettersQuery.data || []).map((l, idx, arr) => {
              const kind = resolveCanonicalFileKind(
                asStr(l.fileName || l.fileUrl || l.title || l.letterType)
              );
              return (
                <GroupedRow
                  key={asStr(l.id) || String(idx)}
                  title={asStr(l.title || l.letterType, 'HR Letter')}
                  subtitle={`${employeeDisplayName(l)} · ${formatShortDate(l.createdAt)}`}
                  onPress={() => openPreview(arr, idx)}
                  leading={
                    <View style={[styles.docIconTile, { backgroundColor: theme.bgWarningSoft }]}>
                      {kind ? (
                        <CanonicalFileIcon kind={kind} size={22} />
                      ) : (
                        <DocFileIcon size={22} />
                      )}
                    </View>
                  }
                  trailing={<AppBadge label={asStr(l.status, 'ISSUED').toUpperCase()} tone={statusTone(l.status)} />}
                  isLast={idx === arr.length - 1}
                />
              );
            })}
          </GroupedSection>
        )
      ) : null}
      </SwipeTabView>
      <DocumentPreviewModal
        documents={previewDocs}
        activeIndex={previewIndex ?? 0}
        visible={previewIndex !== null}
        onChangeIndex={setPreviewIndex}
        onClose={() => setPreviewIndex(null)}
      />
    </View>
  );
}

export function HrOrganizationPanel() {
  const theme = useAppTheme();
  const router = useRouter();
  const annQuery = useQuery({ queryKey: ['hr-announcements'], queryFn: () => hrmsApi.getHrAnnouncements() });
  const orgQuery = useQuery({ queryKey: ['hr-org-structure'], queryFn: () => hrmsApi.getHrOrgStructure() });

  const departments = Array.isArray(orgQuery.data?.departments) ? (orgQuery.data.departments as Record<string, unknown>[]) : [];

  return (
    <View style={styles.stack}>
      <AppButton
        label="Broadcast Announcement"
        variant="primary"
        onPress={() => router.push('/sheets/hr-announcement')}
        icon={<AppSymbol name="megaphone" size={16} color={theme.textOnBrand} weight="semibold" />}
      />

      <PaydeskSectionCard noPadding>
        <PaydeskDetailRow
          title="Interactive Org Chart & Cost Mix"
          subtitle="Explore reporting hierarchy, department headcount & payroll cost share"
          icon="person.2"
          iconTone="pending"
          statusPill={{ label: 'ORG CHART', tone: 'pending' }}
          onPress={() => router.push('/hr/organization/org-chart' as Href)}
          showSeparator={false}
        />
      </PaydeskSectionCard>

      {annQuery.isLoading ? (
        <ApprovalCardSkeleton count={3} />
      ) : annQuery.isError ? (
        <ErrorState message="Unable to load organization announcements." onRetry={() => void annQuery.refetch()} />
      ) : (annQuery.data || []).length > 0 ? (
        <GroupedSection header="Recent Broadcasts">
          {(annQuery.data || []).slice(0, 15).map((a, idx) => (
            <GroupedRow
              key={asStr(a.id) || String(idx)}
              title={asStr(a.title, 'Announcement')}
              subtitle={asStr(a.content || a.summary, formatShortDate(a.publishDate || a.createdAt))}
              trailing={<AppBadge label={asStr(a.priority || a.status, 'Normal').toUpperCase()} tone={statusTone(a.priority || a.status)} />}
              isLast={idx === Math.min((annQuery.data || []).length, 15) - 1}
            />
          ))}
        </GroupedSection>
      ) : (
        <EmptyState title="No Broadcasts Yet" message="Publish an announcement to notify the entire workforce." />
      )}

      {departments.length > 0 ? (
        <GroupedSection header="Departments">
          {departments.map((d, idx) => (
            <GroupedRow
              key={asStr(d.id) || String(idx)}
              title={asStr(d.name, 'Department')}
              subtitle={asStr(d.headName, 'Organization Unit')}
              trailing={<AppBadge label={`${asNum(d.employeeCount ?? d._count, 0)} staff`} tone="info" />}
              isLast={idx === departments.length - 1}
            />
          ))}
        </GroupedSection>
      ) : null}
    </View>
  );
}

export function HrCompliancePanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'posh' | 'calendar' | 'clra'>('posh');

  const poshQuery = useQuery({
    queryKey: ['hr-posh-overview'],
    queryFn: () => hrmsApi.getHrPoshOverview(),
    staleTime: 0,
    gcTime: 60_000,
    enabled: tab === 'posh' || tab === 'calendar',
  });

  const clraQuery = useQuery({
    queryKey: ['hr-clra-overview'],
    queryFn: () => hrmsApi.getHrClraOverview(),
    enabled: tab === 'clra',
  });

  const markFiledMut = useMutation({
    mutationFn: (id: string) => hrmsApi.markHrStatutoryFiled(id),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['hr-posh-overview'] });
    },
    onError: () => void notifyError(),
  });

  const raw = poshQuery.data || {};
  const cases = Array.isArray(raw.cases) ? (raw.cases as Record<string, unknown>[]) : [];
  const calendar = Array.isArray(raw.calendarTasks)
    ? (raw.calendarTasks as Record<string, unknown>[])
    : Array.isArray(raw.calendar)
      ? (raw.calendar as Record<string, unknown>[])
      : [];
  const clraRaw = (clraQuery.data || {}) as Record<string, unknown>;
  const agencies = Array.isArray(clraRaw.agencies) ? (clraRaw.agencies as Record<string, unknown>[]) : [];
  const workers = Array.isArray(clraRaw.workers) ? (clraRaw.workers as Record<string, unknown>[]) : [];

  return (
    <View style={styles.stack}>
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { key: 'posh', label: `POSH (${cases.length})` },
          { key: 'calendar', label: `Statutory (${calendar.length})` },
          { key: 'clra', label: 'CLRA' },
        ]}
      />

      {tab === 'posh' ? (
        poshQuery.isLoading ? (
          <DashboardKpiSkeleton />
        ) : poshQuery.isError ? (
          <ErrorState message="Unable to load POSH & compliance overview." onRetry={() => void poshQuery.refetch()} />
        ) : (
          <View style={styles.stack}>
            <View style={styles.kpiRow}>
              <AppCard padding={14} style={styles.kpiCard}>
                <AppText variant="h1" color={theme.danger} tabular>{cases.length}</AppText>
                <AppText variant="caption" color={theme.textSecondary}>POSH Cases</AppText>
              </AppCard>
              <AppCard padding={14} style={styles.kpiCard}>
                <AppText variant="h1" color={theme.accentInfo} tabular>{calendar.length}</AppText>
                <AppText variant="caption" color={theme.textSecondary}>Filings</AppText>
              </AppCard>
            </View>
            {cases.length > 0 ? (
              <GroupedSection header="ICC / POSH Cases">
                {cases.map((c, idx) => (
                  <GroupedRow
                    key={asStr(c.id) || String(idx)}
                    title={asStr(c.caseNumber || c.caseCode, 'ICC Case')}
                    subtitle={formatShortDate(c.incidentDate || c.createdAt)}
                    trailing={<AppBadge label={asStr(c.status, 'OPEN').toUpperCase()} tone={statusTone(c.status)} />}
                    isLast={idx === cases.length - 1}
                  />
                ))}
              </GroupedSection>
            ) : (
              <EmptyState title="Zero Open POSH Cases" message="Your workplace compliance ledger is currently clear." />
            )}
          </View>
        )
      ) : tab === 'calendar' ? (
        poshQuery.isLoading ? (
          <ApprovalCardSkeleton />
        ) : calendar.length === 0 ? (
          <EmptyState title="No Statutory Filings" message="Statutory compliance calendar filings appear here." />
        ) : (
          <View style={styles.stack}>
            {calendar.map((item, idx) => {
              const id = asStr(item.id, `cal-${idx}`);
              const filed = asStr(item.status).toLowerCase() === 'filed';
              return (
                <AppCard key={id} padding={12} style={styles.stack}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <AppText variant="bodySemiBold">{asStr(item.title || item.filingName, 'Statutory Filing')}</AppText>
                    <AppBadge label={asStr(item.status, 'DUE').toUpperCase()} tone={filed ? 'success' : 'warning'} />
                  </View>
                  <AppText variant="caption" color={theme.textSecondary}>Due: {formatShortDate(item.dueDate)}</AppText>
                  {!filed ? (
                    <AppButton label="Mark Filed" variant="success" onPress={() => markFiledMut.mutate(id)} />
                  ) : null}
                </AppCard>
              );
            })}
          </View>
        )
      ) : clraQuery.isLoading ? (
        <ApprovalCardSkeleton />
      ) : clraQuery.isError ? (
        <ErrorState message="Unable to load CLRA contractors & workers." onRetry={() => void clraQuery.refetch()} />
      ) : (
        <View style={styles.stack}>
          <GroupedSection header={`Contract Labour Agencies (${agencies.length})`}>
            {agencies.length === 0 ? (
              <EmptyState title="No CLRA Agencies" message="Contract labour agencies appear here once registered." />
            ) : (
              agencies.map((ag, idx) => (
                <GroupedRow
                  key={asStr(ag.id, `ag-${idx}`)}
                  icon="building"
                  iconBg={theme.bgInfoSoft}
                  iconColor={theme.accentInfo}
                  title={asStr(ag.name || ag.agencyName, 'Agency')}
                  subtitle={`License: ${asStr(ag.licenseNumber, 'Pending')}`}
                  isLast={idx === agencies.length - 1}
                />
              ))
            )}
          </GroupedSection>
          {workers.length > 0 ? (
            <GroupedSection header={`Deployed Contract Workers (${workers.length})`}>
              {workers.slice(0, 20).map((wk, idx) => (
                <GroupedRow
                  key={asStr(wk.id, `wk-${idx}`)}
                  icon="person"
                  iconBg={theme.bgBrandSoft}
                  iconColor={theme.brandPrimary}
                  title={asStr(wk.fullName || wk.name, 'Worker')}
                  subtitle={`${asStr(wk.trade || wk.role, 'Contract')} · ${asStr(wk.status, 'ACTIVE')}`}
                  isLast={idx === Math.min(workers.length, 20) - 1}
                />
              ))}
            </GroupedSection>
          ) : null}
        </View>
      )}
    </View>
  );
}

export function HrReportsPanel() {
  const theme = useAppTheme();
  const router = useRouter();
  const user = useAppStore((s) => s.user);
  const canViewPayroll = canAccessHrModule(user, 'payroll');
  const currentYear = new Date().getFullYear();

  const laborQuery = useQuery({
    queryKey: ['paydesk-labor-cost-report', currentYear],
    queryFn: () => paydeskApi.getLaborCostReport(currentYear),
    enabled: canViewPayroll,
    staleTime: 20_000,
  });
  const homeQuery = useQuery({
    queryKey: ['paydesk-payroll-home-meta'],
    queryFn: () => paydeskApi.getPayrollHome(),
    enabled: canViewPayroll,
    staleTime: 60_000,
  });
  const dashQuery = useQuery({ queryKey: ['hr-dashboard'], queryFn: () => hrmsApi.getHrDashboard() });
  const analyticsQuery = useQuery({ queryKey: ['hr-analytics-ai'], queryFn: () => hrmsApi.getHrAnalyticsOverview() });

  const currency = asStr(homeQuery.data?.currency, 'INR');
  const laborData = (laborQuery.data || {}) as Record<string, unknown>;
  const laborSummary = (laborData.summary as Record<string, unknown> | undefined) || {};
  const reportYear = asNum(laborData.year, currentYear);

  const byDepartment = useMemo(() => {
    const raw = Array.isArray(laborData.byDepartment)
      ? (laborData.byDepartment as Array<Record<string, unknown>>)
      : [];
    const sumTotal = raw.reduce((acc, d) => acc + asNum(d.totalCost, 0), 0);
    return raw.map((d) => {
      const gross = asNum(d.gross, 0);
      const employerStatutory = asNum(d.employerStatutory, 0);
      const totalCost = asNum(d.totalCost, gross + employerStatutory);
      return {
        name: asStr(d.name, 'Department'),
        gross,
        employerStatutory,
        totalCost,
        payslips: asNum(d.payslips, 0),
        sharePct: sumTotal > 0 ? (totalCost / sumTotal) * 100 : 0,
      };
    });
  }, [laborData.byDepartment]);

  const maxDeptCost = useMemo(
    () => byDepartment.reduce((m, d) => Math.max(m, d.totalCost), 1),
    [byDepartment]
  );

  const stackedMonths = useMemo<StackedCostMonth[]>(() => {
    const raw = Array.isArray(laborData.monthlyTrend)
      ? (laborData.monthlyTrend as Array<Record<string, unknown>>)
      : [];
    const activeHeadcount = asNum(laborSummary.activeEmployees, 0);
    return raw.map((item, idx) => {
      const mIdx = Math.max(0, Math.min(11, asNum(item.month, idx + 1) - 1));
      const gross = asNum(item.gross, 0);
      const statutory = asNum(item.employerStatutory, 0);
      const hasComponentBreakdown =
        item.base !== undefined || item.overtime !== undefined || item.allowances !== undefined;
      const base = hasComponentBreakdown ? asNum(item.base, 0) : gross;
      const overtime = hasComponentBreakdown ? asNum(item.overtime, 0) : 0;
      const allowances = hasComponentBreakdown ? asNum(item.allowances, 0) : 0;

      return {
        id: `lc-${reportYear}-${mIdx + 1}`,
        month: REPORT_MONTH_SHORT[mIdx],
        base,
        allowances,
        overtime,
        statutory,
        headcount: activeHeadcount > 0 ? activeHeadcount : undefined,
      };
    });
  }, [laborData.monthlyTrend, laborSummary.activeEmployees, reportYear]);

  const hasChartData = useMemo(
    () =>
      stackedMonths.some(
        (m) => m.base + m.allowances + m.overtime + m.statutory > 0
      ),
    [stackedMonths]
  );

  if (
    (canViewPayroll ? laborQuery.isLoading : true) &&
    dashQuery.isLoading &&
    analyticsQuery.isLoading
  ) {
    return (
      <View style={styles.stack}>
        <DashboardKpiSkeleton />
        <WidgetChartSkeleton />
      </View>
    );
  }
  if (
    (canViewPayroll ? laborQuery.isError : true) &&
    dashQuery.isError &&
    analyticsQuery.isError
  ) {
    return (
      <ErrorState
        message="Unable to load labor cost and workforce analytics."
        onRetry={() => {
          if (canViewPayroll) void laborQuery.refetch();
          void dashQuery.refetch();
          void analyticsQuery.refetch();
        }}
      />
    );
  }

  const headcount = (dashQuery.data?.headcount as Record<string, unknown> | undefined) || {};
  const metrics = (analyticsQuery.data?.metrics as Record<string, unknown> | undefined) || analyticsQuery.data || {};

  const totalLaborCost = asNum(laborSummary.totalLaborCost, 0);
  const totalGross = asNum(laborSummary.totalGross, 0);
  const totalEmployerStatutory = asNum(laborSummary.totalEmployerStatutory, 0);
  const avgCostPerEmployee = asNum(laborSummary.avgCostPerEmployee, 0);
  const activeEmployees = asNum(laborSummary.activeEmployees ?? headcount.active, 0);
  const costCentersCount = asNum(laborSummary.costCentersCount, byDepartment.length);
  const allocationsCount = asNum(laborSummary.allocationsCount, byDepartment.length);
  const statSharePct =
    totalLaborCost > 0 ? ((totalEmployerStatutory / totalLaborCost) * 100).toFixed(1) : '0.0';

  return (
    <View style={styles.stack}>
      {canViewPayroll ? (
        <>
          {/* 4 Budget KPI Tiles (M14c) */}
          <View style={styles.kpiRow}>
            <PaydeskKpiTile
              label="Total Labor Cost"
              value={formatCompactCurrency(totalLaborCost, currency)}
              subtitle={`Gross ${formatCompactCurrency(totalGross, currency)}`}
              icon="banknote"
              iconTone="pending"
              progress={totalLaborCost > 0 ? Math.round((totalGross / totalLaborCost) * 100) : 0}
              progressTone="primary"
            />
            <PaydeskKpiTile
              label="Employer Statutory"
              value={formatCompactCurrency(totalEmployerStatutory, currency)}
              subtitle={`${statSharePct}% of total CTC`}
              icon="shield.checkmark"
              iconTone="ready"
              progress={totalLaborCost > 0 ? Math.round((totalEmployerStatutory / totalLaborCost) * 100) : 0}
              progressTone="success"
            />
          </View>

          <View style={styles.kpiRow}>
            <PaydeskKpiTile
              label="Avg Cost / Employee"
              value={formatCompactCurrency(avgCostPerEmployee, currency)}
              subtitle={`${activeEmployees} active staff`}
              icon="person.2"
              iconTone="neutral"
            />
            <PaydeskKpiTile
              label="Cost Centers"
              value={String(costCentersCount)}
              subtitle={`${allocationsCount} cost split${allocationsCount === 1 ? '' : 's'}`}
              icon="building"
              iconTone="warning"
              onPress={() => router.push('/hr/payroll/cost-allocation' as Href)}
            />
          </View>

          {/* 12-Month Stacked Labor Cost Trend */}
          <PaydeskSectionCard
            title={`12-Month Labor Cost Trend · ${reportYear}`}
            subtitle="Gross payroll & employer statutory obligations"
            icon="chart.bar"
            statusPill={{
              label: hasChartData ? '12M LIVE' : 'NO RUNS',
              tone: hasChartData ? 'ready' : 'neutral',
            }}
          >
            {hasChartData ? (
              <StackedCostBarsSvg data={stackedMonths} currency={currency} height={220} />
            ) : (
              <EmptyState
                compact
                appearance="filled"
                accent="primary"
                backdrop="floor"
                illustration="charts"
                title="No Labor Cost Trend Yet"
                message="Complete a payroll run to populate the 12-month stacked labor cost trend."
                actionLabel="View Pay Runs"
                onAction={() => router.push('/hr/payroll/runs' as Href)}
              />
            )}
          </PaydeskSectionCard>

          {/* Department Cost Share HatchedBars */}
          <PaydeskSectionCard
            title="Department Cost Share"
            subtitle="Gross vs. employer statutory cost mix by department"
            icon="building"
            statusPill={{
              label: `${byDepartment.length} DEPTS`,
              tone: byDepartment.length > 0 ? 'pending' : 'neutral',
            }}
            actionLabel="Allocations"
            onActionPress={() => router.push('/hr/payroll/cost-allocation' as Href)}
          >
            {byDepartment.length === 0 ? (
              <EmptyState
                compact
                appearance="filled"
                accent="primary"
                backdrop="floor"
                illustration="departments"
                title="No Department Spend Yet"
                message="Departmental payroll shares will appear once payslips are generated."
              />
            ) : (
              <View style={styles.deptList}>
                {byDepartment.slice(0, 8).map((dept) => (
                  <View key={dept.name} style={styles.deptRowBlock}>
                    <View style={styles.deptHeaderLine}>
                      <AppText
                        variant="bodySemiBold"
                        color={theme.textPrimary}
                        numberOfLines={1}
                        style={styles.flexShrink}
                      >
                        {dept.name}
                      </AppText>
                      <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
                        {formatCompactCurrency(dept.totalCost, currency)} ({dept.sharePct.toFixed(1)}%)
                      </AppText>
                    </View>
                    <HatchedBar
                      height={9}
                      max={maxDeptCost}
                      segments={[
                        { id: `${dept.name}-g`, value: dept.gross, tone: 'primary' },
                        { id: `${dept.name}-s`, value: dept.employerStatutory, tone: 'success' },
                      ]}
                      accessibilityLabel={`${dept.name} ${formatCurrency(dept.totalCost, currency)}`}
                    />
                  </View>
                ))}
              </View>
            )}
          </PaydeskSectionCard>

          {/* Finance, Statutory & Governance Quick Links */}
          <PaydeskSectionCard
            title="Payroll Reports & Governance"
            subtitle="Drill into cost centers, GL vouchers, statutory filings & guardrails"
            iconNode={<ExcelFileIcon size={18} />}
            noPadding
          >
            <PaydeskDetailRow
              title="Cost Allocation & Centers"
              subtitle="Department Gross vs. Statutory bars & per-head unit cost"
              icon="chart.bar"
              iconTone="pending"
              onPress={() => router.push('/hr/payroll/cost-allocation' as Href)}
            />
            <PaydeskDetailRow
              title="Accounting & GL Sync"
              subtitle="Double-entry account mapping & journal voucher posting"
              icon="arrow.triangle.2.circlepath"
              iconTone="ready"
              onPress={() => router.push('/hr/payroll/accounting' as Href)}
            />
            <PaydeskDetailRow
              title="Statutory Filings & Programs"
              subtitle="Tax withholding, social security & regional filing trackers"
              iconNode={<PdfFileIcon size={20} />}
              iconTone="warning"
              onPress={() => router.push('/hr/payroll/statutory' as Href)}
            />
            <PaydeskDetailRow
              title="Roles & Approval Guardrails"
              subtitle="Role matrix, 2FA compliance & IF/THEN release policies"
              icon="shield.checkmark"
              iconTone="ready"
              onPress={() => router.push('/hr/settings/roles' as Href)}
              showSeparator={false}
            />
          </PaydeskSectionCard>
        </>
      ) : null}

      {/* Workforce Intelligence Summary with RollingNumber */}
      <View style={styles.kpiRow}>
        <StaggerReveal index={0} style={styles.kpiCardWrap}>
          <AppCard padding={14} style={styles.kpiCard}>
            <RollingNumber value={asNum(headcount.total, 0)} variant="h1" color={theme.brandPrimary} />
            <AppText variant="caption" color={theme.textSecondary}>Total Staff</AppText>
          </AppCard>
        </StaggerReveal>
        <StaggerReveal index={1} style={styles.kpiCardWrap}>
          <AppCard padding={14} style={styles.kpiCard}>
            <RollingNumber value={asNum(headcount.presentToday, 0)} variant="h1" color={theme.success} />
            <AppText variant="caption" color={theme.textSecondary}>Present</AppText>
          </AppCard>
        </StaggerReveal>
        <StaggerReveal index={2} style={styles.kpiCardWrap}>
          <AppCard padding={14} style={styles.kpiCard}>
            <RollingNumber value={asNum(headcount.onLeave, 0)} variant="h1" color={theme.accentInfo} />
            <AppText variant="caption" color={theme.textSecondary}>On Leave</AppText>
          </AppCard>
        </StaggerReveal>
      </View>

      <GroupedSection header="Workforce Intelligence">
        <GroupedRow title="Active Headcount" trailing={<AppBadge label={String(asNum(headcount.active, 0))} tone="success" />} />
        <GroupedRow title="Attrition / Exits" trailing={<AppBadge label={String(asNum(headcount.terminated ?? metrics.attritionCount, 0))} tone="warning" />} />
        <GroupedRow
          title="Avg Attendance Rate"
          trailing={
            <AppBadge
              label={(() => {
                const rawRate = metrics.attendanceRate;
                if (rawRate !== undefined && rawRate !== null && Number.isFinite(Number(rawRate))) {
                  return `${Math.round(Number(rawRate))}%`;
                }
                const activeCount = asNum(headcount.active, 0);
                const presentCount = asNum(headcount.presentToday, 0);
                if (activeCount > 0 && headcount.presentToday !== undefined) {
                  return `${Math.min(100, Math.round((presentCount / activeCount) * 100))}%`;
                }
                return '—';
              })()}
              tone="info"
            />
          }
          isLast
        />
      </GroupedSection>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCardWrap: { flex: 1 },
  kpiCard: { flex: 1, alignItems: 'center', gap: 4 },
  stageActionCard: { gap: 10 },
  stageNoticeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  miniBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
  },
  docIconTile: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deptList: { gap: 12 },
  deptRowBlock: { gap: 5 },
  deptHeaderLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  flexShrink: { flexShrink: 1 },
});
