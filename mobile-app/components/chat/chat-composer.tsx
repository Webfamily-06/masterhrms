import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { ChatEmojiPicker } from '@/components/chat/message-context-sheets';
import { CloudSvg } from '@/components/file-upload';
import {
  useSpeechDictation,
  VoiceRecorderBar,
} from '@/components/chat/voice-note-controls';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import {
  CanonicalFileIcon,
  DocFileIcon,
  resolveCanonicalFileKind,
} from '@/components/ui/file-type-icon';
import { UserAvatar } from '@/components/ui/user-avatar';
import { useAppTheme } from '@/hooks/use-app-theme';
import { chatApi } from '@/services/chat-api';
import { type StagedChatFile, useChatMediaStagingStore } from '@/store/chat-media-staging';
import { DarkTheme, LightTheme, Radius } from '@/theme/tokens';
import type {
  ChatAttachment,
  ChatGroupMember,
  ChatMessage,
  ChatVoiceNote,
} from '@/types/chat';
import { impactLight, notifyError } from '@/utils/haptics';

const BLOCKED_EXTENSIONS = new Set([
  'exe', 'bat', 'cmd', 'sh', 'bin', 'msi', 'apk', 'com', 'vbs', 'ps1', 'scr',
  'pif', 'app', 'dmg', 'pkg', 'deb', 'rpm', 'env', 'json', 'js', 'mjs', 'cjs',
  'jsx', 'ts', 'tsx', 'php', 'py', 'pyc', 'rb', 'go', 'java', 'class', 'jar',
  'c', 'cpp', 'h', 'hpp', 'cs', 'sql', 'bash', 'zsh', 'lua', 'pl', 'asp',
  'aspx', 'jsp', 'wasm', 'yaml', 'yml', 'pem', 'key', 'crt', 'cer', 'pfx',
  'p12', 'svg', 'svgz', 'html', 'htm', 'xhtml', 'hta',
]);

const MAX_FILE_BYTES = 30 * 1024 * 1024;
const MAX_FILES = 10;

type StagedFile = StagedChatFile;

function isImageType(file: StagedFile): boolean {
  return (
    file.type.toLowerCase().startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|heic|heif|avif|bmp)$/i.test(file.name)
  );
}

function isVideoType(file: StagedFile): boolean {
  return (
    file.type.toLowerCase().startsWith('video/') ||
    /\.(mp4|mov|m4v|3gp|webm|mkv|avi)$/i.test(file.name)
  );
}

function validateFile(file: StagedFile): string | null {
  const lower = file.name.toLowerCase();
  if (lower.startsWith('.env') || lower.endsWith('.env')) {
    return `${file.name}: prohibited file type`;
  }
  const ext = lower.includes('.') ? lower.split('.').pop() || '' : '';
  if (ext && BLOCKED_EXTENSIONS.has(ext)) {
    return `${file.name}: .${ext} files are blocked by security policy`;
  }
  if (file.size && file.size > MAX_FILE_BYTES) {
    return `${file.name}: exceeds 30 MB limit`;
  }
  return null;
}

