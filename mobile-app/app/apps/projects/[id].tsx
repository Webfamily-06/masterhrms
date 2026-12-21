import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatShortDate } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge, type BadgeTone } from '@/components/ui/badge';
import { CanonicalFileIcon, resolveCanonicalFileKind } from '@/components/ui/file-type-icon';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { ModuleEmailModal } from '@/components/email/ModuleEmailModal';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  MorphActionButton,
  type MorphButtonState,
  MorphSegmentedControl,
  type MorphSegmentOption,
  RollingNumber,
  SharedElementDestination,
  SpringDraggableCard,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  DEFAULT_MOBILE_MEETING_CONTROLS,
  MobileMeetingAddonSelector,
  type MobileMeetingControlsState,
} from '@/components/meetings/MobileMeetingAddonSelector';
import { hrmsApi, type MobileProjectTask } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { pickProofAttachment } from '@/utils/attachment-picker';
import { downloadAuthenticatedFile } from '@/utils/file-download';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

type DetailTab = 'tasks' | 'overview' | 'sprints' | 'risks' | 'team' | 'meetings' | 'discussions';
type TaskStatusFilter = 'all' | 'todo' | 'in_progress' | 'done';

const TABS: readonly MorphSegmentOption<DetailTab>[] = [
  { value: 'tasks', label: 'Tasks', icon: 'kanban' },
  { value: 'overview', label: 'Info', icon: 'info.circle' },
  { value: 'sprints', label: 'Sprints', icon: 'bolt' },
  { value: 'risks', label: 'RAID', icon: 'exclamationmark.triangle' },
  { value: 'team', label: 'Team', icon: 'person.2' },
  { value: 'meetings', label: 'Meetings', icon: 'video' },
  { value: 'discussions', label: 'Chat', icon: 'bubble' },
];

function healthTone(status?: string): BadgeTone {
  if (status === 'off_track') return 'danger';
  if (status === 'at_risk') return 'warning';
  return 'success';
}

function priorityTone(p?: string): BadgeTone {
  if (p === 'critical') return 'danger';
  if (p === 'high') return 'warning';
  if (p === 'low') return 'neutral';
  return 'info';
}

function nextWorkflowStatus(status?: string): string | null {
  const s = (status || 'todo').toLowerCase();
  if (s === 'done' || s === 'completed') return null;
  if (s === 'in_progress' || s === 'review') return 'done';
  return 'in_progress';
}

