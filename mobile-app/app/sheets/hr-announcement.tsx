import React, { useRef, useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { EmptyState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';
import { isHrUser } from '@/utils/roles';

export default function HrAnnouncementSheet() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const allowed = isHrUser(user);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [priority, setPriority] = useState<'normal' | 'high' | 'urgent'>('normal');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const contentRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const mutation = useMutation({
    mutationFn: () =>
      hrmsApi.createHrAnnouncement({
        title: title.trim(),
        content: content.trim(),
        priority,
      }),
    onSuccess: async () => {
      void notifySuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['hr-announcements'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-announcements'] }),
      ]);
      router.back();
    },
    onError: (err: unknown) => {
      void notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to publish announcement.');
    },
  });

  const canSubmit = Boolean(allowed && title.trim() && content.trim() && !mutation.isPending);

  if (!allowed) {
    return (
      <View style={[styles.safe, { backgroundColor: Platform.OS === 'ios' ? 'transparent' : theme.bgCanvas }]}>
        <Stack.Screen options={{ title: 'Broadcast Announcement' }} />
        <View style={styles.scroll}>
          <EmptyState
            illustration="permissions"
            title="HR Access Required"
            message="Only HR Managers and Workspace Administrators can broadcast company announcements."
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.safe, { backgroundColor: Platform.OS === 'ios' ? 'transparent' : theme.bgCanvas }]}>
      <Stack.Screen options={{ title: 'Broadcast Announcement' }} />
      <HeaderToolbar
        placement="left"
        items={[
          { key: 'close', icon: 'xmark', accessibilityLabel: 'Close', onPress: () => router.back() },
        ]}
      />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'publish',
            icon: 'paperplane.fill',
            accessibilityLabel: 'Publish Announcement',
            disabled: !canSubmit,
            onPress: () => mutation.mutate(),
          },
        ]}
      />

      <KeyboardAwareScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        extraScrollHeight={104}
      >
        <View style={styles.field}>
          <AppText variant="captionSemiBold" color={theme.textSecondary}>
            PRIORITY
          </AppText>
          <SegmentedControl
            value={priority}
            onChange={setPriority}
            options={[
              { key: 'normal', label: 'Normal' },
              { key: 'high', label: 'High' },
              { key: 'urgent', label: 'Urgent' },
            ]}
          />
        </View>

        <View style={styles.field}>
          <AppText variant="captionSemiBold" color={theme.textSecondary}>
            HEADLINE
          </AppText>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Announcement title"
            placeholderTextColor={theme.textMuted}
            autoComplete="off"
            textContentType="none"
            autoCapitalize="sentences"
            returnKeyType="next"
            onSubmitEditing={() => contentRef.current?.focus()}
            style={[styles.input, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
          />
        </View>

        <View style={styles.field}>
          <AppText variant="captionSemiBold" color={theme.textSecondary}>
            MESSAGE
          </AppText>
          <TextInput
            ref={contentRef}
            value={content}
            onChangeText={setContent}
            placeholder="Write your company-wide message..."
            placeholderTextColor={theme.textMuted}
            autoComplete="off"
            textContentType="none"
            autoCapitalize="sentences"
            returnKeyType="done"
            multiline
            style={[styles.textArea, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
          />
        </View>

        {errorMsg ? (
          <AppText variant="caption" color={theme.danger}>
            {errorMsg}
          </AppText>
        ) : null}

        {Platform.OS === 'web' ? (
          <AppButton
            label={mutation.isPending ? 'Publishing...' : 'Publish Announcement'}
            variant="primary"
            loading={mutation.isPending}
            disabled={!canSubmit}
            onPress={() => mutation.mutate()}
          />
        ) : null}
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 14 },
  field: { gap: 6 },
  input: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  textArea: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 110,
    textAlignVertical: 'top',
    fontSize: 15,
  },
});
