import React, { useMemo, useState } from 'react';
import { StyleSheet, Switch, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, employeeDisplayName, formatCurrency, formatShortDate, statusTone } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ApprovalCardSkeleton, DashboardKpiSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

// ── 1. HR Meetings & Zoom Hub ─────────────────────────────────────────────────
export function HrMeetingsPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const meetingsQ = useQuery({
    queryKey: ['hr-meetings-list'],
    queryFn: () => hrmsApi.getHrMeetingsList(),
  });

  const createMut = useMutation({
    mutationFn: () =>
      hrmsApi.createHrMeeting({
        title: title.trim(),
        meetingUrl: meetingUrl.trim() || undefined,
        scheduledAt: new Date(Date.now() + 3600_000).toISOString(),
      }),
    onSuccess: async () => {
      void notifySuccess();
      setTitle('');
      setMeetingUrl('');
      setFeedback('HR meeting scheduled.');
      await queryClient.invalidateQueries({ queryKey: ['hr-meetings-list'] });
    },
    onError: (err: unknown) => setFeedback(err instanceof Error ? err.message : 'Unable to create meeting.'),
  });

  return (
    <View style={styles.stack}>
      <AppCard padding={14} style={styles.card}>
        <AppText variant="bodySemiBold">Schedule HR / Zoom Meeting</AppText>
        <TextInput value={title} onChangeText={setTitle} placeholder="Meeting Title *" placeholderTextColor={theme.textMuted} style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]} />
        <TextInput value={meetingUrl} onChangeText={setMeetingUrl} placeholder="Meeting Link (optional)" placeholderTextColor={theme.textMuted} autoCapitalize="none" style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]} />
        {feedback ? <AppText variant="caption" color={theme.textSecondary}>{feedback}</AppText> : null}
        <AppButton label={createMut.isPending ? 'Scheduling...' : 'Create Meeting'} disabled={!title.trim() || createMut.isPending} onPress={() => createMut.mutate()} />
      </AppCard>

      {meetingsQ.isLoading ? (
        <ApprovalCardSkeleton />
      ) : meetingsQ.isError ? (
        <ErrorState message="Unable to load HR meetings." onRetry={() => void meetingsQ.refetch()} />
      ) : (meetingsQ.data || []).length === 0 ? (
        <EmptyState title="No Scheduled Meetings" message="Meetings scheduled in HR or Zoom hub appear here." />
      ) : (
        <GroupedSection header={`Meetings (${(meetingsQ.data || []).length})`}>
          {(meetingsQ.data || []).map((m, idx) => (
            <GroupedRow
              key={asStr(m.id, `mt-${idx}`)}
              icon="video"
              iconBg={theme.bgInfoSoft}
              iconColor={theme.accentInfo}
              title={asStr(m.title, 'HR Meeting')}
              subtitle={`${formatShortDate(m.scheduledAt || m.startTime)} · ${asStr(m.status, 'SCHEDULED')}`}
              isLast={idx === (meetingsQ.data || []).length - 1}
            />
          ))}
        </GroupedSection>
      )}
    </View>
  );
}

