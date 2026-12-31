import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppCard } from '@/components/ui/app-card';
import { AppInput } from '@/components/ui/app-input';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { ApprovalStepper, type ApprovalStepItem } from '@/components/ui/approval-stepper';
import { AppBadge } from '@/components/ui/badge';
import { CanonicalFileIcon, resolveCanonicalFileKind } from '@/components/ui/file-type-icon';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { ModuleEmailModal } from '@/components/email/ModuleEmailModal';
import { KeyboardInsetSpacer } from '@/components/ui/keyboard-aware-scroll-view';
import { MorphSegmentedControl } from '@/components/ui/motion-primitives';
import { ChatThreadSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { showErrorToast, showSuccessToast } from '@/components/ui/toast-host';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi, type MobileSupportTicket } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { openProtectedOrExternalUrl } from '@/utils/external-links';
import { notifyError, notifySuccess } from '@/utils/haptics';
import { canAccessSuperAppModule } from '@/utils/permissions';

type DetailTab = 'conversation' | 'details' | 'attachments';

function parseTicketMeta(description?: string) {
  const raw = String(description || '');
  const subMatch = raw.match(/\[Sub-Category:\s*([^\]]+)\]/i);
  const subCategory = subMatch ? subMatch[1].trim() : null;
  const attachmentMatches = Array.from(raw.matchAll(/\[Attachment:\s*([^\]]+)\]/gi)).map((m) =>
    m[1].trim()
  );
  const cleanDescription = raw
    .replace(/\[Sub-Category:\s*[^\]]+\]\n?/gi, '')
    .replace(/\[Attachment:\s*[^\]]+\]\n?/gi, '')
    .trim();
  return { subCategory, attachments: attachmentMatches, cleanDescription };
}

function buildTicketLifecycleSteps(ticket: MobileSupportTicket): ApprovalStepItem[] {
  const st = String(ticket.status || 'open').toLowerCase();
  const isResolved = st === 'resolved' || st === 'closed';
  const isInProgress = st === 'in_progress' || isResolved;
  return [
    {
      id: 'submitted',
      title: 'Ticket Submitted',
      subtitle: ticket.createdAt ? new Date(ticket.createdAt).toLocaleString() : 'Logged in helpdesk queue',
      status: 'completed',
    },
    {
      id: 'assigned',
      title: 'Assigned to Support Desk',
      subtitle: ticket.assignedAgent || 'Helpdesk Support Team',
      status: 'completed',
    },
    {
      id: 'progress',
      title: 'Investigation & Resolution',
      subtitle: isInProgress ? 'Agent actively working on ticket' : 'Queued within SLA window',
      status: isResolved ? 'completed' : isInProgress ? 'current' : 'pending',
    },
    {
      id: 'closed',
      title: st === 'closed' ? 'Ticket Closed' : 'Resolved & Verified',
      subtitle: isResolved ? 'Completed' : 'Awaiting resolution confirmation',
      status: isResolved ? 'completed' : 'pending',
    },
  ];
}

