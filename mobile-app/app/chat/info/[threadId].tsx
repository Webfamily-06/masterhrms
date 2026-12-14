import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { AnimatedMobileFileUpload } from '@/components/file-upload';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import { EmployeeRowSkeleton } from '@/components/ui/skeletons';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { chatApi } from '@/services/chat-api';
import { useAppStore } from '@/store/app-store';
import { useChatViewerStore } from '@/store/chat-viewer-store';
import { Radius } from '@/theme/tokens';
import { canManageGroup, type ChatGroupRole } from '@/types/chat';
import type { PickedProofAttachment } from '@/utils/attachment-picker';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

export default function ChatInfoScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const params = useLocalSearchParams<{
    threadId: string;
    type?: string;
    name?: string;
    avatarUrl?: string;
    targetUserId?: string;
    groupId?: string;
  }>();

  const user = useAppStore((s) => s.user);
  const threadId = String(params.threadId || '');
  const isGroup = params.type === 'group' || threadId.startsWith('group_');
  const groupId = params.groupId || (threadId.startsWith('group_') ? threadId.slice(6) : '');
  const targetUserId = params.targetUserId || '';

  const [tab, setTab] = useState<'info' | 'members' | 'activity' | 'files'>('info');
  const [editMode, setEditMode] = useState(false);
  const [editName, setEditName] = useState(params.name || '');
  const [editDesc, setEditDesc] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [addMembersOpen, setAddMembersOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [fileFilter, setFileFilter] = useState<'all' | 'media' | 'documents'>('all');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [photoEditorOpen, setPhotoEditorOpen] = useState(false);
  const [groupPhotoAttachment, setGroupPhotoAttachment] = useState<PickedProofAttachment | null>(null);

  const profileQuery = useQuery({
    queryKey: ['chat-participant', targetUserId],
    queryFn: () => chatApi.getParticipantProfile(targetUserId),
    enabled: !isGroup && Boolean(targetUserId),
  });

  const groupQuery = useQuery({
    queryKey: ['chat-group', groupId],
    queryFn: () => chatApi.getGroup(groupId),
    enabled: isGroup && Boolean(groupId),
  });

  const activityQuery = useQuery({
    queryKey: ['chat-group-activity', groupId],
    queryFn: () => chatApi.getGroupActivity(groupId, user?.id),
    enabled: isGroup && Boolean(groupId) && tab === 'activity',
  });

  const filesQuery = useQuery({
    queryKey: ['chat-thread-files', threadId, fileFilter],
    queryFn: () => chatApi.getThreadFiles(threadId, { type: fileFilter }),
    enabled: Boolean(threadId) && tab === 'files',
  });

  const contactsQuery = useQuery({
    queryKey: ['chat-contacts'],
    queryFn: () => chatApi.getContacts(),
    enabled: addMembersOpen,
  });

  const group = groupQuery.data;
  const profile = profileQuery.data;
  const isAdmin = isGroup && canManageGroup(user, group?.myRole);

  const updateGroupMutation = useMutation({
    mutationFn: (patch: { name?: string; description?: string; avatarUrl?: string; isAnnouncementOnly?: boolean }) =>
      chatApi.updateGroup(groupId, patch),
    onSuccess: (_data, patch) => {
      if (patch.name !== undefined || patch.description !== undefined) {
        setEditMode(false);
      }
      setStatusMsg('Group updated.');
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['chat-group', groupId] });
      void queryClient.invalidateQueries({ queryKey: ['chat-groups'] });
      void queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
    },
    onError: (e) => {
      void notifyError();
      setStatusMsg(e instanceof Error ? e.message : 'Unable to update group.');
    },
  });

  const handleUploadGroupAvatar = async (picked: PickedProofAttachment) => {
    setStatusMsg(null);
    const uploaded = await chatApi.uploadAttachments(
      [
        {
          uri: picked.uri || picked.dataUrl,
          name: picked.name || `group-${Date.now()}.jpg`,
          type: picked.mimeType || 'image/jpeg',
        },
      ],
      threadId
    );
    const url = uploaded[0]?.url;
    if (!url) {
      throw new Error('Unable to upload group photo.');
    }
    await updateGroupMutation.mutateAsync({ avatarUrl: url });
    setGroupPhotoAttachment(picked);
  };

  const existingMemberIds = useMemo(
    () => new Set((group?.members || []).map((m) => m.userId)),
    [group?.members]
  );

  const addableContacts = useMemo(
    () => (contactsQuery.data || []).filter((c) => !existingMemberIds.has(c.userId)),
    [contactsQuery.data, existingMemberIds]
  );

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return (group?.members || []).filter(
      (m) => !q || m.name.toLowerCase().includes(q) || m.department.toLowerCase().includes(q)
    );
  }, [group?.members, memberSearch]);

  const cycleRole = async (memberId: string, current: ChatGroupRole) => {
    const next: ChatGroupRole = current === 'member' ? 'moderator' : current === 'moderator' ? 'admin' : 'member';
    try {
      await chatApi.updateGroupMemberRole(groupId, memberId, next);
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['chat-group', groupId] });
    } catch (e) {
      void notifyError();
      setStatusMsg(e instanceof Error ? e.message : 'Role update failed.');
    }
  };

  const title = isGroup ? group?.name || params.name || 'Group Info' : profile?.name || params.name || 'Contact Info';
  const avatar = isGroup ? group?.avatarUrl || params.avatarUrl : profile?.avatarUrl || params.avatarUrl;

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: isGroup ? 'Group Info' : 'Contact Profile' }} />

      <View style={styles.tabPad}>
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={
            isGroup
              ? [
                  { key: 'info', label: 'Info' },
                  { key: 'members', label: 'Members', count: group?.memberCount },
                  { key: 'activity', label: 'Activity' },
                  { key: 'files', label: 'Files' },
                ]
              : [
                  { key: 'info', label: 'Profile' },
                  { key: 'files', label: 'Shared Files' },
                ]
          }
        />
      </View>

      {statusMsg ? (
        <View style={[styles.statusBanner, { backgroundColor: theme.bgBrandSoft }]}>
          <AppText variant="micro" color={theme.brandPrimary}>
            {statusMsg}
          </AppText>
        </View>
      ) : null}

      <SwipeTabView
        tabs={isGroup ? (['info', 'members', 'activity', 'files'] as const) : (['info', 'files'] as const)}
        value={tab}
        onChange={setTab}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {tab === 'info' ? (
          <View style={styles.sectionStack}>
            {/* Hero Profile / Group Card */}
            <View style={[styles.heroCard, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
              <Pressable
                disabled={!isAdmin}
                accessibilityRole={isAdmin ? 'button' : undefined}
                accessibilityLabel={isAdmin ? 'Change group photo' : undefined}
                onPress={() => {
                  impactLight();
                  setPhotoEditorOpen((v) => !v);
                }}
              >
                <UserAvatar
                  name={title}
                  avatarUrl={avatar}
                  isGroup={isGroup}
                  online={!isGroup && Boolean(profile?.isOnline)}
                  size={84}
                />
                {isAdmin ? (
                  <View style={[styles.camBadge, { backgroundColor: theme.brandPrimary }]}>
                    <AppSymbol name="camera.fill" size={12} color={theme.textOnBrand} />
                  </View>
                ) : null}
              </Pressable>
              <AppText variant="heading">{title}</AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                {isGroup
                  ? group?.description || `${group?.memberCount || 0} members`
                  : [profile?.designation, profile?.department].filter(Boolean).join(' · ') || profile?.email}
              </AppText>

              <View style={styles.heroActions}>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/chat/pre-call' as never,
                      params: {
                        targetUserId,
                        targetName: title,
                        targetAvatar: avatar || '',
                        callType: 'audio',
                        threadId,
                        groupId: isGroup ? groupId : '',
                      },
                    })
                  }
                  style={[styles.pillAction, { backgroundColor: theme.bgSurfaceAlt }]}
                >
                  <AppSymbol name="phone.fill" size={16} color={theme.brandPrimary} />
                  <AppText variant="micro" color={theme.textPrimary}>Audio</AppText>
                </Pressable>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/chat/pre-call' as never,
                      params: {
                        targetUserId,
                        targetName: title,
                        targetAvatar: avatar || '',
                        callType: 'video',
                        threadId,
                        groupId: isGroup ? groupId : '',
                      },
                    })
                  }
                  style={[styles.pillAction, { backgroundColor: theme.bgSurfaceAlt }]}
                >
                  <AppSymbol name="video.fill" size={16} color={theme.brandPrimary} />
                  <AppText variant="micro" color={theme.textPrimary}>Video</AppText>
                </Pressable>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/chat/preferences' as never,
                      params: {
                        scope: 'thread',
                        threadId,
                        targetUserId,
                        targetName: title,
                        targetAvatar: avatar || '',
                      },
                    })
                  }
                  style={[styles.pillAction, { backgroundColor: theme.bgSurfaceAlt }]}
                >
                  <AppSymbol name="slider.horizontal.3" size={16} color={theme.brandPrimary} />
                  <AppText variant="micro" color={theme.textPrimary}>Options</AppText>
                </Pressable>
              </View>
            </View>

            {isAdmin && (photoEditorOpen || editMode) ? (
              <AnimatedMobileFileUpload
                compact
                title="Change group photo"
                subtitle="Photo library or camera"
                sources={['library', 'camera']}
                attachment={groupPhotoAttachment}
                disabled={updateGroupMutation.isPending}
                onAttach={handleUploadGroupAvatar}
                onRemove={() => setGroupPhotoAttachment(null)}
                testID="edit-group-avatar-upload"
              />
            ) : null}

            {/* Direct Contact Details WITH Reporting Manager Avatar */}
            {!isGroup && profile ? (
              <View style={[styles.groupBox, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
                {[
                  ['Email', profile.email],
                  ['Phone', profile.phone],
                  ['Employee Code', profile.employeeCode],
                  ['Department', profile.department],
                  ['Branch', profile.branch],
                ]
                  .filter(([, v]) => Boolean(v))
                  .map(([k, v]) => (
                    <View key={k} style={[styles.kvRow, { borderBottomColor: theme.border }]}>
                      <AppText variant="caption" color={theme.textMuted}>{k}</AppText>
                      <AppText variant="captionSemiBold" color={theme.textPrimary}>{v}</AppText>
                    </View>
                  ))}

                {profile.reportingManager ? (
                  <View style={styles.mgrRow}>
                    <AppText variant="caption" color={theme.textMuted}>Reporting Manager</AppText>
                    <View style={styles.mgrInfo}>
                      <UserAvatar
                        name={profile.reportingManager.name}
                        avatarUrl={profile.reportingManager.avatarUrl}
                        size={30}
                      />
                      <View>
                        <AppText variant="captionSemiBold">{profile.reportingManager.name}</AppText>
                        <AppText variant="micro" color={theme.textMuted}>
                          {profile.reportingManager.designation}
                        </AppText>
                      </View>
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Group Admin Controls */}
            {isGroup && group ? (
              <View style={[styles.groupBox, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
                {isAdmin ? (
                  <>
                    {editMode ? (
                      <View style={styles.editForm}>
                        <TextInput
                          value={editName}
                          onChangeText={setEditName}
                          placeholder="Group name"
                          placeholderTextColor={theme.textMuted}
                          style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                        />
                        <TextInput
                          value={editDesc}
                          onChangeText={setEditDesc}
                          placeholder="Description"
                          placeholderTextColor={theme.textMuted}
                          style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
                        />
                        <View style={styles.heroActions}>
                          <Pressable
                            onPress={() => updateGroupMutation.mutate({ name: editName.trim(), description: editDesc.trim() })}
                            style={[styles.pillAction, { backgroundColor: theme.brandPrimary }]}
                          >
                            <AppText variant="micro" color={theme.textOnBrand}>Save</AppText>
                          </Pressable>
                          <Pressable
                            onPress={() => setEditMode(false)}
                            style={[styles.pillAction, { backgroundColor: theme.bgSurfaceAlt }]}
                          >
                            <AppText variant="micro" color={theme.textPrimary}>Cancel</AppText>
                          </Pressable>
                        </View>
                      </View>
                    ) : (
                      <Pressable
                        onPress={() => {
                          setEditName(group.name);
                          setEditDesc(group.description);
                          setEditMode(true);
                        }}
                        style={[styles.kvRow, { borderBottomColor: theme.border }]}
                      >
                        <AppText variant="body">Edit Group Details</AppText>
                        <AppSymbol name="pencil" size={16} color={theme.brandPrimary} />
                      </Pressable>
                    )}

                    <View style={[styles.kvRow, { borderBottomColor: theme.border }]}>
                      <View style={styles.flex}>
                        <AppText variant="body">Announcement-Only</AppText>
                        <AppText variant="micro" color={theme.textMuted}>
                          Only admins & moderators can send messages
                        </AppText>
                      </View>
                      <Switch
                        value={group.isAnnouncementOnly}
                        onValueChange={(v) => updateGroupMutation.mutate({ isAnnouncementOnly: v })}
                      />
                    </View>

                    <Pressable
                      onPress={async () => {
                        const res = await chatApi.createInviteLink(groupId);
                        if (res.inviteToken) {
                          await Clipboard.setStringAsync(res.inviteToken);
                          setStatusMsg(`Invite code copied: ${res.inviteToken}`);
                          void notifySuccess();
                          void queryClient.invalidateQueries({ queryKey: ['chat-group', groupId] });
                        }
                      }}
                      style={[styles.kvRow, { borderBottomColor: theme.border }]}
                    >
                      <AppText variant="body">Generate & Copy Invite Code</AppText>
                      <AppSymbol name="link" size={16} color={theme.brandPrimary} />
                    </Pressable>

                    {group.inviteToken ? (
                      <Pressable
                        onPress={async () => {
                          await chatApi.revokeInviteLink(groupId);
                          setStatusMsg('Invite link revoked.');
                          void queryClient.invalidateQueries({ queryKey: ['chat-group', groupId] });
                        }}
                        style={[styles.kvRow, { borderBottomColor: theme.border }]}
                      >
                        <AppText variant="body" color={theme.danger}>Revoke Active Invite Link</AppText>
                        <AppSymbol name="xmark.circle" size={16} color={theme.danger} />
                      </Pressable>
                    ) : null}

                    <Pressable
                      onPress={() => setTransferOpen((v) => !v)}
                      style={[styles.kvRow, { borderBottomColor: theme.border }]}
                    >
                      <AppText variant="body">Transfer Ownership</AppText>
                      <AppSymbol name="arrow.triangle.2.circlepath" size={16} color={theme.brandPrimary} />
                    </Pressable>

                    {transferOpen ? (
                      <View style={styles.subList}>
                        {group.members
                          .filter((m) => m.userId !== user?.id)
                          .map((m) => (
                            <Pressable
                              key={m.userId}
                              onPress={async () => {
                                await chatApi.transferGroupOwnership(groupId, m.userId);
                                setTransferOpen(false);
                                setStatusMsg(`Ownership transferred to ${m.name}.`);
                                void notifySuccess();
                                void queryClient.invalidateQueries({ queryKey: ['chat-group', groupId] });
                              }}
                              style={[styles.memberRow, { borderBottomColor: theme.border }]}
                            >
                              <UserAvatar name={m.name} avatarUrl={m.avatarUrl} size={32} />
                              <AppText variant="caption" style={styles.flex}>{m.name}</AppText>
                              <AppText variant="micro" color={theme.brandPrimary}>Select</AppText>
                            </Pressable>
                          ))}
                      </View>
                    ) : null}

                    <Pressable
                      onPress={async () => {
                        await chatApi.archiveGroup(groupId, !group.isArchived);
                        setStatusMsg(group.isArchived ? 'Group unarchived.' : 'Group archived.');
                        void queryClient.invalidateQueries({ queryKey: ['chat-groups'] });
                      }}
                      style={[styles.kvRow, { borderBottomColor: theme.border }]}
                    >
                      <AppText variant="body" color={theme.warning}>
                        {group.isArchived ? 'Unarchive Group' : 'Archive Group'}
                      </AppText>
                      <AppSymbol name="archivebox" size={16} color={theme.warning} />
                    </Pressable>
                  </>
                ) : null}

                <Pressable
                  onPress={async () => {
                    try {
                      await chatApi.leaveGroup(groupId);
                      void notifySuccess();
                      void queryClient.invalidateQueries({ queryKey: ['chat-conversations'] });
                      router.replace('/chat' as never);
                    } catch (e) {
                      void notifyError();
                      setStatusMsg(
                        e instanceof Error
                          ? e.message
                          : 'Transfer ownership or promote another admin before leaving.'
                      );
                    }
                  }}
                  style={styles.kvRow}
                >
                  <AppText variant="body" color={theme.danger}>Leave Group</AppText>
                  <AppSymbol name="rectangle.portrait.and.arrow.right" size={16} color={theme.danger} />
                </Pressable>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Members Tab */}
        {tab === 'members' && isGroup ? (
          <View style={styles.sectionStack}>
            <View style={styles.heroActions}>
              <TextInput
                value={memberSearch}
                onChangeText={setMemberSearch}
                placeholder="Search members..."
                placeholderTextColor={theme.textMuted}
                style={[styles.input, styles.flex, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
              />
              {isAdmin ? (
                <Pressable
                  onPress={() => setAddMembersOpen((v) => !v)}
                  style={[styles.pillAction, { backgroundColor: theme.brandPrimary }]}
                >
                  <AppSymbol name="person.badge.plus" size={15} color={theme.textOnBrand} />
                  <AppText variant="micro" color={theme.textOnBrand}>Add</AppText>
                </Pressable>
              ) : null}
            </View>

            {addMembersOpen ? (
              <View style={[styles.groupBox, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
                <AppText variant="captionSemiBold" style={styles.boxHeading}>
                  Add Colleagues
                </AppText>
                {addableContacts.slice(0, 20).map((c) => (
                  <Pressable
                    key={c.userId}
                    onPress={async () => {
                      await chatApi.addGroupMembers(groupId, [c.userId]);
                      void notifySuccess();
                      void queryClient.invalidateQueries({ queryKey: ['chat-group', groupId] });
                    }}
                    style={[styles.memberRow, { borderBottomColor: theme.border }]}
                  >
                    <UserAvatar name={c.name} avatarUrl={c.avatarUrl} size={36} online={c.isOnline} />
                    <View style={styles.flex}>
                      <AppText variant="body">{c.name}</AppText>
                      <AppText variant="micro" color={theme.textMuted}>{c.designation || c.department}</AppText>
                    </View>
                    <AppSymbol name="plus.circle.fill" size={20} color={theme.brandPrimary} />
                  </Pressable>
                ))}
              </View>
            ) : null}

            <View style={[styles.groupBox, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
              {filteredMembers.map((m) => (
                <View key={m.userId} style={[styles.memberRow, { borderBottomColor: theme.border }]}>
                  <UserAvatar name={m.name} avatarUrl={m.avatarUrl} size={40} online={m.isOnline} />
                  <View style={styles.flex}>
                    <AppText variant="body">{m.name}</AppText>
                    <AppText variant="micro" color={theme.textMuted}>
                      {[m.role.toUpperCase(), m.designation || m.department].filter(Boolean).join(' · ')}
                    </AppText>
                  </View>
                  {isAdmin && m.role !== 'owner' && m.userId !== user?.id ? (
                    <View style={styles.rowBtns}>
                      <Pressable
                        onPress={() => void cycleRole(m.userId, m.role)}
                        style={[styles.smallBtn, { backgroundColor: theme.bgSurfaceAlt }]}
                      >
                        <AppText variant="micro" color={theme.brandPrimary}>Role</AppText>
                      </Pressable>
                      <Pressable
                        onPress={async () => {
                          await chatApi.removeGroupMember(groupId, m.userId);
                          void notifySuccess();
                          void queryClient.invalidateQueries({ queryKey: ['chat-group', groupId] });
                        }}
                        style={[styles.smallBtn, { backgroundColor: theme.bgSurfaceAlt }]}
                      >
                        <AppSymbol name="trash" size={14} color={theme.danger} />
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* Activity Timeline Tab */}
        {tab === 'activity' && isGroup ? (
          activityQuery.isLoading ? (
            <EmployeeRowSkeleton count={4} />
          ) : activityQuery.isError ? (
            <ErrorState
              message="Unable to load group activity timeline."
              onRetry={() => void activityQuery.refetch()}
            />
          ) : (activityQuery.data || []).length === 0 ? (
            <EmptyState title="No Activity Yet" message="Group membership and settings events appear here." />
          ) : (
            <View style={[styles.groupBox, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
              {(activityQuery.data || []).map((ev) => (
                <View key={ev.id} style={[styles.memberRow, { borderBottomColor: theme.border }]}>
                  <UserAvatar name={ev.senderName || 'Admin'} avatarUrl={ev.senderAvatar} size={32} />
                  <View style={styles.flex}>
                    <AppText variant="caption">{ev.content}</AppText>
                    <AppText variant="micro" color={theme.textMuted}>
                      {new Date(ev.createdAt).toLocaleString()}
                    </AppText>
                  </View>
                </View>
              ))}
            </View>
          )
        ) : null}

        {/* Shared Files Tab */}
        {tab === 'files' ? (
          <View style={styles.sectionStack}>
            <SegmentedControl
              value={fileFilter}
              onChange={setFileFilter}
              options={[
                { key: 'all', label: 'All' },
                { key: 'media', label: 'Media' },
                { key: 'documents', label: 'Docs' },
              ]}
            />
            {filesQuery.isLoading ? (
              <EmployeeRowSkeleton count={4} />
            ) : filesQuery.isError ? (
              <ErrorState
                message="Unable to load shared files."
                onRetry={() => void filesQuery.refetch()}
              />
            ) : (filesQuery.data || []).length === 0 ? (
              <EmptyState title="No Shared Files" message="Photos, videos, and documents shared in this chat appear here." />
            ) : (
              <View style={[styles.groupBox, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
                {(filesQuery.data || []).map((f, fIdx, allFiles) => (
                  <Pressable
                    key={f.id}
                    onPress={() => {
                      useChatViewerStore.getState().openGallery({
                        threadId,
                        items: allFiles.map((file, idx) => ({
                          key: `${file.messageId || file.id}:${idx}`,
                          messageId: file.messageId || '',
                          attachmentIndex: 0,
                          attachment: {
                            id: file.id,
                            name: file.name,
                            url: file.url,
                            signedPreviewUrl: file.url,
                            signedDownloadUrl: file.url,
                            mimeType: file.mimeType,
                            size: file.size,
                            category: file.mimeType.startsWith('image/')
                              ? 'image'
                              : file.mimeType.startsWith('video/')
                                ? 'video'
                                : 'document',
                          },
                          senderName: file.senderName,
                          senderAvatar: file.senderAvatar,
                          createdAt: file.createdAt,
                          mine: false,
                          canDeleteEveryone: false,
                          reactions: [],
                        })),
                        initialIndex: fIdx,
                      });
                      router.push('/chat/attachment-viewer' as never);
                    }}
                    style={[styles.memberRow, { borderBottomColor: theme.border }]}
                  >
                    <UserAvatar name={f.senderName} avatarUrl={f.senderAvatar} size={36} />
                    <View style={styles.flex}>
                      <AppText variant="captionSemiBold" numberOfLines={1}>{f.name}</AppText>
                      <AppText variant="micro" color={theme.textMuted}>
                        {`${f.senderName} · ${Math.max(1, Math.round(f.size / 1024))} KB`}
                      </AppText>
                    </View>
                    <AppSymbol name="chevron.right" size={14} color={theme.textMuted} />
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        ) : null}
      </ScrollView>
      </SwipeTabView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  tabPad: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 6 },
  statusBanner: { marginHorizontal: 16, marginBottom: 6, padding: 10, borderRadius: Radius.md, borderCurve: 'continuous' },
  scroll: { padding: 16, paddingBottom: 40 },
  sectionStack: { gap: 14 },
  heroCard: {
    padding: 20,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: 8,
  },
  camBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
  pillAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radius.full,
  },
  groupBox: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  boxHeading: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 4 },
  kvRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  mgrRow: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  mgrInfo: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  editForm: { padding: 14, gap: 10 },
  input: {
    height: 42,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  subList: { paddingHorizontal: 14, paddingBottom: 8 },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowBtns: { flexDirection: 'row', gap: 6 },
  smallBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
  },
});
