import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatShortDate } from '@/components/ess/helpers';
import { ModuleEmailModal } from '@/components/email/ModuleEmailModal';
import {
  AddProjectMemberSheet,
  ProjectActivityFeedView,
  ProjectGanttTimelineView,
  ProjectHealthView,
  ProjectKanbanBoardView,
  ProjectListAccordionView,
  ProjectSettingsSheet,
  resolveProjectColumns,
} from '@/components/projects/project-workspace-tabs';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  type MorphSegmentOption,
  SharedElementDestination,
} from '@/components/ui/motion-primitives';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { ErrorState } from '@/components/ui/state-view';
import { showErrorToast, showSuccessToast, showUndoToast } from '@/components/ui/toast-host';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi, type MobileProjectTask } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

type WorkspaceTab = 'list' | 'board' | 'timeline' | 'activity' | 'health';

const FIVE_TABS: readonly MorphSegmentOption<WorkspaceTab>[] = [
  { value: 'list', label: 'List', icon: 'list.bullet' },
  { value: 'board', label: 'Board', icon: 'kanban' },
  { value: 'timeline', label: 'Timeline', icon: 'calendar' },
  { value: 'activity', label: 'Activity', icon: 'clock' },
  { value: 'health', label: 'Health', icon: 'chart.line.uptrend' },
];

function mapLegacyInitialTab(raw?: string): WorkspaceTab {
  if (raw === 'board' || raw === 'timeline' || raw === 'activity' || raw === 'health') return raw;
  if (raw === 'risks') return 'health';
  if (raw === 'overview' || raw === 'sprints') return 'timeline';
  if (raw === 'discussions' || raw === 'team') return 'activity';
  return 'list';
}

export default function ProjectWorkspaceDetailScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { id, tab: initialTab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const projectId = decodeURIComponent(String(id || ''));
  const isPersonal = projectId === 'my-workspace-tasks';

  const [tab, setTab] = useState<WorkspaceTab>(() => mapLegacyInitialTab(initialTab));
  const [activityPerson, setActivityPerson] = useState('all');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [emailProjectOpen, setEmailProjectOpen] = useState(false);

  const detailQuery = useQuery({
    queryKey: ['mobile-project-detail', projectId],
    queryFn: () => hrmsApi.getMobileProjectDetail(projectId),
    enabled: Boolean(projectId),
  });

  const activityQuery = useQuery({
    queryKey: ['mobile-project-activity', projectId, activityPerson],
    queryFn: () => hrmsApi.getProjectActivity(projectId, activityPerson),
    enabled: Boolean(projectId && !isPersonal && tab === 'activity'),
  });

  const healthQuery = useQuery({
    queryKey: ['mobile-project-health', projectId],
    queryFn: () => hrmsApi.getProjectHealth(projectId),
    enabled: Boolean(projectId && !isPersonal && tab === 'health'),
  });

  const risksQuery = useQuery({
    queryKey: ['mobile-project-risks', projectId],
    queryFn: () => hrmsApi.getProjectRisks(projectId),
    enabled: Boolean(projectId && !isPersonal && tab === 'health'),
  });

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['mobile-project-detail', projectId] }),
      queryClient.invalidateQueries({ queryKey: ['mobile-project-health', projectId] }),
      queryClient.invalidateQueries({ queryKey: ['mobile-project-activity', projectId] }),
      queryClient.invalidateQueries({ queryKey: ['mobile-project-risks', projectId] }),
      queryClient.invalidateQueries({ queryKey: ['mobile-projects'] }),
    ]);
  };

  const moveTaskMutation = useMutation({
    mutationFn: async ({
      task,
      nextStatus,
    }: {
      task: MobileProjectTask;
      previousStatus: string;
      nextStatus: string;
    }) => hrmsApi.updateMobileProjectTask(projectId, task.id, { status: nextStatus }),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      await invalidateAll();
      showUndoToast({
        title: `Moved to ${vars.nextStatus.replace(/_/g, ' ')}`,
        message: vars.task.title,
        undoLabel: 'Undo',
        onUndo: () => {
          void hrmsApi
            .updateMobileProjectTask(projectId, vars.task.id, { status: vars.previousStatus })
            .then(() => invalidateAll());
        },
      });
    },
    onError: (err) => {
      void notifyError();
      showErrorToast(
        'Move failed',
        err instanceof Error ? err.message : 'Unable to move task.'
      );
    },
  });

  const invoiceMilestoneMutation = useMutation({
    mutationFn: (milestoneId: string) => hrmsApi.createMilestoneInvoice(projectId, milestoneId),
    onSuccess: async () => {
      void notifySuccess();
      showSuccessToast('Invoice drafted', 'Posted to Finance Ledger.');
      await invalidateAll();
    },
    onError: (err) => {
      void notifyError();
      showErrorToast(
        'Invoice failed',
        err instanceof Error ? err.message : 'Unable to invoice milestone.'
      );
    },
  });

  const project = detailQuery.data?.project || null;
  const tasks = detailQuery.data?.tasks || [];
  const milestones = detailQuery.data?.milestones || [];
  const orgUsers = detailQuery.data?.orgUsers || [];
  const canEdit = detailQuery.data?.myAccessLevel !== 'can_view';
  const columns = useMemo(() => resolveProjectColumns(project), [project]);
  const resolvedHealth = healthQuery.data || detailQuery.data?.health || null;
  const resolvedRisks = risksQuery.data || detailQuery.data?.risks || [];
  const progressPct = Math.max(0, Math.min(100, Math.round(Number(project?.progress || 0))));

  const handleOpenTask = (task: MobileProjectTask) => {
    router.push(
      `/sheets/task-detail?projectId=${encodeURIComponent(projectId)}&taskId=${encodeURIComponent(
        task.id
      )}` as never
    );
  };

  const handleCreateInColumn = (statusKey: string) => {
    router.push(
      `/sheets/create-task?projectId=${encodeURIComponent(projectId)}&projectName=${encodeURIComponent(
        project?.name || 'Project'
      )}&status=${encodeURIComponent(statusKey)}` as never
    );
  };

  const handleMoveTask = (task: MobileProjectTask, nextStatus: string) => {
    moveTaskMutation.mutate({
      task,
      previousStatus: String(task.status || 'todo'),
      nextStatus,
    });
  };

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
      {/* Keep nav bar title minimal so long project names never collide with top-right icons (Project detail — List.png) */}
      <Stack.Screen options={{ title: '' }} />
      {canEdit ? (
        <HeaderToolbar
          placement="right"
          items={[
            ...(project?.shareToken && !isPersonal
              ? [
                  {
                    key: 'share-project',
                    icon: 'square.and.arrow.up' as const,
                    accessibilityLabel: 'Share Live Client Status Link',
                    onPress: () => void handleShareLink(),
                  },
                ]
              : []),
            ...(!isPersonal && project
              ? [
                  {
                    key: 'settings-project',
                    icon: 'gear' as const,
                    accessibilityLabel: 'Project Settings',
                    onPress: () => setSettingsOpen(true),
                  },
                  {
                    key: 'email-project',
                    icon: 'envelope' as const,
                    accessibilityLabel: 'Email Project Update',
                    onPress: () => setEmailProjectOpen(true),
                  },
                ]
              : []),
            {
              key: 'add-task',
              icon: 'plus',
              accessibilityLabel: 'New Project Task',
              onPress: () => handleCreateInColumn('todo'),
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
            onRefresh={() => void invalidateAll()}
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
            {/* Reference Project detail — List.png Hero Header */}
            <SharedElementDestination tag={`project-${projectId}`}>
              <View style={styles.refHeroBlock}>
                <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                  {`${project?.clientName || 'Internal Workspace'} · Client project`}
                </AppText>

                <AppText variant="h1" color={theme.textPrimary} numberOfLines={2}>
                  {project?.name || 'Project Workspace'}
                </AppText>

                {/* Status Chip + Due Date Chip + Overlapping Member Avatars */}
                <View style={styles.refMetaRow}>
                  <View style={styles.refChipGroup}>
                    <View
                      style={[
                        styles.refMetaChip,
                        { backgroundColor: theme.bgSurface, borderColor: theme.border },
                      ]}
                    >
                      <AppSymbol
                        name={
                          (resolvedHealth?.status || project?.healthStatus) === 'on_track'
                            ? 'checkmark.circle'
                            : 'exclamationmark.triangle'
                        }
                        size={13}
                        color={
                          (resolvedHealth?.status || project?.healthStatus) === 'off_track'
                            ? theme.danger
                            : (resolvedHealth?.status || project?.healthStatus) === 'at_risk'
                              ? theme.warning
                              : theme.success
                        }
                      />
                      <AppText variant="captionSemiBold" color={theme.textPrimary}>
                        {(resolvedHealth?.status || project?.healthStatus || 'on_track')
                          .replace('_', ' ')
                          .replace(/\b\w/g, (c) => c.toUpperCase())}
                      </AppText>
                    </View>

                    <View
                      style={[
                        styles.refMetaChip,
                        { backgroundColor: theme.bgSurface, borderColor: theme.border },
                      ]}
                    >
                      <AppSymbol name="calendar" size={13} color={theme.textSecondary} />
                      <AppText variant="captionSemiBold" color={theme.textPrimary}>
                        {`Due ${project?.dueDate ? formatShortDate(project.dueDate) : 'TBD'}`}
                      </AppText>
                    </View>
                  </View>

                  <View style={styles.avatarStack}>
                    {(project?.members && project.members.length > 0
                      ? project.members
                      : [{ name: 'Lead' }, { name: 'PM' }]
                    )
                      .slice(0, 4)
                      .map((m, idx) => (
                        <View
                          key={`${m.name || 'm'}-${idx}`}
                          style={[
                            styles.avatarBubble,
                            {
                              backgroundColor:
                                idx === 0
                                  ? '#D1FAE5'
                                  : idx === 1
                                    ? '#DBEAFE'
                                    : idx === 2
                                      ? '#FEF3C7'
                                      : '#EDE9FE',
                              borderColor: theme.bgCanvas,
                              marginLeft: idx === 0 ? 0 : -8,
                            },
                          ]}
                        >
                          <AppText variant="micro" color="#111827">
                            {String(m.name || 'M').slice(0, 1).toUpperCase()}
                          </AppText>
                        </View>
                      ))}
                  </View>
                </View>

                {/* Full-width Linear Progress Track + Right Percentage */}
                <View style={styles.progressBarRow}>
                  <View style={[styles.progressBarTrack, { backgroundColor: theme.bgSurfaceAlt }]}>
                    <View
                      style={[
                        styles.progressBarFill,
                        {
                          width: `${progressPct}%`,
                          backgroundColor:
                            (resolvedHealth?.status || project?.healthStatus) === 'at_risk'
                              ? theme.warning
                              : theme.brandPrimary,
                        },
                      ]}
                    />
                  </View>
                  <AppText variant="captionSemiBold" color={theme.textPrimary} tabular>
                    {`${progressPct}%`}
                  </AppText>
                </View>

                {/* Inline Amber Risk Alert Banner with "See fix" (Reference Project detail — List.png) */}
                {!isPersonal &&
                (resolvedRisks.length > 0 ||
                  (resolvedHealth?.status || project?.healthStatus) === 'at_risk' ||
                  (resolvedHealth?.status || project?.healthStatus) === 'off_track') ? (
                  <Pressable
                    testID="project-risk-alert-banner"
                    accessibilityRole="button"
                    onPress={() => {
                      impactLight();
                      setTab('health');
                    }}
                    style={[
                      styles.riskAlertBanner,
                      { backgroundColor: theme.bgWarningSoft, borderColor: theme.warning },
                    ]}
                  >
                    <AppSymbol name="exclamationmark.triangle" size={16} color={theme.warning} filled />
                    <AppText
                      variant="captionSemiBold"
                      color={theme.textPrimary}
                      style={styles.flex}
                      numberOfLines={1}
                    >
                      {resolvedRisks[0]?.title ||
                        `Health score ${resolvedHealth?.score ?? 70}/100 · Attention required`}
                    </AppText>
                    <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                      See fix
                    </AppText>
                  </Pressable>
                ) : null}
              </View>
            </SharedElementDestination>

            {/* Unclipped 5-Tab Pill Switcher (Reference Project detail — List.png) */}
            <ScrollView
              testID="project-5tab-switcher"
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.pillTabRow}
            >
              {(isPersonal ? FIVE_TABS.slice(0, 2) : FIVE_TABS).map((opt) => {
                const active = tab === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      impactLight();
                      setTab(opt.value);
                    }}
                    style={[
                      styles.pillTabItem,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={active ? '#FFFFFF' : theme.textPrimary}
                    >
                      {opt.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </ScrollView>

            {tab === 'list' ? (
              <ProjectListAccordionView
                columns={columns}
                tasks={tasks}
                canEdit={canEdit}
                onOpenTask={handleOpenTask}
                onMoveTask={handleMoveTask}
                onCreateInColumn={handleCreateInColumn}
              />
            ) : null}

            {tab === 'board' ? (
              <ProjectKanbanBoardView
                columns={columns}
                tasks={tasks}
                canEdit={canEdit}
                onOpenTask={handleOpenTask}
                onMoveTask={handleMoveTask}
                onCreateInColumn={handleCreateInColumn}
              />
            ) : null}

            {tab === 'timeline' ? (
              <ProjectGanttTimelineView
                tasks={tasks}
                milestones={milestones}
                canEdit={canEdit}
                onOpenTask={handleOpenTask}
                onInvoiceMilestone={(id) => invoiceMilestoneMutation.mutate(id)}
                onCreateMilestone={async (title, cost) => {
                  await hrmsApi.createProjectMilestone(projectId, { title, cost });
                  void notifySuccess();
                  showSuccessToast('Milestone added');
                  await invalidateAll();
                }}
              />
            ) : null}

            {tab === 'activity' ? (
              <ProjectActivityFeedView
                items={activityQuery.data?.items || []}
                actors={activityQuery.data?.actors || []}
                selectedPerson={activityPerson}
                onSelectPerson={setActivityPerson}
              />
            ) : null}

            {tab === 'health' ? (
              <ProjectHealthView
                health={resolvedHealth}
                risks={resolvedRisks}
                canEdit={canEdit}
                onLogRisk={async (payload) => {
                  await hrmsApi.createProjectRisk(projectId, payload);
                  void notifySuccess();
                  showSuccessToast('Risk logged');
                  await invalidateAll();
                }}
              />
            ) : null}
          </>
        )}
      </KeyboardAwareScrollView>

      <ProjectSettingsSheet
        visible={settingsOpen}
        project={project}
        columns={columns}
        canEdit={canEdit}
        onClose={() => setSettingsOpen(false)}
        onOpenAddMember={() => setAddMemberOpen(true)}
        onSaveMeta={async (patch) => {
          await hrmsApi.updateMobileProjectMeta(projectId, patch);
          await invalidateAll();
        }}
      />

      <AddProjectMemberSheet
        visible={addMemberOpen}
        orgUsers={orgUsers}
        existingEmails={(project?.members || []).map((m) => m.email || '').filter(Boolean)}
        onClose={() => setAddMemberOpen(false)}
        onAddMembers={async (emails, accessLevel) => {
          for (const email of emails) {
            await hrmsApi.inviteProjectMember(projectId, { email, accessLevel });
          }
          void notifySuccess();
          showSuccessToast('Members added', `${emails.length} teammate(s) invited.`);
          await invalidateAll();
        }}
      />

      {!isPersonal && project ? (
        <ModuleEmailModal
          visible={emailProjectOpen}
          onClose={() => setEmailProjectOpen(false)}
          module="projects"
          title={`Email Project ${project.name}`}
          description="Send a project status update via MasterHRMS Default Mail or your connected workspace inbox."
          defaultSubject={`Project Update: ${project.name} (${progressPct}% complete)`}
          defaultBody={`Hello,\n\nStatus update for project ${project.name}:\n• Progress: ${progressPct}%\n• Health Score: ${resolvedHealth?.score ?? 100}/100\n• Tasks: ${tasks.length}`}
          sourceResourceId={projectId}
          endpoint={`/api/projects/${encodeURIComponent(projectId)}/email-update`}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 16, paddingTop: 8, gap: 14, paddingBottom: 42 },
  refHeroBlock: { gap: 10 },
  refMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  refChipGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    flex: 1,
  },
  refMetaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  avatarStack: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarBubble: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  progressBarTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  riskAlertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1,
    marginTop: 2,
  },
  pillTabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  pillTabItem: {
    minHeight: 40,
    paddingHorizontal: 18,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