// ── 2. Engagement Suite (HR Control) ──────────────────────────────────────────
export function HrEngagementPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const q = useQuery({ queryKey: ['hr-engagement'], queryFn: () => hrmsApi.getHrEngagementOverview() });

  const createSurveyMut = useMutation({
    mutationFn: () => hrmsApi.createHrSurvey({ title: title.trim(), surveyType: 'pulse' }),
    onSuccess: async () => {
      void notifySuccess();
      setTitle('');
      setFeedback('Pulse survey launched.');
      await queryClient.invalidateQueries({ queryKey: ['hr-engagement'] });
    },
    onError: () => void notifyError(),
  });

  const fulfillMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'fulfilled' | 'rejected' }) =>
      hrmsApi.fulfillHrRedemption(id, status),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['hr-engagement'] }),
  });

  if (q.isLoading) return <ApprovalCardSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load HR Engagement Suite." onRetry={() => void q.refetch()} />;

  const raw = (q.data || {}) as Record<string, unknown>;
  const surveys = Array.isArray(raw.surveys) ? (raw.surveys as Record<string, unknown>[]) : [];
  const redemptions = Array.isArray(raw.redemptions) ? (raw.redemptions as Record<string, unknown>[]) : [];

  return (
    <View style={styles.stack}>
      <AppCard padding={14} style={styles.card}>
        <AppText variant="bodySemiBold">Launch Anonymous Pulse Survey</AppText>
        <TextInput value={title} onChangeText={setTitle} placeholder="Survey Title *" placeholderTextColor={theme.textMuted} style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]} />
        {feedback ? <AppText variant="caption" color={theme.success}>{feedback}</AppText> : null}
        <AppButton label="Create Survey" disabled={!title.trim() || createSurveyMut.isPending} onPress={() => createSurveyMut.mutate()} />
      </AppCard>

      {surveys.length > 0 ? (
        <GroupedSection header={`Active Surveys (${surveys.length})`}>
          {surveys.map((sv, idx) => (
            <GroupedRow
              key={asStr(sv.id, `sv-${idx}`)}
              icon="chart.bar"
              iconBg={theme.bgBrandSoft}
              iconColor={theme.brandPrimary}
              title={asStr(sv.title)}
              subtitle={`${asStr(sv.surveyType, 'Pulse')} · ${asNum(sv.responseCount, 0)} responses`}
              trailing={<AppBadge label={asStr(sv.status, 'active').toUpperCase()} tone={statusTone(sv.status)} />}
              isLast={idx === surveys.length - 1}
            />
          ))}
        </GroupedSection>
      ) : null}

      {redemptions.length > 0 ? (
        <GroupedSection header="Pending Reward Redemptions">
          {redemptions.slice(0, 10).map((rd, idx) => (
            <AppCard key={asStr(rd.id, `rd-${idx}`)} padding={12} style={styles.card}>
              <AppText variant="bodySemiBold">{asStr(rd.rewardTitle || rd.itemName, 'Reward Redemption')}</AppText>
              <AppText variant="caption" color={theme.textSecondary}>{employeeDisplayName(rd)} · {asStr(rd.status)}</AppText>
              {asStr(rd.status).toLowerCase() === 'pending' ? (
                <View style={styles.rowGap}>
                  <AppButton label="Fulfill" variant="success" style={styles.flex1} onPress={() => fulfillMut.mutate({ id: asStr(rd.id), status: 'fulfilled' })} />
                  <AppButton label="Reject" variant="danger" style={styles.flex1} onPress={() => fulfillMut.mutate({ id: asStr(rd.id), status: 'rejected' })} />
                </View>
              ) : null}
            </AppCard>
          ))}
        </GroupedSection>
      ) : null}
    </View>
  );
}

// ── 3. People Analytics & AI Copilot ──────────────────────────────────────────
export function HrPeopleAiPanel() {
  const theme = useAppTheme();
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<string | null>(null);

  const q = useQuery({ queryKey: ['hr-people-ai'], queryFn: () => hrmsApi.getHrPeopleAnalyticsOverview() });
  const askMut = useMutation({
    mutationFn: () => hrmsApi.askHrPeopleAnalytics(question.trim()),
    onSuccess: (res) => {
      void notifySuccess();
      setAnswer(asStr(res.answer || res.summary || JSON.stringify(res)));
    },
    onError: (err: unknown) => setAnswer(err instanceof Error ? err.message : 'Unable to query People AI.'),
  });

  if (q.isLoading) return <DashboardKpiSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load People Analytics & AI." onRetry={() => void q.refetch()} />;

  const raw = (q.data || {}) as Record<string, unknown>;
  const risks = Array.isArray(raw.flightRisks) ? (raw.flightRisks as Record<string, unknown>[]) : [];

  return (
    <View style={styles.stack}>
      <AppCard padding={14} style={styles.card}>
        <AppText variant="bodySemiBold">Ask People Analytics Copilot</AppText>
        <TextInput value={question} onChangeText={setQuestion} placeholder="e.g. Which department had the highest overtime this month?" placeholderTextColor={theme.textMuted} style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]} />
        <AppButton label={askMut.isPending ? 'Analyzing...' : 'Ask Copilot'} disabled={!question.trim() || askMut.isPending} onPress={() => askMut.mutate()} />
        {answer ? <AppText variant="body" color={theme.textPrimary}>{answer}</AppText> : null}
      </AppCard>

      {risks.length === 0 ? (
        <EmptyState title="No Attrition Alerts" message="Workforce flight-risk indicators are currently nominal." />
      ) : (
        <GroupedSection header={`Flight Risk Watchlist (${risks.length})`}>
          {risks.map((rk, idx) => (
            <GroupedRow
              key={asStr(rk.id, `rk-${idx}`)}
              icon="exclamationmark.triangle"
              iconBg={theme.bgDangerSoft}
              iconColor={theme.danger}
              title={employeeDisplayName(rk)}
              subtitle={`${asStr(rk.department)} · Risk ${asNum(rk.score ?? rk.riskScore, 0)}%`}
              isLast={idx === risks.length - 1}
            />
          ))}
        </GroupedSection>
      )}
    </View>
  );
}