export default function TicketDetailScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const mobileBootstrap = useAppStore((s) => s.mobileBootstrap);
  const moduleAllowed = canAccessSuperAppModule(user, 'tickets', mobileBootstrap);
  const { id, code } = useLocalSearchParams<{ id?: string; code?: string }>();
  const ticketId = String(id || '');

  const [activeTab, setActiveTab] = useState<DetailTab>('conversation');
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
      void notifySuccess();
      showSuccessToast('Reply sent');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['mobile-ticket-detail', ticketId] }),
        queryClient.invalidateQueries({ queryKey: ['mobile-tickets'] }),
      ]);
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : 'Unable to send reply.';
      setReplyError(msg);
      void notifyError();
      showErrorToast('Reply failed', msg);
    },
  });

  const detail = detailQuery.data;
  const comments = detail?.comments || [];
  const parsedMeta = useMemo(() => parseTicketMeta(detail?.description), [detail?.description]);
  const lifecycleSteps = useMemo(
    () => (detail ? buildTicketLifecycleSteps(detail) : []),
    [detail]
  );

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
        {detail ? (
          <View style={styles.tabBarWrap}>
            <MorphSegmentedControl<DetailTab>
              testID="ticket-detail-tabs"
              value={activeTab}
              onChange={setActiveTab}
              options={[
                { value: 'conversation', label: `Chat (${comments.length})` },
                { value: 'details', label: 'Details' },
                { value: 'attachments', label: `Files (${parsedMeta.attachments.length})` },
              ]}
            />
          </View>
        ) : null}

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
          ) : activeTab === 'conversation' ? (
            <>
              <GroupedSection title="Ticket Summary" disableViewToggle>
                <GroupedRow isLast>
                  <View style={styles.rowBetween}>
                    <AppBadge label={String(detail.status || 'OPEN').toUpperCase()} tone="info" />
                    <AppBadge label={String(detail.priority || 'MEDIUM').toUpperCase()} tone="warning" />
                  </View>
                  <AppText variant="h3">{detail.subject}</AppText>
                  {parsedMeta.cleanDescription ? (
                    <AppText variant="body" color={theme.textSecondary}>
                      {parsedMeta.cleanDescription}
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
                <GroupedSection title="Conversation Thread" disableViewToggle>
                  {comments.map((c, idx) => (
                    <GroupedRow key={c.id || String(idx)} isLast={idx === comments.length - 1}>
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
          ) : activeTab === 'details' ? (
            <>
              <AppCard padding={16} style={styles.stepperCard}>
                <AppText variant="cardTitle">SLA & Resolution Progress</AppText>
                <ApprovalStepper steps={lifecycleSteps} orientation="vertical" />
              </AppCard>

              <GroupedSection title="Ticket Metadata" disableViewToggle>
                <GroupedRow title="Ticket Code" trailing={<AppText variant="captionSemiBold" selectable>{detail.ticketCode || detail.id}</AppText>} />
                <GroupedRow title="Category" trailing={<AppText variant="captionSemiBold">{detail.category || 'IT & Hardware'}</AppText>} />
                {parsedMeta.subCategory ? (
                  <GroupedRow title="Sub-Category" trailing={<AppText variant="captionSemiBold">{parsedMeta.subCategory}</AppText>} />
                ) : null}
                <GroupedRow title="Priority" trailing={<AppBadge label={String(detail.priority || 'MEDIUM').toUpperCase()} tone="warning" />} />
                <GroupedRow title="Assigned Desk" trailing={<AppText variant="caption">{detail.assignedAgent || 'Helpdesk Queue'}</AppText>} />
                <GroupedRow
                  title="Raised On"
                  trailing={
                    <AppText variant="caption">
                      {detail.createdAt ? new Date(detail.createdAt).toLocaleString() : '—'}
                    </AppText>
                  }
                  isLast
                />
              </GroupedSection>
            </>
          ) : parsedMeta.attachments.length === 0 ? (
            <EmptyState
              title="No Attachments"
              message="Supporting screenshots or PDF documents uploaded with this ticket will appear here."
            />
          ) : (
            <GroupedSection title="Ticket Attachments" disableViewToggle>
              {parsedMeta.attachments.map((url, idx) => {
                const fileName = decodeURIComponent(url.split('/').pop() || `Attachment-${idx + 1}`);
                const kind = resolveCanonicalFileKind(fileName) || 'doc';
                return (
                  <GroupedRow
                    key={`${url}-${idx}`}
                    title={fileName}
                    subtitle="Tap to open or download securely"
                    leading={<CanonicalFileIcon kind={kind} size={22} />}
                    onPress={async () => {
                      const res = await openProtectedOrExternalUrl(url, fileName);
                      if (!res.opened) {
                        void notifyError();
                        showErrorToast(
                          'Unable to open attachment',
                          res.fallbackMessage || 'Could not download ticket attachment.'
                        );
                      }
                    }}
                    showChevron
                    isLast={idx === parsedMeta.attachments.length - 1}
                  />
                );
              })}
            </GroupedSection>
          )}
        </ScrollView>

        {activeTab === 'conversation' ? (
          <>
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
              <View style={styles.flex}>
                <AppInput
                  value={replyText}
                  onChangeText={setReplyText}
                  placeholder="Write a reply..."
                  autoCapitalize="sentences"
                  returnKeyType="send"
                  onSubmitEditing={() => {
                    if (!replyText.trim() || replyMutation.isPending) return;
                    replyMutation.mutate(replyText.trim());
                  }}
                />
              </View>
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
          </>
        ) : null}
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
  tabBarWrap: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  content: { padding: 16, gap: 16, paddingBottom: 24 },
  stepperCard: { gap: 12 },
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
  sendBtn: {
    width: 48,
    height: 48,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
