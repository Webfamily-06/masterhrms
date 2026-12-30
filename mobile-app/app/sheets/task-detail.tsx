import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatShortDate } from '@/components/ess/helpers';
import { AnimatedMobileFileUpload } from '@/components/file-upload';
import { resolveProjectColumns } from '@/components/projects/project-workspace-tabs';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppInput } from '@/components/ui/app-input';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { CanonicalFileIcon, resolveCanonicalFileKind } from '@/components/ui/file-type-icon';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { MorphActionButton, type MorphButtonState } from '@/components/ui/motion-primitives';
import { DatePickerField } from '@/components/ui/picker-fields';
import { RadioCardGroup } from '@/components/ui/radio-card';
import { showErrorToast, showSuccessToast } from '@/components/ui/toast-host';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  hrmsApi,
  type MobileProjectOrgUser,
  type MobileProjectSubtask,
} from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import type { PickedProofAttachment } from '@/utils/attachment-picker';
import { impactLight, notifyError, notifySuccess, selectionTick } from '@/utils/haptics';

type PickerSheet = null | 'status' | 'priority' | 'people' | 'attach' | 'delete';

const PRIORITY_OPTIONS = [
  { value: 'low', title: 'Low Priority', subtitle: 'Backlog or flexible schedule' },
  { value: 'medium', title: 'Medium Priority', subtitle: 'Standard sprint delivery' },
  { value: 'high', title: 'High Priority', subtitle: 'Needs attention this cycle' },
  { value: 'critical', title: 'Critical Blocker', subtitle: 'Immediate escalation required' },
] as const;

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

  const columns = useMemo(
    () => resolveProjectColumns(detailQuery.data?.project),
    [detailQuery.data?.project]
  );

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<string>('todo');
  const [priority, setPriority] = useState<string>('medium');
  const [dueDate, setDueDate] = useState('');
  const [subtasks, setSubtasks] = useState<MobileProjectSubtask[]>([]);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [selectedAssignees, setSelectedAssignees] = useState<MobileProjectOrgUser[]>([]);
  const [commentText, setCommentText] = useState('');
  const [activePicker, setActivePicker] = useState<PickerSheet>(null);
  const [peopleSearch, setPeopleSearch] = useState('');
  const [pickedAttachment, setPickedAttachment] = useState<PickedProofAttachment | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [saveState, setSaveState] = useState<MorphButtonState>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!task) return;
    setTitle(task.title || '');
    setDescription(task.description || '');
    setStatus(task.status || 'todo');
    setPriority(task.priority || 'medium');
    setDueDate(task.dueDate ? String(task.dueDate).slice(0, 10) : '');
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

  // Workload lookup for People Picker hints
  const workloadMap = useMemo(() => {
    const m = new Map<string, { openTasks: number; overloaded: boolean }>();
    for (const w of detailQuery.data?.health?.workloadByPerson || []) {
      m.set(w.key.toLowerCase(), { openTasks: w.openTasks, overloaded: w.overloaded });
      if (w.name) m.set(w.name.toLowerCase(), { openTasks: w.openTasks, overloaded: w.overloaded });
    }
    return m;
  }, [detailQuery.data?.health?.workloadByPerson]);

  const filteredPeople = useMemo(() => {
    const q = peopleSearch.trim().toLowerCase();
    if (!q) return orgPeople;
    return orgPeople.filter(
      (p) => p.name.toLowerCase().includes(q) || (p.email || '').toLowerCase().includes(q)
    );
  }, [orgPeople, peopleSearch]);

  // Floating @mention autocomplete detection
  const activeMentionQuery = useMemo(() => {
    const match = commentText.match(/(?:^|\s)@([a-zA-Z0-9._-]{0,30})$/);
    return match ? match[1].toLowerCase() : null;
  }, [commentText]);

  const mentionCandidates = useMemo(() => {
    if (activeMentionQuery === null) return [];
    return orgPeople
      .filter(
        (p) =>
          !activeMentionQuery ||
          p.name.toLowerCase().includes(activeMentionQuery) ||
          (p.email || '').toLowerCase().includes(activeMentionQuery)
      )
      .slice(0, 5);
  }, [activeMentionQuery, orgPeople]);

  const handleInsertMention = (person: MobileProjectOrgUser) => {
    selectionTick();
    setCommentText((prev) =>
      prev.replace(/(?:^|\s)@[a-zA-Z0-9._-]{0,30}$/, (full) => {
        const leadingSpace = full.startsWith(' ') ? ' ' : '';
        return `${leadingSpace}@${person.name} `;
      })
    );
  };

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['mobile-project-detail', pid] }),
      queryClient.invalidateQueries({ queryKey: ['mobile-project-health', pid] }),
      queryClient.invalidateQueries({ queryKey: ['mobile-project-activity', pid] }),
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
      showSuccessToast('Comment posted');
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
      showSuccessToast('Task deleted');
      await invalidateAll();
      router.back();
    },
    onError: (err) => {
      void notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete task.');
    },
  });

  const handleUploadAttachment = async (file: PickedProofAttachment) => {
    setPickedAttachment(file);
    setUploadingFile(true);
    try {
      await hrmsApi.uploadProjectFile(pid, {
        uri: file.uri || file.dataUrl,
        name: file.name || `task-file-${Date.now()}`,
        type: file.mimeType,
      });
      void notifySuccess();
      showSuccessToast('File attached', file.name);
      setPickedAttachment(null);
      setActivePicker(null);
      await invalidateAll();
    } catch (err: unknown) {
      void notifyError();
      showErrorToast('Upload failed', err instanceof Error ? err.message : 'Unable to attach file.');
    } finally {
      setUploadingFile(false);
    }
  };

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
        dueDate: dueDate || null,
        subtasks,
        assignees: selectedAssignees.length > 0 ? selectedAssignees : undefined,
        assignee: selectedAssignees[0]?.name,
      });
      setSaveState('success');
      void notifySuccess();
      showSuccessToast('Task saved');
      await invalidateAll();
      setTimeout(() => router.back(), 220);
    } catch (err) {
      setSaveState('error');
      void notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update task.');
    }
  };

  const isRunningThisTask = activeTimerQuery.data?.taskId === tid;
  const subDone = subtasks.filter((s) => s.done).length;
  const statusLabel = columns.find((c) => c.key === status)?.label || status.replace(/_/g, ' ').toUpperCase();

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
                style={{ paddingHorizontal: 14, minHeight: 44 }}
              />
            </View>
          </AppCard>
        ) : null}

        {/* Core Editable Fields */}
        <GroupedSection title="Task Fields" disableViewToggle>
          <GroupedRow>
            <AppInput
              label="Title"
              required
              value={title}
              onChangeText={setTitle}
              placeholder="Task title"
              autoCapitalize="sentences"
              maxLength={150}
              returnKeyType="next"
            />
          </GroupedRow>
          <GroupedRow isLast>
            <AppInput
              variant="multiline"
              label="Description"
              value={description}
              onChangeText={setDescription}
              placeholder="Details and acceptance criteria..."
              autoCapitalize="sentences"
              maxLength={500}
              showCounter
            />
          </GroupedRow>
        </GroupedSection>

        {/* Tappable Metadata Picker Rows (Status / Priority / People / Date / Attach) */}
        <GroupedSection title="Workflow & Assignment" disableViewToggle>
          <GroupedRow
            title="Status"
            subtitle="Tap to pick column"
            trailing={<AppBadge label={statusLabel} tone={status === 'done' ? 'success' : 'info'} />}
            onPress={() => {
              impactLight();
              setActivePicker('status');
            }}
            showChevron
          />
          <GroupedRow
            title="Priority"
            subtitle="Tap to set urgency"
            trailing={
              <AppBadge
                label={priority.toUpperCase()}
                tone={priority === 'critical' ? 'danger' : priority === 'high' ? 'warning' : 'info'}
              />
            }
            onPress={() => {
              impactLight();
              setActivePicker('priority');
            }}
            showChevron
          />
          {!isPersonal ? (
            <GroupedRow
              title="Assignees"
              subtitle={
                selectedAssignees.length > 0
                  ? selectedAssignees.map((a) => a.name).join(', ')
                  : 'Unassigned · tap to assign with workload hints'
              }
              trailing={<AppBadge label={String(selectedAssignees.length)} tone="neutral" />}
              onPress={() => {
                impactLight();
                setActivePicker('people');
              }}
              showChevron
            />
          ) : null}
          <GroupedRow>
            <DatePickerField label="Due Date" value={dueDate} onChange={setDueDate} />
          </GroupedRow>
          {!isPersonal ? (
            <GroupedRow
              title="Attachments"
              subtitle={`${task?.attachments?.length || 0} file(s) · Tap to attach Camera, Photo, or File`}
              onPress={() => {
                impactLight();
                setActivePicker('attach');
              }}
              showChevron
              isLast
            />
          ) : null}
        </GroupedSection>

        {!isPersonal ? (
          <GroupedSection title={`Subtasks (${subDone}/${subtasks.length})`} disableViewToggle>
            {subtasks.map((st) => (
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
                    name={st.done ? 'checkmark.square' : 'circle'}
                    size={18}
                    filled={st.done}
                    color={st.done ? theme.success : theme.textMuted}
                    weight="medium"
                  />
                }
                trailing={
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove subtask ${st.title}`}
                    onPress={() => setSubtasks((prev) => prev.filter((x) => x.id !== st.id))}
                    style={styles.iconHit}
                  >
                    <AppSymbol name="trash" size={14} color={theme.danger} weight="medium" />
                  </Pressable>
                }
                isLast={false}
              />
            ))}
            <GroupedRow isLast>
              <View style={styles.rowGap}>
                <View style={styles.flex}>
                  <AppInput
                    value={newSubtaskTitle}
                    onChangeText={setNewSubtaskTitle}
                    placeholder="Add subtask..."
                    autoCapitalize="sentences"
                    returnKeyType="done"
                  />
                </View>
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
                  style={{ paddingHorizontal: 14, minHeight: 48 }}
                />
              </View>
            </GroupedRow>
          </GroupedSection>
        ) : null}

        {Array.isArray(task?.attachments) && task.attachments.length > 0 ? (
          <GroupedSection title="Attached Files" disableViewToggle>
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
              {/* Floating @mention Autocomplete Popover */}
              {mentionCandidates.length > 0 ? (
                <View
                  testID="task-mention-popover"
                  style={[styles.mentionPopover, { backgroundColor: theme.bgSurface, borderColor: theme.brandPrimary }]}
                >
                  <AppText variant="micro" color={theme.brandPrimary}>
                    MENTION TEAMMATE
                  </AppText>
                  {mentionCandidates.map((person) => (
                    <Pressable
                      key={person.email || person.name}
                      accessibilityRole="button"
                      onPress={() => handleInsertMention(person)}
                      style={styles.mentionRow}
                    >
                      <AppText variant="captionSemiBold">{person.name}</AppText>
                      <AppText variant="micro" color={theme.textMuted} numberOfLines={1}>
                        {person.email}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              <View style={styles.rowGap}>
                <View style={styles.flex}>
                  <AppInput
                    value={commentText}
                    onChangeText={setCommentText}
                    placeholder="Write comment (type @ to mention)..."
                    autoCapitalize="sentences"
                    returnKeyType="send"
                    onSubmitEditing={() => {
                      if (commentText.trim()) commentMutation.mutate();
                    }}
                  />
                </View>
                <AppButton
                  label="Post"
                  disabled={!commentText.trim() || commentMutation.isPending}
                  onPress={() => commentMutation.mutate()}
                  style={{ paddingHorizontal: 14, minHeight: 48 }}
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
          testID="task-delete-trigger-btn"
          label="Delete Task"
          variant="danger"
          onPress={() => {
            impactLight();
            setActivePicker('delete');
          }}
        />
      </KeyboardAwareScrollView>

      {/* Dedicated Picker Bottom Sheets (Status / Priority / People / Attach / Delete Confirm) */}
      <Modal
        visible={Boolean(activePicker)}
        transparent
        animationType="slide"
        onRequestClose={() => setActivePicker(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
            <View style={styles.rowBetween}>
              <AppText variant="h3">
                {activePicker === 'status'
                  ? 'Select Status'
                  : activePicker === 'priority'
                    ? 'Select Priority'
                    : activePicker === 'people'
                      ? 'Assign Teammates'
                      : activePicker === 'attach'
                        ? 'Attach File to Task'
                        : 'Delete Task?'}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close picker sheet"
                onPress={() => setActivePicker(null)}
                style={styles.iconHit}
              >
                <AppSymbol name="xmark" size={18} color={theme.textPrimary} />
              </Pressable>
            </View>

            {activePicker === 'status' ? (
              <RadioCardGroup
                value={status}
                onChange={(val) => {
                  setStatus(val);
                  setActivePicker(null);
                }}
                options={columns.map((c) => ({
                  value: c.key,
                  title: c.label,
                  subtitle: `Set workflow status to ${c.label}`,
                }))}
              />
            ) : null}

            {activePicker === 'priority' ? (
              <RadioCardGroup
                value={priority}
                onChange={(val) => {
                  setPriority(val);
                  setActivePicker(null);
                }}
                options={PRIORITY_OPTIONS.map((p) => ({
                  value: p.value,
                  title: p.title,
                  subtitle: p.subtitle,
                }))}
              />
            ) : null}

            {activePicker === 'people' ? (
              <View style={styles.stack}>
                <AppInput
                  variant="search"
                  value={peopleSearch}
                  onChangeText={setPeopleSearch}
                  placeholder="Search teammate..."
                  clearable
                />
                <ScrollView style={{ maxHeight: 300 }} contentContainerStyle={styles.stack}>
                  {filteredPeople.map((person) => {
                    const sel = selectedAssignees.some(
                      (a) =>
                        (a.email && a.email.toLowerCase() === person.email.toLowerCase()) ||
                        (a.userId && a.userId === person.userId)
                    );
                    const load =
                      workloadMap.get((person.email || '').toLowerCase()) ||
                      workloadMap.get(person.name.toLowerCase());
                    return (
                      <Pressable
                        key={person.email || person.name}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: sel }}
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
                        style={[styles.personPickRow, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}
                      >
                        <AppSymbol
                          name={sel ? 'checkmark.circle' : 'circle'}
                          size={20}
                          filled={sel}
                          color={sel ? theme.brandPrimary : theme.textMuted}
                        />
                        <View style={styles.flex}>
                          <AppText variant="bodySemiBold">{person.name}</AppText>
                          <AppText variant="micro" color={theme.textSecondary}>
                            {load
                              ? `${load.openTasks} open task(s) · ${load.overloaded ? 'Overloaded' : 'Available'}`
                              : person.email}
                          </AppText>
                        </View>
                        {load?.overloaded ? <AppBadge label="BUSY" tone="danger" /> : null}
                      </Pressable>
                    );
                  })}
                </ScrollView>
                <AppButton label="Done" variant="primary" onPress={() => setActivePicker(null)} />
              </View>
            ) : null}

            {activePicker === 'attach' ? (
              <AnimatedMobileFileUpload
                compact
                title="Attach document or screenshot"
                subtitle="Camera, Photos, or PDF files"
                attachment={pickedAttachment}
                onAttach={(f) => void handleUploadAttachment(f)}
                onRemove={() => setPickedAttachment(null)}
                sources={['library', 'camera', 'document']}
                disabled={uploadingFile}
              />
            ) : null}

            {activePicker === 'delete' ? (
              <View style={styles.stack}>
                <AppText variant="body" color={theme.textSecondary}>
                  Are you sure you want to permanently delete "{title}"? Subtasks and comments on this
                  task will be removed.
                </AppText>
                <View style={styles.rowGap}>
                  <View style={styles.flex}>
                    <AppButton label="Cancel" variant="outline" onPress={() => setActivePicker(null)} />
                  </View>
                  <View style={styles.flex}>
                    <AppButton
                      label={deleteMutation.isPending ? 'Deleting...' : 'Delete Task'}
                      variant="danger"
                      loading={deleteMutation.isPending}
                      onPress={() => {
                        setActivePicker(null);
                        deleteMutation.mutate();
                      }}
                    />
                  </View>
                </View>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stack: { gap: 12 },
  content: { padding: 16, gap: 16, paddingBottom: 32 },
  timerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  rowGap: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  iconHit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  mentionPopover: {
    padding: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: 6,
    marginBottom: 8,
  },
  mentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 40,
    paddingHorizontal: 6,
  },
  personPickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    gap: 14,
    maxHeight: '86%',
  },
});
