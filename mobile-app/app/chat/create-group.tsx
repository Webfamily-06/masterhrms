import React, { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { AnimatedMobileFileUpload } from '@/components/file-upload';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { KeyboardInsetSpacer } from '@/components/ui/keyboard-aware-scroll-view';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import { EmployeeRowSkeleton } from '@/components/ui/skeletons';
import { ErrorState } from '@/components/ui/state-view';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { chatApi } from '@/services/chat-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { hasChatActionPermission, type ChatOrgTemplateItem } from '@/types/chat';
import type { PickedProofAttachment } from '@/utils/attachment-picker';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

export default function CreateGroupScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);

  const [tab, setTab] = useState<'custom' | 'org'>('custom');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarAttachment, setAvatarAttachment] = useState<PickedProofAttachment | null>(null);
  const [isAnnouncementOnly, setIsAnnouncementOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const canAnnounce = hasChatActionPermission(user, 'chat.announcements');

  const contactsQuery = useQuery({
    queryKey: ['chat-contacts'],
    queryFn: () => chatApi.getContacts(),
  });

  const templatesQuery = useQuery({
    queryKey: ['chat-org-templates'],
    queryFn: () => chatApi.getOrgGroupTemplates(),
    enabled: tab === 'org',
  });

  const createCustomMutation = useMutation({
    mutationFn: () =>
      chatApi.createGroup({
        name: name.trim(),
        description: description.trim() || undefined,
        avatarUrl,
        memberIds: selectedIds,
        isAnnouncementOnly: canAnnounce ? isAnnouncementOnly : false,
      }),
    onSuccess: (group) => {
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['chat-groups'] });
      void queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
      router.replace({
        pathname: '/chat/[threadId]' as never,
        params: {
          threadId: group.threadId,
          name: group.name,
          type: 'group',
          avatarUrl: group.avatarUrl || '',
          groupId: group.id,
        },
      });
    },
    onError: (e) => {
      void notifyError();
      setErr(e instanceof Error ? e.message : 'Unable to create group.');
    },
  });

  const createFromOrgMutation = useMutation({
    mutationFn: (tpl: ChatOrgTemplateItem) =>
      chatApi.createGroupFromOrg({
        templateType: tpl.templateType,
        sourceEntityId: tpl.sourceEntityId,
        name: tpl.name,
        syncMembers: true,
      }),
    onSuccess: ({ group }) => {
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['chat-groups'] });
      void queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
      router.replace({
        pathname: '/chat/[threadId]' as never,
        params: {
          threadId: group.threadId,
          name: group.name,
          type: 'group',
          avatarUrl: group.avatarUrl || '',
          groupId: group.id,
        },
      });
    },
    onError: (e) => {
      void notifyError();
      setErr(e instanceof Error ? e.message : 'Unable to create org group.');
    },
  });

  const handleUploadGroupAvatar = async (picked: PickedProofAttachment) => {
    setErr(null);
    const uploaded = await chatApi.uploadAttachments([
      {
        uri: picked.uri || picked.dataUrl,
        name: picked.name || `group-${Date.now()}.jpg`,
        type: picked.mimeType || 'image/jpeg',
      },
    ]);
    const url = uploaded[0]?.url;
    if (!url) {
      throw new Error('Unable to upload group photo.');
    }
    setAvatarUrl(url);
    setAvatarAttachment(picked);
  };

  const contacts = contactsQuery.data || [];
  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q)
    );
  }, [contacts, search]);

  const selectedContacts = useMemo(
    () => contacts.filter((c) => selectedIds.includes(c.userId)),
    [contacts, selectedIds]
  );

  const toggleMember = (uid: string) => {
    void impactLight();
    setSelectedIds((prev) => (prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]));
  };

  const allOrgTemplates = useMemo(() => {
    const t = templatesQuery.data;
    if (!t) return [];
    return [
      { label: 'Departments', items: t.departments },
      { label: 'Branches', items: t.branches },
      { label: 'Projects', items: t.projects },
      { label: 'Leadership & HR', items: [...t.cohorts, ...t.special] },
    ].filter((s) => s.items.length > 0);
  }, [templatesQuery.data]);

  return (
    <View
      style={[
        styles.safe,
        Platform.OS !== 'ios' ? { backgroundColor: theme.bgCanvas } : undefined,
      ]}
    >
      <Stack.Screen options={{ title: 'Create Group' }} />
      <HeaderToolbar
        placement="left"
        items={[
          { key: 'cancel', icon: 'xmark', accessibilityLabel: 'Cancel', onPress: () => router.back() },
        ]}
      />
      {tab === 'custom' ? (
        <HeaderToolbar
          placement="right"
          items={[
            {
              key: 'create',
              title: 'Create',
              accessibilityLabel: 'Create group',
              disabled: !name.trim() || createCustomMutation.isPending,
              onPress: () => createCustomMutation.mutate(),
            },
          ]}
        />
      ) : null}

      <View collapsable={false} style={styles.pad}>
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { key: 'custom', label: 'Custom Group' },
            { key: 'org', label: 'From HRMS Org' },
          ]}
        />
        {err ? <AppText variant="micro" color={theme.danger}>{err}</AppText> : null}
      </View>

      <SwipeTabView
        tabs={['custom', 'org'] as const}
        value={tab}
        onChange={setTab}
        style={styles.flex}
      >
      {tab === 'custom' ? (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.avatarRow}>
            <UserAvatar name={name || 'Group'} avatarUrl={avatarUrl} isGroup size={62} />
            <View style={styles.flex}>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Group name *"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                autoCapitalize="words"
                returnKeyType="next"
                style={[styles.input, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
              />
            </View>
          </View>

          <AnimatedMobileFileUpload
            compact
            title="Group photo"
            subtitle="Choose from library or camera"
            sources={['library', 'camera']}
            attachment={avatarAttachment}
            disabled={createCustomMutation.isPending}
            onAttach={handleUploadGroupAvatar}
            onRemove={() => {
              setAvatarUrl(null);
              setAvatarAttachment(null);
            }}
            testID="create-group-avatar-upload"
          />

          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Description (optional)"
            placeholderTextColor={theme.textMuted}
            autoComplete="off"
            textContentType="none"
            autoCapitalize="sentences"
            returnKeyType="done"
            style={[styles.input, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
          />

          {canAnnounce ? (
            <View style={[styles.switchRow, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
              <View style={styles.flex}>
                <AppText variant="body">Announcement-Only Group</AppText>
                <AppText variant="micro" color={theme.textMuted}>
                  Restrict posting to admins & moderators
                </AppText>
              </View>
              <Switch value={isAnnouncementOnly} onValueChange={setIsAnnouncementOnly} />
            </View>
          ) : null}

          {/* Selected Member Chips WITH Real Employee Profile Images */}
          {selectedContacts.length > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsStrip}>
              {selectedContacts.map((c) => (
                <Pressable
                  key={c.userId}
                  onPress={() => toggleMember(c.userId)}
                  style={[styles.memberChip, { backgroundColor: theme.bgBrandSoft, borderColor: theme.brandPrimary }]}
                >
                  <UserAvatar name={c.name} avatarUrl={c.avatarUrl} size={22} />
                  <AppText variant="micro" color={theme.brandPrimary}>
                    {c.name.split(' ')[0]}
                  </AppText>
                  <AppSymbol name="xmark" size={11} color={theme.brandPrimary} />
                </Pressable>
              ))}
            </ScrollView>
          ) : null}

          <View style={styles.rowBetween}>
            <AppText variant="captionSemiBold">
              {`Select Members (${selectedIds.length})`}
            </AppText>
            <Pressable
              onPress={() =>
                setSelectedIds(
                  selectedIds.length === filteredContacts.length
                    ? []
                    : filteredContacts.map((c) => c.userId)
                )
              }
            >
              <AppText variant="micro" color={theme.brandPrimary}>
                {selectedIds.length === filteredContacts.length ? 'Clear All' : 'Select All'}
              </AppText>
            </Pressable>
          </View>

          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Filter colleagues..."
            placeholderTextColor={theme.textMuted}
            style={[styles.input, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
          />

          <View style={[styles.listBox, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
            {filteredContacts.map((c) => {
              const checked = selectedIds.includes(c.userId);
              return (
                <Pressable
                  key={c.userId}
                  onPress={() => toggleMember(c.userId)}
                  style={[styles.memberRow, { borderBottomColor: theme.border }]}
                >
                  <UserAvatar name={c.name} avatarUrl={c.avatarUrl} size={38} online={c.isOnline} />
                  <View style={styles.flex}>
                    <AppText variant="body">{c.name}</AppText>
                    <AppText variant="micro" color={theme.textMuted}>
                      {[c.designation, c.department].filter(Boolean).join(' · ')}
                    </AppText>
                  </View>
                  <AppSymbol
                    name={checked ? 'checkmark.circle.fill' : 'circle'}
                    size={20}
                    color={checked ? theme.brandPrimary : theme.textMuted}
                  />
                </Pressable>
              );
            })}
          </View>
          <KeyboardInsetSpacer />
        </ScrollView>
      ) : templatesQuery.isLoading ? (
        <View style={styles.scroll}>
          <EmployeeRowSkeleton count={4} />
        </View>
      ) : templatesQuery.isError ? (
        <View style={styles.scroll}>
          <ErrorState
            message="Unable to load HRMS organization templates."
            onRetry={() => void templatesQuery.refetch()}
          />
        </View>
      ) : (
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.scroll}>
          {allOrgTemplates.map((sec) => (
            <View key={sec.label} style={styles.orgSection}>
              <AppText variant="micro" color={theme.textMuted}>
                {sec.label.toUpperCase()}
              </AppText>
              <View style={[styles.listBox, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
                {sec.items.map((tpl) => (
                  <Pressable
                    key={`${tpl.templateType}-${tpl.id}`}
                    disabled={createFromOrgMutation.isPending}
                    onPress={() => createFromOrgMutation.mutate(tpl)}
                    style={[styles.memberRow, { borderBottomColor: theme.border }]}
                  >
                    <View style={[styles.orgIcon, { backgroundColor: theme.bgBrandSoft }]}>
                      <AppSymbol name="building" size={18} color={theme.brandPrimary} />
                    </View>
                    <View style={styles.flex}>
                      <AppText variant="body">{tpl.name}</AppText>
                      <AppText variant="micro" color={theme.textMuted}>
                        {`${tpl.memberCount} employees${tpl.existingGroupId ? ' · Sync members' : ' · Create & sync'}`}
                      </AppText>
                    </View>
                    <AppSymbol name="chevron.right" size={14} color={theme.textMuted} />
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
          <KeyboardInsetSpacer />
        </ScrollView>
      )}
      </SwipeTabView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  pad: { paddingHorizontal: 16, paddingTop: 10, gap: 10 },
  scroll: { padding: 16, gap: 12, paddingBottom: 40 },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  input: {
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipsStrip: { gap: 8, paddingVertical: 2 },
  memberChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  listBox: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  orgSection: { gap: 6 },
  orgIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
