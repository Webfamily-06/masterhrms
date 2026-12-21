import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type Href, useRouter } from 'expo-router';
import {
  asNum,
  asStr,
  employeeDisplayName,
  formatShortDate,
  statusTone,
} from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ApprovalCardSkeleton, DashboardKpiSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { useSheetStore } from '@/store/sheet-store';
import { Radius } from '@/theme/tokens';
import { asRecordList } from '@/utils/contract-helpers';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

// ── 1. Manager Hub (/me/team/hub, /me/team, /me/approvals) ──────────────────
export function EssManagerHubPanel({ initialTab }: { initialTab?: string }) {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'approvals' | 'team'>(
    initialTab === 'team' ? 'team' : 'approvals'
  );
  const [teamQuery, setTeamQuery] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const teamQ = useQuery({
    queryKey: ['ess-manager-team'],
    queryFn: () => hrmsApi.getMyTeamMembers(),
  });

  const approvalsQ = useQuery({
    queryKey: ['ess-manager-approvals'],
    queryFn: () => hrmsApi.getTeamApprovals(),
  });

  const platformApprovalsQ = useQuery({
    queryKey: ['ess-platform-approvals'],
    queryFn: () => hrmsApi.getPlatformApprovals(),
  });

  const teamActionMutation = useMutation({
    mutationFn: (vars: {
      kind: 'leave' | 'regularization' | 'profile_change' | 'shared';
      id: string;
      decision: 'approve' | 'reject';
      remarks?: string;
    }) =>
      vars.kind === 'shared'
        ? hrmsApi.actSharedApproval(vars.id, vars.decision, vars.remarks)
        : hrmsApi.actionTeamApproval(vars.id, vars.decision, vars.kind, vars.remarks),
    onSuccess: async () => {
      void notifySuccess();
      setFeedback('Decision recorded.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['ess-manager-approvals'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-platform-approvals'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setFeedback(err instanceof Error ? err.message : 'Unable to submit approval decision.');
    },
  });

  const directReports = useMemo(() => {
    const list = teamQ.data || [];
    const q = teamQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((m) =>
      `${employeeDisplayName(m)} ${asStr(m.email)} ${asStr(m.designation)}`
        .toLowerCase()
        .includes(q)
    );
  }, [teamQ.data, teamQuery]);

  const sharedPending = useMemo(() => {
    const raw = platformApprovalsQ.data || {};
    return Array.isArray(raw.pendingAction)
      ? (raw.pendingAction as Record<string, unknown>[])
      : Array.isArray(raw.toApprove)
        ? (raw.toApprove as Record<string, unknown>[])
        : [];
  }, [platformApprovalsQ.data]);

  const teamPending = approvalsQ.data || [];
  const totalPending = teamPending.length + sharedPending.length;

  return (
    <View style={styles.stack}>
      <AppCard style={styles.kpiCard}>
        <View style={styles.kpiRow}>
          <View style={styles.kpiBox}>
            <AppText variant="caption" color={theme.textSecondary}>Direct Reports</AppText>
            <AppText variant="h3">{String(teamQ.data?.length ?? 0)}</AppText>
          </View>
          <View style={styles.kpiBox}>
            <AppText variant="caption" color={theme.textSecondary}>Pending Approvals</AppText>
            <AppText variant="h3" color={totalPending > 0 ? theme.warning : theme.success}>
              {String(totalPending)}
            </AppText>
          </View>
        </View>
        <View style={styles.rowGap}>
          <AppButton
            label="Team Timesheets"
            variant="outline"
            style={styles.flex1}
            onPress={() => router.push('/hr/timesheets')}
          />
          <AppButton
            label="Team Projects"
            variant="soft"
            style={styles.flex1}
            onPress={() => router.push('/apps/projects')}
          />
        </View>
      </AppCard>

      <SegmentedControl
        options={[
          { key: 'approvals', label: `Approvals (${totalPending})` },
          { key: 'team', label: `My Team (${teamQ.data?.length ?? 0})` },
        ]}
        value={tab}
        onChange={(k) => setTab(k as 'approvals' | 'team')}
      />

      {feedback ? (
        <AppCard style={styles.feedbackCard}>
          <AppText variant="caption">{feedback}</AppText>
        </AppCard>
      ) : null}

      {tab === 'approvals' ? (
        approvalsQ.isLoading && platformApprovalsQ.isLoading ? (
          <ApprovalCardSkeleton />
        ) : approvalsQ.isError ? (
          <ErrorState message="Unable to load team approvals." onRetry={() => void approvalsQ.refetch()} />
        ) : totalPending === 0 ? (
          <EmptyState title="Inbox Clear" message="No pending leave, attendance, or workflow approvals from your team." />
        ) : (
          <View style={styles.stack}>
            {teamPending.map((item, idx) => {
              const id = asStr(item.id, `appr-${idx}`);
              const kind = (item.requestKind as 'leave' | 'regularization' | 'profile_change') || 'leave';
              return (
                <AppCard key={`${kind}-${id}`} style={styles.itemCard}>
                  <View style={styles.rowBetween}>
                    <AppText variant="bodySemiBold" style={styles.flex1}>
                      {employeeDisplayName(item)}
                    </AppText>
                    <AppBadge label={kind.replace(/_/g, ' ').toUpperCase()} tone="warning" />
                  </View>
                  <AppText variant="caption" color={theme.textSecondary}>
                    {asStr(item.title || item.reason || item.fieldCategory, 'Approval Request')}
                  </AppText>
                  <View style={styles.rowGap}>
                    <AppButton
                      label="Approve"
                      variant="success"
                      style={styles.flex1}
                      disabled={teamActionMutation.isPending}
                      onPress={() => {
                        useSheetStore.getState().setApprovalConfirm({
                          title: `Approve ${kind.replace(/_/g, ' ')} Request`,
                          requesterName: employeeDisplayName(item),
                          requestType: kind.replace(/_/g, ' ').toUpperCase(),
                          summary: asStr(item.title || item.reason || item.fieldCategory, 'Approval Request'),
                          action: 'approve',
                          onConfirm: async (remarks) => {
                            await teamActionMutation.mutateAsync({ kind, id, decision: 'approve', remarks });
                          },
                        });
                        router.push('/sheets/approval-confirm' as Href);
                      }}
                    />
                    <AppButton
                      label="Reject"
                      variant="danger"
                      style={styles.flex1}
                      disabled={teamActionMutation.isPending}
                      onPress={() => {
                        useSheetStore.getState().setApprovalConfirm({
                          title: `Reject ${kind.replace(/_/g, ' ')} Request`,
                          requesterName: employeeDisplayName(item),
                          requestType: kind.replace(/_/g, ' ').toUpperCase(),
                          summary: asStr(item.title || item.reason || item.fieldCategory, 'Approval Request'),
                          action: 'reject',
                          requireRemarksOnReject: true,
                          onConfirm: async (remarks) => {
                            await teamActionMutation.mutateAsync({ kind, id, decision: 'reject', remarks });
                          },
                        });
                        router.push('/sheets/approval-confirm' as Href);
                      }}
                    />
                  </View>
                </AppCard>
              );
            })}
            {sharedPending.map((item, idx) => {
              const id = asStr(item.id, `sh-${idx}`);
              return (
                <AppCard key={`shared-${id}`} style={styles.itemCard}>
                  <View style={styles.rowBetween}>
                    <AppText variant="bodySemiBold" style={styles.flex1}>
                      {asStr(item.title || item.entityType, 'Workflow Approval')}
                    </AppText>
                    <AppBadge label={asStr(item.status, 'PENDING').toUpperCase()} tone="info" />
                  </View>
                  <View style={styles.rowGap}>
                    <AppButton
                      label="Approve"
                      variant="success"
                      style={styles.flex1}
                      disabled={teamActionMutation.isPending}
                      onPress={() => {
                        useSheetStore.getState().setApprovalConfirm({
                          title: 'Approve Workflow Item',
                          requesterName: asStr(item.requesterName || item.employeeName, 'Team Member'),
                          requestType: asStr(item.entityType, 'WORKFLOW'),
                          summary: asStr(item.title || item.entityType, 'Workflow Approval'),
                          action: 'approve',
                          onConfirm: async (remarks) => {
                            await teamActionMutation.mutateAsync({ kind: 'shared', id, decision: 'approve', remarks });
                          },
                        });
                        router.push('/sheets/approval-confirm' as Href);
                      }}
                    />
                    <AppButton
                      label="Reject"
                      variant="danger"
                      style={styles.flex1}
                      disabled={teamActionMutation.isPending}
                      onPress={() => {
                        useSheetStore.getState().setApprovalConfirm({
                          title: 'Reject Workflow Item',
                          requesterName: asStr(item.requesterName || item.employeeName, 'Team Member'),
                          requestType: asStr(item.entityType, 'WORKFLOW'),
                          summary: asStr(item.title || item.entityType, 'Workflow Approval'),
                          action: 'reject',
                          requireRemarksOnReject: true,
                          onConfirm: async (remarks) => {
                            await teamActionMutation.mutateAsync({ kind: 'shared', id, decision: 'reject', remarks });
                          },
                        });
                        router.push('/sheets/approval-confirm' as Href);
                      }}
                    />
                  </View>
                </AppCard>
              );
            })}
          </View>
        )
      ) : teamQ.isLoading ? (
        <ApprovalCardSkeleton />
      ) : teamQ.isError ? (
        <ErrorState message="Unable to load direct reports." onRetry={() => void teamQ.refetch()} />
      ) : (
        <View style={styles.stack}>
          <TextInput
            value={teamQuery}
            onChangeText={setTeamQuery}
            placeholder="Filter team members..."
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { borderColor: theme.border, color: theme.textPrimary, backgroundColor: theme.bgSurface }]}
          />
          {directReports.length === 0 ? (
            <EmptyState title="No Direct Reports" message="No team members matched your search." />
          ) : (
            <GroupedSection header={`Team Members (${directReports.length})`}>
              {directReports.map((emp, idx) => (
                <GroupedRow
                  key={asStr(emp.id, `tm-${idx}`)}
                  icon="person"
                  iconBg={theme.bgBrandSoft}
                  iconColor={theme.brandPrimary}
                  title={employeeDisplayName(emp)}
                  subtitle={`${asStr(emp.designation, 'Team Member')} · ${asStr(emp.email)}`}
                  isLast={idx === directReports.length - 1}
                />
              ))}
            </GroupedSection>
          )}
        </View>
      )}
    </View>
  );
}

