import React, { useRef, useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppInput } from '@/components/ui/app-input';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { EmptyState } from '@/components/ui/state-view';
import { showSuccessToast } from '@/components/ui/toast-host';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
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
  const [titleError, setTitleError] = useState<string | null>(null);
  const [contentError, setContentError] = useState<string | null>(null);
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
      notifySuccess();
      showSuccessToast('Announcement published', 'Employees in your organization have been notified.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['hr-announcements'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-announcements'] }),
      ]);
      router.back();
    },
    onError: (err: unknown) => {
      notifyError();
      setErrorMsg(err instanceof Error ? err.message : 'Unable to publish announcement.');
    },
  });

  const handlePublish = () => {
    setErrorMsg(null);
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();
    let valid = true;

    if (trimmedTitle.length < 3) {
      setTitleError('Enter a headline with at least 3 characters.');
      valid = false;
    } else {
      setTitleError(null);
    }

    if (trimmedContent.length < 10) {
      setContentError('Write a message of at least 10 characters.');
      valid = false;
    } else {
      setContentError(null);
    }

    if (!valid) {
      notifyError();
      return;
    }
    mutation.mutate();
  };

  const canSubmit = Boolean(allowed && title.trim().length >= 3 && content.trim().length >= 10 && !mutation.isPending);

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
            onPress: handlePublish,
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

        <AppInput
          label="Headline"
          required
          value={title}
          onChangeText={(txt) => {
            setTitle(txt);
            if (titleError) setTitleError(null);
          }}
          placeholder="Announcement title"
          maxLength={120}
          showCounter
          clearable
          error={titleError}
          autoComplete="off"
          textContentType="none"
          autoCapitalize="sentences"
          returnKeyType="next"
          onSubmitEditing={() => contentRef.current?.focus()}
        />

        <AppInput
          ref={contentRef}
          label="Message"
          required
          variant="multiline"
          value={content}
          onChangeText={(txt) => {
            setContent(txt);
            if (contentError) setContentError(null);
          }}
          placeholder="Write your company-wide message..."
          maxLength={2000}
          showCounter
          error={contentError}
          autoComplete="off"
          textContentType="none"
          autoCapitalize="sentences"
          returnKeyType="done"
        />

        {errorMsg ? (
          <AppText variant="captionSemiBold" color={theme.danger}>
            {errorMsg}
          </AppText>
        ) : null}

        <AppButton
          label={mutation.isPending ? 'Publishing...' : 'Publish Announcement'}
          variant="primary"
          loading={mutation.isPending}
          disabled={!canSubmit}
          onPress={handlePublish}
        />
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 18 },
  field: { gap: 6 },
});
