import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Flag,
  FolderKanban,
  ListTodo,
  Plus,
  TrendingUp,
  User,
  X,
} from 'lucide-react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { AppBadge, type BadgeTone } from '@/components/ui/badge';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { ScreenHeader } from '@/components/ui/screen-header';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  hrmsApi,
  type CreateMobileProjectTaskPayload,
  type MobileProjectDetail,
  type MobileProjectSummary,
  type MobileProjectTask,
} from '@/services/hrms-api';
import { DarkTheme, LightTheme, Radius, Shadows, type ThemePalette } from '@/theme/tokens';

// ── Hoisted formatters (vercel-react-native-skills: js-hoist-intl) ──
const dueDateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const percentFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
});

type TaskStatusKey = 'todo' | 'in_progress' | 'done';
type StatusFilter = 'all' | TaskStatusKey;
type PriorityKey = 'low' | 'medium' | 'high' | 'critical';

interface NormalizedTask {
  id: string;
  projectId: string;
  taskKey: string;
  title: string;
  description: string;
  status: TaskStatusKey;
  priority: PriorityKey;
  assigneeName: string;
  dueDateLabel: string;
  isOverdue: boolean;
}

const STATUS_FILTERS: readonly { key: StatusFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'todo', label: 'To Do' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'done', label: 'Done' },
];

const PRIORITY_OPTIONS: readonly { key: PriorityKey; label: string }[] = [
  { key: 'low', label: 'Low' },
  { key: 'medium', label: 'Medium' },
  { key: 'high', label: 'High' },
  { key: 'critical', label: 'Critical' },
];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function normalizeTaskStatus(raw?: string): TaskStatusKey {
  const s = (raw || '').trim().toLowerCase();
  if (s === 'done' || s === 'completed' || s === 'closed') return 'done';
  if (
    s === 'in_progress' ||
    s === 'in-progress' ||
    s === 'in progress' ||
    s === 'doing' ||
    s === 'review' ||
    s === 'active'
  ) {
    return 'in_progress';
  }
  return 'todo';
}

function normalizePriority(raw?: string): PriorityKey {
  const p = (raw || '').trim().toLowerCase();
  if (p === 'critical' || p === 'urgent') return 'critical';
  if (p === 'high') return 'high';
  if (p === 'low') return 'low';
  return 'medium';
}

function formatDueDate(raw?: string): { label: string; isOverdue: boolean } {
  if (!raw || !raw.trim()) return { label: 'No due date', isOverdue: false };
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return { label: raw.trim(), isOverdue: false };
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  return {
    label: dueDateFormatter.format(parsed),
    isOverdue: parsed.getTime() < todayStart.getTime(),
  };
}

function resolveAssigneeName(task: MobileProjectTask): string {
  if (Array.isArray(task.assignees) && task.assignees.length > 0) {
    const names = task.assignees
      .map((a) => (typeof a?.name === 'string' ? a.name.trim() : ''))
      .filter(Boolean);
    if (names.length > 0) {
      return names.length === 1 ? names[0] : `${names[0]} +${names.length - 1}`;
    }
  }
  if (typeof task.assignee === 'string' && task.assignee.trim()) {
    return task.assignee.trim();
  }
  return 'Unassigned';
}

function normalizeProjectTask(task: MobileProjectTask, fallbackProjectId: string): NormalizedTask {
  const status = normalizeTaskStatus(task.status);
  const due = formatDueDate(task.dueDate);
  return {
    id: task.id,
    projectId: task.projectId || fallbackProjectId,
    taskKey: typeof task.taskKey === 'string' ? task.taskKey.trim() : '',
    title: typeof task.title === 'string' && task.title.trim() ? task.title.trim() : 'Untitled Task',
    description: typeof task.description === 'string' ? task.description.trim() : '',
    status,
    priority: normalizePriority(task.priority),
    assigneeName: resolveAssigneeName(task),
    dueDateLabel: due.label,
    isOverdue: status !== 'done' && due.isOverdue,
  };
}

function priorityTone(priority: PriorityKey): BadgeTone {
  switch (priority) {
    case 'critical':
      return 'danger';
    case 'high':
      return 'warning';
    case 'low':
      return 'neutral';
    case 'medium':
    default:
      return 'info';
  }
}

function priorityLabel(priority: PriorityKey): string {
  switch (priority) {
    case 'critical':
      return 'CRITICAL';
    case 'high':
      return 'HIGH';
    case 'low':
      return 'LOW';
    case 'medium':
    default:
      return 'MEDIUM';
  }
}

