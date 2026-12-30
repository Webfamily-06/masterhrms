import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CreateWorkspaceTaskModal,
  normalizeWorkspaceTask,
  QuickCreateFabPopup,
  RichTaskCard,
  TaskFolderGrid,
  WorkspaceTaskDetailModal,
  type WorkspaceTaskItem,
} from '@/components/tasks/task-workspace-widgets';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { SearchExperience, type SearchSuggestionItem } from '@/components/ui/search-experience';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { showErrorToast, showSuccessToast, showUndoToast } from '@/components/ui/toast-host';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { isHrUser } from '@/utils/roles';

type TaskBucketFilter = 'all' | 'due_soon' | 'upcoming' | 'overdue' | 'completed';

export default function TasksAppScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const tenant = useAppStore((s) => s.tenant);
  const activeWorkspaceMode = useAppStore((s) => s.activeWorkspaceMode);
  const isHrMode = isHrUser(user) && activeWorkspaceMode === 'hr';
  const params = useLocalSearchParams<{ taskId?: string; folder?: string }>();

  const [bucket, setBucket] = useState<TaskBucketFilter>('all');
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(
    params.folder ? String(params.folder).toLowerCase() : null
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [searchExpanded, setSearchExpanded] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(
    params.taskId ? String(params.taskId) : null
  );

  const tasksQuery = useQuery({
    queryKey: ['app-tasks', isHrMode ? 'hr' : 'me'],
    queryFn: () => hrmsApi.getTasksWithMeta({ scope: isHrMode ? 'team' : 'mine' }),
  });

  const foldersQuery = useQuery({
    queryKey: ['app-task-folders'],
    queryFn: () => hrmsApi.getTaskCategories(),
    staleTime: 5 * 60_000,
  });

  const allTasks = useMemo(
    () => (tasksQuery.data?.items || []).map((row, idx) => normalizeWorkspaceTask(row, idx)),
    [tasksQuery.data?.items]
  );

  const folders = useMemo(
    () =>
      foldersQuery.data && foldersQuery.data.length > 0
        ? foldersQuery.data
        : [
            { id: 'internal', name: 'Work', color: '#059669', isSystem: true },
            { id: 'projects', name: 'Projects', color: '#0284C7', isSystem: true },
            { id: 'meetings', name: 'Meetings', color: '#7C3AED', isSystem: true },
            { id: 'operations', name: 'HR & Team', color: '#D97706', isSystem: true },
          ],
    [foldersQuery.data]
  );

  const folderCounts = useMemo(() => {
    if (tasksQuery.data?.folderCounts && Object.keys(tasksQuery.data.folderCounts).length > 0) {
      return tasksQuery.data.folderCounts;
    }
    const map: Record<string, { total: number; open: number; overdue: number; completed: number }> = {};
    for (const t of allTasks) {
      if (!map[t.tag]) map[t.tag] = { total: 0, open: 0, overdue: 0, completed: 0 };
      map[t.tag].total += 1;
      if (t.completed) map[t.tag].completed += 1;
      else {
        map[t.tag].open += 1;
        if (t.dueBucket === 'overdue') map[t.tag].overdue += 1;
      }
    }
    return map;
  }, [allTasks, tasksQuery.data?.folderCounts]);

  const scopedTasks = useMemo(() => {
    if (!selectedFolderId) return allTasks;
    return allTasks.filter((t) => t.tag === selectedFolderId.toLowerCase());
  }, [allTasks, selectedFolderId]);

  const bucketCounts = useMemo(() => {
    const c = { all: scopedTasks.length, dueSoon: 0, upcoming: 0, overdue: 0, completed: 0 };
    for (const t of scopedTasks) {
      if (t.dueBucket === 'completed') c.completed += 1;
      else if (t.dueBucket === 'overdue') c.overdue += 1;
      else if (t.dueBucket === 'due_soon') c.dueSoon += 1;
      else c.upcoming += 1;
    }
    return c;
  }, [scopedTasks]);

  const visibleTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedTasks.filter((t) => {
      if (bucket !== 'all' && t.dueBucket !== bucket) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.tag.toLowerCase().includes(q) ||
        t.assignees.some((a) => (a.name || '').toLowerCase().includes(q))
      );
    });
  }, [scopedTasks, bucket, searchQuery]);

  const suggestions = useMemo<SearchSuggestionItem[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return allTasks
      .filter((t) => t.title.toLowerCase().includes(q) || t.tag.toLowerCase().includes(q))
      .slice(0, 6)
      .map((t) => ({
        id: t.id,
        label: t.title,
        subtitle: `${t.project} · ${t.priority}`,
        icon: t.completed ? 'checkmark.circle' : 'circle',
      }));
  }, [allTasks, searchQuery]);

  const selectedTask = useMemo(
    () => (selectedTaskId ? allTasks.find((t) => t.id === selectedTaskId) || null : null),
    [allTasks, selectedTaskId]
  );

  useEffect(() => {
    if (params.taskId) {
      setSelectedTaskId(String(params.taskId));
    }
  }, [params.taskId]);

  const refreshTasks = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['app-tasks'] });
  }, [queryClient]);

  const toggleMutation = useMutation({
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) =>
      hrmsApi.toggleTask(id, completed),
    onSuccess: async (_res, vars) => {
      void notifySuccess();
      await refreshTasks();
      showUndoToast({
        title: vars.completed ? 'Task completed' : 'Task reopened',
        undoLabel: 'Undo',
        onUndo: () => {
          void hrmsApi.toggleTask(vars.id, !vars.completed).then(() => refreshTasks());
        },
      });
    },
    onError: (err: unknown) => {
      void notifyError();
      showErrorToast('Update failed', err instanceof Error ? err.message : 'Unable to update task.');
    },
  });

  const handleToggleTask = useCallback(
    (task: WorkspaceTaskItem) => {
      toggleMutation.mutate({ id: task.id, completed: !task.completed });
    },
    [toggleMutation]
  );

  const handleOpenTask = useCallback((task: WorkspaceTaskItem) => {
    setSelectedTaskId(task.id);
  }, []);

  const handleCreateFolder = async (name: string) => {
    await hrmsApi.createTaskCategory({ name });
    void notifySuccess();
    showSuccessToast('Folder created', `Tasks can now be organized under ${name}.`);
    await queryClient.invalidateQueries({ queryKey: ['app-task-folders'] });
  };

  const selectedFolderObj = useMemo(
    () => (selectedFolderId ? folders.find((f) => f.id.toLowerCase() === selectedFolderId.toLowerCase()) || null : null),
    [folders, selectedFolderId]
  );

  const renderTaskItem = useCallback(
    ({ item }: { item: WorkspaceTaskItem }) => (
      <RichTaskCard task={item} onPress={handleOpenTask} onToggleComplete={handleToggleTask} />
    ),
    [handleOpenTask, handleToggleTask]
  );

  const listHeader = (
    <View style={styles.headerStack}>
      {searchExpanded || searchQuery.trim().length > 0 ? (
        <SearchExperience
          testID="tasks-4state-search"
          scope="workspace_tasks"
          tenantId={tenant.id}
          query={searchQuery}
          onQueryChange={setSearchQuery}
          placeholder="Search tasks, folders, or assignees..."
          suggestions={suggestions}
          onSelectSuggestion={(s) => {
            setSearchQuery(s.label);
            setSelectedTaskId(s.id);
          }}
          resultCount={visibleTasks.length}
          renderResults={() => null}
          emptyTitle="No Matching Tasks"
          emptySubtitle="Adjust your keywords or switch to All Folders."
        />
      ) : null}

      {!searchQuery.trim() ? (
        selectedFolderObj ? (
          <View style={[styles.folderBanner, { backgroundColor: theme.bgBrandSoft, borderColor: theme.brandPrimary }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to all task folders"
              onPress={() => {
                impactLight();
                setSelectedFolderId(null);
              }}
              style={styles.backPill}
            >
              <AppSymbol name="chevron.left" size={16} color={theme.brandPrimary} weight="bold" />
              <AppText variant="captionSemiBold" color={theme.brandPrimary}>Folders</AppText>
            </Pressable>
            <View style={styles.flex}>
              <AppText variant="h3">{selectedFolderObj.name}</AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                {bucketCounts.all - bucketCounts.completed} remaining · {bucketCounts.overdue} overdue · {bucketCounts.completed} done
              </AppText>
            </View>
          </View>
        ) : (
          <TaskFolderGrid
            folders={folders}
            folderCounts={folderCounts}
            selectedFolderId={selectedFolderId}
            onSelectFolder={setSelectedFolderId}
            onCreateFolder={handleCreateFolder}
          />
        )
      ) : null}

      {/* Reference Task/Tasks.png Section Header & Sleek 4-Segment Pill Bar */}
      <View style={styles.sectionHeaderRow}>
        <AppText variant="h3" color={theme.textPrimary}>
          In Progress Task List
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={bucket === 'completed' ? 'Show active tasks' : 'Show completed tasks'}
          onPress={() => {
            impactLight();
            setBucket((prev) => (prev === 'completed' ? 'all' : 'completed'));
          }}
          style={[
            styles.doneTogglePill,
            {
              backgroundColor: bucket === 'completed' ? theme.brandPrimary : theme.bgSurface,
              borderColor: bucket === 'completed' ? theme.brandPrimary : theme.border,
            },
          ]}
        >
          <AppText
            variant="micro"
            color={bucket === 'completed' ? theme.textOnBrand : theme.textSecondary}
          >
            {`Done (${bucketCounts.completed})`}
          </AppText>
        </Pressable>
      </View>

      <View
        testID="tasks-due-bucket-chips"
        style={[
          styles.bucketPillBar,
          { backgroundColor: theme.bgSurface, borderColor: theme.border },
        ]}
      >
        {(
          [
            { value: 'all', label: 'All', count: bucketCounts.all },
            { value: 'due_soon', label: 'Due Soon', count: bucketCounts.dueSoon },
            { value: 'upcoming', label: 'Upcoming', count: bucketCounts.upcoming },
            { value: 'overdue', label: 'Overdue', count: bucketCounts.overdue },
          ] as const
        ).map((opt) => {
          const active = bucket === opt.value;
          return (
            <Pressable
              key={opt.value}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                impactLight();
                setBucket(opt.value);
              }}
              style={[
                styles.bucketPillItem,
                active ? { backgroundColor: theme.bgBrandSoft } : null,
              ]}
            >
              <AppText
                variant="captionSemiBold"
                color={active ? theme.brandPrimary : theme.textSecondary}
                numberOfLines={1}
              >
                {opt.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <LiquidGlassBackdrop />
      <Stack.Screen
        options={{
          title: selectedFolderObj ? selectedFolderObj.name : 'Tasks',
        }}
      />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'search-tasks',
            icon: searchExpanded ? 'xmark' : 'magnifyingglass',
            accessibilityLabel: searchExpanded ? 'Close task search' : 'Search tasks',
            onPress: () => {
              impactLight();
              if (searchExpanded) setSearchQuery('');
              setSearchExpanded((v) => !v);
            },
          },
          {
            key: 'new-task-quick',
            icon: 'ellipsis.circle',
            accessibilityLabel: 'Create new task',
            onPress: () => setCreateModalOpen(true),
          },
        ]}
      />

      {tasksQuery.isLoading ? (
        <View style={styles.loadingWrap}>
          {listHeader}
          <ApprovalCardSkeleton count={3} />
        </View>
      ) : tasksQuery.isError ? (
        <View style={styles.loadingWrap}>
          <ErrorState
            message={tasksQuery.error instanceof Error ? tasksQuery.error.message : 'Unable to load tasks.'}
            onRetry={() => void tasksQuery.refetch()}
          />
        </View>
      ) : (
        <FlashList
          data={visibleTasks}
          keyExtractor={(item) => item.id}
          renderItem={renderTaskItem}
          ListHeaderComponent={listHeader}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <EmptyState
              title="No Tasks in This View"
              message="Tap the + button below to create a task, launch a project, or schedule a meeting."
            />
          }
        />
      )}

      <QuickCreateFabPopup
        onAddTask={() => setCreateModalOpen(true)}
        onAddProject={() => router.push('/sheets/create-project' as never)}
        onScheduleMeeting={() => router.push('/sheets/calendar-event-form' as never)}
      />

      <CreateWorkspaceTaskModal
        visible={createModalOpen}
        folders={folders}
        defaultFolderId={selectedFolderId}
        onClose={() => setCreateModalOpen(false)}
        onCreated={refreshTasks}
      />

      <WorkspaceTaskDetailModal
        task={selectedTask}
        visible={Boolean(selectedTask)}
        onClose={() => setSelectedTaskId(null)}
        onMutated={refreshTasks}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  loadingWrap: { padding: 16, gap: 16 },
  listContent: { padding: 16, paddingBottom: 108 },
  headerStack: { gap: 16, marginBottom: 14 },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 2,
  },
  doneTogglePill: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  bucketPillBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 5,
    borderRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  bucketPillItem: {
    flex: 1,
    minHeight: 42,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  folderBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  backPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    paddingHorizontal: 8,
  },
});