// ── 2. Employee Engagement Hub (/me/engagement) ───────────────────────────────
export function EssEngagementPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'wall' | 'polls' | 'surveys' | 'rewards'>('wall');
  const [postText, setPostText] = useState('');
  const [enpsScore, setEnpsScore] = useState('9');
  const [feedback, setFeedback] = useState<string | null>(null);

  const hubQ = useQuery({
    queryKey: ['ess-engagement-full-hub'],
    queryFn: () => hrmsApi.getMyEngagementHub(),
  });

  const postMutation = useMutation({
    mutationFn: () => hrmsApi.postMyEngagementWall(postText.trim()),
    onSuccess: async () => {
      void notifySuccess();
      setPostText('');
      await queryClient.invalidateQueries({ queryKey: ['ess-engagement-full-hub'] });
    },
    onError: (err: unknown) => setFeedback(err instanceof Error ? err.message : 'Unable to post update.'),
  });

  const likeMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.likeMyEngagementWall(id),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['ess-engagement-full-hub'] }),
  });

  const votePollMutation = useMutation({
    mutationFn: ({ pollId, optionId }: { pollId: string; optionId: string }) =>
      hrmsApi.voteMyEngagementPoll(pollId, optionId),
    onSuccess: async () => {
      void notifySuccess();
      setFeedback('Vote recorded.');
      await queryClient.invalidateQueries({ queryKey: ['ess-engagement-full-hub'] });
    },
  });

  const surveyMutation = useMutation({
    mutationFn: (surveyId: string) =>
      hrmsApi.respondMyEngagementSurvey(surveyId, { enpsScore: Number(enpsScore) || 9 }),
    onSuccess: async () => {
      void notifySuccess();
      setFeedback('Survey response submitted anonymously.');
      await queryClient.invalidateQueries({ queryKey: ['ess-engagement-full-hub'] });
    },
  });

  const redeemMutation = useMutation({
    mutationFn: (itemId: string) => hrmsApi.redeemMyEngagementReward(itemId),
    onSuccess: async () => {
      void notifySuccess();
      setFeedback('Reward redemption requested!');
      await queryClient.invalidateQueries({ queryKey: ['ess-engagement-full-hub'] });
    },
    onError: (err: unknown) => setFeedback(err instanceof Error ? err.message : 'Redemption failed.'),
  });

  const data = (hubQ.data || {}) as Record<string, unknown>;
  const wallPosts = asRecordList(data, ['socialPosts', 'wall', 'posts']);
  const polls = asRecordList(data, ['activePolls', 'polls']);
  const surveys = asRecordList(data, ['pendingSurveys', 'surveys']);
  const rewards = asRecordList(data, ['rewards']);

  return (
    <View style={styles.stack}>
      <SegmentedControl
        scrollable
        options={[
          { key: 'wall', label: 'Social Wall' },
          { key: 'polls', label: `Polls (${polls.length})` },
          { key: 'surveys', label: `Surveys (${surveys.length})` },
          { key: 'rewards', label: 'Rewards' },
        ]}
        value={tab}
        onChange={(k) => setTab(k as typeof tab)}
      />

      {feedback ? (
        <AppCard style={styles.feedbackCard}><AppText variant="caption">{feedback}</AppText></AppCard>
      ) : null}

      {hubQ.isLoading ? (
        <ApprovalCardSkeleton />
      ) : hubQ.isError ? (
        <ErrorState message="Unable to load Engagement Suite." onRetry={() => void hubQ.refetch()} />
      ) : tab === 'wall' ? (
        <View style={styles.stack}>
          <AppCard style={styles.itemCard}>
            <TextInput
              value={postText}
              onChangeText={setPostText}
              placeholder="Share a win, milestone, or team appreciation..."
              placeholderTextColor={theme.textMuted}
              multiline
              style={[styles.textarea, { borderColor: theme.border, color: theme.textPrimary, backgroundColor: theme.bgCanvas }]}
            />
            <AppButton
              label={postMutation.isPending ? 'Posting...' : 'Post to Wall'}
              disabled={!postText.trim() || postMutation.isPending}
              onPress={() => postMutation.mutate()}
            />
          </AppCard>
          {wallPosts.length === 0 ? (
            <EmptyState title="No Wall Posts Yet" message="Start the conversation by posting a team update." />
          ) : (
            wallPosts.map((post, idx) => (
              <AppCard key={asStr(post.id, `wp-${idx}`)} style={styles.itemCard}>
                <View style={styles.rowBetween}>
                  <AppText variant="bodySemiBold">{asStr(post.authorName, 'Colleague')}</AppText>
                  <AppText variant="micro" color={theme.textMuted}>{formatShortDate(post.createdAt)}</AppText>
                </View>
                <AppText variant="body">{asStr(post.content)}</AppText>
                <Pressable onPress={() => likeMutation.mutate(asStr(post.id))} style={styles.likeRow}>
                  <AppSymbol name="heart" size={15} color={theme.danger} />
                  <AppText variant="caption" color={theme.textSecondary}>
                    {String(asNum(post.likesCount ?? post.likes, 0))} Likes
                  </AppText>
                </Pressable>
              </AppCard>
            ))
          )}
        </View>
      ) : tab === 'polls' ? (
        polls.length === 0 ? (
          <EmptyState title="No Active Polls" message="Check back when HR publishes a new quick poll." />
        ) : (
          polls.map((poll, idx) => {
            const pollId = asStr(poll.id, `pl-${idx}`);
            const options = Array.isArray(poll.options) ? (poll.options as Record<string, unknown>[]) : [];
            return (
              <AppCard key={pollId} style={styles.itemCard}>
                <AppText variant="bodySemiBold">{asStr(poll.question)}</AppText>
                {options.map((opt, oIdx) => (
                  <Pressable
                    key={asStr(opt.id, `opt-${oIdx}`)}
                    onPress={() => votePollMutation.mutate({ pollId, optionId: asStr(opt.id) })}
                    style={[styles.pollOption, { borderColor: theme.border, backgroundColor: theme.bgCanvas }]}
                  >
                    <AppText variant="captionSemiBold">{asStr(opt.label || opt.text)}</AppText>
                    <AppBadge label={`${asNum(opt.votes ?? opt.votesCount, 0)} votes`} tone="info" />
                  </Pressable>
                ))}
              </AppCard>
            );
          })
        )
      ) : tab === 'surveys' ? (
        surveys.length === 0 ? (
          <EmptyState title="No Open Surveys" message="You are all caught up on pulse surveys." />
        ) : (
          surveys.map((s, idx) => (
            <AppCard key={asStr(s.id, `sv-${idx}`)} style={styles.itemCard}>
              <AppText variant="bodySemiBold">{asStr(s.title)}</AppText>
              <AppText variant="caption" color={theme.textSecondary}>{asStr(s.description, 'Anonymous pulse survey')}</AppText>
              <TextInput
                value={enpsScore}
                onChangeText={setEnpsScore}
                placeholder="Score (0-10)"
                keyboardType="number-pad"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]}
              />
              <AppButton label="Submit Anonymous Response" onPress={() => surveyMutation.mutate(asStr(s.id))} />
            </AppCard>
          ))
        )
      ) : rewards.length === 0 ? (
        <EmptyState title="No Rewards Listed" message="Recognition reward items will appear here when added by HR." />
      ) : (
        rewards.map((rw, idx) => (
          <AppCard key={asStr(rw.id, `rw-${idx}`)} style={styles.itemCard}>
            <View style={styles.rowBetween}>
              <AppText variant="bodySemiBold">{asStr(rw.title || rw.name)}</AppText>
              <AppBadge label={`${asNum(rw.pointsCost, 0)} pts`} tone="brand" />
            </View>
            <AppButton label="Redeem Reward" onPress={() => redeemMutation.mutate(asStr(rw.id))} />
          </AppCard>
        ))
      )}
    </View>
  );
}

