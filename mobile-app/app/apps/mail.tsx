import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
} from 'react-native';
import { Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asStr, formatShortDate } from '@/components/ess/helpers';
import { MailComposeModal, type MailComposeSeed } from '@/components/email/MailComposeModal';
import { MailConnectModal } from '@/components/email/MailConnectModal';
import { MailReaderModal } from '@/components/email/MailReaderModal';
import { MobileMailSenderSelect } from '@/components/email/MobileMailSenderSelect';
import type { EmailProviderPresetKey } from '@/components/email/email-provider-presets';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { ApprovalCardSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi, type EmailMessageSummary } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { isTenantAdminRoles } from '@/utils/roles';

type MailTab = 'inbox' | 'accounts' | 'prefs' | 'deliveries';

const FOLDER_OPTIONS = ['INBOX', 'Sent', 'Drafts', 'Archive', 'Starred', 'Spam', 'Trash'] as const;

function providerToPreset(raw?: string): EmailProviderPresetKey {
  const key = String(raw || '').toLowerCase();
  if (key.includes('gmail') || key.includes('google')) return 'gmail';
  if (key.includes('outlook') || key.includes('microsoft')) return 'outlook';
  if (key.includes('zoho')) return 'zoho';
  if (key.includes('godaddy')) return 'godaddy';
  if (key.includes('hostinger')) return 'hostinger';
  if (key.includes('titan')) return 'titan';
  if (key.includes('yahoo')) return 'yahoo';
  if (key.includes('icloud') || key.includes('apple')) return 'icloud';
  if (key.includes('pop')) return 'manual_pop';
  return 'manual_imap';
}