// ── 4. AI Agent Governance & Undo ─────────────────────────────────────────────
export function HrAiAgentsPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const q = useQuery({ queryKey: ['hr-ai-agents'], queryFn: () => hrmsApi.getHrAiAgentsOverview() });

  const toggleMut = useMutation({
    mutationFn: ({ key, enabled }: { key: string; enabled: boolean }) => hrmsApi.toggleHrAiAgent(key, enabled),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['hr-ai-agents'] }),
  });

  const undoMut = useMutation({
    mutationFn: (id: string) => hrmsApi.undoHrAiAgentAction(id, 'Reverted via mobile governance'),
    onSuccess: () => {
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['hr-ai-agents'] });
    },
  });

  if (q.isLoading) return <ApprovalCardSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load AI Agent Governance." onRetry={() => void q.refetch()} />;

  const raw = (q.data || {}) as Record<string, unknown>;
  const agents = Array.isArray(raw.agents) ? (raw.agents as Record<string, unknown>[]) : [];
  const actions = Array.isArray(raw.recentActions) ? (raw.recentActions as Record<string, unknown>[]) : Array.isArray(raw.actions) ? (raw.actions as Record<string, unknown>[]) : [];

  return (
    <View style={styles.stack}>
      <GroupedSection header={`Autonomous Agents (${agents.length})`}>
        {agents.map((ag, idx) => {
          const key = asStr(ag.key || ag.id);
          const enabled = Boolean(ag.enabled ?? ag.isActive);
          return (
            <GroupedRow
              key={key || `ag-${idx}`}
              icon="bolt"
              iconBg={theme.bgVioletSoft}
              iconColor={theme.accentViolet}
              title={asStr(ag.name, key)}
              subtitle={asStr(ag.description, 'Policy automation agent')}
              trailing={<Switch value={enabled} onValueChange={(v) => toggleMut.mutate({ key, enabled: v })} />}
              isLast={idx === agents.length - 1}
            />
          );
        })}
      </GroupedSection>

      {actions.length > 0 ? (
        <GroupedSection header="Recent Agent Actions & Undo">
          {actions.slice(0, 12).map((act, idx) => (
            <AppCard key={asStr(act.id, `act-${idx}`)} padding={12} style={styles.card}>
              <AppText variant="bodySemiBold">{asStr(act.agentName, 'AI Agent')}</AppText>
              <AppText variant="caption" color={theme.textSecondary}>{asStr(act.actionText || act.summary)}</AppText>
              {!act.undoneAt ? (
                <AppButton label="Undo Action" variant="outline" onPress={() => undoMut.mutate(asStr(act.id))} />
              ) : (
                <AppBadge label="REVERTED" tone="neutral" />
              )}
            </AppCard>
          ))}
        </GroupedSection>
      ) : null}
    </View>
  );
}

// ── 5. Workforce Planning ─────────────────────────────────────────────────────
export function HrWorkforcePlanningPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const q = useQuery({ queryKey: ['hr-workforce-planning'], queryFn: () => hrmsApi.getHrWorkforcePlanningOverview() });

  const decideMut = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approved' | 'rejected' }) =>
      hrmsApi.decideHrRequisition(id, decision, decision === 'approved'),
    onSuccess: () => {
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['hr-workforce-planning'] });
    },
  });

  if (q.isLoading) return <ApprovalCardSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load Workforce Planning." onRetry={() => void q.refetch()} />;

  const raw = (q.data || {}) as Record<string, unknown>;
  const reqs = Array.isArray(raw.requisitions) ? (raw.requisitions as Record<string, unknown>[]) : [];
  const positions = Array.isArray(raw.positions) ? (raw.positions as Record<string, unknown>[]) : [];

  return (
    <View style={styles.stack}>
      <AppCard padding={14} style={styles.card}>
        <AppText variant="bodySemiBold">Headcount Budget Overview</AppText>
        <AppText variant="caption" color={theme.textSecondary}>
          Positions: {positions.length} · Open Requisitions: {reqs.filter((r) => asStr(r.status).toLowerCase() === 'pending').length}
        </AppText>
      </AppCard>
      {reqs.length === 0 ? (
        <EmptyState title="No Headcount Requisitions" message="Department hiring requisitions will appear here." />
      ) : (
        reqs.map((r, idx) => (
          <AppCard key={asStr(r.id, `rq-${idx}`)} padding={12} style={styles.card}>
            <View style={styles.rowBetween}>
              <AppText variant="bodySemiBold">{asStr(r.title || r.roleTitle, 'Requisition')}</AppText>
              <AppBadge label={asStr(r.status, 'PENDING').toUpperCase()} tone={statusTone(r.status)} />
            </View>
            <AppText variant="caption" color={theme.textSecondary}>{asStr(r.departmentName)} · {asNum(r.headcount, 1)} seats</AppText>
            {asStr(r.status).toLowerCase() === 'pending' ? (
              <View style={styles.rowGap}>
                <AppButton label="Approve & Open Job" variant="success" style={styles.flex1} onPress={() => decideMut.mutate({ id: asStr(r.id), decision: 'approved' })} />
                <AppButton label="Reject" variant="danger" style={styles.flex1} onPress={() => decideMut.mutate({ id: asStr(r.id), decision: 'rejected' })} />
              </View>
            ) : null}
          </AppCard>
        ))
      )}
    </View>
  );
}