// ── 3. Career & Skills (/me/career-skills) ──────────────────────────────────
export function EssCareerSkillsPanel() {
  const theme = useAppTheme();
  const profileQ = useQuery({
    queryKey: ['ess-career-skills'],
    queryFn: () => hrmsApi.getMyCareerSkillsProfile(),
  });

  if (profileQ.isLoading) return <DashboardKpiSkeleton />;
  if (profileQ.isError) {
    return <ErrorState message="Unable to load career & skills profile." onRetry={() => void profileQ.refetch()} />;
  }

  const raw = (profileQ.data || {}) as Record<string, unknown>;
  const skills = asRecordList(raw, ['assessments', 'skills']);
  const nextRoles = asRecordList(raw, ['nominations', 'nextRoles', 'careerPaths']);

  return (
    <View style={styles.stack}>
      <AppCard style={styles.itemCard}>
        <AppText variant="bodySemiBold">Current Track & Competency Readiness</AppText>
        <AppText variant="caption" color={theme.textSecondary}>
          {asStr(
            raw.currentRole ||
              raw.track ||
              (raw.employee as Record<string, unknown> | undefined)?.position,
            'Active Career Profile'
          )}{' '}
          · {skills.length} skill{skills.length === 1 ? '' : 's'} assessed
        </AppText>
      </AppCard>

      {skills.length === 0 ? (
        <EmptyState title="No Skills Assessed Yet" message="Your skill matrix assessments from HR will appear here." />
      ) : (
        <GroupedSection header={`Assessed Skills (${skills.length})`}>
          {skills.map((sk, idx) => {
            const skillObj = (sk.skill as Record<string, unknown> | undefined) || {};
            return (
              <GroupedRow
                key={asStr(sk.id, `sk-${idx}`)}
                icon="star"
                iconBg={theme.bgBrandSoft}
                iconColor={theme.brandPrimary}
                title={asStr(skillObj.name || sk.skillName || sk.name, 'Skill')}
                subtitle={`Level ${asNum(sk.currentLevel ?? sk.rating, 0)} / ${asNum(sk.targetLevel, 5)} · ${asStr(skillObj.category || sk.category, 'Core')}`}
                isLast={idx === skills.length - 1}
              />
            );
          })}
        </GroupedSection>
      )}

      {nextRoles.length > 0 ? (
        <GroupedSection header="Recommended Next Roles">
          {nextRoles.map((nr, idx) => {
            const roleObj = (nr.criticalRole as Record<string, unknown> | undefined) || {};
            const deptObj = (roleObj.department as Record<string, unknown> | undefined) || {};
            return (
              <GroupedRow
                key={asStr(nr.id, `nr-${idx}`)}
                icon="target"
                iconBg={theme.bgSuccessSoft}
                iconColor={theme.success}
                title={asStr(roleObj.roleTitle || roleObj.title || nr.title || nr.roleName, 'Target Role')}
                subtitle={`${asStr(nr.readinessBand || nr.readiness || nr.horizon, 'Succession Path')}${deptObj.name ? ` · ${asStr(deptObj.name)}` : ''}`}
                isLast={idx === nextRoles.length - 1}
              />
            );
          })}
        </GroupedSection>
      ) : null}
    </View>
  );
}

