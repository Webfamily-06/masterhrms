import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { Stack, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { KeyboardInsetSpacer } from '@/components/ui/keyboard-aware-scroll-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { chatApi } from '@/services/chat-api';
import { type StagedChatFile, useChatMediaStagingStore } from '@/store/chat-media-staging';
import { DarkTheme, Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

const MAX_FILES = 10;
const MAX_FILE_BYTES = 30 * 1024 * 1024;

function isImageFile(f: StagedChatFile): boolean {
  return (
    f.type.toLowerCase().startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|heic|heif|avif|bmp)$/i.test(f.name)
  );
}

function isVideoFile(f: StagedChatFile): boolean {
  return (
    f.type.toLowerCase().startsWith('video/') ||
    /\.(mp4|mov|m4v|3gp|webm|mkv|avi)$/i.test(f.name)
  );
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function PreviewVideoStage({ uri, width, height }: { uri: string; width: number; height: number }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
  });
  return (
    <View style={{ width, height }}>
      <VideoView player={player} style={styles.mediaFill} nativeControls contentFit="contain" />
    </View>
  );
}

export default function ChatMediaPreviewScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const session = useChatMediaStagingStore((s) => s.session);
  const updateFiles = useChatMediaStagingStore((s) => s.updateFiles);
  const updateCaption = useChatMediaStagingStore((s) => s.updateCaption);
  const clearPreview = useChatMediaStagingStore((s) => s.clearPreview);

  const files = session?.files ?? [];
  const [activeIdx, setActiveIdx] = useState(
    Math.min(Math.max(0, session?.initialIndex ?? 0), Math.max(0, files.length - 1))
  );
  const [caption, setCaption] = useState(session?.caption ?? '');
  const [zoomed, setZoomed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const safeIdx = Math.min(activeIdx, Math.max(0, files.length - 1));
  const currentFile = files[safeIdx] ?? null;

  const stageW = Math.max(260, width - 24);
  const stageH = Math.max(220, height - 340);

  const headerTitle = useMemo(() => {
    if (files.length === 0) return 'Preview';
    if (files.length === 1) return currentFile?.name || 'Preview';
    return `${safeIdx + 1} of ${files.length}`;
  }, [currentFile?.name, files.length, safeIdx]);

  const handleClose = () => {
    if (uploading) return;
    session?.onSyncDraft(caption, files);
    clearPreview();
    router.back();
  };

  const handleRemoveIndex = (idx: number) => {
    if (uploading) return;
    void impactLight();
    const next = files.filter((_, i) => i !== idx);
    updateFiles(next);
    session?.onSyncDraft(caption, next);
    if (next.length === 0) {
      clearPreview();
      router.back();
      return;
    }
    setZoomed(false);
    setActiveIdx((prev) => Math.min(prev, next.length - 1));
  };

  const handleAddMoreMedia = async () => {
    if (uploading) return;
    const remaining = MAX_FILES - files.length;
    if (remaining <= 0) {
      setErrorMsg(`Maximum ${MAX_FILES} attachments per message.`);
      void notifyError();
      return;
    }
    setErrorMsg(null);
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted && perm.accessPrivileges !== 'limited') {
          setErrorMsg('Photo library permission is required to add more media.');
          void notifyError();
          return;
        }
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsMultipleSelection: true,
        selectionLimit: remaining,
        quality: 0.85,
      });
      if (res.canceled || !res.assets?.length) return;

      const added: StagedChatFile[] = [];
      for (let i = 0; i < res.assets.length; i++) {
        const a = res.assets[i];
        if (a.fileSize && a.fileSize > MAX_FILE_BYTES) {
          setErrorMsg(`${a.fileName || 'File'} exceeds the 30 MB limit.`);
          void notifyError();
          continue;
        }
        const isVid = a.type === 'video' || Boolean(a.mimeType?.startsWith('video/'));
        added.push({
          id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          uri: a.uri,
          name: a.fileName || `media-${Date.now()}-${i}.${isVid ? 'mp4' : 'jpg'}`,
          type: a.mimeType || (isVid ? 'video/mp4' : 'image/jpeg'),
          size: a.fileSize,
          durationSec: a.duration ? Math.round(a.duration / 1000) : undefined,
          file: (a as unknown as { file?: File }).file,
        });
      }
      if (added.length > 0) {
        const merged = [...files, ...added].slice(0, MAX_FILES);
        updateFiles(merged);
        session?.onSyncDraft(caption, merged);
        setActiveIdx(merged.length - added.length);
      }
    } catch (e) {
      void notifyError();
      setErrorMsg(e instanceof Error ? e.message : 'Unable to open photo library.');
    }
  };

  const handleSendAll = async () => {
    if (!session || files.length === 0 || uploading) return;
    setErrorMsg(null);
    setUploading(true);
    setProgress(5);
    try {
      const uploaded = await chatApi.uploadAttachments(files, session.threadId, {
        onProgress: (pct) => setProgress(pct),
      });
      void notifySuccess();
      const finalCaption = caption.trim();
      const cb = session.onConfirmSend;
      clearPreview();
      router.back();
      cb(finalCaption, uploaded);
    } catch (e) {
      void notifyError();
      setErrorMsg(e instanceof Error ? e.message : 'Failed to upload attachments. Tap Send to retry.');
      setUploading(false);
      setProgress(0);
    }
  };

  if (!session || !currentFile) {
    return (
      <View style={[styles.safe, { backgroundColor: DarkTheme.bgCanvas }]}>
        <Stack.Screen
          options={{
            title: 'Preview',
            headerStyle: { backgroundColor: DarkTheme.bgSurface },
            headerTintColor: DarkTheme.textPrimary,
          }}
        />
        <HeaderToolbar
          placement="left"
          tintColor={DarkTheme.textPrimary}
          items={[{ key: 'close', icon: 'xmark', accessibilityLabel: 'Close', onPress: () => router.back() }]}
        />
        <View style={styles.emptyWrap}>
          <AppText variant="body" color={DarkTheme.textSecondary}>
            No staged media to preview.
          </AppText>
        </View>
      </View>
    );
  }

  const currentIsImg = isImageFile(currentFile);
  const currentIsVid = isVideoFile(currentFile);

  return (
    <View style={[styles.safe, { backgroundColor: DarkTheme.bgCanvas }]}>
      <Stack.Screen
        options={{
          title: headerTitle,
          headerStyle: { backgroundColor: DarkTheme.bgSurface },
          headerTintColor: DarkTheme.textPrimary,
        }}
      />
      <HeaderToolbar
        placement="left"
        tintColor={DarkTheme.textPrimary}
        items={[
          {
            key: 'close',
            icon: 'xmark',
            accessibilityLabel: 'Back to chat',
            disabled: uploading,
            onPress: handleClose,
          },
        ]}
      />
      <HeaderToolbar
        placement="right"
        tintColor={DarkTheme.textPrimary}
        items={[
          ...(files.length < MAX_FILES
            ? [
                {
                  key: 'add-more',
                  icon: 'plus' as const,
                  accessibilityLabel: 'Add more photos or videos',
                  disabled: uploading,
                  onPress: () => void handleAddMoreMedia(),
                },
              ]
            : []),
          {
            key: 'remove-current',
            icon: 'trash' as const,
            accessibilityLabel: 'Remove current file',
            disabled: uploading,
            tintColor: String(DarkTheme.danger),
            onPress: () => handleRemoveIndex(safeIdx),
          },
        ]}
      />

      {/* Full-Screen Media Preview Stage */}
      <View style={styles.stage}>
        {currentIsImg ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={zoomed ? 'Reset image zoom' : 'Zoom image'}
            onPress={() => setZoomed((z) => !z)}
            style={styles.stageTap}
          >
            <Image
              source={{ uri: currentFile.uri }}
              style={[{ width: stageW, height: stageH }, zoomed ? styles.zoomed : undefined]}
              contentFit="contain"
            />
          </Pressable>
        ) : currentIsVid ? (
          <PreviewVideoStage
            key={currentFile.uri}
            uri={currentFile.uri}
            width={stageW}
            height={stageH}
          />
        ) : (
          <View style={[styles.docStageCard, { backgroundColor: DarkTheme.bgSurface, borderColor: DarkTheme.border }]}>
            <View style={[styles.docBadgeIcon, { backgroundColor: theme.bgBrandSoft }]}>
              <AppSymbol name="doc" size={44} color={theme.brandPrimary} />
            </View>
            <AppText variant="cardTitle" color={DarkTheme.textPrimary} style={styles.centerText} numberOfLines={3}>
              {currentFile.name}
            </AppText>
            <AppText variant="caption" color={DarkTheme.textSecondary}>
              {[formatBytes(currentFile.size), currentFile.type].filter(Boolean).join(' · ')}
            </AppText>
          </View>
        )}
      </View>

      {/* Bottom Dock: Error / Progress + Bulk Filmstrip + Caption + Send */}
      <View
        style={[
          styles.footer,
          {
            backgroundColor: DarkTheme.bgSurface,
            borderTopColor: DarkTheme.border,
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        {errorMsg ? (
          <View style={[styles.errorBanner, { backgroundColor: DarkTheme.bgDangerSoft }]}>
            <AppSymbol name="exclamationmark.triangle" size={14} color={DarkTheme.danger} />
            <AppText variant="micro" color={DarkTheme.danger} style={styles.flex}>
              {errorMsg}
            </AppText>
          </View>
        ) : null}

        {uploading ? (
          <View style={styles.progressWrap}>
            <View style={[styles.progressTrack, { backgroundColor: DarkTheme.bgSurfaceAlt }]}>
              <View
                style={[
                  styles.progressFill,
                  { backgroundColor: theme.brandPrimary, width: `${Math.max(8, progress)}%` },
                ]}
              />
            </View>
            <AppText variant="micro" color={DarkTheme.textSecondary} tabular>
              {`Uploading ${files.length} ${files.length === 1 ? 'file' : 'files'} · ${progress}%`}
            </AppText>
          </View>
        ) : null}

        {/* Bulk Thumbnail Switcher Strip */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filmstrip}
        >
          {files.map((item, idx) => {
            const active = idx === safeIdx;
            const img = isImageFile(item);
            const vid = isVideoFile(item);
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={`Preview ${item.name}`}
                onPress={() => {
                  void impactLight();
                  setZoomed(false);
                  setActiveIdx(idx);
                }}
                style={[
                  styles.thumbWrap,
                  {
                    backgroundColor: DarkTheme.bgCanvas,
                    borderColor: active ? theme.brandPrimary : DarkTheme.border,
                    borderWidth: active ? 2 : StyleSheet.hairlineWidth,
                  },
                ]}
              >
                {img || vid ? (
                  <Image source={{ uri: item.uri }} style={styles.thumbImg} contentFit="cover" />
                ) : (
                  <View style={styles.thumbDoc}>
                    <AppSymbol name="doc" size={18} color={theme.brandPrimary} />
                    <AppText variant="micro" color={DarkTheme.textSecondary} numberOfLines={1}>
                      {item.name}
                    </AppText>
                  </View>
                )}
                {vid ? (
                  <View style={styles.thumbPlayBadge}>
                    <AppSymbol name="play.fill" size={11} color={DarkTheme.textPrimary} />
                  </View>
                ) : null}
                {!uploading ? (
                  <Pressable
                    accessibilityLabel={`Remove ${item.name}`}
                    onPress={() => handleRemoveIndex(idx)}
                    style={[styles.thumbRemove, { backgroundColor: theme.danger }]}
                  >
                    <AppSymbol name="xmark" size={9} color={theme.textOnBrand} />
                  </Pressable>
                ) : null}
              </Pressable>
            );
          })}
          {files.length < MAX_FILES && !uploading ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add more media"
              onPress={() => void handleAddMoreMedia()}
              style={[styles.addTile, { backgroundColor: DarkTheme.bgSurfaceAlt, borderColor: DarkTheme.border }]}
            >
              <AppSymbol name="plus" size={20} color={DarkTheme.textPrimary} />
            </Pressable>
          ) : null}
        </ScrollView>

        {/* Caption Input + Send Button */}
        <View style={styles.composerRow}>
          <TextInput
            value={caption}
            onChangeText={(txt) => {
              setCaption(txt);
              updateCaption(txt);
            }}
            placeholder="Add a caption..."
            placeholderTextColor={DarkTheme.textMuted}
            editable={!uploading}
            multiline
            returnKeyType="default"
            autoCapitalize="sentences"
            style={[
              styles.captionInput,
              {
                backgroundColor: DarkTheme.bgCanvas,
                borderColor: DarkTheme.border,
                color: DarkTheme.textPrimary,
              },
            ]}
          />
          <Pressable
            testID="media-preview-send-btn"
            accessibilityRole="button"
            accessibilityLabel={`Send ${files.length} ${files.length === 1 ? 'file' : 'files'}`}
            disabled={uploading || files.length === 0}
            onPress={() => void handleSendAll()}
            style={({ pressed }) => [
              styles.sendBtn,
              {
                backgroundColor: theme.brandPrimary,
                opacity: uploading || pressed ? 0.78 : 1,
              },
            ]}
          >
            {uploading ? (
              <ActivityIndicator size="small" color={theme.textOnBrand} />
            ) : (
              <>
                <AppSymbol name="paperplane.fill" size={16} color={theme.textOnBrand} />
                <AppText variant="captionSemiBold" color={theme.textOnBrand} tabular>
                  {files.length > 1 ? `Send (${files.length})` : 'Send'}
                </AppText>
              </>
            )}
          </Pressable>
        </View>
        <KeyboardInsetSpacer />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  stageTap: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaFill: { width: '100%', height: '100%' },
  zoomed: { transform: [{ scale: 1.8 }] },
  docStageCard: {
    width: '86%',
    maxWidth: 340,
    padding: 24,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: 12,
  },
  docBadgeIcon: {
    width: 76,
    height: 76,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerText: { textAlign: 'center' },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingTop: 10,
    gap: 10,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
  },
  progressWrap: { gap: 4 },
  progressTrack: {
    height: 4,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: Radius.full,
  },
  filmstrip: { gap: 8, paddingVertical: 2 },
  thumbWrap: {
    width: 58,
    height: 58,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    overflow: 'hidden',
    position: 'relative',
  },
  thumbImg: { width: '100%', height: '100%' },
  thumbDoc: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 4, gap: 2 },
  thumbPlayBadge: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.62)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbRemove: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 17,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addTile: {
    width: 58,
    height: 58,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  captionInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 96,
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
  sendBtn: {
    height: 42,
    paddingHorizontal: 16,
    borderRadius: Radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
});