// ── 6. Succession & Skills Matrix ─────────────────────────────────────────────
export function HrSuccessionSkillsPanel() {
  const theme = useAppTheme();
  const q = useQuery({ queryKey: ['hr-succession-skills'], queryFn: () => hrmsApi.getHrSuccessionOverview() });

  if (q.isLoading) return <ApprovalCardSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load Succession & Skills." onRetry={() => void q.refetch()} />;

  const raw = (q.data || {}) as Record<string, unknown>;
  const roles = Array.isArray(raw.criticalRoles) ? (raw.criticalRoles as Record<string, unknown>[]) : [];
  const skills = Array.isArray(raw.skills) ? (raw.skills as Record<string, unknown>[]) : [];

  return (
    <View style={styles.stack}>
      <GroupedSection header={`Critical Succession Roles (${roles.length})`}>
        {roles.length === 0 ? (
          <EmptyState title="No Critical Roles Configured" message="Add critical roles in Web Succession Studio." />
        ) : (
          roles.map((role, idx) => (
            <GroupedRow
              key={asStr(role.id, `cr-${idx}`)}
              icon="award"
              iconBg={theme.bgBrandSoft}
              iconColor={theme.brandPrimary}
              title={asStr(role.title || role.roleName, 'Critical Role')}
              subtitle={`Bench Depth: ${asNum(role.nominationsCount ?? (Array.isArray(role.nominations) ? role.nominations.length : 0), 0)} candidates`}
              isLast={idx === roles.length - 1}
            />
          ))
        )}
      </GroupedSection>
      {skills.length > 0 ? (
        <GroupedSection header={`Enterprise Skills Taxonomy (${skills.length})`}>
          {skills.slice(0, 20).map((sk, idx) => (
            <GroupedRow
              key={asStr(sk.id, `sk-${idx}`)}
              icon="star"
              iconBg={theme.bgInfoSoft}
              iconColor={theme.accentInfo}
              title={asStr(sk.name)}
              subtitle={asStr(sk.category, 'Core')}
              isLast={idx === Math.min(skills.length, 20) - 1}
            />
          ))}
        </GroupedSection>
      ) : null}
    </View>
  );
}

// ── 7. Compensation Planning ──────────────────────────────────────────────────
export function HrCompensationPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [selectedCycleId, setSelectedCycleId] = useState<string>('');
  const cyclesQ = useQuery({ queryKey: ['hr-comp-cycles'], queryFn: () => hrmsApi.getHrCompensationCycles() });
  const activeCycleId = selectedCycleId || asStr(cyclesQ.data?.[0]?.id);
  const wbQ = useQuery({
    queryKey: ['hr-comp-workbench', activeCycleId],
    queryFn: () => hrmsApi.getHrCompensationWorkbench(activeCycleId),
    enabled: Boolean(activeCycleId),
  });

  const approveAllMut = useMutation({
    mutationFn: () => hrmsApi.approveAllCompensationProposals(activeCycleId),
    onSuccess: () => {
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['hr-comp-workbench', activeCycleId] });
    },
  });

  if (cyclesQ.isLoading) return <ApprovalCardSkeleton />;
  if (cyclesQ.isError) return <ErrorState message="Unable to load Compensation Cycles." onRetry={() => void cyclesQ.refetch()} />;

  const cycles = cyclesQ.data || [];
  const wb = (wbQ.data || {}) as Record<string, unknown>;
  const proposals = Array.isArray(wb.proposals) ? (wb.proposals as Record<string, unknown>[]) : [];

  return (
    <View style={styles.stack}>
      {cycles.length > 0 ? (
        <SegmentedControl
          scrollable
          options={cycles.map((c) => ({ key: asStr(c.id), label: asStr(c.name, 'Cycle') }))}
          value={activeCycleId}
          onChange={setSelectedCycleId}
        />
      ) : (
        <EmptyState title="No Compensation Cycles" message="Create an increment cycle in HR Compensation Planning." />
      )}
      {activeCycleId && proposals.length > 0 ? (
        <AppButton label="Approve All Cycle Proposals" variant="primary" onPress={() => approveAllMut.mutate()} />
      ) : null}
      {proposals.map((p, idx) => (
        <AppCard key={asStr(p.id, `cp-${idx}`)} padding={12} style={styles.card}>
          <View style={styles.rowBetween}>
            <AppText variant="bodySemiBold">{employeeDisplayName(p)}</AppText>
            <AppBadge label={asStr(p.status, 'DRAFT').toUpperCase()} tone={statusTone(p.status)} />
          </View>
          <AppText variant="caption" color={theme.textSecondary}>
            Current: {formatCurrency(asNum(p.currentCtc, 0))} -> Proposed: {formatCurrency(asNum(p.proposedCtc, 0))} ({asNum(p.incrementPct, 0)}%)
          </AppText>
        </AppCard>
      ))}
    </View>
  );
}

