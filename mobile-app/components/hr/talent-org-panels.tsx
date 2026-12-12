import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, employeeDisplayName, formatShortDate, statusTone } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import {
  ApprovalCardSkeleton,
  DashboardKpiSkeleton,
  EmployeeRowSkeleton,
  WidgetChartSkeleton,
} from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

export function HrRecruitmentPanel() {
  const [tab, setTab] = useState<'jobs' | 'candidates' | 'interviews' | 'offers'>('jobs');

  const jobsQuery = useQuery({ queryKey: ['hr-jobs'], queryFn: () => hrmsApi.getHrJobPostings(), enabled: tab === 'jobs' });
  const candQuery = useQuery({ queryKey: ['hr-candidates'], queryFn: () => hrmsApi.getHrCandidates(), enabled: tab === 'candidates' });
  const ivQuery = useQuery({ queryKey: ['hr-interviews'], queryFn: () => hrmsApi.getHrInterviews(), enabled: tab === 'interviews' });
  const offQuery = useQuery({ queryKey: ['hr-offers'], queryFn: () => hrmsApi.getHrOffers(), enabled: tab === 'offers' });

  return (
    <View style={styles.stack}>
      <SegmentedControl
        scrollable
        value={tab}
        onChange={setTab}
        options={[
          { key: 'jobs', label: 'Jobs' },
          { key: 'candidates', label: 'Candidates' },
          { key: 'interviews', label: 'Interviews' },
          { key: 'offers', label: 'Offers' },
        ]}
      />

      <SwipeTabView
        tabs={['jobs', 'candidates', 'interviews', 'offers'] as const}
        value={tab}
        onChange={setTab}
        style={styles.stack}
      >
      {tab === 'jobs' ? (
        jobsQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : jobsQuery.isError ? (
          <ErrorState message="Unable to load job postings." onRetry={() => void jobsQuery.refetch()} />
        ) : (jobsQuery.data || []).length === 0 ? (
          <EmptyState title="No Job Postings" message="Published requisitions will appear here." />
        ) : (
          <GroupedSection header="Job Postings">
            {(jobsQuery.data || []).map((j, idx) => (
              <GroupedRow
                key={asStr(j.id) || String(idx)}
                title={asStr(j.title, 'Job Requisition')}
                subtitle={`${asStr(j.departmentName || j.department, 'Department')} · ${asNum(j.openings ?? j.positions, 1)} open`}
                trailing={<AppBadge label={asStr(j.status, 'OPEN').toUpperCase()} tone={statusTone(j.status)} />}
                isLast={idx === (jobsQuery.data || []).length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}

      {tab === 'candidates' ? (
        candQuery.isLoading ? (
          <EmployeeRowSkeleton count={5} />
        ) : candQuery.isError ? (
          <ErrorState message="Unable to load candidate pipeline." onRetry={() => void candQuery.refetch()} />
        ) : (candQuery.data || []).length === 0 ? (
          <EmptyState title="No Candidates" message="Applicants in the ATS pipeline will appear here." />
        ) : (
          <GroupedSection header="Candidates Pipeline">
            {(candQuery.data || []).slice(0, 40).map((c, idx) => (
              <GroupedRow
                key={asStr(c.id) || String(idx)}
                title={asStr(c.fullName || c.name, 'Candidate')}
                subtitle={asStr(c.jobTitle || c.email, 'Applicant')}
                trailing={<AppBadge label={asStr(c.stage || c.status, 'APPLIED').toUpperCase()} tone={statusTone(c.stage || c.status)} />}
                isLast={idx === Math.min((candQuery.data || []).length, 40) - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}

      {tab === 'interviews' ? (
        ivQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : ivQuery.isError ? (
          <ErrorState message="Unable to load scheduled interviews." onRetry={() => void ivQuery.refetch()} />
        ) : (ivQuery.data || []).length === 0 ? (
          <EmptyState title="No Scheduled Interviews" message="Candidate interviews will appear here." />
        ) : (
          <GroupedSection header="Scheduled Interviews">
            {(ivQuery.data || []).map((iv, idx) => (
              <GroupedRow
                key={asStr(iv.id) || String(idx)}
                title={asStr(iv.candidateName || iv.title, 'Interview')}
                subtitle={`${formatShortDate(iv.scheduledAt || iv.date)} · ${asStr(iv.roundName || iv.mode, 'Panel')}`}
                trailing={<AppBadge label={asStr(iv.status, 'SCHEDULED').toUpperCase()} tone={statusTone(iv.status)} />}
                isLast={idx === (ivQuery.data || []).length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}

      {tab === 'offers' ? (
        offQuery.isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : offQuery.isError ? (
          <ErrorState message="Unable to load candidate offers." onRetry={() => void offQuery.refetch()} />
        ) : (offQuery.data || []).length === 0 ? (
          <EmptyState title="No Offers Issued" message="Candidate offer letters will appear here." />
        ) : (
          <GroupedSection header="Candidate Offers">
            {(offQuery.data || []).map((of, idx) => (
              <GroupedRow
                key={asStr(of.id) || String(idx)}
                title={asStr(of.candidateName || of.title, 'Offer')}
                subtitle={`Joining: ${formatShortDate(of.joiningDate || of.createdAt)}`}
                trailing={<AppBadge label={asStr(of.status, 'SENT').toUpperCase()} tone={statusTone(of.status)} />}
                isLast={idx === (offQuery.data || []).length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}
      </SwipeTabView>
    </View>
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
                  subtitle={`${formatShortDate(t.startDate)} → ${formatShortDate(t.endDate)}`}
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
  const [tab, setTab] = useState<'docs' | 'contracts' | 'letters'>('docs');
  const docsQuery = useQuery({ queryKey: ['hr-docs'], queryFn: () => hrmsApi.getHrDocuments(), enabled: tab === 'docs' });
  const contractsQuery = useQuery({ queryKey: ['hr-contracts'], queryFn: () => hrmsApi.getHrContracts(), enabled: tab === 'contracts' });
  const lettersQuery = useQuery({ queryKey: ['hr-letters'], queryFn: () => hrmsApi.getHrLetters(), enabled: tab === 'letters' });

  return (
    <View style={styles.stack}>
      <SegmentedControl
        value={tab}
        onChange={setTab}
        options={[
          { key: 'docs', label: 'Documents' },
          { key: 'contracts', label: 'Contracts' },
          { key: 'letters', label: 'Letters' },
        ]}
      />
      <SwipeTabView
        tabs={['docs', 'contracts', 'letters'] as const}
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
            {(docsQuery.data || []).slice(0, 40).map((d, idx) => (
              <GroupedRow
                key={asStr(d.id) || String(idx)}
                title={asStr(d.title || d.name, 'Document')}
                subtitle={asStr(d.category, formatShortDate(d.createdAt))}
                trailing={<AppBadge label={asStr(d.status, 'ACTIVE').toUpperCase()} tone={statusTone(d.status)} />}
                isLast={idx === Math.min((docsQuery.data || []).length, 40) - 1}
              />
            ))}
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
            {(contractsQuery.data || []).map((c, idx) => (
              <GroupedRow
                key={asStr(c.id) || String(idx)}
                title={asStr(c.title || c.contractName, 'Contract')}
                subtitle={`${formatShortDate(c.startDate)} → ${formatShortDate(c.endDate, 'Ongoing')}`}
                trailing={<AppBadge label={asStr(c.status, 'ACTIVE').toUpperCase()} tone={statusTone(c.status)} />}
                isLast={idx === (contractsQuery.data || []).length - 1}
              />
            ))}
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
            {(lettersQuery.data || []).map((l, idx) => (
              <GroupedRow
                key={asStr(l.id) || String(idx)}
                title={asStr(l.title || l.letterType, 'HR Letter')}
                subtitle={`${employeeDisplayName(l)} · ${formatShortDate(l.createdAt)}`}
                trailing={<AppBadge label={asStr(l.status, 'ISSUED').toUpperCase()} tone={statusTone(l.status)} />}
                isLast={idx === (lettersQuery.data || []).length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : null}
      </SwipeTabView>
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
              trailing={<AppBadge label={asStr(a.priority || a.status, 'LIVE').toUpperCase()} tone={statusTone(a.priority || a.status)} />}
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
  const poshQuery = useQuery({
    queryKey: ['hr-posh-overview'],
    queryFn: () => hrmsApi.getHrPoshOverview(),
    staleTime: 0,
    gcTime: 60_000,
  });

  if (poshQuery.isLoading) return <DashboardKpiSkeleton />;
  if (poshQuery.isError) {
    return (
      <ErrorState
        message="Unable to load POSH & compliance overview."
        onRetry={() => void poshQuery.refetch()}
      />
    );
  }
  const raw = poshQuery.data || {};
  const cases = Array.isArray(raw.cases) ? (raw.cases as Record<string, unknown>[]) : [];
  const calendar = Array.isArray(raw.calendar) ? (raw.calendar as Record<string, unknown>[]) : [];

  return (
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
  );
}

export function HrReportsPanel() {
  const theme = useAppTheme();
  const dashQuery = useQuery({ queryKey: ['hr-dashboard'], queryFn: () => hrmsApi.getHrDashboard() });
  const analyticsQuery = useQuery({ queryKey: ['hr-analytics-ai'], queryFn: () => hrmsApi.getHrAnalyticsOverview() });

  if (dashQuery.isLoading && analyticsQuery.isLoading) {
    return (
      <View style={styles.stack}>
        <DashboardKpiSkeleton />
        <WidgetChartSkeleton />
      </View>
    );
  }
  if (dashQuery.isError && analyticsQuery.isError) {
    return (
      <ErrorState
        message="Unable to load workforce analytics."
        onRetry={() => {
          void dashQuery.refetch();
          void analyticsQuery.refetch();
        }}
      />
    );
  }

  const headcount = (dashQuery.data?.headcount as Record<string, unknown> | undefined) || {};
  const metrics = (analyticsQuery.data?.metrics as Record<string, unknown> | undefined) || analyticsQuery.data || {};

  return (
    <View style={styles.stack}>
      <View style={styles.kpiRow}>
        <AppCard padding={14} style={styles.kpiCard}>
          <AppText variant="h1" color={theme.brandPrimary} tabular>{asNum(headcount.total, 0)}</AppText>
          <AppText variant="caption" color={theme.textSecondary}>Total Staff</AppText>
        </AppCard>
        <AppCard padding={14} style={styles.kpiCard}>
          <AppText variant="h1" color={theme.success} tabular>{asNum(headcount.presentToday, 0)}</AppText>
          <AppText variant="caption" color={theme.textSecondary}>Present</AppText>
        </AppCard>
        <AppCard padding={14} style={styles.kpiCard}>
          <AppText variant="h1" color={theme.accentInfo} tabular>{asNum(headcount.onLeave, 0)}</AppText>
          <AppText variant="caption" color={theme.textSecondary}>On Leave</AppText>
        </AppCard>
      </View>

      <GroupedSection header="Workforce Intelligence">
        <GroupedRow title="Active Headcount" trailing={<AppBadge label={String(asNum(headcount.active, 0))} tone="success" />} />
        <GroupedRow title="Attrition / Exits" trailing={<AppBadge label={String(asNum(headcount.terminated ?? metrics.attritionCount, 0))} tone="warning" />} />
        <GroupedRow
          title="Avg Attendance Rate"
          trailing={<AppBadge label={`${asNum(metrics.attendanceRate, 94)}%`} tone="info" />}
          isLast
        />
      </GroupedSection>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: { flex: 1, alignItems: 'center', gap: 4 },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  miniBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
  },
});
