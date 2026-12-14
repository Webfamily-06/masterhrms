import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatShortDate } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { CanonicalFileIcon, resolveCanonicalFileKind } from '@/components/ui/file-type-icon';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { MorphActionButton, type MorphButtonState } from '@/components/ui/motion-primitives';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  hrmsApi,
  type MobileProjectOrgUser,
  type MobileProjectSubtask,
} from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

const STATUS_OPTS = ['todo', 'in_progress', 'done'] as const;
const PRIORITY_OPTS = ['low', 'medium', 'high', 'critical'] as const;

export default function ProjectTaskDetailSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { projectId, taskId } = useLocalSearchParams<{ projectId: string; taskId: string }>();

  const pid = decodeURIComponent(String(projectId || 'my-workspace-tasks'));
  const tid = decodeURIComponent(String(taskId || ''));
  const isPersonal = pid === 'my-workspace-tasks';

  const detailQuery = useQuery({
    queryKey: ['mobile-project-detail', pid],
    queryFn: () => hrmsApi.getMobileProjectDetail(pid),
    enabled: Boolean(pid),
  });

  const activeTimerQuery = useQuery({
    queryKey: ['project-active-timer'],
    queryFn: () => hrmsApi.getActiveProjectTimer(),
    enabled: !isPersonal,
  });

  const task = useMemo(
    () => (detailQuery.data?.tasks || []).find((t) => t.id === tid) || null,
    [detailQuery.data?.tasks, tid]
  );

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<string>('todo');
  const [priority, setPriority] = useState<string>('medium');
  const [subtasks, setSubtasks] = useState<MobileProjectSubtask[]>([]);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [selectedAssignees, setSelectedAssignees] = useState<MobileProjectOrgUser[]>([]);
  const [commentText, setCommentText] = useState('');
  const [saveState, setSaveState] = useState<MorphButtonState>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!task) return;
    setTitle(task.title || '');
    setDescription(task.description || '');
    setStatus(task.status || 'todo');
    setPriority(task.priority || 'medium');
    setSubtasks(Array.isArray(task.subtasks) ? task.subtasks : []);
    setSelectedAssignees(
      Array.isArray(task.assignees)
        ? task.assignees.map((a) => ({
            userId: a.userId || null,
            name: a.name,
            email: a.email || '',
            avatarUrl: a.avatarUrl || null,
          }))
        : []
    );
  }, [task]);

  const orgPeople = useMemo(() => {
    const map = new Map<string, MobileProjectOrgUser>();
    for (const u of detailQuery.data?.orgUsers || []) {
      const k = String(u.email || u.userId || u.name).toLowerCase();
      map.set(k, u);
    }
    return Array.from(map.values());
  }, [detailQuery.data?.orgUsers]);

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['mobile-project-detail', pid] }),
      queryClient.invalidateQueries({ queryKey: ['mobile-projects'] }),
      queryClient.invalidateQueries({ queryKey: ['project-active-timer'] }),
    ]);
  };

  const timerToggleMutation = useMutation({
    mutationFn: async () => {
      if (activeTimerQuery.data?.taskId === tid) {
        return hrmsApi.stopProjectTimer();
      }
      return hrmsApi.startProjectTimer({
        projectId: pid,
        taskId: tid,
        notes: task?.title,
      });
    },
    onSuccess: async () => {
      void notifySuccess();
      await invalidateAll();
    },
    onError: (err) => {
      void notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to toggle timer.');
    },
  });

  const commentMutation = useMutation({
    mutationFn: () =>
      hrmsApi.updateMobileProjectTask(pid, tid, {
        newComment: commentText.trim(),
      }),
    onSuccess: async () => {
      void notifySuccess();
      setCommentText('');
      await invalidateAll();
    },
    onError: (err) => {
      void notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Failed to post comment.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => hrmsApi.deleteMobileProjectTask(pid, tid),
    onSuccess: async () => {
      void notifySuccess();
      await invalidateAll();
      router.back();
    },
    onError: (err) => {
      void notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete task.');
    },
  });

  const handleSave = async () => {
    if (!title.trim()) {
      setErrorMsg('Task title is required.');
      return;
    }
    try {
      setErrorMsg(null);
      setSaveState('loading');
      await hrmsApi.updateMobileProjectTask(pid, tid, {
        title: title.trim(),
        description: description.trim(),
        status,
        priority,
        subtasks,
        assignees: selectedAssignees.length > 0 ? selectedAssignees : undefined,
        assignee: selectedAssignees[0]?.name,
      });
      setSaveState('success');
      void notifySuccess();
      await invalidateAll();
      setTimeout(() => router.back(), 250);
    } catch (err) {
      setSaveState('error');
      void notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update task.');
    }
  };

  const isRunningThisTask = activeTimerQuery.data?.taskId === tid;

  return (
    <BottomSheetFrame
      title={task?.taskKey ? `${task.taskKey} · Task` : 'Task Details'}
      variant="sheet"
      onClose={() => router.back()}
      rightAction={{
        icon: 'checkmark',
        accessibilityLabel: 'Save Task Changes',
        disabled: saveState === 'loading' || !title.trim(),
        onPress: () => void handleSave(),
      }}
    >
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        extraScrollHeight={104}
      >
        {!isPersonal && task ? (
          <AppCard padding={12}>
            <View style={styles.timerRow}>
              <View style={styles.flex}>
                <AppText variant="captionSemiBold">
                  {isRunningThisTask ? 'Timer Running on This Task' : 'Live Time Tracker'}
                </AppText>
                <AppText variant="micro" color={theme.textSecondary}>
                  {isRunningThisTask
                    ? 'Stop now to log billable hours into Timesheets'
                    : 'Start timer while working on this deliverable'}
                </AppText>
              </View>
              <AppButton
                label={isRunningThisTask ? 'Stop Timer' : 'Start Timer'}
                variant={isRunningThisTask ? 'danger' : 'primary'}
                loading={timerToggleMutation.isPending}
                onPress={() => timerToggleMutation.mutate()}
                style={{ paddingHorizontal: 14, minHeight: 38 }}
              />
            </View>
          </AppCard>
        ) : null}

        <GroupedSection title="Task Fields" disableViewToggle>
          <GroupedRow>
            <AppText variant="captionSemiBold">Title</AppText>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Task title"
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="next"
              style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
          </GroupedRow>
          <GroupedRow>
            <AppText variant="captionSemiBold">Status</AppText>
            <View style={styles.chipRow}>
              {STATUS_OPTS.map((s) => {
                const active = status === s;
                return (
                  <Pressable
                    key={s}
                    onPress={() => {
                      impactLight();
                      setStatus(s);
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                      {s.replace('_', ' ').toUpperCase()}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </GroupedRow>
          <GroupedRow>
            <AppText variant="captionSemiBold">Priority</AppText>
            <View style={styles.chipRow}>
              {PRIORITY_OPTS.map((p) => {
                const active = priority === p;
                return (
                  <Pressable
                    key={p}
                    onPress={() => {
                      impactLight();
                      setPriority(p);
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.accentInfo : theme.bgCanvas,
                        borderColor: active ? theme.accentInfo : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                      {p.toUpperCase()}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </GroupedRow>
          <GroupedRow isLast>
            <AppText variant="captionSemiBold">Description</AppText>
            <TextInput
              value={description}
              onChangeText={setDescription}
              multiline
              placeholder="Details and notes..."
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              style={[styles.textArea, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
            />
          </GroupedRow>
        </GroupedSection>

        {!isPersonal && orgPeople.length > 0 ? (
          <GroupedSection title="Assignees" disableViewToggle>
            <GroupedRow isLast>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {orgPeople.map((person) => {
                  const sel = selectedAssignees.some(
                    (a) =>
                      (a.email && a.email.toLowerCase() === person.email.toLowerCase()) ||
                      (a.userId && a.userId === person.userId)
                  );
                  return (
                    <Pressable
                      key={person.email || person.name}
                      onPress={() => {
                        impactLight();
                        setSelectedAssignees((prev) =>
                          sel
                            ? prev.filter(
                                (a) =>
                                  !(
                                    (a.email && a.email.toLowerCase() === person.email.toLowerCase()) ||
                                    (a.userId && a.userId === person.userId)
                                  )
                              )
                            : [...prev, person]
                        );
                      }}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: sel ? theme.brandPrimary : theme.bgCanvas,
                          borderColor: sel ? theme.brandPrimary : theme.border,
                        },
                      ]}
                    >
                      <AppText variant="micro" color={sel ? theme.textOnBrand : theme.textSecondary}>
                        {person.name}
                      </AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </GroupedRow>
          </GroupedSection>
        ) : null}

        {!isPersonal ? (
          <GroupedSection title={`Subtasks (${subtasks.length})`} disableViewToggle>
            {subtasks.map((st, idx) => (
              <GroupedRow
                key={st.id}
                title={st.title}
                onPress={() => {
                  impactLight();
                  setSubtasks((prev) =>
                    prev.map((x) => (x.id === st.id ? { ...x, done: !x.done } : x))
                  );
                }}
                leading={
                  <AppSymbol
                    name="checkmark.square"
                    size={18}
                    filled={st.done}
                    color={st.done ? theme.success : theme.textMuted}
                    weight="medium"
                  />
                }
                trailing={
                  <Pressable
                    onPress={() => setSubtasks((prev) => prev.filter((x) => x.id !== st.id))}
                  >
                    <AppSymbol name="trash" size={14} color={theme.danger} weight="medium" />
                  </Pressable>
                }
                isLast={false}
              />
            ))}
            <GroupedRow isLast>
              <View style={styles.rowGap}>
                <TextInput
                  value={newSubtaskTitle}
                  onChangeText={setNewSubtaskTitle}
                  placeholder="Add subtask..."
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  autoCapitalize="sentences"
                  returnKeyType="done"
                  style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                />
                <AppButton
                  label="Add"
                  disabled={!newSubtaskTitle.trim()}
                  onPress={() => {
                    if (!newSubtaskTitle.trim()) return;
                    setSubtasks((prev) => [
                      ...prev,
                      { id: `sub-${Date.now()}`, title: newSubtaskTitle.trim(), done: false },
                    ]);
                    setNewSubtaskTitle('');
                  }}
                  style={{ paddingHorizontal: 14, minHeight: 40 }}
                />
              </View>
            </GroupedRow>
          </GroupedSection>
        ) : null}

        {Array.isArray(task?.attachments) && task.attachments.length > 0 ? (
          <GroupedSection title="Attachments" disableViewToggle>
            {task.attachments.map((att, idx) => (
              <GroupedRow
                key={att.id}
                title={att.name}
                leading={
                  <CanonicalFileIcon
                    kind={resolveCanonicalFileKind(att.name) || 'doc'}
                    size={20}
                  />
                }
                isLast={idx === (task.attachments?.length || 1) - 1}
              />
            ))}
          </GroupedSection>
        ) : null}

        {!isPersonal ? (
          <GroupedSection title={`Comments (${task?.comments?.length || 0})`} disableViewToggle>
            {(task?.comments || []).map((c) => (
              <GroupedRow
                key={c.id}
                title={c.author}
                subtitle={`${c.content} · ${formatShortDate(c.createdAt)}`}
              />
            ))}
            <GroupedRow isLast>
              <View style={styles.rowGap}>
                <TextInput
                  value={commentText}
                  onChangeText={setCommentText}
                  placeholder="Write comment..."
                  placeholderTextColor={theme.textMuted}
                  autoComplete="off"
                  textContentType="none"
                  autoCapitalize="sentences"
                  returnKeyType="send"
                  onSubmitEditing={() => {
                    if (commentText.trim()) commentMutation.mutate();
                  }}
                  style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                />
                <AppButton
                  label="Post"
                  disabled={!commentText.trim() || commentMutation.isPending}
                  onPress={() => commentMutation.mutate()}
                  style={{ paddingHorizontal: 14, minHeight: 40 }}
                />
              </View>
            </GroupedRow>
          </GroupedSection>
        ) : null}

        {errorMsg ? (
          <AppText variant="captionSemiBold" color={theme.danger}>
            {errorMsg}
          </AppText>
        ) : null}

        <MorphActionButton
          state={saveState}
          idleLabel="Save Changes"
          loadingLabel="Saving..."
          successLabel="Saved"
          errorLabel="Retry"
          disabled={!title.trim()}
          onPress={() => void handleSave()}
        />

        <AppButton
          label={deleteMutation.isPending ? 'Deleting...' : 'Delete Task'}
          variant="danger"
          loading={deleteMutation.isPending}
          onPress={() => deleteMutation.mutate()}
        />
      </KeyboardAwareScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 16, gap: 16, paddingBottom: 32 },
  timerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  rowGap: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    height: 42,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  textArea: {
    minHeight: 74,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
