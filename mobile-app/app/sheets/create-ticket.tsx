import React, { useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { type CreateMobileTicketPayload, hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

// FIX-084: Align ticket categories with server helpdesk.routes.ts defaultAgentMap
const CATEGORIES = [
  'IT & Hardware',
  'Payroll & Salary',
  'Leave & Attendance',
  'HR Policies',
  'Workplace & Facilities',
] as const;
const PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;

export default function CreateTicketSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('IT & Hardware');
  const [priority, setPriority] = useState<(typeof PRIORITIES)[number]>('medium');
  const [description, setDescription] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const descriptionRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const createMutation = useMutation({
    mutationFn: (payload: CreateMobileTicketPayload) => hrmsApi.createMobileTicket(payload),
    onSuccess: async () => {
      notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['mobile-tickets'] });
      router.back();
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit ticket.');
      notifyError();
    },
  });

  const handleSubmit = () => {
    setErrorMsg(null);
    if (!subject.trim()) {
      setErrorMsg('Ticket subject is required.');
      notifyError();
      return;
    }
    if (!description.trim()) {
      setErrorMsg('Please describe the issue.');
      notifyError();
      return;
    }
    createMutation.mutate({
      subject: subject.trim(),
      category,
      priority,
      description: description.trim(),
    });
  };

  return (
    <View
      style={[
        styles.root,
        Platform.OS !== 'ios' ? { backgroundColor: theme.bgCanvas } : undefined,
      ]}
    >
      <Stack.Screen options={{ title: 'New Support Ticket' }} />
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
            key: 'submit',
            icon: 'checkmark',
            accessibilityLabel: 'Submit Ticket',
            disabled: createMutation.isPending || !subject.trim() || !description.trim(),
            onPress: handleSubmit,
          },
        ]}
      />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        extraScrollHeight={104}
      >
          <GroupedSection title="Ticket Details">
            <GroupedRow>
              <AppText variant="captionSemiBold">Subject *</AppText>
              <TextInput
                value={subject}
                onChangeText={setSubject}
                autoCapitalize="sentences"
                returnKeyType="next"
                onSubmitEditing={() => descriptionRef.current?.focus()}
                placeholder="Brief summary of the issue"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
              />
            </GroupedRow>
            <GroupedRow>
              <AppText variant="captionSemiBold">Category</AppText>
              <View style={styles.chipRow}>
                {CATEGORIES.map((cat) => {
                  const active = category === cat;
                  return (
                    <Pressable
                      key={cat}
                      onPress={() => setCategory(cat)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? theme.accentInfo : theme.bgCanvas,
                          borderColor: active ? theme.accentInfo : theme.border,
                        },
                      ]}
                    >
                      <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                        {cat}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </GroupedRow>
            <GroupedRow>
              <AppText variant="captionSemiBold">Priority</AppText>
              <View style={styles.chipRow}>
                {PRIORITIES.map((pr) => {
                  const active = priority === pr;
                  return (
                    <Pressable
                      key={pr}
                      onPress={() => setPriority(pr)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                          borderColor: active ? theme.brandPrimary : theme.border,
                        },
                      ]}
                    >
                      <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                        {pr.toUpperCase()}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </GroupedRow>
            <GroupedRow>
              <AppText variant="captionSemiBold">Description *</AppText>
              <TextInput
                ref={descriptionRef}
                value={description}
                onChangeText={setDescription}
                multiline
                autoCapitalize="sentences"
                placeholder="Explain steps, screenshots, or urgency..."
                placeholderTextColor={theme.textMuted}
                style={[styles.textArea, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
              />
            </GroupedRow>
          </GroupedSection>

          {errorMsg ? (
            <AppText variant="captionSemiBold" color={theme.danger}>
              {errorMsg}
            </AppText>
          ) : null}

          {Platform.OS === 'web' ? (
            <AppButton
              label={createMutation.isPending ? 'Submitting...' : 'Submit Ticket'}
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
  input: {
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  textArea: {
    minHeight: 96,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    fontSize: 16,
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