function statusTone(status: TaskStatusKey): BadgeTone {
  switch (status) {
    case 'done':
      return 'success';
    case 'in_progress':
      return 'violet';
    case 'todo':
    default:
      return 'neutral';
  }
}

function statusLabel(status: TaskStatusKey): string {
  switch (status) {
    case 'done':
      return 'DONE';
    case 'in_progress':
      return 'IN PROGRESS';
    case 'todo':
    default:
      return 'TO DO';
  }
}

function nextStatusFor(status: TaskStatusKey): TaskStatusKey | null {
  if (status === 'todo') return 'in_progress';
  if (status === 'in_progress') return 'done';
  return null;
}

function offsetIsoDate(daysFromToday: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function createThemeStyles(theme: ThemePalette) {
  return StyleSheet.create({
    safe: { backgroundColor: theme.bgCanvas },
    headerAction: {
      backgroundColor: theme.brandPrimary,
    },
    headerActionDisabled: {
      backgroundColor: theme.bgSurfaceAlt,
    },
    cardSurface: {
      backgroundColor: theme.bgSurface,
      borderColor: theme.border,
    },
    kpiCard: {
      backgroundColor: theme.bgSurface,
      borderColor: theme.border,
    },
    kpiIconBrand: { backgroundColor: theme.bgBrandSoft },
    kpiIconViolet: { backgroundColor: theme.bgVioletSoft },
    kpiIconSuccess: { backgroundColor: theme.bgSuccessSoft },
    kpiIconInfo: { backgroundColor: theme.bgInfoSoft },
    pillActive: {
      backgroundColor: theme.brandPrimary,
      borderColor: theme.brandPrimary,
    },
    pillInactive: {
      backgroundColor: theme.bgSurface,
      borderColor: theme.border,
    },
    filterActive: {
      backgroundColor: theme.accentInfo,
      borderColor: theme.accentInfo,
    },
    filterInactive: {
      backgroundColor: theme.bgSurface,
      borderColor: theme.border,
    },
    progressTrack: {
      backgroundColor: theme.bgSurfaceAlt,
    },
    progressFill: {
      backgroundColor: theme.brandPrimary,
    },
    taskKeyChip: {
      backgroundColor: theme.bgSurfaceAlt,
      borderColor: theme.borderSubtle,
    },
    advanceBtnStart: {
      backgroundColor: theme.bgVioletSoft,
      borderColor: theme.accentViolet,
    },
    advanceBtnComplete: {
      backgroundColor: theme.bgSuccessSoft,
      borderColor: theme.success,
    },
    donePill: {
      backgroundColor: theme.bgSuccessSoft,
      borderColor: theme.borderSubtle,
    },
    divider: {
      backgroundColor: theme.borderSubtle,
    },
    errorBanner: {
      backgroundColor: theme.bgDangerSoft,
      borderColor: theme.danger,
    },
    modalContainer: {
      backgroundColor: theme.bgCanvas,
    },
    modalHeaderBorder: {
      borderBottomColor: theme.border,
      backgroundColor: theme.bgSurface,
    },
    modalCloseBtn: {
      backgroundColor: theme.bgSurfaceAlt,
      borderColor: theme.border,
    },
    input: {
      backgroundColor: theme.bgSurface,
      color: theme.textPrimary,
      borderColor: theme.border,
    },
    presetChip: {
      backgroundColor: theme.bgSurfaceAlt,
      borderColor: theme.border,
    },
    modalFooter: {
      borderTopColor: theme.border,
      backgroundColor: theme.bgSurface,
    },
  });
}

const THEME_STYLES = {
  light: createThemeStyles(LightTheme),
  dark: createThemeStyles(DarkTheme),
} as const;

interface TaskRowProps {
  id: string;
  projectId: string;
  taskKey: string;
  title: string;
  description: string;
  status: TaskStatusKey;
  priority: PriorityKey;
  assigneeName: string;
  dueDateLabel: string;
  isOverdue: boolean;
  isAdvancing: boolean;
  themeMode: 'light' | 'dark';
  onAdvance: (projectId: string, taskId: string, nextStatus: TaskStatusKey) => void;
}

const TaskRow = React.memo(function TaskRow({
  id,
  projectId,
  taskKey,
  title,
  description,
  status,
  priority,
  assigneeName,
  dueDateLabel,
  isOverdue,
  isAdvancing,
  themeMode,
  onAdvance,
}: TaskRowProps) {
  const palette = themeMode === 'dark' ? DarkTheme : LightTheme;
  const tStyles = THEME_STYLES[themeMode];
  const nextStatus = nextStatusFor(status);

  const handlePressAdvance = useCallback(() => {
    if (!nextStatus || isAdvancing) return;
    onAdvance(projectId, id, nextStatus);
  }, [id, isAdvancing, nextStatus, onAdvance, projectId]);

  return (
    <View style={[styles.taskCard, tStyles.cardSurface, Shadows.cardSm]}>
      <View style={styles.taskTopRow}>
        <View style={styles.badgeCluster}>
          {taskKey ? (
            <View style={[styles.taskKeyChip, tStyles.taskKeyChip]}>
              <AppText variant="micro" color={palette.textSecondary} tabular>
                {taskKey}
              </AppText>
            </View>
          ) : null}
          <AppBadge label={priorityLabel(priority)} tone={priorityTone(priority)} />
        </View>
        <AppBadge label={statusLabel(status)} tone={statusTone(status)} />
      </View>

      <View style={styles.taskBody}>
        <AppText variant="cardTitle" color={palette.textPrimary} numberOfLines={2}>
          {title}
        </AppText>
        {description ? (
          <AppText variant="caption" color={palette.textSecondary} numberOfLines={2}>
            {description}
          </AppText>
        ) : null}
      </View>

      <View style={styles.metaRow}>
        <View style={styles.metaItem}>
          <User size={14} color={palette.textMuted} />
          <AppText variant="caption" color={palette.textSecondary} numberOfLines={1}>
            {assigneeName}
          </AppText>
        </View>
        <View style={styles.metaItem}>
          <Calendar size={14} color={isOverdue ? palette.danger : palette.textMuted} />
          <AppText
            variant="caption"
            color={isOverdue ? palette.danger : palette.textSecondary}
            numberOfLines={1}
          >
            {dueDateLabel}
          </AppText>
        </View>
      </View>

      <View style={[styles.divider, tStyles.divider]} />

      <View style={styles.taskFooter}>
        {nextStatus ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              nextStatus === 'in_progress'
                ? `Start task ${title}`
                : `Mark task ${title} as done`
            }
            disabled={isAdvancing}
            onPress={handlePressAdvance}
            style={({ pressed }) => [
              styles.advanceBtn,
              nextStatus === 'in_progress'
                ? tStyles.advanceBtnStart
                : tStyles.advanceBtnComplete,
              pressed ? styles.pressedOpacity : undefined,
              isAdvancing ? styles.disabledOpacity : undefined,
            ]}
          >
            {isAdvancing ? (
              <ActivityIndicator
                size="small"
                color={nextStatus === 'in_progress' ? palette.accentViolet : palette.success}
              />
            ) : nextStatus === 'in_progress' ? (
              <ArrowRight size={15} color={palette.accentViolet} />
            ) : (
              <CheckCircle2 size={15} color={palette.success} />
            )}
            <AppText
              variant="captionSemiBold"
              color={nextStatus === 'in_progress' ? palette.accentViolet : palette.success}
            >
              {isAdvancing
                ? 'Updating...'
                : nextStatus === 'in_progress'
                  ? 'Move to In Progress'
                  : 'Mark Complete'}
            </AppText>
          </Pressable>
        ) : (
          <View style={[styles.donePill, tStyles.donePill]}>
            <CheckCircle2 size={15} color={palette.success} />
            <AppText variant="captionSemiBold" color={palette.success}>
              Completed
            </AppText>
          </View>
        )}
      </View>
    </View>
  );
});