export function ChatComposer({
  threadId,
  isGroup,
  groupMembers,
  draft,
  onChangeDraft,
  replyTo,
  editingMsg,
  onClearContext,
  sending,
  onSendMessage,
  onSendVoiceNote,
}: {
  threadId: string;
  isGroup: boolean;
  groupMembers: ChatGroupMember[];
  draft: string;
  onChangeDraft: (text: string) => void;
  replyTo: ChatMessage | null;
  editingMsg: ChatMessage | null;
  onClearContext: () => void;
  sending: boolean;
  onSendMessage: (payload: {
    content: string;
    attachments: ChatAttachment[];
    mentions: string[];
  }) => void;
  onSendVoiceNote: (voiceNote: ChatVoiceNote) => void;
}) {
  const theme = useAppTheme();
  const router = useRouter();
  const openMediaPreview = useChatMediaStagingStore((s) => s.openPreview);
  const [staged, setStaged] = useState<StagedFile[]>([]);
  const [mentions, setMentions] = useState<string[]>([]);
  const [recording, setRecording] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [policyError, setPolicyError] = useState<string | null>(null);

  const dictation = useSpeechDictation((transcript) => {
    onChangeDraft(draft ? `${draft} ${transcript}` : transcript);
  });

  // Detect active @mention token at end of draft
  const mentionQuery = useMemo(() => {
    if (!isGroup || groupMembers.length === 0) return null;
    const match = draft.match(/(?:^|\s)@([a-zA-Z0-9._-]{0,24})$/);
    return match ? match[1].toLowerCase() : null;
  }, [draft, groupMembers.length, isGroup]);

  const mentionCandidates = useMemo(() => {
    if (mentionQuery === null) return [];
    return groupMembers
      .filter((m) => m.name.toLowerCase().includes(mentionQuery))
      .slice(0, 6);
  }, [groupMembers, mentionQuery]);

  const launchPreviewModal = (filesToPreview: StagedFile[], initialIndex = 0) => {
    if (filesToPreview.length === 0) return;
    openMediaPreview({
      threadId,
      files: filesToPreview,
      initialIndex,
      caption: draft,
      onSyncDraft: (nextCaption, nextFiles) => {
        onChangeDraft(nextCaption);
        setStaged(nextFiles);
      },
      onConfirmSend: (finalCaption, uploaded) => {
        const sendMentions = [...mentions];
        setStaged([]);
        setMentions([]);
        onChangeDraft('');
        onSendMessage({ content: finalCaption, attachments: uploaded, mentions: sendMentions });
      },
    });
    router.push('/chat/media-preview' as never);
  };

  const addStagedFiles = (incoming: StagedFile[], autoPreview = false) => {
    setPolicyError(null);
    const valid: StagedFile[] = [];
    for (const f of incoming) {
      const err = validateFile(f);
      if (err) {
        setPolicyError(err);
        void notifyError();
        continue;
      }
      valid.push(f);
    }
    if (valid.length === 0) return;
    const merged = [...staged, ...valid];
    const capped = merged.length > MAX_FILES ? merged.slice(0, MAX_FILES) : merged;
    if (merged.length > MAX_FILES) {
      setPolicyError(`Maximum ${MAX_FILES} attachments per message.`);
    }
    setStaged(capped);
    if (autoPreview) {
      launchPreviewModal(capped, Math.max(0, capped.length - valid.length));
    }
  };

  const pickCamera = async () => {
    setAttachOpen(false);
    setPolicyError(null);
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          void notifyError();
          setPolicyError('Camera permission is required to capture photos or videos.');
          return;
        }
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images', 'videos'],
        quality: 0.85,
      });
      if (res.canceled || !res.assets?.length) return;
      addStagedFiles(
        res.assets.map((a, i) => {
          const isVid = a.type === 'video' || Boolean(a.mimeType?.startsWith('video/'));
          return {
            id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            uri: a.uri,
            name: a.fileName || `capture-${Date.now()}-${i}.${isVid ? 'mp4' : 'jpg'}`,
            type: a.mimeType || (isVid ? 'video/mp4' : 'image/jpeg'),
            size: a.fileSize,
            durationSec: a.duration ? Math.round(a.duration / 1000) : undefined,
            file: (a as unknown as { file?: File }).file,
          };
        }),
        true
      );
    } catch (e) {
      void notifyError();
      const rawMsg = e instanceof Error ? e.message : '';
      setPolicyError(
        /simulator|not available/i.test(rawMsg)
          ? 'Camera is unavailable on iOS Simulator — use Photos or Video instead.'
          : rawMsg || 'Unable to open camera.'
      );
    }
  };

  const pickMediaLibrary = async (mediaTypes: Array<'images' | 'videos'>) => {
    setAttachOpen(false);
    setPolicyError(null);
    try {
      const remaining = Math.max(1, MAX_FILES - staged.length);
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted && perm.accessPrivileges !== 'limited') {
          void notifyError();
          setPolicyError('Photo library permission is required to pick photos or videos.');
          return;
        }
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes,
        allowsMultipleSelection: true,
        selectionLimit: remaining,
        quality: 0.85,
      });
      if (res.canceled || !res.assets?.length) return;
      addStagedFiles(
        res.assets.map((a, i) => {
          const isVid = a.type === 'video' || Boolean(a.mimeType?.startsWith('video/'));
          return {
            id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            uri: a.uri,
            name: a.fileName || `media-${Date.now()}-${i}.${isVid ? 'mp4' : 'jpg'}`,
            type: a.mimeType || (isVid ? 'video/mp4' : 'image/jpeg'),
            size: a.fileSize,
            durationSec: a.duration ? Math.round(a.duration / 1000) : undefined,
            file: (a as unknown as { file?: File }).file,
          };
        }),
        true
      );
    } catch (e) {
      void notifyError();
      setPolicyError(e instanceof Error ? e.message : 'Unable to open media library.');
    }
  };

  const pickDocument = async () => {
    setAttachOpen(false);
    setPolicyError(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        multiple: true,
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.length) return;
      addStagedFiles(
        res.assets.map((a, i) => ({
          id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          uri: a.uri,
          name: a.name || `document-${Date.now()}-${i}`,
          type: a.mimeType || 'application/octet-stream',
          size: a.size,
          file: (a as unknown as { file?: File }).file,
        })),
        true
      );
    } catch (e) {
      void notifyError();
      setPolicyError(e instanceof Error ? e.message : 'Unable to pick document.');
    }
  };

  const handleSubmit = async () => {
    const text = draft.trim();
    if (!text && staged.length === 0) return;
    if (uploading || sending) return;

    setPolicyError(null);
    let uploaded: ChatAttachment[] = [];
    if (staged.length > 0) {
      setUploading(true);
      setUploadProgress(5);
      try {
        uploaded = await chatApi.uploadAttachments(staged, threadId, {
          onProgress: (pct) => setUploadProgress(pct),
        });
      } catch (e) {
        void notifyError();
        setPolicyError(e instanceof Error ? e.message : 'Attachment upload failed.');
        setUploading(false);
        setUploadProgress(0);
        return;
      } finally {
        setUploading(false);
        setUploadProgress(0);
      }
    }

    const sendMentions = [...mentions];
    setStaged([]);
    setMentions([]);
    onSendMessage({ content: text, attachments: uploaded, mentions: sendMentions });
  };

  const insertMention = (member: ChatGroupMember) => {
    const next = draft.replace(/(?:^|\s)@([a-zA-Z0-9._-]{0,24})$/, (m) => {
      const prefix = m.startsWith(' ') ? ' ' : '';
      return `${prefix}@${member.name} `;
    });
    onChangeDraft(next);
    setMentions((prev) => (prev.includes(member.userId) ? prev : [...prev, member.userId]));
  };

  const hasSendable = draft.trim().length > 0 || staged.length > 0;
  const cloudAccent = (theme.mode === 'dark' ? DarkTheme : LightTheme).accentInfo;
  const uploadFraction = Math.max(0.08, Math.min(1, uploadProgress / 100));
  const composerCloudPhase: 'idle' | 'uploading' | 'processing' | 'done' | 'error' = uploading
    ? uploadProgress >= 98
      ? 'processing'
      : 'uploading'
    : policyError
      ? 'error'
      : staged.length > 0
        ? 'done'
        : 'idle';

  const mediaQuickActions: Array<{ label: string; icon: AppSymbolName; onPress: () => void }> = [
    { label: 'Photos', icon: 'photo', onPress: () => void pickMediaLibrary(['images', 'videos']) },
    { label: 'Camera', icon: 'camera.fill', onPress: () => void pickCamera() },
    { label: 'Video', icon: 'video.fill', onPress: () => void pickMediaLibrary(['videos']) },
    { label: 'Document', icon: 'doc', onPress: () => void pickDocument() },
  ];

  const powerToolActions: Array<{ label: string; icon: AppSymbolName; onPress: () => void }> = [
    {
      label: 'Location',
      icon: 'mappin.and.ellipse',
      onPress: () => {
        setAttachOpen(false);
        router.push({ pathname: '/chat/location-picker' as never, params: { threadId } });
      },
    },
    {
      label: 'Poll',
      icon: 'chart.bar.fill',
      onPress: () => {
        setAttachOpen(false);
        router.push({ pathname: '/chat/power-tools' as never, params: { tool: 'poll', threadId } });
      },
    },
    {
      label: 'Schedule',
      icon: 'calendar.badge.clock',
      onPress: () => {
        setAttachOpen(false);
        router.push({ pathname: '/chat/power-tools' as never, params: { tool: 'schedule', threadId } });
      },
    },
  ];

  return (
    <View style={[styles.wrap, { backgroundColor: theme.bgSurface, borderTopColor: theme.border }]}>
      {/* @Mention Autocomplete Popover WITH Real Employee Avatars */}
      {mentionCandidates.length > 0 ? (
        <View style={[styles.mentionBox, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
          {mentionCandidates.map((m) => (
            <Pressable
              key={m.userId}
              onPress={() => insertMention(m)}
              style={({ pressed }) => [
                styles.mentionRow,
                { backgroundColor: pressed ? theme.bgSurfaceAlt : 'transparent' },
              ]}
            >
              <UserAvatar name={m.name} avatarUrl={m.avatarUrl} size={28} online={m.isOnline} />
              <AppText variant="captionSemiBold" style={styles.flex} numberOfLines={1}>
                {m.name}
              </AppText>
              <AppText variant="micro" color={theme.textMuted}>
                {m.role}
              </AppText>
            </Pressable>
          ))}
        </View>
      ) : null}

      {/* Starloom Animated Attachment & Power-Tools Drawer */}
      {attachOpen ? (
        <View style={[styles.attachDrawer, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
          <View style={[styles.cloudUploadCard, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
            <View style={styles.cloudHeaderRow}>
              <View style={styles.flex}>
                <AppText variant="captionSemiBold" color={theme.textPrimary}>
                  Share files &amp; media
                </AppText>
                <AppText variant="micro" color={theme.textSecondary}>
                  Photos, videos, camera or documents · up to 30 MB
                </AppText>
              </View>
              <View style={[styles.encryptedBadge, { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.borderSubtle }]}>
                <AppSymbol name="shield.checkmark" size={12} color={theme.accentInfo} weight="semibold" />
                <AppText variant="micro" color={theme.textPrimary}>
                  Encrypted
                </AppText>
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Browse photos, videos, or files to attach"
              onPress={() => void pickMediaLibrary(['images', 'videos'])}
              style={({ pressed }) => [
                styles.cloudWell,
                {
                  backgroundColor: theme.bgSurfaceAlt,
                  borderColor: policyError ? theme.danger : theme.border,
                  opacity: pressed ? 0.92 : 1,
                },
              ]}
            >
              <CloudSvg
                accent={cloudAccent}
                progress={uploading ? uploadFraction : staged.length > 0 ? 1 : 0}
                phase={composerCloudPhase}
                width={84}
              />
              <AppText variant="captionSemiBold" color={theme.textPrimary}>
                {staged.length > 0
                  ? `${staged.length} ${staged.length === 1 ? 'file' : 'files'} staged — tap to add more`
                  : 'Tap to browse photos, videos or files'}
              </AppText>
            </Pressable>

            <View style={styles.quickSourceRow}>
              {mediaQuickActions.map((item) => (
                <Pressable
                  key={item.label}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                  onPress={item.onPress}
                  style={({ pressed }) => [
                    styles.quickSourcePill,
                    {
                      backgroundColor: pressed ? theme.bgBrandSoft : theme.bgSurfaceAlt,
                      borderColor: theme.borderSubtle,
                    },
                  ]}
                >
                  {item.icon === 'doc' ? (
                    <DocFileIcon size={16} />
                  ) : (
                    <AppSymbol name={item.icon} size={15} color={theme.accentInfo} weight="semibold" />
                  )}
                  <AppText variant="micro" color={theme.textPrimary}>
                    {item.label}
                  </AppText>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.powerToolsRow}>
            {powerToolActions.map((item) => (
              <Pressable
                key={item.label}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                onPress={item.onPress}
                style={({ pressed }) => [
                  styles.attachTile,
                  {
                    backgroundColor: pressed ? theme.bgSurfaceAlt : theme.bgSurface,
                    borderColor: theme.border,
                  },
                ]}
              >
                <AppSymbol name={item.icon} size={18} color={theme.brandPrimary} />
                <AppText variant="micro" color={theme.textSecondary}>
                  {item.label}
                </AppText>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {/* Live Starloom Upload Progress Banner */}
      {uploading ? (
        <View style={[styles.uploadBanner, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
          <CloudSvg
            accent={cloudAccent}
            progress={uploadFraction}
            phase={uploadProgress >= 98 ? 'processing' : 'uploading'}
            width={44}
          />
          <View style={styles.uploadBannerMeta}>
            <View style={styles.cloudHeaderRow}>
              <AppText variant="captionSemiBold" color={theme.textPrimary}>
                {uploadProgress >= 98
                  ? 'Finalizing attachments…'
                  : `Uploading ${staged.length} ${staged.length === 1 ? 'file' : 'files'}…`}
              </AppText>
              <AppText variant="micro" color={theme.accentInfo} tabular>
                {`${uploadProgress}%`}
              </AppText>
            </View>
            <View style={[styles.uploadTrack, { backgroundColor: theme.bgSurfaceAlt }]}>
              <View
                style={[
                  styles.uploadFill,
                  { backgroundColor: theme.accentInfo, width: `${Math.max(8, uploadProgress)}%` },
                ]}
              />
            </View>
          </View>
        </View>
      ) : null}

      {/* Policy / Upload Error */}
      {policyError ? (
        <AppText variant="micro" color={theme.danger}>
          {policyError}
        </AppText>
      ) : null}

      {/* Reply / Edit Context Banner WITH Avatar */}
      {replyTo || editingMsg ? (
        <View style={[styles.replyStrip, { backgroundColor: theme.bgCanvas, borderLeftColor: theme.brandPrimary }]}>
          {replyTo ? (
            <UserAvatar name={replyTo.senderName || 'Colleague'} avatarUrl={replyTo.senderAvatar} size={24} />
          ) : null}
          <View style={styles.flex}>
            <AppText variant="micro" color={theme.brandPrimary}>
              {editingMsg ? 'Editing message' : `Replying to ${replyTo?.senderName || 'Colleague'}`}
            </AppText>
            <AppText variant="micro" color={theme.textMuted} numberOfLines={1}>
              {(editingMsg || replyTo)?.content || 'Attachment'}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Dismiss reply or edit"
            onPress={onClearContext}
            style={styles.clearContextBtn}
          >
            <AppSymbol name="xmark.circle.fill" size={18} color={theme.textMuted} />
          </Pressable>
        </View>
      ) : null}

      {/* Staged Attachment Preview Strip (tap any item for full-screen Preview & Send) */}
      {staged.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stagedStrip}>
          {staged.map((f, idx) => {
            const isImg = isImageType(f);
            const isVid = isVideoType(f);
            return (
              <Pressable
                key={f.id}
                accessibilityRole="button"
                accessibilityLabel={`Preview ${f.name} before sending`}
                onPress={() => {
                  void impactLight();
                  launchPreviewModal(staged, idx);
                }}
                style={[styles.stagedCard, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}
              >
                {isImg || isVid ? (
                  <Image source={{ uri: f.uri }} style={styles.stagedThumb} contentFit="cover" />
                ) : (
                  (() => {
                    const fileKind = resolveCanonicalFileKind(f.name || f.type);
                    return (
                      <View style={styles.stagedDoc}>
                        {fileKind ? (
                          <CanonicalFileIcon kind={fileKind} size={24} />
                        ) : (
                          <AppSymbol name="doc" size={20} color={theme.brandPrimary} />
                        )}
                        <AppText variant="micro" numberOfLines={1}>{f.name}</AppText>
                      </View>
                    );
                  })()
                )}
                {isVid ? (
                  <View style={styles.stagedVideoBadge}>
                    <AppSymbol name="play.fill" size={11} color={theme.textOnBrand} />
                  </View>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${f.name}`}
                  onPress={() => setStaged((prev) => prev.filter((_, i) => i !== idx))}
                  style={styles.removeBadge}
                >
                  <View style={[styles.removeBadgeDot, { backgroundColor: theme.danger }]}>
                    <AppSymbol name="xmark" size={10} color={theme.textOnBrand} />
                  </View>
                </Pressable>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {/* Voice Recorder OR Standard Composer Row */}
      {recording ? (
        <VoiceRecorderBar
          threadId={threadId}
          onCancel={() => setRecording(false)}
          onSendVoiceNote={(vn) => {
            setRecording(false);
            onSendVoiceNote(vn);
          }}
        />
      ) : (
        <View style={styles.row}>
          <Pressable
            accessibilityLabel="Attach media, file, location, or poll"
            onPress={() => {
              void impactLight();
              setAttachOpen((v) => !v);
            }}
            style={[styles.iconBtn, { backgroundColor: attachOpen ? theme.bgBrandSoft : theme.bgCanvas }]}
          >
            <AppSymbol name={attachOpen ? 'xmark' : 'plus'} size={18} color={theme.brandPrimary} />
          </Pressable>

          <View style={[styles.inputBox, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
            <Pressable
              onPress={() => {
                setAttachOpen(false);
                setEmojiOpen((v) => !v);
              }}
              accessibilityLabel="Open emoji picker"
            >
              <AppSymbol
                name="face"
                size={19}
                color={emojiOpen ? theme.brandPrimary : theme.textMuted}
              />
            </Pressable>
            <TextInput
              value={draft}
              onChangeText={onChangeDraft}
              placeholder={
                uploading
                  ? `Uploading${uploadProgress > 0 ? ` ${uploadProgress}%` : ''}...`
                  : 'Message...'
              }
              placeholderTextColor={theme.textMuted}
              autoComplete="off"
              textContentType="none"
              autoCapitalize="sentences"
              returnKeyType="default"
              multiline
              style={[styles.input, { color: theme.textPrimary }]}
            />
            {dictation.isAvailable ? (
              <Pressable
                onPress={() => void dictation.toggle()}
                accessibilityLabel="Speech to text dictation"
              >
                <AppSymbol
                  name="waveform"
                  size={18}
                  color={dictation.isListening ? theme.danger : theme.textMuted}
                />
              </Pressable>
            ) : null}
          </View>

          {hasSendable ? (
            <Pressable
              accessibilityLabel="Send message"
              onPress={() => void handleSubmit()}
              disabled={uploading || sending}
              style={[
                styles.sendBtn,
                { backgroundColor: theme.brandPrimary, opacity: uploading || sending ? 0.6 : 1 },
              ]}
            >
              {uploading ? (
                <ActivityIndicator size="small" color={theme.textOnBrand} />
              ) : (
                <AppSymbol name="paperplane.fill" size={17} color={theme.textOnBrand} />
              )}
            </Pressable>
          ) : (
            <Pressable
              accessibilityLabel="Record voice note"
              onPress={() => {
                void impactLight();
                setAttachOpen(false);
                setRecording(true);
              }}
              style={[styles.sendBtn, { backgroundColor: theme.brandPrimary }]}
            >
              <AppSymbol name="mic.fill" size={18} color={theme.textOnBrand} />
            </Pressable>
          )}
        </View>
      )}

      <ChatEmojiPicker
        visible={emojiOpen}
        inline
        onClose={() => setEmojiOpen(false)}
        onSelect={(em) => onChangeDraft(`${draft}${em}`)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  mentionBox: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  mentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  attachDrawer: {
    width: '100%',
    gap: 8,
    padding: 8,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  cloudUploadCard: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    gap: 10,
  },
  cloudHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  encryptedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  cloudWell: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    paddingVertical: 12,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  quickSourceRow: {
    flexDirection: 'row',
    gap: 6,
  },
  quickSourcePill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  powerToolsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  attachTile: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  uploadBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  uploadBannerMeta: {
    flex: 1,
    gap: 5,
  },
  uploadTrack: {
    height: 4,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  uploadFill: {
    height: '100%',
    borderRadius: Radius.full,
  },
  replyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 8,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderLeftWidth: 3,
  },
  stagedStrip: { gap: 8, paddingVertical: 2 },
  stagedCard: {
    width: 66,
    height: 66,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    position: 'relative',
  },
  stagedThumb: { width: '100%', height: '100%' },
  stagedDoc: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 4, gap: 3 },
  stagedVideoBadge: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearContextBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBadge: {
    position: 'absolute',
    top: -10,
    right: -10,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBadgeDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    maxHeight: 112,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  input: { flex: 1, fontSize: 16, maxHeight: 96, paddingVertical: 4 },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
