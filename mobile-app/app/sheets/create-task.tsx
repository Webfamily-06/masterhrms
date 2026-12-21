import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { BottomSheetFrame } from '@/components/ui/bottom-sheet-frame';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { SpringToggle } from '@/components/ui/motion-primitives';
import { DatePickerField } from '@/components/ui/picker-fields';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  type CreateMobileProjectTaskPayload,
  type MobileProjectOrgUser,
  hrmsApi,
} from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

const PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;

export default function CreateProjectTaskSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { projectId, projectName, status: defaultStatus } = useLocalSearchParams<{
    projectId?: string;
    projectName?: string;
    status?: string;
  }>();

  const resolvedProjectId = String(projectId || 'my-workspace-tasks');
  const isWorkspaceProject = resolvedProjectId !== 'my-workspace-tasks';

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]>('medium');
  const [dueDate, setDueDate] = useState('');
  const [estimatedHours, setEstimatedHours] = useState('2');
  const [storyPoints, setStoryPoints] = useState('3');
  const [billable, setBillable] = useState(true);
  const [sprintId, setSprintId] = useState('');
  const [milestoneId, setMilestoneId] = useState('');
  const [selectedAssignees, setSelectedAssignees] = useState<MobileProjectOrgUser[]>([]);
  const [assigneeSearch, setAssigneeSearch] = useState('');
  const [fallbackAssignee, setFallbackAssignee] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const detailQuery = useQuery({
    queryKey: ['mobile-project-detail', resolvedProjectId],
    queryFn: () => hrmsApi.getMobileProjectDetail(resolvedProjectId),
    enabled: isWorkspaceProject,
  });

  const sprintsQuery = useQuery({
    queryKey: ['mobile-project-sprints', resolvedProjectId],
    queryFn: () => hrmsApi.getProjectSprints(resolvedProjectId),
    enabled: isWorkspaceProject,
  });

  const orgPeople = useMemo(() => {
    const map = new Map<string, MobileProjectOrgUser>();
    for (const m of detailQuery.data?.project?.members || []) {
      const k = String(m.email || m.userId || m.name).toLowerCase();
      map.set(k, { userId: m.userId, name: m.name, email: m.email, avatarUrl: m.avatarUrl });
    }
    for (const u of detailQuery.data?.orgUsers || []) {
      const k = String(u.email || u.userId || u.name).toLowerCase();
      map.set(k, { ...map.get(k), ...u });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [detailQuery.data?.orgUsers, detailQuery.data?.project?.members]);

  const filteredPeople = useMemo(() => {
    const q = assigneeSearch.trim().toLowerCase();
    if (!q) return orgPeople.slice(0, 12);
    return orgPeople.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.position || '').toLowerCase().includes(q)
    );
  }, [assigneeSearch, orgPeople]);

  const activeOrPlannedSprints = useMemo(
    () => (sprintsQuery.data || []).filter((s) => s.status !== 'completed'),
    [sprintsQuery.data]
  );

  const toggleAssignee = (person: MobileProjectOrgUser) => {
    impactLight();
    setSelectedAssignees((prev) => {
      const exists = prev.some(
        (p) =>
          (p.email && p.email.toLowerCase() === person.email.toLowerCase()) ||
          (p.userId && p.userId === person.userId)
      );
      return exists
        ? prev.filter(
            (p) =>
              !(
                (p.email && p.email.toLowerCase() === person.email.toLowerCase()) ||
                (p.userId && p.userId === person.userId)
              )
          )
        : [...prev, person];
    });
  };

  const createMutation = useMutation({
    mutationFn: (payload: CreateMobileProjectTaskPayload) =>
      hrmsApi.createMobileProjectTask(resolvedProjectId, payload),
    onSuccess: async () => {
      void notifySuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['mobile-project-detail', resolvedProjectId] }),
        queryClient.invalidateQueries({ queryKey: ['mobile-projects'] }),
        queryClient.invalidateQueries({ queryKey: ['app-tasks'] }),
      ]);
      router.back();
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create task.');
      void notifyError();
    },
  });

  const handleSubmit = () => {
    setErrorMsg(null);
    if (!title.trim()) {
      setErrorMsg('Task title is required.');
      void notifyError();
      return;
    }
    const assigneesPayload = selectedAssignees.map((a) => ({
      userId: a.userId || null,
      name: a.name,
      email: a.email,
      avatarUrl: a.avatarUrl || null,
    }));
    createMutation.mutate({
      title: title.trim(),
      description: description.trim() || undefined,
      priority,
      status: defaultStatus || 'todo',
      dueDate: dueDate.trim() || undefined,
      assignee: assigneesPayload[0]?.name || fallbackAssignee.trim() || undefined,
      assignees: assigneesPayload.length > 0 ? assigneesPayload : undefined,
      sprintId: sprintId || undefined,
      milestoneId: milestoneId || undefined,
      estimatedHours: Number(estimatedHours || 0) || undefined,
      storyPoints: Number(storyPoints || 0) || undefined,
      billable,
    });
  };

  return (
    <BottomSheetFrame
      title={projectName ? `New Task · ${projectName}` : 'New Project Task'}
      variant="sheet"
      onClose={() => router.back()}
      disableBackdropDismiss={createMutation.isPending}
      rightAction={{
        icon: 'checkmark',
        accessibilityLabel: 'Create Task',
        disabled: createMutation.isPending || !title.trim(),
        onPress: handleSubmit,
      }}
    >
      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        extraScrollHeight={104}
      >
        <GroupedSection title="Task Details" disableViewToggle>
          <GroupedRow>
            <AppText variant="captionSemiBold">Task Title *</AppText>
            <TextInput
              testID="create-task-title-input"
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Finalize Q3 payroll audit"
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="next"
              style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
            />
          </GroupedRow>
          <GroupedRow>
            <AppText variant="captionSemiBold">Description</AppText>
            <TextInput
              value={description}
              onChangeText={setDescription}
              multiline
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              placeholder="Scope, acceptance notes..."
              placeholderTextColor={theme.textMuted}
              style={[styles.textArea, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
            />
          </GroupedRow>
          <GroupedRow>
            <AppText variant="captionSemiBold">Priority</AppText>
            <View style={styles.chipRow}>
              {PRIORITIES.map((p) => {
                const active = priority === p;
                return (
                  <Pressable
                    key={p}
                    onPress={() => setPriority(p)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                        borderColor: active ? theme.brandPrimary : theme.border,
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
          <GroupedRow>
            <View style={styles.rowTwo}>
              <DatePickerField
                testID="task-due-date-picker"
                label="Due Date"
                value={dueDate}
                onChange={setDueDate}
                style={styles.flex}
              />
              <View style={{ width: 92 }}>
                <AppText variant="captionSemiBold">Est. Hours</AppText>
                <TextInput
                  value={estimatedHours}
                  onChangeText={setEstimatedHours}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="decimal-pad"
                  returnKeyType="next"
                  placeholder="2"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </View>
              <View style={{ width: 84 }}>
                <AppText variant="captionSemiBold">Points</AppText>
                <TextInput
                  value={storyPoints}
                  onChangeText={setStoryPoints}
                  autoComplete="off"
                  textContentType="none"
                  keyboardType="number-pad"
                  returnKeyType="next"
                  placeholder="3"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </View>
            </View>
          </GroupedRow>
          <GroupedRow>
            <View style={styles.toggleRow}>
              <View>
                <AppText variant="captionSemiBold">Billable Task</AppText>
                <AppText variant="micro" color={theme.textMuted}>
                  Track time toward client invoicing
                </AppText>
              </View>
              <SpringToggle value={billable} onValueChange={setBillable} accessibilityLabel="Billable Task" />
            </View>
          </GroupedRow>
        </GroupedSection>

        {isWorkspaceProject ? (
          <GroupedSection title="Assignees (Organization Team)" disableViewToggle>
            {orgPeople.length > 0 ? (
              <GroupedRow>
                <TextInput
                  value={assigneeSearch}
                  onChangeText={setAssigneeSearch}
                  placeholder="Search teammate by name or role..."
                  placeholderTextColor={theme.textMuted}
                  autoComplete="name"
                  textContentType="name"
                  autoCapitalize="none"
                  returnKeyType="search"
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary, marginBottom: 8 }]}
                />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {filteredPeople.map((person) => {
                    const selected = selectedAssignees.some(
                      (a) =>
                        (a.email && a.email.toLowerCase() === person.email.toLowerCase()) ||
                        (a.userId && a.userId === person.userId)
                    );
                    return (
                      <Pressable
                        key={person.email || person.userId || person.name}
                        onPress={() => toggleAssignee(person)}
                        style={[
                          styles.chip,
                          {
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 5,
                            backgroundColor: selected ? theme.brandPrimary : theme.bgCanvas,
                            borderColor: selected ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        {selected ? (
                          <AppSymbol name="checkmark" size={11} color={theme.textOnBrand} weight="bold" />
                        ) : null}
                        <AppText variant="micro" color={selected ? theme.textOnBrand : theme.textSecondary}>
                          {person.name}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </GroupedRow>
            ) : (
              <GroupedRow>
                <AppText variant="captionSemiBold">Assignee Name</AppText>
                <TextInput
                  value={fallbackAssignee}
                  onChangeText={setFallbackAssignee}
                  autoComplete="name"
                  textContentType="name"
                  autoCapitalize="words"
                  returnKeyType="done"
                  placeholder="Optional teammate name"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
              </GroupedRow>
            )}

            {activeOrPlannedSprints.length > 0 ? (
              <GroupedRow>
                <AppText variant="captionSemiBold" style={{ marginBottom: 6 }}>
                  Sprint
                </AppText>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  <Pressable
                    onPress={() => setSprintId('')}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: !sprintId ? theme.accentInfo : theme.bgCanvas,
                        borderColor: !sprintId ? theme.accentInfo : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="micro" color={!sprintId ? theme.textOnBrand : theme.textSecondary}>
                      Backlog
                    </AppText>
                  </Pressable>
                  {activeOrPlannedSprints.map((s) => {
                    const active = sprintId === s.id;
                    return (
                      <Pressable
                        key={s.id}
                        onPress={() => setSprintId(s.id)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? theme.accentInfo : theme.bgCanvas,
                            borderColor: active ? theme.accentInfo : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                          {s.name}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </GroupedRow>
            ) : null}

            {(detailQuery.data?.milestones || []).length > 0 ? (
              <GroupedRow isLast>
                <AppText variant="captionSemiBold" style={{ marginBottom: 6 }}>
                  Milestone
                </AppText>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                  {(detailQuery.data?.milestones || []).map((m) => {
                    const active = milestoneId === m.id;
                    return (
                      <Pressable
                        key={m.id}
                        onPress={() => setMilestoneId(active ? '' : m.id)}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: active ? theme.accentViolet : theme.bgCanvas,
                            borderColor: active ? theme.accentViolet : theme.border,
                          },
                        ]}
                      >
                        <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                          {m.title}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </GroupedRow>
            ) : null}
          </GroupedSection>
        ) : null}

        {errorMsg ? (
          <AppText variant="captionSemiBold" color={theme.danger}>
            {errorMsg}
          </AppText>
        ) : null}

        <AppButton
          testID="create-task-submit-btn"
          label={createMutation.isPending ? 'Creating Task...' : 'Create Task'}
          variant="primary"
          loading={createMutation.isPending}
          disabled={!title.trim()}
          onPress={handleSubmit}
        />
      </KeyboardAwareScrollView>
    </BottomSheetFrame>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 16, gap: 16, paddingBottom: 28 },
  rowTwo: { flexDirection: 'row', gap: 10 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  input: {
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  textArea: {
    minHeight: 76,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 10,
    justifyContent: 'center',
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