// ── 4. WhatsApp ESS Assistant (/me/whatsapp-assistant) ──────────────────────
export function EssWhatsappAssistantPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const [messageText, setMessageText] = useState('');

  const chatQ = useQuery({
    queryKey: ['ess-whatsapp-bot'],
    queryFn: () => hrmsApi.getMyWhatsappChat(),
  });

  const sendMut = useMutation({
    mutationFn: (msg: string) => hrmsApi.sendMyWhatsappMessage(msg),
    onSuccess: async () => {
      void notifySuccess();
      setMessageText('');
      await queryClient.invalidateQueries({ queryKey: ['ess-whatsapp-bot'] });
    },
    onError: () => void notifyError(),
  });

  const raw = (chatQ.data || {}) as Record<string, unknown>;
  const messages = asRecordList(raw, ['logs', 'messages']);

  return (
    <View style={styles.stack}>
      <View style={styles.rowGap}>
        {['My leave balance', 'Latest payslip', 'Today attendance'].map((prompt) => (
          <Pressable
            key={prompt}
            onPress={() => {
              impactLight();
              sendMut.mutate(prompt);
            }}
            style={[styles.quickChip, { borderColor: theme.border, backgroundColor: theme.bgSurface }]}
          >
            <AppText variant="micro" color={theme.brandPrimary}>{prompt}</AppText>
          </Pressable>
        ))}
      </View>

      {chatQ.isLoading ? (
        <ApprovalCardSkeleton />
      ) : chatQ.isError ? (
        <ErrorState message="Unable to connect to WhatsApp ESS Assistant." onRetry={() => void chatQ.refetch()} />
      ) : messages.length === 0 ? (
        <EmptyState title="Start Asking ESS Bot" message="Ask for leave balances, holidays, payslip summaries, or WFH rules." />
      ) : (
        messages.map((m, idx) => {
          const id = asStr(m.id, `wm-${idx}`);
          const inboundText = asStr(m.rawMessage);
          const replyText = asStr(m.replyText);
          if (inboundText || replyText) {
            return (
              <View key={id} style={styles.stack}>
                {inboundText ? (
                  <AppCard style={[styles.itemCard, { borderColor: theme.brandPrimary }]}>
                    <AppText variant="micro" color={theme.brandPrimary}>You</AppText>
                    <AppText variant="body">{inboundText}</AppText>
                  </AppCard>
                ) : null}
                {replyText ? (
                  <AppCard style={[styles.itemCard, { borderColor: theme.border }]}>
                    <AppText variant="micro" color={theme.accentInfo}>MasterHRMS Bot</AppText>
                    <AppText variant="body">{replyText}</AppText>
                  </AppCard>
                ) : null}
              </View>
            );
          }
          const isUser = asStr(m.sender).toLowerCase() === 'employee' || asStr(m.direction).toLowerCase() === 'inbound';
          return (
            <AppCard
              key={id}
              style={[
                styles.itemCard,
                { borderColor: isUser ? theme.brandPrimary : theme.border },
              ]}
            >
              <AppText variant="micro" color={isUser ? theme.brandPrimary : theme.accentInfo}>
                {isUser ? 'You' : 'MasterHRMS Bot'}
              </AppText>
              <AppText variant="body">{asStr(m.body || m.text || m.message)}</AppText>
            </AppCard>
          );
        })
      )}

      <AppCard style={styles.itemCard}>
        <TextInput
          value={messageText}
          onChangeText={setMessageText}
          placeholder="Message WhatsApp ESS Assistant..."
          placeholderTextColor={theme.textMuted}
          style={[styles.input, { borderColor: theme.border, color: theme.textPrimary, backgroundColor: theme.bgCanvas }]}
        />
        <AppButton
          label={sendMut.isPending ? 'Sending...' : 'Send Message'}
          disabled={!messageText.trim() || sendMut.isPending}
          onPress={() => sendMut.mutate(messageText.trim())}
        />
      </AppCard>
    </View>
  );
}