// ── 8. HR Benefits & ESOP ─────────────────────────────────────────────────────
export function HrBenefitsPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const q = useQuery({ queryKey: ['hr-benefits-overview'], queryFn: () => hrmsApi.getHrBenefitsOverview() });
  const reviewMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'approved' | 'rejected' }) =>
      hrmsApi.reviewHrBenefitClaim(id, status),
    onSuccess: () => {
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['hr-benefits-overview'] });
    },
  });

  if (q.isLoading) return <ApprovalCardSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load HR Benefits & ESOP." onRetry={() => void q.refetch()} />;

  const raw = (q.data || {}) as Record<string, unknown>;
  const plans = Array.isArray(raw.plans) ? (raw.plans as Record<string, unknown>[]) : [];
  const claims = Array.isArray(raw.claims) ? (raw.claims as Record<string, unknown>[]) : [];

  return (
    <View style={styles.stack}>
      <GroupedSection header={`Active Benefit Plans (${plans.length})`}>
        {plans.map((pl, idx) => (
          <GroupedRow
            key={asStr(pl.id, `bp-${idx}`)}
            icon="shield.checkmark"
            iconBg={theme.bgSuccessSoft}
            iconColor={theme.success}
            title={asStr(pl.name, 'Benefit Plan')}
            subtitle={`${asStr(pl.provider, 'Corporate')} · ${asStr(pl.category, 'Health')}`}
            isLast={idx === plans.length - 1}
          />
        ))}
      </GroupedSection>
      {claims.map((cl, idx) => (
        <AppCard key={asStr(cl.id, `bc-${idx}`)} padding={12} style={styles.card}>
          <View style={styles.rowBetween}>
            <AppText variant="bodySemiBold">{employeeDisplayName(cl)}</AppText>
            <AppBadge label={asStr(cl.status, 'PENDING').toUpperCase()} tone={statusTone(cl.status)} />
          </View>
          <AppText variant="caption" color={theme.textSecondary}>{formatCurrency(asNum(cl.amount, 0))} · {asStr(cl.planName)}</AppText>
          {asStr(cl.status).toLowerCase() === 'pending' ? (
            <View style={styles.rowGap}>
              <AppButton label="Approve" variant="success" style={styles.flex1} onPress={() => reviewMut.mutate({ id: asStr(cl.id), status: 'approved' })} />
              <AppButton label="Reject" variant="danger" style={styles.flex1} onPress={() => reviewMut.mutate({ id: asStr(cl.id), status: 'rejected' })} />
            </View>
          ) : null}
        </AppCard>
      ))}
    </View>
  );
}

