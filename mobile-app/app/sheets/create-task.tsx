import React, { useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { type CreateMobileProjectTaskPayload, hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

const PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;

export default function CreateProjectTaskSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { projectId, projectName } = useLocalSearchParams<{
    projectId?: string;
    projectName?: string;
  }>();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]>('medium');
  const [dueDate, setDueDate] = useState('');
  const [assignee, setAssignee] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: (payload: CreateMobileProjectTaskPayload) =>
      hrmsApi.createMobileProjectTask(String(projectId || ''), payload),
    onSuccess: async () => {
      notifySuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['mobile-project-detail', projectId] }),
        queryClient.invalidateQueries({ queryKey: ['mobile-projects'] }),
      ]);
      router.back();
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create task.');
      notifyError();
    },
  });

  const handleSubmit = () => {
    setErrorMsg(null);
    if (!projectId) {
      setErrorMsg('Select a project first.');
      notifyError();
      return;
    }
    if (!title.trim()) {
      setErrorMsg('Task title is required.');
      notifyError();
      return;
    }
    createMutation.mutate({
      title: title.trim(),
      description: description.trim() || undefined,
      priority,
      status: 'todo',
      dueDate: dueDate.trim() || undefined,
      assignee: assignee.trim() || undefined,
    });
  };

  return (
    <View
      style={[
        styles.root,
        Platform.OS !== 'ios' ? { backgroundColor: theme.bgCanvas } : undefined,
      ]}
    >
      <Stack.Screen options={{ title: projectName ? `New Task · ${projectName}` : 'New Project Task' }} />
      <HeaderToolbar
        placement="left"
        items={[
          {
            key: 'cancel',
            icon: 'xmark',
            accessibilityLabel: 'Cancel',
            disabled: createMutation.isPending,
            onPress: () => router.back(),
          },
        ]}
      />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'create',
            icon: 'checkmark',
            accessibilityLabel: 'Create Task',
            disabled: createMutation.isPending || !title.trim(),
            onPress: handleSubmit,
          },
        ]}
      />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        extraScrollHeight={104}
      >
          <GroupedSection title="Task Details">
            <GroupedRow>
              <AppText variant="captionSemiBold">Task Title *</AppText>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="e.g. Finalize Q3 payroll audit"
                placeholderTextColor={theme.textMuted}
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
                <View style={styles.flex}>
                  <AppText variant="captionSemiBold">Due Date (YYYY-MM-DD)</AppText>
                  <TextInput
                    value={dueDate}
                    onChangeText={setDueDate}
                    keyboardType="numbers-and-punctuation"
                    autoCapitalize="none"
                    returnKeyType="next"
                    placeholder="2026-12-31"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
                <View style={styles.flex}>
                  <AppText variant="captionSemiBold">Assignee</AppText>
                  <TextInput
                    value={assignee}
                    onChangeText={setAssignee}
                    autoComplete="name"
                    textContentType="name"
                    autoCapitalize="words"
                    returnKeyType="done"
                    onSubmitEditing={handleSubmit}
                    placeholder="Optional"
                    placeholderTextColor={theme.textMuted}
                    style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                  />
                </View>
              </View>
            </GroupedRow>
          </GroupedSection>

          {errorMsg ? (
            <AppText variant="captionSemiBold" color={theme.danger}>
              {errorMsg}
            </AppText>
          ) : null}

          {Platform.OS === 'web' ? (
            <AppButton
              label={createMutation.isPending ? 'Creating Task...' : 'Create Task'}
              variant="primary"
              loading={createMutation.isPending}
              onPress={handleSubmit}
            />
          ) : null}
        </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { padding: 16, gap: 16, paddingBottom: 36 },
  rowTwo: { flexDirection: 'row', gap: 10 },
  input: {
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  textArea: {
    minHeight: 76,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
