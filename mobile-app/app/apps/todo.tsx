import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { CircularProgress } from '@/components/ui/circular-progress';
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

interface TodoItem {
  id: string;
  sourceDomain: string;
  sourceId: string;
  canComplete: boolean;
  title: string;
  category: string;
  priority: string;
  completed: boolean;
}

function asStr(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

function normalizeTodo(row: Record<string, unknown>, idx: number): TodoItem {
  const statusStr = asStr(row.status).toLowerCase();
  const completed =
    typeof row.completed === 'boolean'
      ? row.completed
      : statusStr === 'done' || statusStr === 'completed';
  const id = asStr(row.id) || asStr(row._id) || `td-${idx}`;
  return {
    id,
    sourceDomain: asStr(row.sourceDomain, 'todo'),
    sourceId: asStr(row.sourceId) || id,
    canComplete: typeof row.canComplete === 'boolean' ? row.canComplete : asStr(row.sourceDomain, 'todo') !== 'approval',
    title: asStr(row.title) || asStr(row.text, 'To-Do Item'),
    category: asStr(row.category, 'Personal'),
    priority: asStr(row.priority, 'MEDIUM').toUpperCase(),
    completed,
  };
}

export default function TodoAppScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const activeWorkspaceMode = useAppStore((s) => s.activeWorkspaceMode);
  const isHrMode = isHrUser(user) && activeWorkspaceMode === 'hr';
  const [filter, setFilter] = useState<'all' | 'open' | 'done'>('all');
  const [title, setTitle] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const {
    data: rawTodos = [],
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['app-todos', isHrMode ? 'hr' : 'me'],
    queryFn: () => (isHrMode ? hrmsApi.getHrTodos() : hrmsApi.getTodos()),
  });

  const todos = useMemo(
    () => (Array.isArray(rawTodos) ? rawTodos.map((row, idx) => normalizeTodo(row, idx)) : []),
    [rawTodos]
  );

  const visibleTodos = useMemo(() => {
    if (filter === 'open') return todos.filter((t) => !t.completed);
    if (filter === 'done') return todos.filter((t) => t.completed);
    return todos;
  }, [todos, filter]);

  const doneCount = useMemo(() => todos.filter((t) => t.completed).length, [todos]);
  const pct = todos.length > 0 ? doneCount / todos.length : 0;

  const createMutation = useMutation({
    mutationFn: (text: string) =>
      isHrMode ? hrmsApi.createHrTodoItem(text) : hrmsApi.createTodoItem(text),
    onSuccess: async () => {
      notifySuccess();
      setTitle('');
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['app-todos'] });
    },
    onError: (err: unknown) => {
      notifyError();
      setActionError(err instanceof Error ? err.message : 'Unable to add to-do item.');
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (vars: { id: string; sourceDomain: string; sourceId: string; completed: boolean }) =>
      isHrMode
        ? hrmsApi.toggleHrTodoItem(vars, vars.completed)
        : hrmsApi.toggleTodoItem(vars, vars.completed),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['app-todos'] });
    },
    onError: (err: unknown) => {
      setActionError(err instanceof Error ? err.message : 'Unable to update to-do status.');
    },
  });

  const handleAdd = () => {
    if (!title.trim() || createMutation.isPending) return;
    setActionError(null);
    createMutation.mutate(title.trim());
  };

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen options={{ title: isHrMode ? 'HR To-Do Queue' : 'Personal To-Do' }} />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
      >
        <View style={[styles.segment, { backgroundColor: theme.bgSurfaceAlt }]}>
          {[
            ['all', 'All Items'],
            ['open', 'Pending'],
            ['done', 'Completed'],
          ].map(([k, lbl]) => {
            const active = filter === k;
            return (
              <Pressable
                key={k}
                onPress={() => setFilter(k as typeof filter)}
                style={[styles.segBtn, active ? { backgroundColor: theme.bgSurface } : undefined]}
              >
                <AppText variant="captionSemiBold" color={active ? theme.success : theme.textSecondary}>
                  {lbl}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        <AppCard padding={16} style={styles.summaryCard}>
          <CircularProgress size={74} strokeWidth={7} progress={pct} color={theme.success}>
            <AppText variant="captionSemiBold" color={theme.success} tabular>
              {Math.round(pct * 100)}%
            </AppText>
          </CircularProgress>
          <View style={styles.flex}>
            <AppText variant="cardTitle">
              {isHrMode ? 'HR Mode Completion' : "Today's Completion"}
            </AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              {doneCount} of {todos.length} {isHrMode ? 'HR workflow items' : 'personal items'} completed
            </AppText>
          </View>
        </AppCard>

        <AppCard padding={12} style={styles.quickAdd}>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Add a to-do item..."
            placeholderTextColor={theme.textMuted}
            autoCapitalize="sentences"
            returnKeyType="done"
            onSubmitEditing={handleAdd}
            style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
          />
          <AppButton
            label={createMutation.isPending ? 'Adding...' : 'Add'}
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
            message={error instanceof Error ? error.message : 'Unable to load to-do items.'}
            onRetry={() => void refetch()}
          />
        ) : visibleTodos.length === 0 ? (
          <EmptyState
            title="Nothing Listed Yet"
            message="Add a personal checklist item above to sync it with your HRMS workspace."
          />
        ) : (
          <GroupedSection title="Checklist" separatorInset={48} allowViewToggle>
            {visibleTodos.map((t) => (
              <GroupedRow
                key={t.id}
                onPress={() => {
                  if (!t.canComplete) {
                    setActionError('Approval items must be decided in the Requests tab.');
                    return;
                  }
                  toggleMutation.mutate({
                    id: t.id,
                    sourceDomain: t.sourceDomain,
                    sourceId: t.sourceId,
                    completed: !t.completed,
                  });
                }}
                style={styles.todoRow}
              >
                {t.completed ? (
                  <AppSymbol name="checkmark.circle" size={20} color={theme.success} weight="medium" filled />
                ) : (
                  <AppSymbol name="circle" size={20} color={theme.textMuted} weight="medium" />
                )}
                <View style={styles.flex}>
                  <AppText
                    variant="bodySemiBold"
                    color={t.completed ? theme.textMuted : theme.textPrimary}
                    style={t.completed ? styles.strike : undefined}
                  >
                    {t.title}
                  </AppText>
                  <AppText variant="micro" color={theme.textSecondary}>
                    {t.category}
                  </AppText>
                </View>
                <AppBadge label={t.completed ? 'Done' : t.priority} tone={t.completed ? 'success' : 'brand'} />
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
  summaryCard: { flexDirection: 'row', alignItems: 'center', gap: 14 },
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
  todoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 },
  strike: { textDecorationLine: 'line-through' },
});