// ── 9. Exit 2.0 & Alumni ──────────────────────────────────────────────────────
export function HrExitIntelligencePanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const q = useQuery({ queryKey: ['hr-exit-intel'], queryFn: () => hrmsApi.getHrExitIntelligenceOverview() });
  const boomMut = useMutation({
    mutationFn: ({ id, boomerangStatus }: { id: string; boomerangStatus: string }) =>
      hrmsApi.updateHrBoomerangStatus(id, boomerangStatus),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['hr-exit-intel'] }),
  });

  if (q.isLoading) return <ApprovalCardSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load Exit 2.0 & Alumni." onRetry={() => void q.refetch()} />;

  const raw = (q.data || {}) as Record<string, unknown>;
  const records = Array.isArray(raw.records) ? (raw.records as Record<string, unknown>[]) : [];

  return records.length === 0 ? (
    <EmptyState title="No Exit 2.0 Records" message="Alumni and exit-intelligence profiles appear here." />
  ) : (
    <View style={styles.stack}>
      {records.map((rec, idx) => (
        <AppCard key={asStr(rec.id, `ex-${idx}`)} padding={12} style={styles.card}>
          <View style={styles.rowBetween}>
            <AppText variant="bodySemiBold">{employeeDisplayName(rec)}</AppText>
            <AppBadge label={asStr(rec.boomerangStatus, 'eligible').toUpperCase()} tone="violet" />
          </View>
          <AppText variant="caption" color={theme.textSecondary}>{asStr(rec.exitReason, 'Voluntary')} · Last Day {formatShortDate(rec.lastWorkingDay)}</AppText>
          <AppButton
            label="Mark Boomerang Priority"
            variant="soft"
            onPress={() => boomMut.mutate({ id: asStr(rec.id), boomerangStatus: 'priority' })}
          />
        </AppCard>
      ))}
    </View>
  );
}

// ── 10. Pre-boarding & KYC/BGV ────────────────────────────────────────────────
export function HrPreboardingPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const q = useQuery({ queryKey: ['hr-preboarding'], queryFn: () => hrmsApi.getHrPreboardingCases() });

  const orderBgvMut = useMutation({
    mutationFn: (id: string) => hrmsApi.orderHrPreboardingBgv(id, 'AuthBridge'),
    onSuccess: () => {
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['hr-preboarding'] });
    },
  });

  const convertMut = useMutation({
    mutationFn: (id: string) => hrmsApi.convertHrPreboardingEmployee(id),
    onSuccess: () => {
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['hr-preboarding'] });
    },
  });

  if (q.isLoading) return <ApprovalCardSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load Preboarding Cases." onRetry={() => void q.refetch()} />;

  const list = q.data || [];
  return list.length === 0 ? (
    <EmptyState title="No Active Preboarding Cases" message="Offered candidates entering KYC/BGV appear here." />
  ) : (
    <View style={styles.stack}>
      {list.map((c, idx) => {
        const id = asStr(c.id, `pb-${idx}`);
        return (
          <AppCard key={id} padding={12} style={styles.card}>
            <View style={styles.rowBetween}>
              <AppText variant="bodySemiBold">{asStr(c.candidateName || employeeDisplayName(c), 'Candidate')}</AppText>
              <AppBadge label={asStr(c.status, 'IN_PROGRESS').toUpperCase()} tone={statusTone(c.status)} />
            </View>
            <AppText variant="caption" color={theme.textSecondary}>{asStr(c.email)} · BGV: {asStr(c.bgvStatus, 'Pending')}</AppText>
            <View style={styles.rowGap}>
              <AppButton label="Order BGV" variant="outline" style={styles.flex1} onPress={() => orderBgvMut.mutate(id)} />
              <AppButton label="Convert to Staff" variant="success" style={styles.flex1} onPress={() => convertMut.mutate(id)} />
            </View>
          </AppCard>
        );
      })}
    </View>
  );
}