export default function MailScreen() {
  const theme = useAppTheme();
  const qc = useQueryClient();
  const user = useAppStore((s) => s.user);
  const isAdmin = isTenantAdminRoles(user?.roles);

  const [tab, setTab] = useState<MailTab>('inbox');
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [folder, setFolder] = useState<string>('INBOX');
  const [filterMode, setFilterMode] = useState<'all' | 'unread'>('all');
  const [searchText, setSearchText] = useState('');
  const [page, setPage] = useState(1);

  const [selectMode, setSelectMode] = useState(false);
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'danger' | 'info' } | null>(null);

  const [composeOpen, setComposeOpen] = useState(false);
  const [composeSeed, setComposeSeed] = useState<MailComposeSeed | null>(null);
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectPreset, setConnectPreset] = useState<EmailProviderPresetKey>('gmail');
  const [reconnectId, setReconnectId] = useState<string | null>(null);
  const [readingMsg, setReadingMsg] = useState<EmailMessageSummary | null>(null);

  // Signatures & Preferences state
  const [sigName, setSigName] = useState('');
  const [sigBody, setSigBody] = useState('');
  const [preferredSenderId, setPreferredSenderId] = useState('platform');
  const [oooSubject, setOooSubject] = useState('');
  const [oooBody, setOooBody] = useState('');

  const accountsQuery = useQuery({
    queryKey: ['email-accounts'],
    queryFn: () => hrmsApi.getEmailAccounts(),
  });

  const sendersQuery = useQuery({
    queryKey: ['mail-senders', 'general'],
    queryFn: () => hrmsApi.getMailSenders('general'),
    staleTime: 30_000,
  });

  const accounts = useMemo(() => accountsQuery.data || [], [accountsQuery.data]);
  const activeAccount = useMemo(() => {
    if (selectedAccountId) {
      const found = accounts.find((a) => String(a.id) === selectedAccountId);
      if (found) return found;
    }
    return accounts.find((a) => a.isDefault) || accounts[0] || null;
  }, [accounts, selectedAccountId]);

  const activeAccountId = activeAccount ? String(activeAccount.id || '') : '';
  const activeStatus = String(activeAccount?.status || 'CONNECTED').toUpperCase();
  const needsReauth = activeStatus === 'REAUTH_REQUIRED' || activeStatus === 'AUTH_EXPIRED';

  const messagesQuery = useQuery({
    queryKey: ['email-messages', activeAccountId, folder, filterMode, searchText.trim(), page],
    queryFn: () =>
      hrmsApi.getEmailMessagesPage(activeAccountId, {
        folder,
        filter: filterMode,
        q: searchText.trim() || undefined,
        page,
        limit: 25,
      }),
    enabled: tab === 'inbox' && Boolean(activeAccountId),
  });

  const mailPrefsQuery = useQuery({
    queryKey: ['mail-preferences'],
    queryFn: () => hrmsApi.getMailPreferences(),
    enabled: tab === 'prefs',
  });

  const accountPrefsQuery = useQuery({
    queryKey: ['mail-account-prefs', activeAccountId],
    queryFn: () => hrmsApi.getEmailAccountPreferences(activeAccountId),
    enabled: tab === 'prefs' && Boolean(activeAccountId),
  });

  const signaturesQuery = useQuery({
    queryKey: ['mail-signatures', activeAccountId],
    queryFn: () => hrmsApi.getEmailSignatures(activeAccountId),
    enabled: (tab === 'accounts' || tab === 'prefs') && Boolean(activeAccountId),
  });

  const tenantMailQuery = useQuery({
    queryKey: ['mail-tenant-settings'],
    queryFn: () => hrmsApi.getTenantMailSettings(),
    enabled: tab === 'prefs' && isAdmin,
  });

  const deliveriesQuery = useQuery({
    queryKey: ['mail-deliveries'],
    queryFn: () => hrmsApi.getMailDeliveries({ limit: 30 }),
    enabled: tab === 'deliveries',
  });

  const syncMut = useMutation({
    mutationFn: () => hrmsApi.syncEmailAccount(activeAccountId),
    onSuccess: async () => {
      void notifySuccess();
      setNotice({ text: 'Mailbox synced with server.', tone: 'success' });
      await qc.invalidateQueries({ queryKey: ['email-messages', activeAccountId] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setNotice({ text: err instanceof Error ? err.message : 'Mailbox sync failed.', tone: 'danger' });
    },
  });

  const bulkMut = useMutation({
    mutationFn: (action: 'mark_read' | 'mark_unread' | 'star' | 'archive' | 'trash') =>
      hrmsApi.bulkEmailMessages(activeAccountId, {
        action,
        uids: selectedUids,
        folder,
      }),
    onSuccess: async (_res, action) => {
      void notifySuccess();
      setSelectedUids([]);
      setSelectMode(false);
      setNotice({ text: `Applied ${action.replace('_', ' ')} to selected messages.`, tone: 'success' });
      await qc.invalidateQueries({ queryKey: ['email-messages', activeAccountId] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setNotice({ text: err instanceof Error ? err.message : 'Bulk action failed.', tone: 'danger' });
    },
  });

  const accountActionMut = useMutation({
    mutationFn: async (opts: { id: string; kind: 'default' | 'test_in' | 'test_out' | 'disconnect' | 'delete' }) => {
      if (opts.kind === 'default') return hrmsApi.setDefaultEmailAccount(opts.id);
      if (opts.kind === 'test_in') return hrmsApi.testIncomingEmailAccount(opts.id);
      if (opts.kind === 'test_out') return hrmsApi.testOutgoingEmailAccount(opts.id);
      if (opts.kind === 'disconnect') return hrmsApi.disconnectEmailAccount(opts.id);
      return hrmsApi.deleteEmailAccount(opts.id);
    },
    onSuccess: async (res, opts) => {
      void notifySuccess();
      setNotice({
        text: asStr(res?.message, `Account ${opts.kind.replace('_', ' ')} completed.`),
        tone: res?.success === false ? 'danger' : 'success',
      });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['email-accounts'] }),
        qc.invalidateQueries({ queryKey: ['mail-senders'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setNotice({ text: err instanceof Error ? err.message : 'Account action failed.', tone: 'danger' });
    },
  });

  const createSigMut = useMutation({
    mutationFn: () =>
      hrmsApi.createEmailSignature(activeAccountId, {
        name: sigName.trim(),
        htmlBody: `<p>${sigBody.trim().replace(/\n/g, '<br/>')}</p>`,
        isDefaultNew: true,
      }),
    onSuccess: async () => {
      void notifySuccess();
      setSigName('');
      setSigBody('');
      await qc.invalidateQueries({ queryKey: ['mail-signatures', activeAccountId] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setNotice({ text: err instanceof Error ? err.message : 'Unable to save signature.', tone: 'danger' });
    },
  });

  const deleteSigMut = useMutation({
    mutationFn: (sigId: string) => hrmsApi.deleteEmailSignature(activeAccountId, sigId),
    onSuccess: async () => {
      void notifySuccess();
      await qc.invalidateQueries({ queryKey: ['mail-signatures', activeAccountId] });
    },
  });

  const saveGlobalSenderMut = useMutation({
    mutationFn: () => hrmsApi.updateMailPreferences({ defaultSenderId: preferredSenderId }),
    onSuccess: async () => {
      void notifySuccess();
      setNotice({ text: 'Preferred default sender saved.', tone: 'success' });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['mail-preferences'] }),
        qc.invalidateQueries({ queryKey: ['mail-senders'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setNotice({ text: err instanceof Error ? err.message : 'Unable to save mail preferences.', tone: 'danger' });
    },
  });

  const saveAccountPrefsMut = useMutation({
    mutationFn: (patch: Record<string, unknown>) =>
      hrmsApi.updateEmailAccountPreferences(activeAccountId, patch),
    onSuccess: async () => {
      void notifySuccess();
      setNotice({ text: 'Mailbox auto-reply & undo settings updated.', tone: 'success' });
      await qc.invalidateQueries({ queryKey: ['mail-account-prefs', activeAccountId] });
    },
  });

  const retryDeliveryMut = useMutation({
    mutationFn: (id: string) => hrmsApi.retryMailDelivery(id),
    onSuccess: async () => {
      void notifySuccess();
      setNotice({ text: 'Mail delivery retry queued.', tone: 'success' });
      await qc.invalidateQueries({ queryKey: ['mail-deliveries'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setNotice({ text: err instanceof Error ? err.message : 'Delivery retry failed.', tone: 'danger' });
    },
  });

  const openComposer = (seed?: MailComposeSeed) => {
    void impactLight();
    setComposeSeed(seed || null);
    setComposeOpen(true);
  };

  const openConnect = (preset: EmailProviderPresetKey = 'gmail', accId?: string | null) => {
    void impactLight();
    setConnectPreset(preset);
    setReconnectId(accId || null);
    setConnectOpen(true);
  };

  const messages = messagesQuery.data?.messages || [];
  const hasMore = Boolean(messagesQuery.data?.hasMore);
  const deliveries = Array.isArray(deliveriesQuery.data?.deliveries)
    ? (deliveriesQuery.data.deliveries as Record<string, unknown>[])
    : [];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bgCanvas }]} edges={['bottom']}>
      <Stack.Screen options={{ title: 'Mail & Comms' }} />
      <LiquidGlassBackdrop />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'connect',
            icon: 'link',
            accessibilityLabel: 'Connect Mailbox',
            onPress: () => openConnect('gmail', null),
          },
          {
            key: 'compose',
            icon: 'square.and.pencil',
            accessibilityLabel: 'Compose Email',
            onPress: () => openComposer(),
          },
        ]}
      />

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={accountsQuery.isRefetching || messagesQuery.isRefetching}
            onRefresh={() => {
              void accountsQuery.refetch();
              void sendersQuery.refetch();
              if (activeAccountId) void messagesQuery.refetch();
            }}
            tintColor={theme.brandPrimary}
          />
        }
      >
        <OfflineBanner />

        <SegmentedControl
          scrollable
          value={tab}
          onChange={(next) => {
            setTab(next);
            setNotice(null);
          }}
          options={[
            { key: 'inbox', label: 'Inbox' },
            { key: 'accounts', label: `Accounts (${accounts.length})` },
            { key: 'prefs', label: 'Preferences' },
            { key: 'deliveries', label: 'Deliveries' },
          ]}
        />

        {notice ? <AppBadge label={notice.text} tone={notice.tone} /> : null}

        {/* TAB 1: INBOX & HYBRID MAIL COMPOSE */}
        {tab === 'inbox' ? (
          <View style={styles.stack}>
            <AppCard padding={14} style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={styles.flex1}>
                  <AppText variant="bodySemiBold" style={styles.text16}>
                    {sendersQuery.data?.platformDefault?.fromName || 'MasterHRMS Default Mail'}
                  </AppText>
                  <AppText variant="caption" color={theme.textSecondary}>
                    {sendersQuery.data?.platformDefault?.fromEmail ||
                      'Always enabled for business emails — no add-on required'}
                  </AppText>
                </View>
                <AppBadge label="Default Ready" tone="success" />
              </View>
              <View style={styles.row}>
                <View style={styles.flex1}>
                  <AppButton label="Compose Email" variant="primary" onPress={() => openComposer()} />
                </View>
                <View style={styles.flex1}>
                  <AppButton label="Connect Mailbox" variant="soft" onPress={() => openConnect('gmail')} />
                </View>
              </View>
            </AppCard>

            {accountsQuery.isLoading ? (
              <ApprovalCardSkeleton count={2} />
            ) : accounts.length > 0 ? (
              <>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipStrip}>
                  {accounts.map((acc) => {
                    const id = String(acc.id || '');
                    const active = id === activeAccountId;
                    const st = String(acc.status || '').toUpperCase();
                    return (
                      <Pressable
                        key={id}
                        accessibilityRole="button"
                        onPress={() => {
                          setSelectedAccountId(id);
                          setPage(1);
                          setSelectedUids([]);
                        }}
                        style={[
                          styles.chipBtn,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                            borderColor: st === 'REAUTH_REQUIRED' ? theme.danger : active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText
                          variant="captionSemiBold"
                          style={styles.text15}
                          color={active ? theme.textOnBrand : theme.textPrimary}
                        >
                          {asStr(acc.email || acc.displayName, 'Account')}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                {needsReauth ? (
                  <AppCard padding={14} style={styles.card}>
                    <AppText variant="bodySemiBold" color={theme.danger}>
                      Mailbox Reconnection Required ({activeStatus})
                    </AppText>
                    <AppText variant="caption" color={theme.textSecondary}>
                      {asStr(
                        activeAccount?.statusMessage,
                        'Stored credentials need OAuth re-authorization or an updated App Password.'
                      )}
                    </AppText>
                    <AppButton
                      label="Reconnect Mailbox"
                      variant="danger"
                      onPress={() => openConnect(providerToPreset(asStr(activeAccount?.provider)), activeAccountId)}
                    />
                  </AppCard>
                ) : null}

                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipStrip}>
                  {FOLDER_OPTIONS.map((f) => {
                    const active = folder === f;
                    return (
                      <Pressable
                        key={f}
                        accessibilityRole="button"
                        onPress={() => {
                          setFolder(f);
                          setPage(1);
                          setSelectedUids([]);
                        }}
                        style={[
                          styles.chipBtn,
                          {
                            backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
                            borderColor: active ? theme.brandPrimary : theme.border,
                          },
                        ]}
                      >
                        <AppText
                          variant="captionSemiBold"
                          style={styles.text15}
                          color={active ? theme.textOnBrand : theme.textPrimary}
                        >
                          {f}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </ScrollView>

                <View style={styles.row}>
                  <TextInput
                    value={searchText}
                    onChangeText={(txt) => {
                      setSearchText(txt);
                      setPage(1);
                    }}
                    placeholder="Search subject, sender..."
                    placeholderTextColor={theme.textMuted}
                    style={[
                      styles.searchInput,
                      styles.flex1,
                      { backgroundColor: theme.bgSurface, borderColor: theme.border, color: theme.textPrimary },
                    ]}
                  />
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setFilterMode((p) => (p === 'all' ? 'unread' : 'all'))}
                    style={[
                      styles.chipBtn,
                      {
                        backgroundColor: filterMode === 'unread' ? theme.brandPrimary : theme.bgSurface,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <AppText
                      variant="captionSemiBold"
                      color={filterMode === 'unread' ? theme.textOnBrand : theme.textPrimary}
                    >
                      {filterMode === 'unread' ? 'Unread' : 'All'}
                    </AppText>
                  </Pressable>
                </View>

                <View style={styles.row}>
                  <View style={styles.flex1}>
                    <AppButton
                      label={syncMut.isPending ? 'Syncing...' : 'Sync Server'}
                      variant="soft"
                      loading={syncMut.isPending}
                      onPress={() => syncMut.mutate()}
                    />
                  </View>
                  <View style={styles.flex1}>
                    <AppButton
                      label={selectMode ? `Done (${selectedUids.length})` : 'Select Messages'}
                      variant={selectMode ? 'primary' : 'outline'}
                      onPress={() => {
                        setSelectMode((p) => !p);
                        setSelectedUids([]);
                      }}
                    />
                  </View>
                </View>

                {selectMode && selectedUids.length > 0 ? (
                  <AppCard padding={12} style={styles.card}>
                    <AppText variant="captionSemiBold">
                      Bulk Action ({selectedUids.length} selected)
                    </AppText>
                    <View style={styles.chipStripWrap}>
                      {(
                        [
                          ['mark_read', 'Mark Read'],
                          ['mark_unread', 'Unread'],
                          ['star', 'Star'],
                          ['archive', 'Archive'],
                          ['trash', 'Trash'],
                        ] as const
                      ).map(([act, lbl]) => (
                        <Pressable
                          key={act}
                          accessibilityRole="button"
                          disabled={bulkMut.isPending}
                          onPress={() => bulkMut.mutate(act)}
                          style={[
                            styles.chipBtn,
                            {
                              backgroundColor: act === 'trash' ? theme.bgDangerSoft : theme.bgBrandSoft,
                              borderColor: theme.border,
                            },
                          ]}
                        >
                          <AppText
                            variant="captionSemiBold"
                            color={act === 'trash' ? theme.danger : theme.brandPrimary}
                          >
                            {lbl}
                          </AppText>
                        </Pressable>
                      ))}
                    </View>
                  </AppCard>
                ) : null}

                {messagesQuery.isLoading ? (
                  <ApprovalCardSkeleton count={3} />
                ) : messagesQuery.isError ? (
                  <ErrorState
                    message="Unable to load mailbox messages."
                    onRetry={() => void messagesQuery.refetch()}
                  />
                ) : messages.length === 0 ? (
                  <EmptyState
                    title={`No Emails in ${folder}`}
                    message="Pull to refresh, sync with your server, or compose a new email."
                  />
                ) : (
                  <GroupedSection header={`${folder} (${messages.length})`}>
                    {messages.map((msg, idx) => {
                      const uid = String(msg.uid || idx);
                      const checked = selectedUids.includes(uid);
                      const unread = Boolean(msg.unread ?? msg.isRead === false);
                      return (
                        <GroupedRow
                          key={uid}
                          icon={selectMode ? (checked ? 'checkmark.circle' : 'circle') : msg.starred ? 'star.fill' : 'envelope'}
                          iconBg={unread ? theme.bgBrandSoft : theme.bgInfoSoft}
                          iconColor={unread ? theme.brandPrimary : theme.textSecondary}
                          title={`${unread ? '• ' : ''}${msg.subject || '(No Subject)'}`}
                          subtitle={`${msg.from || 'Sender'} · ${formatShortDate(msg.date)}${msg.hasAttachments ? ' · Attachment' : ''}`}
                          onPress={() => {
                            if (selectMode) {
                              setSelectedUids((prev) =>
                                prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]
                              );
                            } else {
                              setReadingMsg(msg);
                            }
                          }}
                          showChevron={!selectMode}
                          isLast={idx === messages.length - 1}
                        />
                      );
                    })}
                  </GroupedSection>
                )}

                {hasMore ? (
                  <AppButton label="Load Next Page" variant="outline" onPress={() => setPage((p) => p + 1)} />
                ) : null}
              </>
            ) : null}
          </View>
        ) : null}

        {/* TAB 2: ACCOUNTS & SIGNATURES */}
        {tab === 'accounts' ? (
          <View style={styles.stack}>
            <AppButton
              label="+ Connect External Mailbox (Providers 1–10)"
              variant="primary"
              onPress={() => openConnect('gmail')}
            />
            {accounts.length === 0 ? (
              <EmptyState
                title="No External Accounts Linked"
                message="You can still send emails free via MasterHRMS Default Mail, or link Gmail, Outlook, Zoho, IMAP, or POP3 above."
              />
            ) : (
              accounts.map((acc) => {
                const id = String(acc.id || '');
                const st = String(acc.status || 'CONNECTED').toUpperCase();
                return (
                  <AppCard key={id} padding={14} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <View style={styles.flex1}>
                        <AppText variant="bodySemiBold" style={styles.text16}>
                          {asStr(acc.email, 'Mailbox')}
                        </AppText>
                        <AppText variant="caption" color={theme.textSecondary}>
                          {asStr(acc.provider, 'IMAP').toUpperCase()} · {asStr(acc.incomingProtocol, 'IMAP')}
                          {acc.isDefault ? ' · Primary Account' : ''}
                        </AppText>
                      </View>
                      <AppBadge
                        label={st}
                        tone={st === 'CONNECTED' ? 'success' : st === 'REAUTH_REQUIRED' ? 'danger' : 'warning'}
                      />
                    </View>

                    <View style={styles.row}>
                      <View style={styles.flex1}>
                        <AppButton
                          label="Test Incoming"
                          variant="soft"
                          onPress={() => accountActionMut.mutate({ id, kind: 'test_in' })}
                        />
                      </View>
                      <View style={styles.flex1}>
                        <AppButton
                          label="Test Outgoing"
                          variant="soft"
                          onPress={() => accountActionMut.mutate({ id, kind: 'test_out' })}
                        />
                      </View>
                    </View>

                    <View style={styles.row}>
                      {!acc.isDefault ? (
                        <View style={styles.flex1}>
                          <AppButton
                            label="Set Default"
                            variant="outline"
                            onPress={() => accountActionMut.mutate({ id, kind: 'default' })}
                          />
                        </View>
                      ) : null}
                      <View style={styles.flex1}>
                        <AppButton
                          label="Reconnect"
                          variant="outline"
                          onPress={() => openConnect(providerToPreset(asStr(acc.provider)), id)}
                        />
                      </View>
                      <View style={styles.flex1}>
                        <AppButton
                          label="Disconnect"
                          variant="danger"
                          onPress={() => accountActionMut.mutate({ id, kind: 'disconnect' })}
                        />
                      </View>
                    </View>
                  </AppCard>
                );
              })
            )}

            {activeAccountId ? (
              <AppCard padding={14} style={styles.card}>
                <AppText variant="cardTitle">Email Signatures ({(signaturesQuery.data || []).length})</AppText>
                {(signaturesQuery.data || []).map((sig, idx) => (
                  <View key={String(sig.id || idx)} style={[styles.rowBetween, { paddingVertical: 4 }]}>
                    <AppText variant="bodySemiBold">{asStr(sig.name, 'Signature')}</AppText>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => deleteSigMut.mutate(String(sig.id))}
                      style={styles.inlineBtn}
                    >
                      <AppText variant="captionSemiBold" color={theme.danger}>
                        Delete
                      </AppText>
                    </Pressable>
                  </View>
                ))}
                <TextInput
                  value={sigName}
                  onChangeText={setSigName}
                  placeholder="Signature title (e.g. Work Signature)"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.searchInput, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
                <TextInput
                  value={sigBody}
                  onChangeText={setSigBody}
                  placeholder="Best regards, Name · Role · Phone"
                  placeholderTextColor={theme.textMuted}
                  multiline
                  style={[styles.textarea, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
                <AppButton
                  label="Add Signature"
                  variant="primary"
                  loading={createSigMut.isPending}
                  disabled={!sigName.trim() || !sigBody.trim()}
                  onPress={() => createSigMut.mutate()}
                />
              </AppCard>
            ) : null}
          </View>
        ) : null}

        {/* TAB 3: HYBRID MAIL PREFERENCES & OOO */}
        {tab === 'prefs' ? (
          <View style={styles.stack}>
            <AppCard padding={14} style={styles.card}>
              <AppText variant="cardTitle">Global Preferred Sender</AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                Choose your default outgoing From identity across MasterHRMS modules.
              </AppText>
              <MobileMailSenderSelect
                module="general"
                value={
                  preferredSenderId ||
                  String((mailPrefsQuery.data?.preferences as Record<string, unknown>)?.defaultSenderId || 'platform')
                }
                onChange={setPreferredSenderId}
                allowSetDefault={false}
              />
              <AppButton
                label="Save Preferred Sender"
                variant="primary"
                loading={saveGlobalSenderMut.isPending}
                onPress={() => saveGlobalSenderMut.mutate()}
              />
            </AppCard>

            {activeAccountId && accountPrefsQuery.data ? (
              <AppCard padding={14} style={styles.card}>
                <AppText variant="cardTitle">Mailbox Auto-Reply (OOO) & Undo Delay</AppText>
                <View style={styles.rowBetween}>
                  <AppText variant="bodySemiBold" style={styles.text16}>
                    Out-of-Office Auto-Reply
                  </AppText>
                  <Switch
                    value={Boolean(accountPrefsQuery.data.oooEnabled)}
                    onValueChange={(val) =>
                      saveAccountPrefsMut.mutate({
                        oooEnabled: val,
                        oooSubject: oooSubject || String(accountPrefsQuery.data?.oooSubject || 'Out of Office'),
                        oooBody: oooBody || String(accountPrefsQuery.data?.oooBody || ''),
                      })
                    }
                  />
                </View>
                <TextInput
                  value={oooSubject || String(accountPrefsQuery.data.oooSubject || '')}
                  onChangeText={setOooSubject}
                  placeholder="OOO Subject"
                  placeholderTextColor={theme.textMuted}
                  style={[styles.searchInput, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
                <TextInput
                  value={oooBody || String(accountPrefsQuery.data.oooBody || '')}
                  onChangeText={setOooBody}
                  placeholder="Auto-reply message when away..."
                  placeholderTextColor={theme.textMuted}
                  multiline
                  style={[styles.textarea, { backgroundColor: theme.bgCanvas, borderColor: theme.border, color: theme.textPrimary }]}
                />
                <AppButton
                  label="Save Auto-Reply Message"
                  variant="soft"
                  loading={saveAccountPrefsMut.isPending}
                  onPress={() => saveAccountPrefsMut.mutate({ oooSubject, oooBody })}
                />
              </AppCard>
            ) : null}

            {isAdmin && tenantMailQuery.data ? (
              <AppCard padding={14} style={styles.card}>
                <AppText variant="cardTitle">Workspace Mail Routing (Admin)</AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  Platform Default: {String((tenantMailQuery.data.defaultMail as Record<string, unknown>)?.fromEmail || 'Configured Relay')}
                </AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  Connected Tenant Accounts: {Array.isArray(tenantMailQuery.data.connectedAccounts) ? tenantMailQuery.data.connectedAccounts.length : 0}
                </AppText>
              </AppCard>
            ) : null}
          </View>
        ) : null}

        {/* TAB 4: DELIVERY LOGS & RETRY */}
        {tab === 'deliveries' ? (
          <View style={styles.stack}>
            {deliveriesQuery.isLoading ? (
              <ApprovalCardSkeleton count={3} />
            ) : deliveries.length === 0 ? (
              <EmptyState
                title="No Dispatched Emails Yet"
                message="Emails sent from Mail, CRM, Payslips, Projects, Calendar, or Support Tickets are audited here."
              />
            ) : (
              deliveries.map((d, idx) => {
                const status = asStr(d.status, 'SENT').toUpperCase();
                const canRetry = status === 'FAILED' || status === 'BOUNCED';
                const id = asStr(d.id, `del-${idx}`);
                return (
                  <AppCard key={id} padding={14} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <View style={styles.flex1}>
                        <AppText variant="bodySemiBold" numberOfLines={1}>
                          {asStr(d.subject, 'Business Email')}
                        </AppText>
                        <AppText variant="caption" color={theme.textSecondary} numberOfLines={1}>
                          To: {Array.isArray(d.toRecipients) ? d.toRecipients.join(', ') : asStr(d.to || d.recipient, 'Recipient')}
                        </AppText>
                        <AppText variant="micro" color={theme.textMuted}>
                          {asStr(d.sourceModule, 'general').toUpperCase()} · {formatShortDate(d.createdAt)}
                        </AppText>
                      </View>
                      <AppBadge
                        label={status}
                        tone={status === 'SENT' || status === 'DELIVERED' ? 'success' : canRetry ? 'danger' : 'info'}
                      />
                    </View>
                    {asStr(d.errorMessage) ? (
                      <AppText variant="caption" color={theme.danger}>
                        {asStr(d.errorMessage)}
                      </AppText>
                    ) : null}
                    {canRetry ? (
                      <AppButton
                        label="Retry Delivery"
                        variant="outline"
                        loading={retryDeliveryMut.isPending}
                        onPress={() => retryDeliveryMut.mutate(id)}
                      />
                    ) : null}
                  </AppCard>
                );
              })
            )}
          </View>
        ) : null}
      </ScrollView>

      <MailConnectModal
        visible={connectOpen}
        onClose={() => setConnectOpen(false)}
        initialPreset={connectPreset}
        reconnectAccountId={reconnectId}
        onConnected={() => setTab('inbox')}
      />

      <MailComposeModal
        visible={composeOpen}
        onClose={() => setComposeOpen(false)}
        activeAccountId={activeAccountId || null}
        seed={composeSeed}
        onSent={() => {
          setNotice({ text: 'Email dispatched successfully.', tone: 'success' });
          if (activeAccountId) void messagesQuery.refetch();
          void deliveriesQuery.refetch();
        }}
      />

      {activeAccountId ? (
        <MailReaderModal
          visible={Boolean(readingMsg)}
          onClose={() => setReadingMsg(null)}
          accountId={activeAccountId}
          folder={folder}
          message={readingMsg}
          onReply={(seed) => {
            setReadingMsg(null);
            openComposer(seed);
          }}
          onActionDone={() => void messagesQuery.refetch()}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 14, paddingBottom: 40 },
  stack: { gap: 12 },
  card: { gap: 10 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  flex1: { flex: 1, minWidth: 0 },
  chipStrip: { gap: 8, paddingVertical: 2 },
  chipStripWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chipBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineBtn: { minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' },
  searchInput: {
    minHeight: 48,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  textarea: {
    minHeight: 96,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  text16: { fontSize: 16 },
  text15: { fontSize: 16 },
});