// ── 5. My Permissions & Entitlements Inspector (/me/permissions) ────────────
export function EssPermissionsPanel() {
  const theme = useAppTheme();
  const user = useAppStore((s) => s.user);
  const tenant = useAppStore((s) => s.tenant);
  const [filter, setFilter] = useState('');

  const perms = useMemo(() => user?.permissions || [], [user?.permissions]);
  const denied = useMemo(() => user?.deniedPermissions || [], [user?.deniedPermissions]);
  const addons = useMemo(() => user?.activeAddons || [], [user?.activeAddons]);
  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return q ? perms.filter((p) => p.toLowerCase().includes(q)) : perms;
  }, [perms, filter]);

  return (
    <View style={styles.stack}>
      <AppCard style={styles.itemCard}>
        <View style={styles.rowBetween}>
          <AppText variant="bodySemiBold">Workspace Authority</AppText>
          <AppBadge label={asStr(user?.workspaceRole?.name || user?.roles?.[0], 'Employee')} tone="brand" />
        </View>
        <AppText variant="caption" color={theme.textSecondary}>
          Tenant: {tenant.name} ({tenant.slug || 'default'}) · Policy v{String(user?.permissionVersion ?? 1)}
        </AppText>
        <AppText variant="caption" color={theme.textSecondary}>
          Granted Permissions: {perms.length} · Explicit Denies: {denied.length} · Add-ons: {addons.length}
        </AppText>
      </AppCard>

      {addons.length > 0 ? (
        <GroupedSection header={`Active Tenant Add-Ons (${addons.length})`}>
          {addons.slice(0, 20).map((a, idx) => (
            <GroupedRow
              key={a}
              icon="checkmark.circle"
              iconBg={theme.bgSuccessSoft}
              iconColor={theme.success}
              title={a}
              subtitle="Entitled & Active"
              isLast={idx === Math.min(addons.length, 20) - 1}
            />
          ))}
        </GroupedSection>
      ) : null}

      <TextInput
        value={filter}
        onChangeText={setFilter}
        placeholder="Filter permission codes..."
        placeholderTextColor={theme.textMuted}
        style={[styles.input, { borderColor: theme.border, color: theme.textPrimary, backgroundColor: theme.bgSurface }]}
      />

      {filtered.length === 0 ? (
        <EmptyState title="No Matching Permissions" message="No permission codes match the filter." />
      ) : (
        <GroupedSection header={`Effective Permission Codes (${filtered.length})`}>
          {filtered.slice(0, 60).map((p, idx) => (
            <GroupedRow
              key={p}
              icon="shield.checkmark"
              iconBg={theme.bgInfoSoft}
              iconColor={theme.accentInfo}
              title={p}
              subtitle={user?.permissionScopes?.[p] ? `Scope: ${user.permissionScopes[p]}` : 'Granted'}
              isLast={idx === Math.min(filtered.length, 60) - 1}
            />
          ))}
        </GroupedSection>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  kpiCard: { padding: 14, gap: 12 },
  kpiRow: { flexDirection: 'row', gap: 12 },
  kpiBox: { flex: 1, gap: 2 },
  itemCard: { padding: 14, gap: 10 },
  feedbackCard: { padding: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowGap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  flex1: { flex: 1 },
  input: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: 12, minHeight: 44, fontSize: 16 },
  textarea: { borderWidth: 1, borderRadius: Radius.md, padding: 12, minHeight: 90, textAlignVertical: 'top', fontSize: 16 },
  likeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  pollOption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, minHeight: 44, borderWidth: 1, borderRadius: Radius.md },
  quickChip: { paddingHorizontal: 14, minHeight: 44, justifyContent: 'center', borderRadius: Radius.full, borderWidth: 1 },
});