// ── 11. HR Field Operations Monitoring & SOS ──────────────────────────────────
export function HrFieldOpsPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'live' | 'sos' | 'devices'>('live');
  const liveQ = useQuery({ queryKey: ['hr-field-live'], queryFn: () => hrmsApi.getHrFieldMonitoringLive(), enabled: tab === 'live' });
  const sosQ = useQuery({ queryKey: ['hr-field-sos'], queryFn: () => hrmsApi.getHrFieldSosAlerts(), enabled: tab === 'sos' });
  const devQ = useQuery({ queryKey: ['hr-field-devices'], queryFn: () => hrmsApi.getHrFieldDevices(), enabled: tab === 'devices' });

  const resolveMut = useMutation({
    mutationFn: (id: string) => hrmsApi.resolveHrFieldSos(id),
    onSuccess: () => {
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['hr-field-sos'] });
    },
  });

  const liveAgents = useMemo(() => {
    const raw = (liveQ.data || {}) as Record<string, unknown>;
    return Array.isArray(raw.agents) ? (raw.agents as Record<string, unknown>[]) : Array.isArray(raw.live) ? (raw.live as Record<string, unknown>[]) : [];
  }, [liveQ.data]);

  return (
    <View style={styles.stack}>
      <SegmentedControl
        options={[
          { key: 'live', label: 'Live Agents' },
          { key: 'sos', label: 'SOS Alerts' },
          { key: 'devices', label: 'Devices' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'live' ? (
        liveQ.isLoading ? <ApprovalCardSkeleton /> : liveQ.isError ? (
          <ErrorState message="Unable to load live field monitoring." onRetry={() => void liveQ.refetch()} />
        ) : liveAgents.length === 0 ? (
          <EmptyState title="No Active Field Agents" message="Field visit check-ins and GPS breadcrumbs appear here." />
        ) : (
          <GroupedSection header={`Live Field Agents (${liveAgents.length})`}>
            {liveAgents.map((a, idx) => (
              <GroupedRow
                key={asStr(a.id, `fa-${idx}`)}
                icon="mappin.and.ellipse"
                iconBg={theme.bgBrandSoft}
                iconColor={theme.brandPrimary}
                title={employeeDisplayName(a)}
                subtitle={`${asStr(a.siteName || a.locationLabel, 'In Field')} · ${formatShortDate(a.lastPingAt)}`}
                isLast={idx === liveAgents.length - 1}
              />
            ))}
          </GroupedSection>
        )
      ) : tab === 'sos' ? (
        sosQ.isLoading ? <ApprovalCardSkeleton /> : sosQ.isError ? (
          <ErrorState message="Unable to load SOS alerts." onRetry={() => void sosQ.refetch()} />
        ) : (sosQ.data || []).length === 0 ? (
          <EmptyState title="No SOS Alerts" message="Emergency field SOS alerts will appear here immediately." />
        ) : (
          (sosQ.data || []).map((al, idx) => (
            <AppCard key={asStr(al.id, `sos-${idx}`)} padding={12} style={styles.card}>
              <View style={styles.rowBetween}>
                <AppText variant="bodySemiBold">{employeeDisplayName(al)}</AppText>
                <AppBadge label={asStr(al.status, 'OPEN').toUpperCase()} tone={statusTone(al.status)} />
              </View>
              <AppText variant="caption" color={theme.textSecondary}>{asStr(al.message || al.locationLabel, 'SOS Triggered')}</AppText>
              {asStr(al.status).toLowerCase() !== 'resolved' ? (
                <AppButton label="Mark SOS Resolved" variant="danger" onPress={() => resolveMut.mutate(asStr(al.id))} />
              ) : null}
            </AppCard>
          ))
        )
      ) : devQ.isLoading ? (
        <ApprovalCardSkeleton />
      ) : devQ.isError ? (
        <ErrorState message="Unable to load registered devices." onRetry={() => void devQ.refetch()} />
      ) : (devQ.data || []).length === 0 ? (
        <EmptyState title="No Bound Field Devices" message="Registered employee devices appear here." />
      ) : (
        <GroupedSection header="Registered Field Devices">
          {(devQ.data || []).map((d, idx) => (
            <GroupedRow
              key={asStr(d.id, `fd-${idx}`)}
              icon="phone"
              iconBg={theme.bgInfoSoft}
              iconColor={theme.accentInfo}
              title={asStr(d.deviceName || d.model, 'Mobile Device')}
              subtitle={`${employeeDisplayName(d)} · ${asStr(d.status, 'active')}`}
              isLast={idx === (devQ.data || []).length - 1}
            />
          ))}
        </GroupedSection>
      )}
    </View>
  );
}

// ── 12. Plant Operations ──────────────────────────────────────────────────────
export function HrPlantOpsPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [visitorName, setVisitorName] = useState('');
  const [companyName, setCompanyName] = useState('');

  const q = useQuery({ queryKey: ['hr-plant-ops'], queryFn: () => hrmsApi.getHrPlantOpsOverview() });
  const checkinMut = useMutation({
    mutationFn: () => hrmsApi.checkinHrVisitor({ visitorName: visitorName.trim(), companyName: companyName.trim() || undefined }),
    onSuccess: async () => {
      void notifySuccess();
      setVisitorName('');
      setCompanyName('');
      await queryClient.invalidateQueries({ queryKey: ['hr-plant-ops'] });
    },
  });
  const checkoutMut = useMutation({
    mutationFn: (id: string) => hrmsApi.checkoutHrVisitor(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['hr-plant-ops'] }),
  });

  if (q.isLoading) return <ApprovalCardSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load Plant Operations." onRetry={() => void q.refetch()} />;

  const raw = (q.data || {}) as Record<string, unknown>;
  const visitors = Array.isArray(raw.visitors) ? (raw.visitors as Record<string, unknown>[]) : [];

  return (
    <View style={styles.stack}>
      <AppCard padding={14} style={styles.card}>
        <AppText variant="bodySemiBold">Gate Visitor Check-In</AppText>
        <TextInput value={visitorName} onChangeText={setVisitorName} placeholder="Visitor Full Name *" placeholderTextColor={theme.textMuted} style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]} />
        <TextInput value={companyName} onChangeText={setCompanyName} placeholder="Company / Organization" placeholderTextColor={theme.textMuted} style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]} />
        <AppButton label="Check In Visitor" disabled={!visitorName.trim()} onPress={() => checkinMut.mutate()} />
      </AppCard>
      {visitors.map((v, idx) => (
        <AppCard key={asStr(v.id, `vis-${idx}`)} padding={12} style={styles.card}>
          <View style={styles.rowBetween}>
            <AppText variant="bodySemiBold">{asStr(v.visitorName, 'Visitor')}</AppText>
            <AppBadge label={v.checkedOutAt ? 'CHECKED OUT' : 'ON SITE'} tone={v.checkedOutAt ? 'neutral' : 'success'} />
          </View>
          <AppText variant="caption" color={theme.textSecondary}>{asStr(v.companyName, 'Guest')}</AppText>
          {!v.checkedOutAt ? (
            <AppButton label="Check Out Visitor" variant="outline" onPress={() => checkoutMut.mutate(asStr(v.id))} />
          ) : null}
        </AppCard>
      ))}
    </View>
  );
}

