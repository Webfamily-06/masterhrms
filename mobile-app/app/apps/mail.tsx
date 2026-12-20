import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Stack } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asStr, formatShortDate } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { Radius } from '@/theme/tokens';
import { extractEmailAddress, resolveMailBodyText } from '@/utils/contract-helpers';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

type MailFolder = 'INBOX' | 'SENT' | 'DRAFTS' | 'TRASH';

const FOLDERS: Array<{ key: MailFolder; label: string }> = [
  { key: 'INBOX', label: 'Inbox' },
  { key: 'SENT', label: 'Sent' },
  { key: 'DRAFTS', label: 'Drafts' },
  { key: 'TRASH', label: 'Trash' },
];

export default function MailAppScreen() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();

  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [folder, setFolder] = useState<MailFolder>('INBOX');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMessage, setSelectedMessage] = useState<Record<string, unknown> | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [accountsModalOpen, setAccountsModalOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Compose state
  const [toEmail, setToEmail] = useState('');
  const [ccEmail, setCcEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');

  // Add account state
  const [accLabel, setAccLabel] = useState('');
  const [accEmail, setAccEmail] = useState('');
  const [accImapHost, setAccImapHost] = useState('');
  const [accSmtpHost, setAccSmtpHost] = useState('');
  const [accPassword, setAccPassword] = useState('');

  const accountsQuery = useQuery({
    queryKey: ['mail-accounts'],
    queryFn: () => hrmsApi.getEmailAccounts(),
  });

  const accounts = useMemo(() => accountsQuery.data || [], [accountsQuery.data]);

  useEffect(() => {
    if (!selectedAccountId && accounts.length > 0) {
      const def = accounts.find((a) => Boolean(a.isDefault)) || accounts[0];
      const id = asStr(def?.id);
      if (id) setSelectedAccountId(id);
    }
  }, [accounts, selectedAccountId]);

  const messagesQuery = useQuery({
    queryKey: ['mail-messages', selectedAccountId, folder],
    queryFn: () => hrmsApi.getEmailMessages(selectedAccountId, folder),
    enabled: Boolean(selectedAccountId),
  });

  const selectedUid = asStr(selectedMessage?.uid || selectedMessage?.externalMessageId || selectedMessage?.id);

  const messageDetailQuery = useQuery({
    queryKey: ['mail-message-detail', selectedAccountId, folder, selectedUid],
    queryFn: () => hrmsApi.getEmailMessageDetail(selectedAccountId, selectedUid, folder),
    enabled: Boolean(selectedAccountId && selectedUid && selectedMessage),
    retry: 1,
  });

  const mailActionMutation = useMutation({
    mutationFn: ({
      action,
      uid,
      silent,
    }: {
      action: 'mark_read' | 'mark_unread' | 'archive' | 'trash' | 'delete';
      uid: string;
      silent?: boolean;
    }) => hrmsApi.mutateEmailMessages(selectedAccountId, { action, folder, uids: [uid] }),
    onSuccess: async (_res, vars) => {
      if (!vars.silent) {
        void notifySuccess();
        if (vars.action === 'archive' || vars.action === 'trash' || vars.action === 'delete') {
          setSelectedMessage(null);
          setFeedback(
            vars.action === 'archive'
              ? 'Message archived.'
              : vars.action === 'delete'
                ? 'Message permanently deleted.'
                : 'Message moved to Trash.'
          );
        }
      }
      await queryClient.invalidateQueries({ queryKey: ['mail-messages', selectedAccountId] });
    },
    onError: (err: unknown, vars) => {
      if (!vars.silent) {
        void notifyError();
        setFeedback(err instanceof Error ? err.message : 'Unable to update message.');
      }
    },
  });

  const handleOpenMessage = (msg: Record<string, unknown>) => {
    setSelectedMessage(msg);
    const uid = asStr(msg.uid || msg.externalMessageId || msg.id);
    const isUnread = msg.isRead === false || msg.unread === true;
    if (selectedAccountId && uid && isUnread) {
      mailActionMutation.mutate({ action: 'mark_read', uid, silent: true });
    }
  };

  const sendMutation = useMutation({
    mutationFn: () =>
      hrmsApi.sendEmailMessage(selectedAccountId, {
        to: toEmail.trim(),
        cc: ccEmail.trim() || undefined,
        subject: subject.trim(),
        body: bodyText.trim(),
      }),
    onSuccess: async () => {
      void notifySuccess();
      setComposeOpen(false);
      setToEmail('');
      setCcEmail('');
      setSubject('');
      setBodyText('');
      setFeedback('Email sent successfully.');
      await queryClient.invalidateQueries({ queryKey: ['mail-messages', selectedAccountId] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setFeedback(err instanceof Error ? err.message : 'Unable to send email.');
    },
  });

  const addAccountMutation = useMutation({
    mutationFn: () =>
      hrmsApi.createEmailAccount({
        label: accLabel.trim() || accEmail.trim(),
        emailAddress: accEmail.trim(),
        imapHost: accImapHost.trim() || undefined,
        imapPort: 993,
        smtpHost: accSmtpHost.trim() || undefined,
        smtpPort: 587,
        password: accPassword || undefined,
      }),
    onSuccess: async () => {
      void notifySuccess();
      setAccLabel('');
      setAccEmail('');
      setAccImapHost('');
      setAccSmtpHost('');
      setAccPassword('');
      setFeedback('Email account added.');
      await queryClient.invalidateQueries({ queryKey: ['mail-accounts'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setFeedback(err instanceof Error ? err.message : 'Unable to connect account.');
    },
  });

  const setDefaultMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.setDefaultEmailAccount(id),
    onSuccess: async () => {
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['mail-accounts'] });
    },
  });

  const testAccountMutation = useMutation({
    mutationFn: (id: string) => hrmsApi.testIncomingEmailAccount(id),
    onSuccess: async (res: Record<string, unknown>) => {
      void notifySuccess();
      setFeedback(asStr(res?.message) || 'Incoming connection verified.');
      await queryClient.invalidateQueries({ queryKey: ['mail-accounts'] });
    },
    onError: async (err: unknown) => {
      void notifyError();
      setFeedback(err instanceof Error ? err.message : 'Connection verification failed.');
      await queryClient.invalidateQueries({ queryKey: ['mail-accounts'] });
    },
  });

  const filteredMessages = useMemo(() => {
    const list = messagesQuery.data || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((m) =>
      `${asStr(m.subject)} ${asStr(m.from)} ${asStr(m.snippet)}`.toLowerCase().includes(q)
    );
  }, [messagesQuery.data, searchQuery]);

  const activeAccount = accounts.find((a) => asStr(a.id) === selectedAccountId);

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen
        options={{
          title: 'Mail',
          headerRight: () => (
            <View style={styles.headerActions}>
              <Pressable onPress={() => setAccountsModalOpen(true)} style={styles.iconBtn}>
                <AppSymbol name="gear" size={19} color={theme.textPrimary} />
              </Pressable>
              <Pressable
                onPress={() => {
                  impactLight();
                  setComposeOpen(true);
                }}
                disabled={!selectedAccountId}
                style={styles.iconBtn}
              >
                <AppSymbol name="square.and.pencil" size={19} color={theme.brandPrimary} />
              </Pressable>
            </View>
          ),
        }}
      />
      <LiquidGlassBackdrop />

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={accountsQuery.isRefetching || messagesQuery.isRefetching}
            onRefresh={() => {
              void accountsQuery.refetch();
              if (selectedAccountId) void messagesQuery.refetch();
            }}
            tintColor={theme.brandPrimary}
          />
        }
      >
        {/* Account Selector */}
        {accounts.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {accounts.map((acc) => {
              const id = asStr(acc.id);
              const active = id === selectedAccountId;
              return (
                <Pressable
                  key={id}
                  onPress={() => {
                    impactLight();
                    setSelectedAccountId(id);
                  }}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                      borderColor: active ? theme.brandPrimary : theme.border,
                    },
                  ]}
                >
                  <AppSymbol name="envelope" size={13} color={active ? '#FFFFFF' : theme.textSecondary} />
                  <AppText variant="captionSemiBold" color={active ? '#FFFFFF' : theme.textPrimary}>
                    {asStr(acc.emailAddress || acc.label, 'Account')}
                  </AppText>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {/* Folder Switcher */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {FOLDERS.map((f) => {
            const active = folder === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => {
                  impactLight();
                  setFolder(f.key);
                }}
                style={[
                  styles.folderPill,
                  {
                    backgroundColor: active ? theme.bgBrandSoft : theme.bgSurface,
                    borderColor: active ? theme.brandPrimary : theme.border,
                  },
                ]}
              >
                <AppText
                  variant="captionSemiBold"
                  color={active ? theme.brandPrimary : theme.textSecondary}
                >
                  {f.label}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Search */}
        <View style={[styles.searchBox, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
          <AppSymbol name="magnifyingglass" size={16} color={theme.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search subject, sender or message..."
            placeholderTextColor={theme.textMuted}
            style={[styles.searchInput, { color: theme.textPrimary }]}
          />
        </View>

        {feedback ? (
          <AppCard style={[styles.feedbackCard, { borderColor: theme.border }]}>
            <AppText variant="caption" color={theme.textPrimary}>{feedback}</AppText>
          </AppCard>
        ) : null}

        {accountsQuery.isLoading ? (
          <ApprovalCardSkeleton />
        ) : accountsQuery.isError ? (
          <ErrorState message="Unable to load email accounts." onRetry={() => void accountsQuery.refetch()} />
        ) : accounts.length === 0 ? (
          <AppCard style={styles.emptyWrap}>
            <EmptyState
              illustration="permissions"
              title="No Email Account Connected"
              message="Connect your personal or work IMAP/SMTP mailbox to read and send mail inside MasterHRMS."
            />
            <AppButton label="Connect Email Account" onPress={() => setAccountsModalOpen(true)} />
          </AppCard>
        ) : messagesQuery.isLoading ? (
          <ApprovalCardSkeleton />
        ) : messagesQuery.isError ? (
          <ErrorState
            message={
              messagesQuery.error instanceof Error
                ? messagesQuery.error.message
                : 'Mailbox synchronization failed.'
            }
            onRetry={() => void messagesQuery.refetch()}
          />
        ) : filteredMessages.length === 0 ? (
          <EmptyState title={`No Messages in ${folder}`} message="Pull down to refresh or compose a new message." />
        ) : (
          <GroupedSection header={`${asStr(activeAccount?.emailAddress)} · ${folder} (${filteredMessages.length})`}>
            {filteredMessages.map((msg, idx) => (
              <GroupedRow
                key={asStr(msg.uid || msg.id, `msg-${idx}`)}
                icon="envelope"
                iconBg={msg.isRead === false || msg.unread === true ? theme.bgBrandSoft : theme.bgInfoSoft}
                iconColor={msg.isRead === false || msg.unread === true ? theme.brandPrimary : theme.accentInfo}
                title={asStr(msg.subject, '(No Subject)')}
                subtitle={`${asStr(msg.from || msg.to, 'Unknown')} · ${formatShortDate(msg.date || msg.createdAt)}`}
                onPress={() => handleOpenMessage(msg)}
                isLast={idx === filteredMessages.length - 1}
              />
            ))}
          </GroupedSection>
        )}
      </ScrollView>

      {/* Message Reader Modal */}
      <Modal visible={Boolean(selectedMessage)} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setSelectedMessage(null)}>
        <View style={[styles.modalRoot, { backgroundColor: theme.bgCanvas }]}>
          <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
            <AppText variant="bodySemiBold" numberOfLines={1} style={styles.flex1}>
              {asStr(messageDetailQuery.data?.subject ?? selectedMessage?.subject, '(No Subject)')}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close message"
              onPress={() => setSelectedMessage(null)}
              style={styles.closeBtn}
            >
              <AppSymbol name="xmark" size={18} color={theme.textPrimary} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody}>
            <AppCard style={styles.metaCard}>
              <AppText variant="caption" color={theme.textSecondary}>
                From: {asStr(messageDetailQuery.data?.from ?? selectedMessage?.from, '—')}
              </AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                To: {asStr(messageDetailQuery.data?.to ?? selectedMessage?.to, '—')}
              </AppText>
              <AppText variant="caption" color={theme.textMuted}>
                Date: {formatShortDate(messageDetailQuery.data?.date ?? selectedMessage?.date ?? selectedMessage?.createdAt)}
              </AppText>
            </AppCard>
            {messageDetailQuery.isLoading ? (
              <View style={styles.detailLoading}>
                <ActivityIndicator color={theme.brandPrimary} />
                <AppText variant="caption" color={theme.textSecondary}>
                  Loading full message...
                </AppText>
              </View>
            ) : (
              <AppText variant="body" color={theme.textPrimary} style={styles.mailText} selectable>
                {resolveMailBodyText({
                  text: messageDetailQuery.data?.text ?? selectedMessage?.text,
                  bodyText:
                    messageDetailQuery.data?.bodyText ??
                    selectedMessage?.textBody ??
                    selectedMessage?.bodyText,
                  html: messageDetailQuery.data?.html ?? selectedMessage?.html,
                  bodyHtml:
                    messageDetailQuery.data?.bodyHtml ??
                    selectedMessage?.bodyHtml ??
                    selectedMessage?.body,
                  snippet: messageDetailQuery.data?.snippet ?? selectedMessage?.snippet,
                }) || 'No message body content available.'}
              </AppText>
            )}
            <View style={styles.rowGap}>
              <AppButton
                label="Reply"
                style={styles.flex1}
                onPress={() => {
                  const rawFrom = asStr(messageDetailQuery.data?.from ?? selectedMessage?.from);
                  const cleanAddress = extractEmailAddress(rawFrom);
                  const rawSubj = asStr(messageDetailQuery.data?.subject ?? selectedMessage?.subject);
                  setToEmail(cleanAddress);
                  setSubject(/^re:/i.test(rawSubj) ? rawSubj : `Re: ${rawSubj}`);
                  setSelectedMessage(null);
                  setComposeOpen(true);
                }}
              />
              {selectedUid ? (
                <AppButton
                  label="Archive"
                  variant="soft"
                  style={styles.flex1}
                  disabled={mailActionMutation.isPending}
                  onPress={() => mailActionMutation.mutate({ action: 'archive', uid: selectedUid })}
                />
              ) : null}
            </View>
            {selectedUid ? (
              <AppButton
                label={folder === 'TRASH' ? 'Delete Permanently' : 'Move to Trash'}
                variant="danger"
                disabled={mailActionMutation.isPending}
                onPress={() => {
                  const targetAction = folder === 'TRASH' ? 'delete' : 'trash';
                  Alert.alert(
                    targetAction === 'delete' ? 'Delete Permanently' : 'Move to Trash',
                    targetAction === 'delete'
                      ? 'This message will be permanently deleted.'
                      : 'Move this email to Trash?',
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: targetAction === 'delete' ? 'Delete' : 'Move to Trash',
                        style: 'destructive',
                        onPress: () => mailActionMutation.mutate({ action: targetAction, uid: selectedUid }),
                      },
                    ]
                  );
                }}
              />
            ) : null}
          </ScrollView>
        </View>
      </Modal>

      {/* Compose Mail Modal */}
      <Modal visible={composeOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setComposeOpen(false)}>
        <View style={[styles.modalRoot, { backgroundColor: theme.bgCanvas }]}>
          <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
            <AppText variant="bodySemiBold">Compose Email</AppText>
            <Pressable onPress={() => setComposeOpen(false)} style={styles.closeBtn}>
              <AppSymbol name="xmark" size={18} color={theme.textPrimary} />
            </Pressable>
          </View>
          <KeyboardAwareScrollView contentContainerStyle={styles.modalBody}>
            <TextInput
              value={toEmail}
              onChangeText={setToEmail}
              placeholder="To (recipient@company.com) *"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
              style={[styles.input, { borderColor: theme.border, color: theme.textPrimary, backgroundColor: theme.bgSurface }]}
            />
            <TextInput
              value={ccEmail}
              onChangeText={setCcEmail}
              placeholder="CC (optional)"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              keyboardType="email-address"
              style={[styles.input, { borderColor: theme.border, color: theme.textPrimary, backgroundColor: theme.bgSurface }]}
            />
            <TextInput
              value={subject}
              onChangeText={setSubject}
              placeholder="Subject *"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { borderColor: theme.border, color: theme.textPrimary, backgroundColor: theme.bgSurface }]}
            />
            <TextInput
              value={bodyText}
              onChangeText={setBodyText}
              placeholder="Write your message..."
              placeholderTextColor={theme.textMuted}
              multiline
              style={[styles.textarea, { borderColor: theme.border, color: theme.textPrimary, backgroundColor: theme.bgSurface }]}
            />
            <AppButton
              label={sendMutation.isPending ? 'Sending...' : 'Send Email'}
              loading={sendMutation.isPending}
              disabled={!toEmail.trim() || !subject.trim() || sendMutation.isPending}
              onPress={() => sendMutation.mutate()}
            />
          </KeyboardAwareScrollView>
        </View>
      </Modal>

      {/* Email Accounts Settings Modal */}
      <Modal visible={accountsModalOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setAccountsModalOpen(false)}>
        <View style={[styles.modalRoot, { backgroundColor: theme.bgCanvas }]}>
          <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
            <AppText variant="bodySemiBold">Email Accounts & SMTP/IMAP</AppText>
            <Pressable onPress={() => setAccountsModalOpen(false)} style={styles.closeBtn}>
              <AppSymbol name="xmark" size={18} color={theme.textPrimary} />
            </Pressable>
          </View>
          <KeyboardAwareScrollView contentContainerStyle={styles.modalBody}>
            {accounts.map((acc) => {
              const id = asStr(acc.id);
              return (
                <AppCard key={id} style={styles.accCard}>
                  <View style={styles.rowBetween}>
                    <View style={styles.flex1}>
                      <AppText variant="bodySemiBold">{asStr(acc.label || acc.emailAddress)}</AppText>
                      <AppText variant="caption" color={theme.textSecondary}>{asStr(acc.emailAddress)}</AppText>
                    </View>
                    {acc.isDefault ? <AppBadge label="DEFAULT" tone="success" /> : null}
                  </View>
                  <View style={styles.rowGap}>
                    {!acc.isDefault ? (
                      <AppButton label="Set Default" variant="outline" onPress={() => setDefaultMutation.mutate(id)} />
                    ) : null}
                    <AppButton label="Test IMAP" variant="soft" onPress={() => testAccountMutation.mutate(id)} />
                  </View>
                </AppCard>
              );
            })}

            <AppCard style={styles.accCard}>
              <AppText variant="bodySemiBold">Connect New Mailbox</AppText>
              <TextInput value={accLabel} onChangeText={setAccLabel} placeholder="Account Label (e.g. Work)" placeholderTextColor={theme.textMuted} style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]} />
              <TextInput value={accEmail} onChangeText={setAccEmail} placeholder="Email Address *" placeholderTextColor={theme.textMuted} autoCapitalize="none" keyboardType="email-address" style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]} />
              <TextInput value={accImapHost} onChangeText={setAccImapHost} placeholder="IMAP Host (e.g. imap.gmail.com)" placeholderTextColor={theme.textMuted} autoCapitalize="none" style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]} />
              <TextInput value={accSmtpHost} onChangeText={setAccSmtpHost} placeholder="SMTP Host (e.g. smtp.gmail.com)" placeholderTextColor={theme.textMuted} autoCapitalize="none" style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]} />
              <TextInput value={accPassword} onChangeText={setAccPassword} placeholder="App Password" placeholderTextColor={theme.textMuted} secureTextEntry style={[styles.input, { borderColor: theme.border, color: theme.textPrimary }]} />
              <AppButton
                label={addAccountMutation.isPending ? 'Connecting...' : 'Add Email Account'}
                loading={addAccountMutation.isPending}
                disabled={!accEmail.trim() || addAccountMutation.isPending}
                onPress={() => addAccountMutation.mutate()}
              />
            </AppCard>
          </KeyboardAwareScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 12, paddingBottom: 48 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  chipRow: { gap: 8, paddingVertical: 2 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: 44, borderRadius: Radius.full, borderWidth: 1 },
  folderPill: { paddingHorizontal: 16, minHeight: 44, justifyContent: 'center', borderRadius: Radius.full, borderWidth: 1 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: 12, minHeight: 44 },
  searchInput: { flex: 1, fontSize: 16 },
  feedbackCard: { padding: 10, borderWidth: 1 },
  emptyWrap: { padding: 16, gap: 12 },
  modalRoot: { flex: 1 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  closeBtn: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  modalBody: { padding: 16, gap: 12, paddingBottom: 48 },
  metaCard: { padding: 12, gap: 4 },
  detailLoading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 16 },
  mailText: { lineHeight: 22 },
  flex1: { flex: 1 },
  input: { borderWidth: 1, borderRadius: Radius.md, paddingHorizontal: 12, minHeight: 44, fontSize: 16 },
  textarea: { borderWidth: 1, borderRadius: Radius.md, padding: 12, minHeight: 130, textAlignVertical: 'top', fontSize: 16 },
  accCard: { padding: 14, gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  rowGap: { flexDirection: 'row', gap: 8 },
});
