import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';
import { isHrUser } from '@/utils/roles';

interface TaskItem {
  id: string;
  title: string;
  project: string;
  completed: boolean;
  priority: string;
  progress: number;
}

function asStr(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

function normalizeTask(row: Record<string, unknown>, idx: number): TaskItem {
  const statusStr = asStr(row.status).toLowerCase();
  const completed =
    typeof row.completed === 'boolean'
      ? row.completed
      : statusStr === 'done' || statusStr === 'completed';
  const progressRaw = typeof row.progress === 'number' ? row.progress : completed ? 100 : 0;
  return {
    id: asStr(row.id) || asStr(row._id) || `tk-${idx}`,
    title: asStr(row.title) || asStr(row.name, 'Untitled Task'),
    project: asStr(row.projectName) || asStr(row.category, 'Workspace'),
    completed,
    priority: asStr(row.priority, 'MEDIUM').toUpperCase(),
    progress: Math.max(0, Math.min(100, progressRaw)),
  };
}

export default function TasksAppScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const activeWorkspaceMode = useAppStore((s) => s.activeWorkspaceMode);
  const isHrMode = isHrUser(user) && activeWorkspaceMode === 'hr';
  const [view, setView] = useState<'list' | 'kanban' | 'done'>('list');
  const [newTitle, setNewTitle] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const {
    data: rawTasks = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['app-tasks', isHrMode ? 'hr' : 'me'],
    queryFn: () => hrmsApi.getTasks({ scope: isHrMode ? 'team' : 'mine' }),
  });

  const tasks = useMemo(
    () => (Array.isArray(rawTasks) ? rawTasks.map((row, idx) => normalizeTask(row, idx)) : []),
    [rawTasks]
  );

  const visibleTasks = useMemo(() => {
    if (view === 'done') return tasks.filter((t) => t.completed);
    if (view === 'kanban') return tasks.filter((t) => !t.completed);
    return tasks;
  }, [tasks, view]);

  const openCount = useMemo(() => tasks.filter((t) => !t.completed).length, [tasks]);

  const createMutation = useMutation({
    mutationFn: (title: string) => hrmsApi.createTask({ title, priority: 'MEDIUM' }),
    onSuccess: async () => {
      notifySuccess();
      setNewTitle('');
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['app-tasks'] });
    },
    onError: (err: unknown) => {
      notifyError();
      setActionError(err instanceof Error ? err.message : 'Unable to create task.');
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) =>
      hrmsApi.toggleTask(id, completed),
    onSuccess: async () => {
      notifySuccess();
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['app-tasks'] });
    },
    onError: (err: unknown) => {
      setActionError(err instanceof Error ? err.message : 'Unable to update task status.');
    },
  });

  const handleAdd = () => {
    if (!newTitle.trim() || createMutation.isPending) return;
    setActionError(null);
    createMutation.mutate(newTitle.trim());
  };

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: isHrMode ? 'HR & Team Checklist' : 'Personal Checklist' }} />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
        <View style={[styles.segment, { backgroundColor: theme.bgSurfaceAlt }]}>
          {[
            ['list', 'All Tasks'],
            ['kanban', 'Open'],
            ['done', 'Completed'],
          ].map(([k, lbl]) => {
            const active = view === k;
            return (
              <Pressable
                key={k}
                onPress={() => setView(k as typeof view)}
                style={[styles.segBtn, active ? { backgroundColor: theme.bgSurface } : undefined]}
              >
                <AppText variant="captionSemiBold" color={active ? theme.accentViolet : theme.textSecondary}>
                  {lbl}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        <AppCard padding={12} style={styles.quickAdd}>
          <TextInput
            value={newTitle}
            onChangeText={setNewTitle}
            placeholder="Add new task..."
            placeholderTextColor={theme.textMuted}
            autoCapitalize="sentences"
            returnKeyType="done"
            onSubmitEditing={handleAdd}
            style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
          />
          <AppButton
            label={createMutation.isPending ? 'Saving...' : 'Add'}
            variant="primary"
            loading={createMutation.isPending}
            onPress={handleAdd}
            icon={<AppSymbol name="plus" size={16} color={theme.textOnBrand}  weight="medium" />}
            style={styles.addBtn}
          />
        </AppCard>

        {actionError ? (
          <AppText variant="caption" color={theme.danger}>
            {actionError}
          </AppText>
        ) : null}

        {isLoading ? (
          <ApprovalCardSkeleton count={3} />
        ) : isError ? (
          <ErrorState
            message={error instanceof Error ? error.message : 'Unable to fetch tasks.'}
            onRetry={() => void refetch()}
          />
        ) : visibleTasks.length === 0 ? (
          <EmptyState
            title="No Tasks Found"
            message="Create a task above to track your daily deliverables."
          />
        ) : (
          <GroupedSection title="Tasks" allowViewToggle>
            {visibleTasks.map((t) => (
              <GroupedRow key={t.id}>
                <View style={styles.rowBetween}>
                  <AppBadge label={t.project} tone="info" />
                  <AppBadge
                    label={t.completed ? 'COMPLETED' : t.priority}
                    tone={t.completed ? 'success' : 'warning'}
                  />
                </View>
                <Pressable
                  onPress={() => toggleMutation.mutate({ id: t.id, completed: !t.completed })}
                  style={styles.taskTitleRow}
                >
                  {t.completed ? (
                    <AppSymbol name="checkmark.circle" size={20} color={theme.success} weight="medium" filled />
                  ) : (
                    <AppSymbol name="circle" size={20} color={theme.textMuted} weight="medium" />
                  )}
                  <AppText variant="cardTitle" style={styles.flex}>
                    {t.title}
                  </AppText>
                </Pressable>
                <View style={styles.progRow}>
                  <View style={[styles.track, { backgroundColor: theme.bgSurfaceAlt }]}>
                    <View
                      style={[
                        styles.fill,
                        {
                          width: `${t.progress}%`,
                          backgroundColor: t.completed ? theme.success : theme.accentViolet,
                        },
                      ]}
                    />
                  </View>
                  <AppText variant="micro" color={theme.textSecondary} tabular>
                    {t.progress}%
                  </AppText>
                </View>
              </GroupedRow>
            ))}
          </GroupedSection>
        )}
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 16, gap: 14 },
  segment: { flexDirection: 'row', padding: 4, borderRadius: Radius.md, borderCurve: 'continuous', gap: 4 },
  segBtn: { flex: 1, minHeight: 44, justifyContent: 'center', borderRadius: Radius.sm + 2, borderCurve: 'continuous', alignItems: 'center' },
  quickAdd: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  input: {
    flex: 1,
    minHeight: 46,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  addBtn: { minHeight: 46 },
  taskCard: { gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  taskTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  progRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  track: { flex: 1, height: 8, borderRadius: Radius.full, overflow: 'hidden' },
  fill: { height: 8, borderRadius: Radius.full },
});