// ── 13. WhatsApp ESS Bot Admin ────────────────────────────────────────────────
export function HrWhatsappBotPanel() {
  const theme = useAppTheme();
  const [simMessage, setSimMessage] = useState('leave balance');
  const [simReply, setSimReply] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['hr-wa-bot'], queryFn: () => hrmsApi.getHrWhatsappBotOverview() });

  const simMut = useMutation({
    mutationFn: () => hrmsApi.simulateHrWhatsappBot('', simMessage.trim()),
    onSuccess: (res) => {
      void notifySuccess();
      setSimReply(asStr(res.reply || JSON.stringify(res)));
    },
  });

  if (q.isLoading) return <ApprovalCardSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load WhatsApp ESS Bot." onRetry={() => void q.refetch()} />;

  return (
    <View style={styles.stack}>
      <AppCard padding={14} style={styles.card}>
        <AppText variant="bodySemiBold">WhatsApp ESS Bot Simulator</AppText>
        <TextInput value={simMessage} onChangeText={setSimMessage} placeholder="Test bot prompt..." placeholderTextColor={theme.textMuted} style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]} />
        <AppButton label="Run Bot Test" disabled={!simMessage.trim() || simMut.isPending} onPress={() => simMut.mutate()} />
        {simReply ? <AppText variant="body" color={theme.textPrimary}>{simReply}</AppText> : null}
      </AppCard>
    </View>
  );
}

// ── 14. Enterprise Integrations ───────────────────────────────────────────────
export function HrEnterpriseIntegrationsPanel() {
  const theme = useAppTheme();
  const [feedback, setFeedback] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['hr-ent-integ'], queryFn: () => hrmsApi.getHrEnterpriseIntegrationsOverview() });

  const exportMut = useMutation({
    mutationFn: (exportType: string) => hrmsApi.triggerHrEnterpriseExport(exportType),
    onSuccess: (_res, exportType) => {
      void notifySuccess();
      setFeedback(`Triggered ${exportType} integration export.`);
    },
  });

  if (q.isLoading) return <ApprovalCardSkeleton />;
  if (q.isError) return <ErrorState message="Unable to load Enterprise Integrations." onRetry={() => void q.refetch()} />;

  const raw = (q.data || {}) as Record<string, unknown>;
  const configs = Array.isArray(raw.configs) ? (raw.configs as Record<string, unknown>[]) : [];

  return (
    <View style={styles.stack}>
      {feedback ? <AppCard padding={10}><AppText variant="caption" color={theme.success}>{feedback}</AppText></AppCard> : null}
      <GroupedSection header={`Enterprise Connectors (${configs.length})`}>
        {configs.map((cf, idx) => (
          <GroupedRow
            key={asStr(cf.key || cf.id, `cf-${idx}`)}
            icon="server"
            iconBg={theme.bgInfoSoft}
            iconColor={theme.accentInfo}
            title={asStr(cf.name || cf.key, 'Connector')}
            subtitle={`Status: ${asStr(cf.status, 'configured')}`}
            isLast={idx === configs.length - 1}
          />
        ))}
      </GroupedSection>
      <AppButton label="Trigger Bank H2H Export" variant="primary" onPress={() => exportMut.mutate('bank_h2h')} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  card: { gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowGap: { flexDirection: 'row', gap: 8 },
  flex1: { flex: 1 },
  input: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: 12, height: 42, fontSize: 14 },
});