const TaskSeparator = React.memo(function TaskSeparator() {
  return <View style={styles.separator} />;
});

export default function ProjectsWorkspaceScreen() {
  const theme = useAppTheme();
  const tStyles = THEME_STYLES[theme.mode];
  const queryClient = useQueryClient();

  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [updatingTaskId, setUpdatingTaskId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Create Task modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  const [taskPriority, setTaskPriority] = useState<PriorityKey>('medium');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const {
    data: projects = [],
    isLoading: isProjectsLoading,
    isError: isProjectsError,
    error: projectsError,
    isRefetching: isProjectsRefetching,
    refetch: refetchProjects,
  } = useQuery<MobileProjectSummary[]>({
    queryKey: ['mobile-projects'],
    queryFn: () => hrmsApi.getMobileProjects(),
  });

  const effectiveProjectId = useMemo(() => {
    if (selectedProjectId && projects.some((p) => p.id === selectedProjectId)) {
      return selectedProjectId;
    }
    return projects[0]?.id ?? null;
  }, [projects, selectedProjectId]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === effectiveProjectId) ?? null,
    [projects, effectiveProjectId]
  );

  const {
    data: projectDetail,
    isLoading: isDetailLoading,
    isError: isDetailError,
    error: detailError,
    isRefetching: isDetailRefetching,
    refetch: refetchDetail,
  } = useQuery<MobileProjectDetail>({
    queryKey: ['mobile-project-detail', effectiveProjectId],
    queryFn: () => hrmsApi.getMobileProjectDetail(effectiveProjectId!),
    enabled: Boolean(effectiveProjectId),
  });

  const normalizedTasks = useMemo<NormalizedTask[]>(() => {
    const rawTasks = Array.isArray(projectDetail?.tasks) ? projectDetail.tasks : [];
    const pid = effectiveProjectId || '';
    return rawTasks.map((t) => normalizeProjectTask(t, pid));
  }, [projectDetail, effectiveProjectId]);

  const metrics = useMemo(() => {
    const total = normalizedTasks.length;
    let todo = 0;
    let inProgress = 0;
    let done = 0;
    for (const task of normalizedTasks) {
      if (task.status === 'done') done += 1;
      else if (task.status === 'in_progress') inProgress += 1;
      else todo += 1;
    }
    const fallbackProgress =
      typeof activeProject?.progress === 'number' && Number.isFinite(activeProject.progress)
        ? activeProject.progress
        : 0;
    const progressPct =
      total > 0
        ? Math.round((done / total) * 100)
        : Math.max(0, Math.min(100, Math.round(fallbackProgress)));
    return { total, todo, inProgress, done, progressPct };
  }, [normalizedTasks, activeProject]);

  const filteredTasks = useMemo(() => {
    if (statusFilter === 'all') return normalizedTasks;
    return normalizedTasks.filter((t) => t.status === statusFilter);
  }, [normalizedTasks, statusFilter]);

  const advanceMutation = useMutation({
    mutationFn: ({
      projectId,
      taskId,
      nextStatus,
    }: {
      projectId: string;
      taskId: string;
      nextStatus: TaskStatusKey;
    }) =>
      hrmsApi.updateMobileProjectTask(projectId, taskId, {
        status: nextStatus,
        progress: nextStatus === 'done' ? 100 : 50,
      }),
    onMutate: ({ taskId }) => {
      setUpdatingTaskId(taskId);
      setActionError(null);
    },
    onSuccess: async (_data, variables) => {
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['mobile-project-detail', variables.projectId],
        }),
        queryClient.invalidateQueries({ queryKey: ['mobile-projects'] }),
      ]);
    },
    onError: (err: unknown) => {
      setActionError(err instanceof Error ? err.message : 'Unable to advance task status.');
    },
    onSettled: () => {
      setUpdatingTaskId(null);
    },
  });

  const createTaskMutation = useMutation({
    mutationFn: ({
      projectId,
      payload,
    }: {
      projectId: string;
      payload: CreateMobileProjectTaskPayload;
    }) => hrmsApi.createMobileProjectTask(projectId, payload),
    onSuccess: async (_data, variables) => {
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      setTaskTitle('');
      setTaskDescription('');
      setTaskPriority('medium');
      setTaskDueDate('');
      setTaskAssignee('');
      setFormError(null);
      setModalVisible(false);
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['mobile-project-detail', variables.projectId],
        }),
        queryClient.invalidateQueries({ queryKey: ['mobile-projects'] }),
      ]);
    },
    onError: (err: unknown) => {
      setFormError(err instanceof Error ? err.message : 'Unable to create task. Please try again.');
    },
  });

  const handleAdvanceStatus = useCallback(
    (projectId: string, taskId: string, nextStatus: TaskStatusKey) => {
      advanceMutation.mutate({ projectId, taskId, nextStatus });
    },
    [advanceMutation]
  );

  const handleRefresh = useCallback(() => {
    setActionError(null);
    void refetchProjects();
    if (effectiveProjectId) {
      void refetchDetail();
    }
  }, [effectiveProjectId, refetchDetail, refetchProjects]);

  const handleOpenCreateModal = useCallback(() => {
    if (!effectiveProjectId) return;
    setFormError(null);
    setModalVisible(true);
  }, [effectiveProjectId]);

  const handleCloseCreateModal = useCallback(() => {
    if (createTaskMutation.isPending) return;
    setModalVisible(false);
    setFormError(null);
  }, [createTaskMutation.isPending]);

  const handleSubmitTask = useCallback(() => {
    if (!effectiveProjectId || createTaskMutation.isPending) return;
    const trimmedTitle = taskTitle.trim();
    if (!trimmedTitle) {
      setFormError('Task title is required.');
      return;
    }
    const trimmedDue = taskDueDate.trim();
    if (trimmedDue && !ISO_DATE_RE.test(trimmedDue)) {
      setFormError('Due date must use YYYY-MM-DD format (for example, 2026-12-31).');
      return;
    }

    setFormError(null);
    const payload: CreateMobileProjectTaskPayload = {
      title: trimmedTitle,
      description: taskDescription.trim() || undefined,
      priority: taskPriority,
      status: 'todo',
      dueDate: trimmedDue || undefined,
      assignee: taskAssignee.trim() || undefined,
    };
    createTaskMutation.mutate({ projectId: effectiveProjectId, payload });
  }, [
    createTaskMutation,
    effectiveProjectId,
    taskAssignee,
    taskDescription,
    taskDueDate,
    taskPriority,
    taskTitle,
  ]);

  const keyExtractor = useCallback((item: NormalizedTask) => item.id, []);

  const renderTaskItem = useCallback(
    ({ item }: ListRenderItemInfo<NormalizedTask>) => (
      <TaskRow
        id={item.id}
        projectId={item.projectId}
        taskKey={item.taskKey}
        title={item.title}
        description={item.description}
        status={item.status}
        priority={item.priority}
        assigneeName={item.assigneeName}
        dueDateLabel={item.dueDateLabel}
        isOverdue={item.isOverdue}
        isAdvancing={updatingTaskId === item.id}
        themeMode={theme.mode}
        onAdvance={handleAdvanceStatus}
      />
    ),
    [handleAdvanceStatus, theme.mode, updatingTaskId]
  );

  const countForFilter = useCallback(
    (key: StatusFilter): number => {
      if (key === 'all') return metrics.total;
      if (key === 'todo') return metrics.todo;
      if (key === 'in_progress') return metrics.inProgress;
      return metrics.done;
    },
    [metrics.done, metrics.inProgress, metrics.todo, metrics.total]
  );

  const listHeader = useMemo(() => {
    const milestoneCount = Array.isArray(projectDetail?.milestones)
      ? projectDetail.milestones.length
      : 0;
    const progressWidth = `${metrics.progressPct}%` as `${number}%`;

    return (
      <View style={styles.listHeader}>
        {/* Project Selector Pills */}
        {projects.length > 0 ? (
          <View style={styles.sectionBlock}>
            <View style={styles.sectionTitleRow}>
              <FolderKanban size={15} color={theme.textSecondary} />
              <AppText variant="captionSemiBold" color={theme.textSecondary}>
                Active Projects ({projects.length})
              </AppText>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalPills}
            >
              {projects.map((proj) => {
                const isSelected = proj.id === effectiveProjectId;
                return (
                  <Pressable
                    key={proj.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => {
                      setSelectedProjectId(proj.id);
                      setActionError(null);
                    }}
                    style={({ pressed }) => [
                      styles.projectPill,
                      isSelected ? tStyles.pillActive : tStyles.pillInactive,
                      pressed ? styles.pressedOpacity : undefined,
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={isSelected ? theme.textOnBrand : theme.textPrimary}
                      numberOfLines={1}
                    >
                      {proj.name}
                    </AppText>
                    {typeof proj.taskCount === 'number' ? (
                      <AppText
                        variant="micro"
                        color={isSelected ? theme.textOnBrand : theme.textMuted}
                        tabular
                      >
                        {proj.taskCount}
                      </AppText>
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {/* Summary KPI Strip */}
        {activeProject ? (
          <View style={styles.sectionBlock}>
            <View style={styles.kpiGrid}>
              <View style={[styles.kpiCard, tStyles.kpiCard, Shadows.cardSm]}>
                <View style={[styles.kpiIconBox, tStyles.kpiIconBrand]}>
                  <ListTodo size={16} color={theme.brandPrimary} />
                </View>
                <AppText variant="h3" color={theme.textPrimary} tabular>
                  {metrics.total}
                </AppText>
                <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                  Total Tasks
                </AppText>
              </View>

              <View style={[styles.kpiCard, tStyles.kpiCard, Shadows.cardSm]}>
                <View style={[styles.kpiIconBox, tStyles.kpiIconViolet]}>
                  <Clock size={16} color={theme.accentViolet} />
                </View>
                <AppText variant="h3" color={theme.textPrimary} tabular>
                  {metrics.inProgress}
                </AppText>
                <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                  In Progress
                </AppText>
              </View>

              <View style={[styles.kpiCard, tStyles.kpiCard, Shadows.cardSm]}>
                <View style={[styles.kpiIconBox, tStyles.kpiIconSuccess]}>
                  <CheckCircle2 size={16} color={theme.success} />
                </View>
                <AppText variant="h3" color={theme.textPrimary} tabular>
                  {metrics.done}
                </AppText>
                <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                  Completed
                </AppText>
              </View>

              <View style={[styles.kpiCard, tStyles.kpiCard, Shadows.cardSm]}>
                <View style={[styles.kpiIconBox, tStyles.kpiIconInfo]}>
                  <TrendingUp size={16} color={theme.accentInfo} />
                </View>
                <AppText variant="h3" color={theme.textPrimary} tabular>
                  {percentFormatter.format(metrics.progressPct)}%
                </AppText>
                <AppText variant="micro" color={theme.textSecondary} numberOfLines={1}>
                  Progress
                </AppText>
              </View>
            </View>

            {/* Sprint Progress Bar */}
            <View style={[styles.progressCard, tStyles.cardSurface, Shadows.cardSm]}>
              <View style={styles.rowBetween}>
                <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                  {activeProject.name}
                </AppText>
                <AppText variant="micro" color={theme.textSecondary} tabular>
                  {milestoneCount > 0
                    ? `${milestoneCount} Milestones · ${percentFormatter.format(metrics.progressPct)}%`
                    : `${percentFormatter.format(metrics.progressPct)}% Complete`}
                </AppText>
              </View>
              <View style={[styles.progressTrack, tStyles.progressTrack]}>
                <View
                  style={[
                    styles.progressFill,
                    tStyles.progressFill,
                    { width: progressWidth },
                  ]}
                />
              </View>
            </View>
          </View>
        ) : null}

        {/* Status Filter Pills */}
        {activeProject ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalPills}
          >
            {STATUS_FILTERS.map((f) => {
              const isSelected = statusFilter === f.key;
              const count = countForFilter(f.key);
              return (
                <Pressable
                  key={f.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => setStatusFilter(f.key)}
                  style={({ pressed }) => [
                    styles.filterChip,
                    isSelected ? tStyles.filterActive : tStyles.filterInactive,
                    pressed ? styles.pressedOpacity : undefined,
                  ]}
                >
                  <AppText
                    variant="micro"
                    color={isSelected ? theme.textOnBrand : theme.textSecondary}
                    tabular
                  >
                    {f.label} ({count})
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {/* Inline Action Error Banner */}
        {actionError ? (
          <View style={[styles.errorBanner, tStyles.errorBanner]}>
            <AlertCircle size={16} color={theme.danger} />
            <AppText variant="caption" color={theme.danger} style={styles.flex}>
              {actionError}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss error"
              onPress={() => setActionError(null)}
              hitSlop={8}
            >
              <X size={15} color={theme.danger} />
            </Pressable>
          </View>
        ) : null}
      </View>
    );
  }, [
    actionError,
    activeProject,
    countForFilter,
    effectiveProjectId,
    metrics.done,
    metrics.inProgress,
    metrics.progressPct,
    metrics.total,
    projectDetail,
    projects,
    statusFilter,
    tStyles,
    theme,
  ]);

  const listEmpty = useMemo(() => {
    if (isProjectsLoading || (Boolean(effectiveProjectId) && isDetailLoading)) {
      return <LoadingState message="Loading project workspace & tasks..." />;
    }
    if (isProjectsError) {
      return (
        <ErrorState
          message={
            projectsError instanceof Error
              ? projectsError.message
              : 'Unable to load projects workspace.'
          }
          onRetry={handleRefresh}
        />
      );
    }
    if (!effectiveProjectId) {
      return (
        <EmptyState
          title="No Projects Available"
          message="You do not have any active projects assigned yet. Pull down to refresh."
        />
      );
    }
    if (isDetailError) {
      return (
        <ErrorState
          message={
            detailError instanceof Error
              ? detailError.message
              : 'Unable to load tasks for this project.'
          }
          onRetry={handleRefresh}
        />
      );
    }
    return (
      <EmptyState
        title={statusFilter === 'all' ? 'No Tasks Yet' : 'No Matching Tasks'}
        message={
          statusFilter === 'all'
            ? 'Create the first task in this project to start tracking sprint progress.'
            : 'No tasks match the selected status filter.'
        }
        actionLabel={statusFilter === 'all' ? 'New Task' : 'Show All Tasks'}
        onAction={
          statusFilter === 'all' ? handleOpenCreateModal : () => setStatusFilter('all')
        }
      />
    );
  }, [
    detailError,
    effectiveProjectId,
    handleOpenCreateModal,
    handleRefresh,
    isDetailError,
    isDetailLoading,
    isProjectsError,
    isProjectsLoading,
    projectsError,
    statusFilter,
  ]);

  return (
    <SafeAreaView style={[styles.safe, tStyles.safe]} edges={['top', 'left', 'right']}>
      <ScreenHeader
        title="Projects Workspace"
        subtitle="Tasks, milestones & sprint progress"
        rightSlot={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create new task"
            disabled={!effectiveProjectId}
            onPress={handleOpenCreateModal}
            style={({ pressed }) => [
              styles.headerActionBtn,
              effectiveProjectId ? tStyles.headerAction : tStyles.headerActionDisabled,
              pressed ? styles.pressedOpacity : undefined,
            ]}
          >
            <Plus
              size={16}
              color={effectiveProjectId ? theme.textOnBrand : theme.textMuted}
            />
            <AppText
              variant="captionSemiBold"
              color={effectiveProjectId ? theme.textOnBrand : theme.textMuted}
            >
              New Task
            </AppText>
          </Pressable>
        }
      />

      <OfflineBanner />

      <View style={styles.listContainer}>
        <FlashList
          data={filteredTasks}
          renderItem={renderTaskItem}
          keyExtractor={keyExtractor}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={listEmpty}
          ItemSeparatorComponent={TaskSeparator}
          contentContainerStyle={styles.listContent}
          refreshing={isProjectsRefetching || isDetailRefetching}
          onRefresh={handleRefresh}
          extraData={updatingTaskId}
        />
      </View>

      {/* Native PageSheet Create Task Modal */}
      <Modal
        visible={modalVisible}
        presentationStyle="pageSheet"
        animationType="slide"
        onRequestClose={handleCloseCreateModal}
      >
        <SafeAreaView style={[styles.safe, tStyles.modalContainer]} edges={['top', 'bottom']}>
          <KeyboardAvoidingView
            style={styles.flex}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <View style={[styles.modalHeader, tStyles.modalHeaderBorder]}>
              <View style={styles.flex}>
                <AppText variant="h3" color={theme.textPrimary}>
                  New Project Task
                </AppText>
                <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                  {activeProject ? activeProject.name : 'Selected Project'}
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close new task modal"
                onPress={handleCloseCreateModal}
                hitSlop={8}
                style={({ pressed }) => [
                  styles.modalCloseBtn,
                  tStyles.modalCloseBtn,
                  pressed ? styles.pressedOpacity : undefined,
                ]}
              >
                <X size={18} color={theme.textSecondary} />
              </Pressable>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalBody}
              keyboardShouldPersistTaps="handled"
            >
              {formError ? (
                <View style={[styles.errorBanner, tStyles.errorBanner]}>
                  <AlertCircle size={16} color={theme.danger} />
                  <AppText variant="caption" color={theme.danger} style={styles.flex}>
                    {formError}
                  </AppText>
                </View>
              ) : null}

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textPrimary}>
                  Task Title *
                </AppText>
                <TextInput
                  value={taskTitle}
                  onChangeText={setTaskTitle}
                  placeholder="e.g., Finalize Q4 release checklist"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, tStyles.input]}
                  returnKeyType="next"
                />
              </View>

              <View style={styles.fieldGroup}>
                <AppText variant="captionSemiBold" color={theme.textPrimary}>
                  Description
                </AppText>
                <TextInput
                  value={taskDescription}
                  onChangeText={setTaskDescription}
                  placeholder="Add implementation scope, deliverables, or notes..."
                  placeholderTextColor={theme.textMuted}
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                  style={[styles.input, styles.textArea, tStyles.input]}
                />
              </View>

              <View style={styles.fieldGroup}>
                <View style={styles.fieldLabelRow}>
                  <Flag size={14} color={theme.textSecondary} />
                  <AppText variant="captionSemiBold" color={theme.textPrimary}>
                    Priority
                  </AppText>
                </View>
                <View style={styles.optionRow}>
                  {PRIORITY_OPTIONS.map((opt) => {
                    const isSelected = taskPriority === opt.key;
                    return (
                      <Pressable
                        key={opt.key}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                        onPress={() => setTaskPriority(opt.key)}
                        style={({ pressed }) => [
                          styles.optionPill,
                          isSelected ? tStyles.pillActive : tStyles.pillInactive,
                          pressed ? styles.pressedOpacity : undefined,
                        ]}
                      >
                        <AppText
                          variant="micro"
                          color={isSelected ? theme.textOnBrand : theme.textSecondary}
                        >
                          {opt.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <View style={styles.fieldLabelRow}>
                  <Calendar size={14} color={theme.textSecondary} />
                  <AppText variant="captionSemiBold" color={theme.textPrimary}>
                    Due Date (YYYY-MM-DD)
                  </AppText>
                </View>
                <TextInput
                  value={taskDueDate}
                  onChangeText={setTaskDueDate}
                  placeholder="2026-12-31"
                  placeholderTextColor={theme.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[styles.input, tStyles.input]}
                />
                <View style={styles.presetRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setTaskDueDate(offsetIsoDate(0))}
                    style={({ pressed }) => [
                      styles.presetChip,
                      tStyles.presetChip,
                      pressed ? styles.pressedOpacity : undefined,
                    ]}
                  >
                    <AppText variant="micro" color={theme.textSecondary}>
                      Today
                    </AppText>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setTaskDueDate(offsetIsoDate(3))}
                    style={({ pressed }) => [
                      styles.presetChip,
                      tStyles.presetChip,
                      pressed ? styles.pressedOpacity : undefined,
                    ]}
                  >
                    <AppText variant="micro" color={theme.textSecondary}>
                      +3 Days
                    </AppText>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setTaskDueDate(offsetIsoDate(7))}
                    style={({ pressed }) => [
                      styles.presetChip,
                      tStyles.presetChip,
                      pressed ? styles.pressedOpacity : undefined,
                    ]}
                  >
                    <AppText variant="micro" color={theme.textSecondary}>
                      +7 Days
                    </AppText>
                  </Pressable>
                  {taskDueDate ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setTaskDueDate('')}
                      style={({ pressed }) => [
                        styles.presetChip,
                        tStyles.presetChip,
                        pressed ? styles.pressedOpacity : undefined,
                      ]}
                    >
                      <AppText variant="micro" color={theme.danger}>
                        Clear
                      </AppText>
                    </Pressable>
                  ) : null}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <View style={styles.fieldLabelRow}>
                  <User size={14} color={theme.textSecondary} />
                  <AppText variant="captionSemiBold" color={theme.textPrimary}>
                    Assignee (Optional)
                  </AppText>
                </View>
                <TextInput
                  value={taskAssignee}
                  onChangeText={setTaskAssignee}
                  placeholder="Assignee name"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, tStyles.input]}
                />
              </View>
            </ScrollView>

            <View style={[styles.modalFooter, tStyles.modalFooter]}>
              <AppButton
                label="Cancel"
                variant="outline"
                onPress={handleCloseCreateModal}
                disabled={createTaskMutation.isPending}
                style={styles.flex}
              />
              <AppButton
                label={createTaskMutation.isPending ? 'Creating...' : 'Create Task'}
                variant="primary"
                loading={createTaskMutation.isPending}
                onPress={handleSubmitTask}
                icon={<Plus size={16} color={theme.textOnBrand} />}
                style={styles.flex}
              />
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  listContainer: { flex: 1 },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 32,
  },
  listHeader: {
    gap: 14,
    marginBottom: 14,
  },
  headerActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    minHeight: 38,
    borderRadius: Radius.full,
  },
  sectionBlock: {
    gap: 10,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  horizontalPills: {
    gap: 8,
    paddingRight: 4,
  },
  projectPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    minHeight: 40,
    borderRadius: Radius.full,
    borderWidth: 1,
    maxWidth: 220,
  },
  kpiGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  kpiCard: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    alignItems: 'center',
    gap: 4,
  },
  kpiIconBox: {
    width: 30,
    height: 30,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  progressCard: {
    padding: 12,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    gap: 8,
  },
  progressTrack: {
    height: 7,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: 7,
    borderRadius: Radius.full,
  },
  filterChip: {
    paddingHorizontal: 14,
    minHeight: 36,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  separator: {
    height: 12,
  },
  taskCard: {
    padding: 14,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    gap: 10,
  },
  taskTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badgeCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  taskKeyChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  taskBody: {
    gap: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
  },
  divider: {
    height: 1,
  },
  taskFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  advanceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    minHeight: 38,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  donePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    minHeight: 34,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pressedOpacity: {
    opacity: 0.78,
  },
  disabledOpacity: {
    opacity: 0.55,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 12,
  },
  modalCloseBtn: {
    width: 38,
    height: 38,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    padding: 16,
    gap: 16,
  },
  fieldGroup: {
    gap: 8,
  },
  fieldLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  input: {
    minHeight: 46,
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  textArea: {
    minHeight: 96,
  },
  optionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  optionPill: {
    flex: 1,
    minHeight: 40,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    paddingHorizontal: 12,
    minHeight: 32,
    borderRadius: Radius.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalFooter: {
    flexDirection: 'row',
    gap: 10,
    padding: 16,
    borderTopWidth: 1,
  },
});
