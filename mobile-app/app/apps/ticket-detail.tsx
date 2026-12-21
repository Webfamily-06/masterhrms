import React, { useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { ModuleEmailModal } from '@/components/email/ModuleEmailModal';
import { KeyboardInsetSpacer } from '@/components/ui/keyboard-aware-scroll-view';
import { ChatThreadSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi, type MobileSupportTicket } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { canAccessSuperAppModule } from '@/utils/permissions';

export default function TicketDetailScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const mobileBootstrap = useAppStore((s) => s.mobileBootstrap);
  const moduleAllowed = canAccessSuperAppModule(user, 'tickets', mobileBootstrap);
  const { id, code } = useLocalSearchParams<{ id?: string; code?: string }>();
  const ticketId = String(id || '');

  const [replyText, setReplyText] = useState('');
  const [replyError, setReplyError] = useState<string | null>(null);
  const [emailModalOpen, setEmailModalOpen] = useState(false);

  const detailQuery = useQuery<MobileSupportTicket | null>({
    queryKey: ['mobile-ticket-detail', ticketId],
    queryFn: () => hrmsApi.getMobileTicketById(ticketId),
    enabled: moduleAllowed && Boolean(ticketId),
  });

  const replyMutation = useMutation({
    mutationFn: (message: string) => hrmsApi.replyMobileTicket(ticketId, message),
    onSuccess: async () => {
      setReplyText('');
      setReplyError(null);
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['mobile-ticket-detail', ticketId] }),
        queryClient.invalidateQueries({ queryKey: ['mobile-tickets'] }),
      ]);
    },
    onError: (err) => {
      setReplyError(err instanceof Error ? err.message : 'Unable to send reply.');
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    },
  });

  const detail = detailQuery.data;
  const comments = detail?.comments || [];

  if (!moduleAllowed) {
    return (
      <View style={[styles.root, { backgroundColor: theme.bgCanvas }]}>
        <Stack.Screen options={{ title: code || 'Ticket Thread' }} />
        <View style={styles.content}>
          <EmptyState
            illustration="permissions"
            title="Module Not Enabled"
            message="Support Tickets is not enabled for your workspace or account role."
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: detail?.ticketCode || code || 'Ticket Thread' }} />
      {detail ? (
        <HeaderToolbar
          placement="right"
          items={[
            {
              key: 'email-update',
              icon: 'envelope',
              accessibilityLabel: 'Email Ticket Update',
              onPress: () => setEmailModalOpen(true),
            },
          ]}
        />
      ) : null}
      <View style={styles.flex}>
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        >
          {detailQuery.isLoading ? (
            <ChatThreadSkeleton />
          ) : detailQuery.isError || !detail ? (
            <ErrorState
              message={
                detailQuery.error instanceof Error
                  ? detailQuery.error.message
                  : 'Unable to load ticket details.'
              }
              onRetry={() => void detailQuery.refetch()}
            />
          ) : (
            <>
              <GroupedSection title="Ticket Summary">
                <GroupedRow>
                  <View style={styles.rowBetween}>
                    <AppBadge label={String(detail.status || 'OPEN').toUpperCase()} tone="info" />
                    <AppBadge label={String(detail.priority || 'MEDIUM').toUpperCase()} tone="warning" />
                  </View>
                  <AppText variant="h3">{detail.subject}</AppText>
                  {detail.description ? (
                    <AppText variant="body" color={theme.textSecondary}>
                      {detail.description}
                    </AppText>
                  ) : null}
                </GroupedRow>
              </GroupedSection>

              {comments.length === 0 ? (
                <EmptyState
                  title="No Replies Yet"
                  message="Add a comment below to update your support team."
                />
              ) : (
                <GroupedSection title="Conversation Thread">
                  {comments.map((c, idx) => (
                    <GroupedRow key={c.id || String(idx)}>
                      <View style={styles.rowBetween}>
                        <AppText variant="captionSemiBold">{c.authorName || 'Support'}</AppText>
                        <AppText variant="micro" color={theme.textMuted}>
                          {c.createdAt ? new Date(c.createdAt).toLocaleString() : ''}
                        </AppText>
                      </View>
                      <AppText variant="body" color={theme.textPrimary}>
                        {c.message}
                      </AppText>
                    </GroupedRow>
                  ))}
                </GroupedSection>
              )}
            </>
          )}
        </ScrollView>

        {replyError ? (
          <AppText variant="captionSemiBold" color={theme.danger} style={styles.replyErr}>
            {replyError}
          </AppText>
        ) : null}

        <View
          style={[
            styles.composer,
            { backgroundColor: theme.bgSurface, borderTopColor: theme.border },
          ]}
        >
          <TextInput
            value={replyText}
            onChangeText={setReplyText}
            placeholder="Write a reply..."
            placeholderTextColor={theme.textMuted}
            autoCapitalize="sentences"
            returnKeyType="send"
            onSubmitEditing={() => {
              if (!replyText.trim() || replyMutation.isPending) return;
              replyMutation.mutate(replyText.trim());
            }}
            style={[
              styles.input,
              { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary },
            ]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Send ticket reply"
            disabled={!replyText.trim() || replyMutation.isPending}
            onPress={() => {
              if (!replyText.trim()) return;
              replyMutation.mutate(replyText.trim());
            }}
            style={[
              styles.sendBtn,
              {
                backgroundColor: theme.brandPrimary,
                opacity: !replyText.trim() || replyMutation.isPending ? 0.5 : 1,
              },
            ]}
          >
            <AppSymbol name="paperplane" size={17} color={theme.textOnBrand} weight="semibold" filled />
          </Pressable>
        </View>
        <KeyboardInsetSpacer />
      </View>

      {detail ? (
        <ModuleEmailModal
          visible={emailModalOpen}
          onClose={() => setEmailModalOpen(false)}
          module="helpdesk"
          title={`Email Ticket ${detail.ticketCode || code || ''}`}
          description="Send an official helpdesk update via your Support routing or MasterHRMS Default Mail."
          defaultSubject={`[${detail.ticketCode || 'Ticket'}] ${detail.subject || 'Update'}`}
          defaultBody={`Hello,\n\nHere is an update on your support ticket [${detail.ticketCode || detail.id}]: ${detail.subject}\nCurrent Status: ${detail.status}`}
          sourceResourceId={detail.id}
          endpoint={`/api/helpdesk/tickets/${encodeURIComponent(detail.id)}/email-update`}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  content: { padding: 16, gap: 16, paddingBottom: 24 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  replyErr: { paddingHorizontal: 16, paddingBottom: 6 },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    minHeight: 44,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