export default function ProjectWorkspaceDetailScreen() {
  const { width: windowWidth } = useWindowDimensions();
  const compactMinSegWidth = Math.min(356, Math.max(280, windowWidth - 48));
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { id, tab: initialTab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const projectId = decodeURIComponent(String(id || ''));
  const isPersonal = projectId === 'my-workspace-tasks';

  const [tab, setTab] = useState<DetailTab>(
    initialTab && ['tasks', 'overview', 'sprints', 'risks', 'meetings', 'team', 'discussions'].includes(initialTab)
      ? (initialTab as DetailTab)
      : 'tasks'
  );
  const [statusFilter, setStatusFilter] = useState<TaskStatusFilter>('all');
  const [inlineMsg, setInlineMsg] = useState<{ text: string; isError?: boolean } | null>(null);

  // Quick inline creators
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneCost, setMilestoneCost] = useState('');
  const [sprintName, setSprintName] = useState('');
  const [riskTitle, setRiskTitle] = useState('');
  const [raidType, setRaidType] = useState<'risk' | 'assumption' | 'issue' | 'dependency'>('risk');
  const [riskSeverity, setRiskSeverity] = useState<'low' | 'medium' | 'high'>('medium');
  const [inviteEmail, setInviteEmail] = useState('');
  const [discussionMsg, setDiscussionMsg] = useState('');
  const [meetingTitle, setMeetingTitle] = useState('');
  const [defaultMeetingStartIso] = useState(() =>
    new Date(Date.now() + 30 * 60 * 1000).toISOString()
  );
  const [meetingLink, setMeetingLink] = useState('');
  const [meetingGuests, setMeetingGuests] = useState('');
  const [meetingControls, setMeetingControls] = useState<MobileMeetingControlsState>(
    DEFAULT_MOBILE_MEETING_CONTROLS
  );
  const [sprintActionBtn, setSprintActionBtn] = useState<MorphButtonState>('idle');
  const [emailProjectOpen, setEmailProjectOpen] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['mobile-project-detail', projectId],
    queryFn: () => hrmsApi.getMobileProjectDetail(projectId),
    enabled: Boolean(projectId),
  });

  const sprintsQuery = useQuery({
    queryKey: ['mobile-project-sprints', projectId],
    queryFn: () => hrmsApi.getProjectSprints(projectId),
    enabled: Boolean(projectId && !isPersonal && (tab === 'sprints' || tab === 'tasks')),
  });

  const risksQuery = useQuery({
    queryKey: ['mobile-project-risks', projectId],
    queryFn: () => hrmsApi.getProjectRisks(projectId),
    enabled: Boolean(projectId && !isPersonal && tab === 'risks'),
  });

  const filesQuery = useQuery({
    queryKey: ['mobile-project-files', projectId],
    queryFn: () => hrmsApi.getProjectFiles(projectId),
    enabled: Boolean(projectId && !isPersonal && tab === 'team'),
  });

  const discussionsQuery = useQuery({
    queryKey: ['mobile-project-discussions', projectId],
    queryFn: () => hrmsApi.getProjectDiscussions(projectId),
    enabled: Boolean(projectId && !isPersonal && tab === 'discussions'),
  });

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['mobile-project-detail', projectId] }),
      queryClient.invalidateQueries({ queryKey: ['mobile-projects'] }),
    ]);
  };

  const advanceTaskMutation = useMutation({
    mutationFn: async ({ task, nextStatus }: { task: MobileProjectTask; nextStatus: string }) =>
      hrmsApi.updateMobileProjectTask(projectId, task.id, { status: nextStatus }),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      setInlineMsg({ text: `Moved "${vars.task.title}" to ${vars.nextStatus.replace('_', ' ')}` });
      await invalidateAll();
    },
    onError: (err) => {
      void notifyError();
      setInlineMsg({
        text: err instanceof Error ? err.message : 'Unable to update task status.',
        isError: true,
      });
    },
  });

  const createMilestoneMutation = useMutation({
    mutationFn: () =>
      hrmsApi.createProjectMilestone(projectId, {
        title: milestoneTitle.trim(),
        cost: Number(milestoneCost || 0) || 0,
      }),
    onSuccess: async () => {
      void notifySuccess();
      setMilestoneTitle('');
      setMilestoneCost('');
      setInlineMsg({ text: 'Milestone added.' });
      await invalidateAll();
    },
    onError: (err) => {
      void notifyError();
      setInlineMsg({
        text: err instanceof Error ? err.message : 'Failed to create milestone.',
        isError: true,
      });
    },
  });

  const invoiceMilestoneMutation = useMutation({
    mutationFn: (milestoneId: string) => hrmsApi.createMilestoneInvoice(projectId, milestoneId),
    onSuccess: async () => {
      void notifySuccess();
      setInlineMsg({ text: 'Invoice drafted & posted to Finance Ledger.' });
      await invalidateAll();
    },
    onError: (err) => {
      void notifyError();
      setInlineMsg({
        text: err instanceof Error ? err.message : 'Unable to invoice milestone.',
        isError: true,
      });
    },
  });

  const createSprintMutation = useMutation({
    mutationFn: () => hrmsApi.createProjectSprint(projectId, { name: sprintName.trim(), velocityTarget: 20 }),
    onSuccess: async () => {
      void notifySuccess();
      setSprintName('');
      setInlineMsg({ text: 'Sprint planned.' });
      await queryClient.invalidateQueries({ queryKey: ['mobile-project-sprints', projectId] });
    },
    onError: (err) => {
      void notifyError();
      setInlineMsg({
        text: err instanceof Error ? err.message : 'Failed to create sprint.',
        isError: true,
      });
    },
  });

  const createRiskMutation = useMutation({
    mutationFn: () =>
      hrmsApi.createProjectRisk(projectId, {
        title: riskTitle.trim(),
        type: raidType,
        severity: riskSeverity,
      }),
    onSuccess: async () => {
      void notifySuccess();
      setRiskTitle('');
      setInlineMsg({ text: `${raidType.toUpperCase()} entry logged.` });
      await queryClient.invalidateQueries({ queryKey: ['mobile-project-risks', projectId] });
    },
    onError: (err) => {
      void notifyError();
      setInlineMsg({
        text: err instanceof Error ? err.message : 'Failed to log RAID entry.',
        isError: true,
      });
    },
  });

  const uploadFileMutation = useMutation({
    mutationFn: async () => {
      const picked = await pickProofAttachment();
      if (!picked) return null;
      return hrmsApi.uploadProjectFile(projectId, {
        uri: picked.uri || picked.dataUrl,
        name: picked.name || `project-file-${Date.now()}`,
        type: picked.mimeType,
      });
    },
    onSuccess: async (res) => {
      if (!res) return;
      void notifySuccess();
      setInlineMsg({ text: 'Project file uploaded successfully.' });
      await queryClient.invalidateQueries({ queryKey: ['mobile-project-files', projectId] });
    },
    onError: (err) => {
      void notifyError();
      setInlineMsg({
        text: err instanceof Error ? err.message : 'Unable to upload project file.',
        isError: true,
      });
    },
  });

  const inviteMemberMutation = useMutation({
    mutationFn: () =>
      hrmsApi.inviteProjectMember(projectId, {
        email: inviteEmail.trim(),
        accessLevel: 'can_edit',
      }),
    onSuccess: async () => {
      void notifySuccess();
      setInviteEmail('');
      setInlineMsg({ text: 'Member invited to project.' });
      await invalidateAll();
    },
    onError: (err) => {
      void notifyError();
      setInlineMsg({
        text: err instanceof Error ? err.message : 'Member invite failed.',
        isError: true,
      });
    },
  });

  const postDiscussionMutation = useMutation({
    mutationFn: () => hrmsApi.postProjectDiscussion(projectId, discussionMsg.trim()),
    onSuccess: async () => {
      void notifySuccess();
      setDiscussionMsg('');
      await queryClient.invalidateQueries({ queryKey: ['mobile-project-discussions', projectId] });
    },
    onError: (err) => {
      void notifyError();
      setInlineMsg({
        text: err instanceof Error ? err.message : 'Failed to send message.',
        isError: true,
      });
    },
  });

  const project = detailQuery.data?.project;
  const tasks = detailQuery.data?.tasks || [];
  const milestones = detailQuery.data?.milestones || [];
  const canEdit = detailQuery.data?.myAccessLevel !== 'can_view';

  const visibleTasks = useMemo(() => {
    if (statusFilter === 'all') return tasks;
    return tasks.filter((t) => {
      const s = (t.status || 'todo').toLowerCase();
      if (statusFilter === 'done') return s === 'done' || s === 'completed';
      if (statusFilter === 'in_progress') return s === 'in_progress' || s === 'review' || s === 'active';
      return s !== 'done' && s !== 'completed' && s !== 'in_progress' && s !== 'review';
    });
  }, [statusFilter, tasks]);

  const progressPct = Math.max(0, Math.min(100, Math.round(Number(project?.progress || 0))));

  const handleShareLink = async () => {
    if (!project?.shareToken) return;
    void impactLight();
    await Share.share({
      title: project.name,
      message: `Track live progress for ${project.name}: /share/project/${project.shareToken}`,
    }).catch(() => {});
  };

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: project?.name || 'Project Workspace' }} />
      {canEdit ? (
        <HeaderToolbar
          placement="right"
          items={[
            ...(!isPersonal && project
              ? [
                  {
                    key: 'email-project',
                    icon: 'envelope' as const,
                    accessibilityLabel: 'Email Project Update',
                    onPress: () => setEmailProjectOpen(true),
                  },
                  {
                    key: 'edit-project',
                    icon: 'pencil' as const,
                    accessibilityLabel: 'Edit Project',
                    onPress: () =>
                      router.push(`/sheets/create-project?projectId=${encodeURIComponent(projectId)}` as never),
                  },
                ]
              : []),
            {
              key: 'add-task',
              icon: 'plus',
              accessibilityLabel: 'New Project Task',
              onPress: () =>
                router.push(
                  `/sheets/create-task?projectId=${encodeURIComponent(projectId)}&projectName=${encodeURIComponent(
                    project?.name || 'Project'
                  )}` as never
                ),
            },
          ]}
        />
      ) : null}

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={detailQuery.isRefetching}
            onRefresh={() => void detailQuery.refetch()}
            tintColor={theme.brandPrimary}
          />
        }
      >
        {detailQuery.isLoading ? (
          <ApprovalCardSkeleton count={4} />
        ) : detailQuery.isError ? (
          <ErrorState
            message="Unable to load project workspace details."
            onRetry={() => void detailQuery.refetch()}
          />
        ) : (
          <>
            <SharedElementDestination tag={`project-${projectId}`}>
              <AppCard padding={16} style={styles.heroCard}>
                <View style={styles.heroHeader}>
                  <View style={styles.flex}>
                    <AppText variant="h2" numberOfLines={2}>
                      {project?.name || 'Project Workspace'}
                    </AppText>
                    <AppText variant="caption" color={theme.textSecondary}>
                      {project?.clientName || 'Internal Workspace'} · Due{' '}
                      {project?.dueDate ? formatShortDate(project.dueDate) : 'TBD'}
                    </AppText>
                  </View>
                  <AppBadge
                    label={(project?.healthStatus || 'on_track').replace('_', ' ').toUpperCase()}
                    tone={healthTone(project?.healthStatus)}
                  />
                </View>

                <View style={styles.heroStats}>
                  <View style={styles.statCell}>
                    <RollingNumber value={progressPct} suffix="%" variant="h2" color={theme.brandPrimary} />
                    <AppText variant="micro" color={theme.textMuted}>
                      Completion
                    </AppText>
                  </View>
                  <View style={styles.statCell}>
                    <RollingNumber
                      value={Number(project?.budget || 0)}
                      prefix="₹"
                      variant="h2"
                      color={theme.accentInfo}
                    />
                    <AppText variant="micro" color={theme.textMuted}>
                      Budget
                    </AppText>
                  </View>
                  <View style={styles.statCell}>
                    <RollingNumber value={tasks.length} variant="h2" color={theme.textPrimary} />
                    <AppText variant="micro" color={theme.textMuted}>
                      Total Tasks
                    </AppText>
                  </View>
                </View>

                {project?.shareToken && !isPersonal ? (
                  <Pressable
                    onPress={() => void handleShareLink()}
                    style={[styles.shareRow, { backgroundColor: theme.bgSurfaceAlt }]}
                  >
                    <AppSymbol name="link" size={14} color={theme.accentInfo} weight="semibold" />
                    <AppText variant="captionSemiBold" color={theme.accentInfo}>
                      Share Live Client Status Link
                    </AppText>
                  </Pressable>
                ) : null}
              </AppCard>
            </SharedElementDestination>

            {inlineMsg ? (
              <AppCard
                padding={12}
                style={{
                  backgroundColor: inlineMsg.isError ? theme.bgDangerSoft : theme.bgSuccessSoft,
                  borderColor: inlineMsg.isError ? theme.danger : theme.success,
                  borderWidth: StyleSheet.hairlineWidth,
                }}
              >
                <AppText
                  variant="captionSemiBold"
                  color={inlineMsg.isError ? theme.danger : theme.success}
                >
                  {inlineMsg.text}
                </AppText>
              </AppCard>
            ) : null}

            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <MorphSegmentedControl
                options={isPersonal ? TABS.slice(0, 2) : TABS}
                value={tab}
                onChange={(val) => {
                  impactLight();
                  setInlineMsg(null);
                  setTab(val);
                }}
                style={{ minWidth: compactMinSegWidth }}
              />
            </ScrollView>

            {/* TASKS KANBAN / LIST */}
            {tab === 'tasks' ? (
              <View style={styles.sectionGap}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {(
                    [
                      ['all', `All (${tasks.length})`],
                      ['todo', 'To Do'],
                      ['in_progress', 'In Progress'],
                      ['done', 'Done'],
                    ] as const
                  ).map(([k, lbl]) => {
                    const active = statusFilter === k;
                    return (
                      <Pressable
                        key={k}
                        onPress={() => {
                          impactLight();
                          setStatusFilter(k);
                        }}
                        style={[
                          styles.filterPill,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                          {lbl}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {visibleTasks.length === 0 ? (
                  <EmptyState
                    compact
                    illustration="assignments"
                    title="No Tasks in View"
                    message="Create a task using the + button above to kick off delivery."
                    actionLabel={canEdit ? 'New Task' : undefined}
                    onAction={
                      canEdit
                        ? () =>
                            router.push(
                              `/sheets/create-task?projectId=${encodeURIComponent(projectId)}&projectName=${encodeURIComponent(
                                project?.name || 'Project'
                              )}` as never
                            )
                        : undefined
                    }
                  />
                ) : (
                  visibleTasks.map((task, idx) => {
                    const nextSt = nextWorkflowStatus(task.status);
                    const blockerCount = Array.isArray(task.blockedByTaskIds)
                      ? task.blockedByTaskIds.length
                      : 0;
                    const assigneeText =
                      task.assignees?.[0]?.name || task.assignee || 'Unassigned';

                    return (
                      <StaggerReveal key={task.id} index={Math.min(idx, 8)}>
                        <SpringDraggableCard
                          onSwipeRight={
                            nextSt && canEdit
                              ? () => advanceTaskMutation.mutate({ task, nextStatus: nextSt })
                              : undefined
                          }
                        >
                          <Pressable
                            testID={`project-task-row-${task.id}`}
                            onPress={() =>
                              router.push(
                                `/sheets/task-detail?projectId=${encodeURIComponent(
                                  projectId
                                )}&taskId=${encodeURIComponent(task.id)}` as never
                              )
                            }
                            style={({ pressed }) => [
                              styles.taskCard,
                              {
                                backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgSurface,
                                borderColor: theme.border,
                              },
                            ]}
                          >
                            <View style={styles.taskTop}>
                              <AppBadge
                                label={task.taskKey || 'TSK'}
                                tone="neutral"
                              />
                              <AppBadge
                                label={(task.priority || 'MEDIUM').toUpperCase()}
                                tone={priorityTone(task.priority)}
                              />
                              <AppBadge
                                label={(task.status || 'todo').replace('_', ' ').toUpperCase()}
                                tone={
                                  task.status === 'done'
                                    ? 'success'
                                    : task.status === 'in_progress'
                                      ? 'violet'
                                      : 'neutral'
                                }
                              />
                              {blockerCount > 0 ? (
                                <AppBadge label={`${blockerCount} BLOCKER`} tone="danger" />
                              ) : null}
                            </View>

                            <AppText variant="bodySemiBold">{task.title}</AppText>

                            <View style={styles.taskFooter}>
                              <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                                {assigneeText}
                                {task.dueDate ? ` · Due ${formatShortDate(task.dueDate)}` : ''}
                              </AppText>
                              {nextSt && canEdit ? (
                                <AppText variant="micro" color={theme.brandPrimary}>
                                  Swipe → {nextSt === 'done' ? 'Done' : 'Start'}
                                </AppText>
                              ) : null}
                            </View>
                          </Pressable>
                        </SpringDraggableCard>
                      </StaggerReveal>
                    );
                  })
                )}
              </View>
            ) : null}

            {/* OVERVIEW & MILESTONES */}
            {tab === 'overview' ? (
              <View style={styles.sectionGap}>
                <GroupedSection header="Project Brief" disableViewToggle>
                  <GroupedRow
                    title="Description"
                    subtitle={project?.description || 'No project brief provided.'}
                  />
                  <GroupedRow
                    title="Health Summary"
                    subtitle={project?.healthSummary || 'Status tracking active.'}
                    isLast
                  />
                </GroupedSection>

                {!isPersonal ? (
                  <>
                    <GroupedSection header="Milestones & Invoicing">
                      {milestones.length === 0 ? (
                        <EmptyState
                          compact
                          illustration="assignments"
                          title="No Milestones Yet"
                          message="Add billing or delivery milestones below."
                        />
                      ) : (
                        milestones.map((m, idx) => (
                          <GroupedRow
                            key={m.id}
                            title={m.title}
                            subtitle={`₹${Number(m.cost || 0).toLocaleString('en-IN')} · ${
                              m.status || 'pending'
                            }${m.dueDate ? ` · ${formatShortDate(m.dueDate)}` : ''}`}
                            trailing={
                              m.saleId ? (
                                <AppBadge label="INVOICED" tone="success" />
                              ) : canEdit && Number(m.cost || 0) > 0 ? (
                                <AppButton
                                  label="Invoice"
                                  variant="soft"
                                  onPress={() => invoiceMilestoneMutation.mutate(m.id)}
                                  style={{ paddingHorizontal: 12, minHeight: 36 }}
                                />
                              ) : (
                                <AppBadge label={String(m.status || 'OPEN').toUpperCase()} tone="info" />
                              )
                            }
                            isLast={idx === milestones.length - 1}
                          />
                        ))
                      )}
                    </GroupedSection>

                    {canEdit ? (
                      <AppCard padding={14} style={styles.sectionGap}>
                        <AppText variant="captionSemiBold">Add Milestone</AppText>
                        <View style={styles.rowGap}>
                          <TextInput
                            value={milestoneTitle}
                            onChangeText={setMilestoneTitle}
                            placeholder="Milestone title"
                            placeholderTextColor={theme.textMuted}
                            autoComplete="off"
                            textContentType="none"
                            autoCapitalize="sentences"
                            returnKeyType="next"
                            style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                          />
                          <TextInput
                            value={milestoneCost}
                            onChangeText={setMilestoneCost}
                            placeholder="₹ Cost"
                            placeholderTextColor={theme.textMuted}
                            autoComplete="off"
                            textContentType="none"
                            keyboardType="numeric"
                            returnKeyType="done"
                            style={[styles.input, { width: 100, backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                          />
                        </View>
                        <AppButton
                          label={createMilestoneMutation.isPending ? 'Adding...' : 'Add Milestone'}
                          disabled={!milestoneTitle.trim() || createMilestoneMutation.isPending}
                          onPress={() => createMilestoneMutation.mutate()}
                        />
                      </AppCard>
                    ) : null}
                  </>
                ) : null}
              </View>
            ) : null}

            {/* SPRINTS */}
            {tab === 'sprints' ? (
              <View style={styles.sectionGap}>
                {sprintsQuery.isLoading ? (
                  <ApprovalCardSkeleton count={2} />
                ) : (sprintsQuery.data || []).length === 0 ? (
                  <EmptyState
                    compact
                    illustration="pipelines"
                    title="No Sprints Planned"
                    message="Create a sprint to organize delivery iterations and velocity."
                  />
                ) : (
                  (sprintsQuery.data || []).map((sp) => (
                    <AppCard key={sp.id} padding={14} style={styles.sectionGap}>
                      <View style={styles.heroHeader}>
                        <View style={styles.flex}>
                          <AppText variant="cardTitle">{sp.name}</AppText>
                          <AppText variant="caption" color={theme.textSecondary}>
                            {sp.doneCount || 0}/{sp.taskCount || 0} tasks · {sp.completedPoints || 0}/
                            {sp.totalPoints || 0} pts
                          </AppText>
                        </View>
                        <AppBadge
                          label={sp.status.toUpperCase()}
                          tone={
                            sp.status === 'active'
                              ? 'success'
                              : sp.status === 'completed'
                                ? 'info'
                                : 'neutral'
                          }
                        />
                      </View>
                      {canEdit && sp.status !== 'completed' ? (
                        <MorphActionButton
                          state={sprintActionBtn}
                          idleLabel={sp.status === 'planning' ? 'Start Sprint' : 'Complete Sprint'}
                          loadingLabel="Updating..."
                          successLabel="Updated"
                          onPress={async () => {
                            try {
                              setSprintActionBtn('loading');
                              if (sp.status === 'planning') {
                                await hrmsApi.startProjectSprint(projectId, sp.id);
                              } else {
                                await hrmsApi.completeProjectSprint(projectId, sp.id);
                              }
                              setSprintActionBtn('success');
                              void notifySuccess();
                              await queryClient.invalidateQueries({
                                queryKey: ['mobile-project-sprints', projectId],
                              });
                              setTimeout(() => setSprintActionBtn('idle'), 900);
                            } catch {
                              setSprintActionBtn('error');
                              void notifyError();
                            }
                          }}
                        />
                      ) : null}
                    </AppCard>
                  ))
                )}

                {canEdit ? (
                  <AppCard padding={14} style={styles.sectionGap}>
                    <AppText variant="captionSemiBold">New Sprint</AppText>
                    <View style={styles.rowGap}>
                      <TextInput
                        value={sprintName}
                        onChangeText={setSprintName}
                        placeholder="Sprint name (e.g. Sprint 4)"
                        placeholderTextColor={theme.textMuted}
                        autoComplete="off"
                        textContentType="none"
                        autoCapitalize="words"
                        returnKeyType="done"
                        style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                      />
                      <AppButton
                        label="Add"
                        disabled={!sprintName.trim() || createSprintMutation.isPending}
                        onPress={() => createSprintMutation.mutate()}
                        style={{ paddingHorizontal: 14, minHeight: 40 }}
                      />
                    </View>
                  </AppCard>
                ) : null}
              </View>
            ) : null}

            {/* RAID LOG */}
            {tab === 'risks' ? (
              <View style={styles.sectionGap}>
                {risksQuery.isLoading ? (
                  <ApprovalCardSkeleton count={2} />
                ) : (risksQuery.data || []).length === 0 ? (
                  <EmptyState
                    compact
                    illustration="alerts"
                    title="No RAID Entries"
                    message="Log project risks, blockers, assumptions, or external dependencies."
                  />
                ) : (
                  <GroupedSection header="Risks, Issues & Dependencies">
                    {(risksQuery.data || []).map((r, idx) => (
                      <GroupedRow
                        key={r.id}
                        title={r.title}
                        subtitle={`${r.type.toUpperCase()} · ${r.status.toUpperCase()}${
                          r.mitigation ? ` · ${r.mitigation}` : ''
                        }`}
                        trailing={
                          <AppBadge
                            label={r.severity.toUpperCase()}
                            tone={priorityTone(r.severity)}
                          />
                        }
                        isLast={idx === (risksQuery.data || []).length - 1}
                      />
                    ))}
                  </GroupedSection>
                )}

                {canEdit ? (
                  <AppCard padding={14} style={styles.sectionGap}>
                    <AppText variant="captionSemiBold">Log RAID Item</AppText>
                    <View style={styles.chipRow}>
                      {(['risk', 'assumption', 'issue', 'dependency'] as const).map((rt) => (
                        <Pressable
                          key={rt}
                          onPress={() => setRaidType(rt)}
                          style={[
                            styles.filterPill,
                            {
                              backgroundColor: raidType === rt ? theme.accentInfo : theme.bgCanvas,
                              borderColor: raidType === rt ? theme.accentInfo : theme.border,
                            },
                          ]}
                        >
                          <AppText
                            variant="micro"
                            color={raidType === rt ? theme.textOnBrand : theme.textSecondary}
                          >
                            {rt.toUpperCase()}
                          </AppText>
                        </Pressable>
                      ))}
                    </View>
                    <TextInput
                      value={riskTitle}
                      onChangeText={setRiskTitle}
                      placeholder={`Describe ${raidType} details...`}
                      placeholderTextColor={theme.textMuted}
                      autoComplete="off"
                      textContentType="none"
                      autoCapitalize="sentences"
                      returnKeyType="done"
                      style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                    />
                    <View style={styles.chipRow}>
                      {(['low', 'medium', 'high'] as const).map((sev) => (
                        <Pressable
                          key={sev}
                          onPress={() => setRiskSeverity(sev)}
                          style={[
                            styles.filterPill,
                            {
                              backgroundColor:
                                riskSeverity === sev ? theme.brandPrimary : theme.bgCanvas,
                              borderColor:
                                riskSeverity === sev ? theme.brandPrimary : theme.border,
                            },
                          ]}
                        >
                          <AppText
                            variant="micro"
                            color={riskSeverity === sev ? theme.textOnBrand : theme.textSecondary}
                          >
                            {sev.toUpperCase()}
                          </AppText>
                        </Pressable>
                      ))}
                    </View>
                    <AppButton
                      label={createRiskMutation.isPending ? 'Logging...' : 'Add RAID Entry'}
                      disabled={!riskTitle.trim() || createRiskMutation.isPending}
                      onPress={() => createRiskMutation.mutate()}
                    />
                  </AppCard>
                ) : null}
              </View>
            ) : null}

            {/* TEAM & FILES */}
            {tab === 'team' ? (
              <View style={styles.sectionGap}>
                <GroupedSection header="Project Members">
                  {(project?.members || []).length === 0 ? (
                    <EmptyState
                      compact
                      illustration="teams"
                      title="No Members Invited"
                      message="Invite team members below to collaborate on this workspace."
                    />
                  ) : (
                    (project?.members || []).map((m, idx) => (
                      <GroupedRow
                        key={m.id}
                        title={m.name}
                        subtitle={m.email}
                        trailing={
                          <AppBadge
                            label={m.accessLevel === 'can_edit' ? 'EDITOR' : 'VIEWER'}
                            tone={m.accessLevel === 'can_edit' ? 'success' : 'neutral'}
                          />
                        }
                        isLast={idx === (project?.members || []).length - 1}
                      />
                    ))
                  )}
                </GroupedSection>

                {canEdit ? (
                  <AppCard padding={14} style={styles.sectionGap}>
                    <AppText variant="captionSemiBold">Invite Organization Teammate</AppText>
                    <View style={styles.rowGap}>
                      <TextInput
                        value={inviteEmail}
                        onChangeText={setInviteEmail}
                        placeholder="colleague@company.com"
                        placeholderTextColor={theme.textMuted}
                        autoComplete="email"
                        textContentType="emailAddress"
                        keyboardType="email-address"
                        autoCapitalize="none"
                        returnKeyType="done"
                        style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                      />
                      <AppButton
                        label="Invite"
                        disabled={!inviteEmail.trim() || inviteMemberMutation.isPending}
                        onPress={() => inviteMemberMutation.mutate()}
                        style={{ paddingHorizontal: 14, minHeight: 40 }}
                      />
                    </View>
                  </AppCard>
                ) : null}

                <GroupedSection header="Project Files">
                  {canEdit ? (
                    <GroupedRow>
                      <AppButton
                        label={uploadFileMutation.isPending ? 'Uploading File...' : 'Upload Project File'}
                        variant="outline"
                        loading={uploadFileMutation.isPending}
                        onPress={() => uploadFileMutation.mutate()}
                      />
                    </GroupedRow>
                  ) : null}
                  {(filesQuery.data || []).length === 0 ? (
                    <EmptyState
                      compact
                      illustration="folder"
                      title="No Files Uploaded"
                      message="Upload deliverables or attachments directly above."
                    />
                  ) : (
                    (filesQuery.data || []).map((f, idx) => (
                      <GroupedRow
                        key={f.id}
                        title={f.name}
                        subtitle={`${f.uploadedBy || 'Member'} · ${
                          f.sizeBytes > 0 ? `${Math.round(f.sizeBytes / 1024)} KB` : 'File'
                        }`}
                        onPress={
                          f.url
                            ? () =>
                                f.url!.startsWith('/api/')
                                  ? void downloadAuthenticatedFile(f.url!, f.name)
                                  : undefined
                            : undefined
                        }
                        leading={
                          <CanonicalFileIcon
                            kind={resolveCanonicalFileKind(f.name) || 'doc'}
                            size={22}
                          />
                        }
                        isLast={idx === (filesQuery.data || []).length - 1}
                      />
                    ))
                  )}
                </GroupedSection>
              </View>
            ) : null}

            {/* PROJECT MEETINGS */}
            {tab === 'meetings' ? (
              <View style={styles.sectionGap}>
                <AppCard padding={14} style={styles.sectionGap}>
                  <AppText variant="cardTitle">Schedule Project Sync / Video Meeting</AppText>
                  <TextInput
                    value={meetingTitle}
                    onChangeText={setMeetingTitle}
                    placeholder={`${project?.name || 'Project'} Standup / Review`}
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                  />
                  <MobileMeetingAddonSelector
                    title={meetingTitle.trim() || `${project?.name || 'Project'} Meeting`}
                    startIso={defaultMeetingStartIso}
                    durationMinutes={45}
                    meetingLink={meetingLink}
                    onMeetingLinkChange={setMeetingLink}
                    externalGuests={meetingGuests}
                    onExternalGuestsChange={setMeetingGuests}
                    sourceModule="projects"
                    controls={meetingControls}
                    onControlsChange={setMeetingControls}
                    onProvisioned={(room) => {
                      if (room.joinUrl) {
                        setInlineMsg({
                          text: `${room.providerName || 'Video'} meeting ready: ${room.joinUrl}`,
                        });
                      }
                    }}
                  />
                </AppCard>
              </View>
            ) : null}

            {/* DISCUSSIONS */}
            {tab === 'discussions' ? (
              <View style={styles.sectionGap}>
                <GroupedSection header="Team Discussions">
                  {(discussionsQuery.data || []).length === 0 ? (
                    <EmptyState
                      compact
                      illustration="chat"
                      title="No Messages Yet"
                      message="Start a discussion thread with project collaborators."
                    />
                  ) : (
                    (discussionsQuery.data || []).map((d, idx) => (
                      <GroupedRow
                        key={d.id}
                        title={d.authorName}
                        subtitle={d.content}
                        isLast={idx === (discussionsQuery.data || []).length - 1}
                      />
                    ))
                  )}
                </GroupedSection>

                {canEdit ? (
                  <AppCard padding={14} style={styles.sectionGap}>
                    <View style={styles.rowGap}>
                      <TextInput
                        value={discussionMsg}
                        onChangeText={setDiscussionMsg}
                        placeholder="Write a project update..."
                        placeholderTextColor={theme.textMuted}
                        autoComplete="off"
                        textContentType="none"
                        autoCapitalize="sentences"
                        returnKeyType="send"
                        onSubmitEditing={() => {
                          if (discussionMsg.trim()) postDiscussionMutation.mutate();
                        }}
                        style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                      />
                      <AppButton
                        label="Send"
                        disabled={!discussionMsg.trim() || postDiscussionMutation.isPending}
                        onPress={() => postDiscussionMutation.mutate()}
                        style={{ paddingHorizontal: 14, minHeight: 40 }}
                      />
                    </View>
                  </AppCard>
                ) : null}
              </View>
            ) : null}
          </>
        )}
      </KeyboardAwareScrollView>

      {!isPersonal && project ? (
        <ModuleEmailModal
          visible={emailProjectOpen}
          onClose={() => setEmailProjectOpen(false)}
          module="projects"
          title={`Email Update — ${project.name}`}
          description="Send a project status update using your Projects routing or Default Mail."
          defaultSubject={`Project Update: ${project.name}`}
          defaultBody={`Hello,\n\nHere is an update on project "${project.name}" (${progressPct}% complete).`}
          sourceResourceId={project.id}
          endpoint={`/api/projects/${encodeURIComponent(project.id)}/send-update`}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 40, gap: 14 },
  heroCard: { gap: 12 },
  heroHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  heroStats: { flexDirection: 'row', gap: 10, paddingTop: 4 },
  statCell: { flex: 1, alignItems: 'center', gap: 2 },
  shareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
  },
  sectionGap: { gap: 12 },
  chipRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  filterPill: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  taskCard: {
    padding: 14,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  taskTop: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  taskFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  rowGap: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  input: {
    height: 46,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
});
