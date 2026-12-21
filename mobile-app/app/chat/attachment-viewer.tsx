import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Linking,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import * as FileSystem from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { CanonicalFileIcon, resolveCanonicalFileKind } from '@/components/ui/file-type-icon';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { getAuthHeaders } from '@/services/api';
import { chatApi } from '@/services/chat-api';
import { useAppStore } from '@/store/app-store';
import { type ChatViewerItem, useChatViewerStore } from '@/store/chat-viewer-store';
import { DarkTheme, Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { openSafeUrl } from '@/utils/external-links';

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'] as const;

function isImageAttachment(mimeType: string, name: string, category?: string): boolean {
  if (category === 'image') return true;
  const m = mimeType.toLowerCase();
  return m.startsWith('image/') || /\.(png|jpe?g|webp|gif|heic|heif)$/i.test(name);
}

function isVideoAttachment(mimeType: string, name: string, category?: string): boolean {
  if (category === 'video') return true;
  const m = mimeType.toLowerCase();
  return m.startsWith('video/') || /\.(mp4|mov|webm|mkv)$/i.test(name);
}

function inferExtension(name: string, mimeType: string): string {
  const match = name.match(/\.([a-zA-Z0-9]{2,6})$/);
  if (match) return `.${match[1].toLowerCase()}`;
  const m = mimeType.toLowerCase();
  if (m.includes('png')) return '.png';
  if (m.includes('webp')) return '.webp';
  if (m.includes('gif')) return '.gif';
  if (m.includes('heic')) return '.heic';
  if (m.includes('jpeg') || m.includes('jpg')) return '.jpg';
  if (m.includes('mp4')) return '.mp4';
  if (m.includes('quicktime') || m.includes('mov')) return '.mov';
  if (m.includes('pdf')) return '.pdf';
  return '';
}

function formatSlideTime(iso?: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function VideoSlide({
  uri,
  headers,
  isActive,
  width,
  height,
}: {
  uri: string;
  headers?: Record<string, string>;
  isActive: boolean;
  width: number;
  height: number;
}) {
  const source = useMemo(
    () => (headers && Object.keys(headers).length > 0 ? { uri, headers } : uri),
    [uri, headers]
  );
  const player = useVideoPlayer(source, (p) => {
    p.loop = false;
  });

  useEffect(() => {
    if (!isActive) {
      try {
        player.pause();
      } catch {
        // ignore pause on inactive slide
      }
    }
  }, [isActive, player]);

  return (
    <View style={{ width, height, alignItems: 'center', justifyContent: 'center' }}>
      <VideoView player={player} style={styles.media} nativeControls contentFit="contain" />
    </View>
  );
}

export default function AttachmentViewerScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const myUserId = useAppStore((s) => s.user?.id ?? null);

  const storeItems = useChatViewerStore((s) => s.items);
  const storeInitialIndex = useChatViewerStore((s) => s.initialIndex);
  const onToggleReaction = useChatViewerStore((s) => s.onToggleReaction);
  const onDeleteAttachment = useChatViewerStore((s) => s.onDeleteAttachment);
  const updateMessageReactions = useChatViewerStore((s) => s.updateMessageReactions);
  const removeItem = useChatViewerStore((s) => s.removeItem);
  const clearStore = useChatViewerStore((s) => s.clear);

  const params = useLocalSearchParams<{
    url?: string;
    downloadUrl?: string;
    name?: string;
    mimeType?: string;
    messageId?: string;
    index?: string;
  }>();

  // Fallback single item only when opened from a deep link outside useChatViewerStore
  const fallbackItems = useMemo<ChatViewerItem[]>(() => {
    const url = String(params.url || '');
    if (!url) return [];
    const name = String(params.name || 'Attachment');
    const mimeType = String(params.mimeType || 'application/octet-stream');
    const attIdx = Number(params.index || 0) || 0;
    const msgId = String(params.messageId || '');
    const cat = isImageAttachment(mimeType, name)
      ? 'image'
      : isVideoAttachment(mimeType, name)
        ? 'video'
        : 'document';
    return [
      {
        key: `${msgId || 'param'}:${attIdx}`,
        messageId: msgId,
        attachmentIndex: attIdx,
        attachment: {
          name,
          url,
          signedPreviewUrl: url,
          signedDownloadUrl: String(params.downloadUrl || url),
          mimeType,
          size: 0,
          category: cat,
        },
        senderName: name,
        createdAt: '',
        mine: false,
        canDeleteEveryone: false,
        reactions: [],
      },
    ];
  }, [params.downloadUrl, params.index, params.messageId, params.mimeType, params.name, params.url]);

  const items = storeItems.length > 0 ? storeItems : fallbackItems;
  const safeInitialIdx = Math.max(0, Math.min(storeInitialIndex, Math.max(0, items.length - 1)));

  const [activeIndex, setActiveIndex] = useState(safeInitialIdx);
  const [zoomed, setZoomed] = useState(false);
  const [busyAction, setBusyAction] = useState<'save' | 'share' | 'delete' | 'react' | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [authHeaders, setAuthHeaders] = useState<Record<string, string> | undefined>(undefined);
  const listRef = useRef<FlatList<ChatViewerItem> | null>(null);
  const thumbRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let mounted = true;
    void getAuthHeaders().then((h) => {
      if (mounted) setAuthHeaders(h);
    });
    return () => {
      mounted = false;
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
      clearStore();
    };
  }, [clearStore]);

  useEffect(() => {
    setActiveIndex((prev) => Math.max(0, Math.min(prev, Math.max(0, items.length - 1))));
  }, [items.length]);

  const showToast = useCallback((msg: string) => {
    setStatus(msg);
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    statusTimerRef.current = setTimeout(() => setStatus(null), 2600);
  }, []);

  const activeItem = items[activeIndex] || items[0] || null;
  const slideWidth = Math.max(300, width);
  const footerReserve = items.length > 1 ? 210 : 148;
  const stageHeight = Math.max(260, height - insets.top - insets.bottom - footerReserve);

  const goToIndex = useCallback(
    (nextIndex: number) => {
      if (items.length === 0) return;
      const clamped = Math.max(0, Math.min(nextIndex, items.length - 1));
      setZoomed(false);
      setConfirmDeleteOpen(false);
      setActiveIndex(clamped);
      try {
        listRef.current?.scrollToIndex({ index: clamped, animated: true });
      } catch {
        listRef.current?.scrollToOffset({ offset: clamped * slideWidth, animated: true });
      }
      if (items.length > 1) {
        thumbRef.current?.scrollTo({ x: Math.max(0, clamped * 56 - slideWidth / 3), animated: true });
      }
    },
    [items.length, slideWidth]
  );

  const handleMomentumEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const x = e.nativeEvent.contentOffset.x;
      const idx = Math.round(x / slideWidth);
      const clamped = Math.max(0, Math.min(idx, Math.max(0, items.length - 1)));
      if (clamped !== activeIndex) {
        setZoomed(false);
        setConfirmDeleteOpen(false);
        setActiveIndex(clamped);
        if (items.length > 1) {
          thumbRef.current?.scrollTo({ x: Math.max(0, clamped * 56 - slideWidth / 3), animated: true });
        }
      }
    },
    [activeIndex, items.length, slideWidth]
  );

  const downloadToCache = useCallback(
    async (item: ChatViewerItem) => {
      const downloadUrl =
        item.attachment.signedDownloadUrl ||
        item.attachment.signedPreviewUrl ||
        item.attachment.url;
      if (!downloadUrl) throw new Error('Attachment link unavailable.');
      const headers = authHeaders || (await getAuthHeaders());
      const baseSafe = (item.attachment.name || 'attachment').replace(/[^a-zA-Z0-9._-]/g, '_');
      const ext = inferExtension(baseSafe, item.attachment.mimeType || '');
      const hasExt = /\.[a-zA-Z0-9]{2,6}$/.test(baseSafe);
      const finalName = hasExt ? baseSafe : `${baseSafe}${ext}`;
      const target = new FileSystem.File(FileSystem.Paths.cache, `${Date.now()}_${finalName}`);
      return FileSystem.File.downloadFileAsync(downloadUrl, target, { headers, idempotent: true });
    },
    [authHeaders]
  );

  const handleDownloadSave = useCallback(async () => {
    if (!activeItem || busyAction) return;
    setBusyAction('save');
    try {
      const downloadUrl =
        activeItem.attachment.signedDownloadUrl ||
        activeItem.attachment.signedPreviewUrl ||
        activeItem.attachment.url;
      if (Platform.OS === 'web') {
        if (downloadUrl) await openSafeUrl(downloadUrl);
        showToast('Download started');
        return;
      }

      const downloaded = await downloadToCache(activeItem);
      const isMedia =
        isImageAttachment(
          activeItem.attachment.mimeType || '',
          activeItem.attachment.name || '',
          activeItem.attachment.category
        ) ||
        isVideoAttachment(
          activeItem.attachment.mimeType || '',
          activeItem.attachment.name || '',
          activeItem.attachment.category
        );

      if (isMedia) {
        const perm = await MediaLibrary.requestPermissionsAsync(true);
        if (perm.granted) {
          await MediaLibrary.saveToLibraryAsync(downloaded.uri);
          void notifySuccess();
          showToast('Saved to Photos');
          return;
        }
      }

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(downloaded.uri, {
          mimeType: activeItem.attachment.mimeType || undefined,
          dialogTitle: activeItem.attachment.name || 'Save attachment',
        });
        void notifySuccess();
        showToast('File ready to save');
      } else {
        void notifySuccess();
        showToast('Downloaded to device cache');
      }
    } catch (e) {
      void notifyError();
      showToast(e instanceof Error ? e.message : 'Unable to download attachment.');
    } finally {
      setBusyAction(null);
    }
  }, [activeItem, busyAction, downloadToCache, showToast]);

  const handleShare = useCallback(async () => {
    if (!activeItem || busyAction) return;
    setBusyAction('share');
    try {
      const downloadUrl =
        activeItem.attachment.signedDownloadUrl ||
        activeItem.attachment.signedPreviewUrl ||
        activeItem.attachment.url;
      if (Platform.OS === 'web') {
        if (downloadUrl) await openSafeUrl(downloadUrl);
        return;
      }
      const downloaded = await downloadToCache(activeItem);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(downloaded.uri, {
          mimeType: activeItem.attachment.mimeType || undefined,
        });
        void notifySuccess();
      } else {
        showToast('Sharing is unavailable on this device');
      }
    } catch (e) {
      void notifyError();
      showToast(e instanceof Error ? e.message : 'Unable to share attachment.');
    } finally {
      setBusyAction(null);
    }
  }, [activeItem, busyAction, downloadToCache, showToast]);

  const handleReact = useCallback(
    async (emoji: string) => {
      if (!activeItem || !activeItem.messageId || busyAction) return;
      void impactLight();
      setBusyAction('react');
      try {
        if (onToggleReaction) {
          const nextReactions = await onToggleReaction(activeItem.messageId, emoji);
          if (nextReactions) {
            updateMessageReactions(activeItem.messageId, nextReactions);
          }
        } else {
          const updated = await chatApi.reactMessage(activeItem.messageId, emoji, myUserId);
          updateMessageReactions(activeItem.messageId, updated.reactions);
        }
        void notifySuccess();
      } catch (e) {
        void notifyError();
        showToast(e instanceof Error ? e.message : 'Unable to update reaction.');
      } finally {
        setBusyAction(null);
      }
    },
    [activeItem, busyAction, myUserId, onToggleReaction, showToast, updateMessageReactions]
  );

  const handleConfirmDelete = useCallback(
    async (scope: 'me' | 'everyone') => {
      if (!activeItem || !activeItem.messageId || busyAction) return;
      setBusyAction('delete');
      setConfirmDeleteOpen(false);
      try {
        let ok = false;
        if (onDeleteAttachment) {
          ok = await onDeleteAttachment(activeItem.messageId, activeItem.attachmentIndex, scope);
        } else {
          await chatApi.deleteAttachment(activeItem.messageId, activeItem.attachmentIndex, scope);
          ok = true;
        }
        if (ok) {
          void notifySuccess();
          const remaining = items.length - 1;
          removeItem(activeItem.messageId, activeItem.attachmentIndex);
          if (remaining <= 0) {
            router.back();
          } else {
            showToast(scope === 'everyone' ? 'Deleted for everyone' : 'Deleted for you');
          }
        }
      } catch (e) {
        void notifyError();
        showToast(e instanceof Error ? e.message : 'Unable to delete attachment.');
      } finally {
        setBusyAction(null);
      }
    },
    [activeItem, busyAction, items.length, onDeleteAttachment, removeItem, router, showToast]
  );

  const headerTitle = activeItem
    ? items.length > 1
      ? `${activeIndex + 1} of ${items.length}`
      : activeItem.attachment.name || 'Attachment'
    : 'Attachment';

  const renderSlide = useCallback(
    ({ item, index }: { item: ChatViewerItem; index: number }) => {
      const att = item.attachment;
      const uri = att.signedPreviewUrl || att.signedDownloadUrl || att.url;
      const isImg = isImageAttachment(att.mimeType || '', att.name || '', att.category);
      const isVid = isVideoAttachment(att.mimeType || '', att.name || '', att.category);
      const isCurrent = index === activeIndex;

      return (
        <View style={[styles.slide, { width: slideWidth, height: stageHeight }]}>
          {isImg ? (
            <Pressable
              onPress={() => {
                setConfirmDeleteOpen(false);
                setZoomed((z) => !z);
              }}
              style={styles.mediaWrap}
            >
              <Image
                source={{ uri, headers: authHeaders }}
                style={[
                  { width: slideWidth - 16, height: stageHeight - 16 },
                  isCurrent && zoomed ? styles.zoomed : null,
                ]}
                contentFit="contain"
                cachePolicy="memory-disk"
                transition={140}
              />
            </Pressable>
          ) : isVid ? (
            <VideoSlide
              uri={uri}
              headers={authHeaders}
              isActive={isCurrent}
              width={slideWidth - 16}
              height={stageHeight - 16}
            />
          ) : (
            (() => {
              const fileKind = resolveCanonicalFileKind(att.name || att.mimeType);
              return (
                <View style={styles.docBox}>
                  <View style={styles.docCircle}>
                    {fileKind ? (
                      <CanonicalFileIcon kind={fileKind} size={46} />
                    ) : (
                      <AppSymbol name="doc" size={44} color={DarkTheme.brandPrimary} />
                    )}
                  </View>
                  <AppText variant="cardTitle" color={DarkTheme.textPrimary} style={styles.centerText}>
                    {att.name}
                  </AppText>
                  <AppText variant="caption" color={DarkTheme.textSecondary}>
                    {att.mimeType || 'Document'}
                  </AppText>
                  <Pressable
                    onPress={() => void handleDownloadSave()}
                    disabled={Boolean(busyAction)}
                    style={[styles.openBtn, { backgroundColor: DarkTheme.brandPrimary }]}
                  >
                    {fileKind ? (
                      <CanonicalFileIcon kind={fileKind} size={18} />
                    ) : (
                      <AppSymbol name="arrow.down.circle" size={16} color={DarkTheme.textOnBrand} />
                    )}
                    <AppText variant="captionSemiBold" color={DarkTheme.textOnBrand}>
                      {busyAction === 'save' ? 'Downloading...' : 'Download / Open File'}
                    </AppText>
                  </Pressable>
                </View>
              );
            })()
          )}
        </View>
      );
    },
    [activeIndex, authHeaders, busyAction, handleDownloadSave, slideWidth, stageHeight, zoomed]
  );

  return (
    <View style={styles.safe}>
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
          { key: 'close', icon: 'xmark', accessibilityLabel: 'Close viewer', onPress: () => router.back() },
        ]}
      />
      <HeaderToolbar
        placement="right"
        tintColor={DarkTheme.textPrimary}
        items={[
          {
            key: 'download',
            icon: 'arrow.down.circle',
            accessibilityLabel: 'Save to device',
            disabled: Boolean(busyAction),
            onPress: () => void handleDownloadSave(),
          },
          {
            key: 'share',
            icon: 'square.and.arrow.up',
            accessibilityLabel: 'Share attachment',
            disabled: Boolean(busyAction),
            onPress: () => void handleShare(),
          },
        ]}
      />

      {/* Sender & timestamp strip */}
      {activeItem ? (
        <View style={styles.metaBar}>
          <AppText variant="captionSemiBold" color={DarkTheme.textPrimary} numberOfLines={1} style={styles.flex}>
            {activeItem.senderName || activeItem.attachment.name}
          </AppText>
          {activeItem.createdAt ? (
            <AppText variant="micro" color={DarkTheme.textSecondary} tabular>
              {formatSlideTime(activeItem.createdAt)}
            </AppText>
          ) : null}
        </View>
      ) : null}

      {/* Main Horizontal Swipable Media Stage */}
      <View style={[styles.stage, { height: stageHeight }]}>
        {items.length === 0 ? (
          <View style={styles.emptyStage}>
            <AppSymbol name="exclamationmark.circle" size={32} color={DarkTheme.textMuted} />
            <AppText variant="caption" color={DarkTheme.textSecondary}>
              Attachment unavailable
            </AppText>
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={items}
            keyExtractor={(it) => it.key}
            renderItem={renderSlide}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={safeInitialIdx}
            getItemLayout={(_, idx) => ({
              length: slideWidth,
              offset: slideWidth * idx,
              index: idx,
            })}
            onScrollToIndexFailed={(info) => {
              setTimeout(() => {
                listRef.current?.scrollToOffset({
                  offset: info.index * slideWidth,
                  animated: false,
                });
              }, 80);
            }}
            onMomentumScrollEnd={handleMomentumEnd}
            extraData={`${activeIndex}-${zoomed}-${Boolean(authHeaders)}`}
          />
        )}

        {/* Left / Right Tap Chevrons for Quick Prev/Next Image Navigation */}
        {items.length > 1 && activeIndex > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous image"
            onPress={() => goToIndex(activeIndex - 1)}
            style={[styles.navArrow, styles.navArrowLeft]}
          >
            <AppSymbol name="arrow.left" size={18} color={DarkTheme.textPrimary} weight="bold" />
          </Pressable>
        ) : null}
        {items.length > 1 && activeIndex < items.length - 1 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next image"
            onPress={() => goToIndex(activeIndex + 1)}
            style={[styles.navArrow, styles.navArrowRight]}
          >
            <AppSymbol name="chevron.right" size={18} color={DarkTheme.textPrimary} weight="bold" />
          </Pressable>
        ) : null}
      </View>

      {/* Bottom Thumbnail Filmstrip (when 2+ images/videos exist in conversation) */}
      {items.length > 1 ? (
        <ScrollView
          ref={thumbRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filmstrip}
          style={styles.filmstripWrap}
        >
          {items.map((it, idx) => {
            const thumbUri =
              it.attachment.signedPreviewUrl ||
              it.attachment.signedDownloadUrl ||
              it.attachment.url;
            const selected = idx === activeIndex;
            return (
              <Pressable
                key={it.key}
                onPress={() => goToIndex(idx)}
                style={[
                  styles.thumbTile,
                  selected ? { borderColor: DarkTheme.brandPrimary, borderWidth: 2 } : null,
                ]}
              >
                <Image
                  source={{ uri: thumbUri, headers: authHeaders }}
                  style={styles.thumbImg}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
                {it.attachment.category === 'video' ? (
                  <View style={styles.thumbPlayBadge}>
                    <AppSymbol name="play.fill" size={10} color={DarkTheme.textPrimary} />
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {/* Inline Delete Confirmation Strip (replaces Alert / centered modal) */}
      {confirmDeleteOpen && activeItem?.messageId ? (
        <View style={styles.deleteConfirmBar}>
          <AppText variant="captionSemiBold" color={DarkTheme.textPrimary} style={styles.flex}>
            Delete this attachment?
          </AppText>
          <Pressable
            onPress={() => void handleConfirmDelete('me')}
            disabled={Boolean(busyAction)}
            style={[styles.deleteOptionBtn, { backgroundColor: DarkTheme.bgSurfaceAlt }]}
          >
            <AppText variant="micro" color={DarkTheme.danger}>
              Delete for Me
            </AppText>
          </Pressable>
          {activeItem.canDeleteEveryone ? (
            <Pressable
              onPress={() => void handleConfirmDelete('everyone')}
              disabled={Boolean(busyAction)}
              style={[styles.deleteOptionBtn, { backgroundColor: DarkTheme.danger }]}
            >
              <AppText variant="micro" color={DarkTheme.textOnBrand}>
                For Everyone
              </AppText>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => setConfirmDeleteOpen(false)}
            style={styles.cancelDeleteBtn}
            accessibilityLabel="Cancel delete"
          >
            <AppSymbol name="xmark" size={14} color={DarkTheme.textSecondary} />
          </Pressable>
        </View>
      ) : null}

      {/* Bottom Interactive Reactions + Download / Share / Delete Dock */}
      {activeItem ? (
        <View style={[styles.bottomDock, { paddingBottom: Math.max(14, insets.bottom + 8) }]}>
          {activeItem.messageId ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.reactionRow}
            >
              {QUICK_REACTIONS.map((emoji) => {
                const match = activeItem.reactions.find((r) => r.emoji === emoji);
                const reacted = Boolean(match?.reactedByMe);
                return (
                  <Pressable
                    key={emoji}
                    onPress={() => void handleReact(emoji)}
                    disabled={busyAction === 'react'}
                    style={[
                      styles.reactionPill,
                      reacted
                        ? {
                            backgroundColor: DarkTheme.bgBrandSoft,
                            borderColor: DarkTheme.brandPrimary,
                          }
                        : null,
                    ]}
                  >
                    <AppText variant="body">{emoji}</AppText>
                    {match && match.count > 0 ? (
                      <AppText
                        variant="micro"
                        color={reacted ? DarkTheme.brandPrimary : DarkTheme.textSecondary}
                        tabular
                      >
                        {String(match.count)}
                      </AppText>
                    ) : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          <View style={styles.actionRow}>
            <Pressable
              onPress={() => void handleDownloadSave()}
              disabled={Boolean(busyAction)}
              style={styles.actionBtn}
            >
              {busyAction === 'save' ? (
                <ActivityIndicator size="small" color={DarkTheme.textPrimary} />
              ) : (
                (() => {
                  const activeFileKind = resolveCanonicalFileKind(
                    activeItem.attachment.name || activeItem.attachment.mimeType
                  );
                  return activeFileKind ? (
                    <CanonicalFileIcon kind={activeFileKind} size={20} />
                  ) : (
                    <AppSymbol name="arrow.down.circle" size={18} color={DarkTheme.textPrimary} />
                  );
                })()
              )}
              <AppText variant="micro" color={DarkTheme.textPrimary}>
                Download
              </AppText>
            </Pressable>

            <Pressable
              onPress={() => void handleShare()}
              disabled={Boolean(busyAction)}
              style={styles.actionBtn}
            >
              {busyAction === 'share' ? (
                <ActivityIndicator size="small" color={DarkTheme.textPrimary} />
              ) : (
                <AppSymbol name="square.and.arrow.up" size={18} color={DarkTheme.textPrimary} />
              )}
              <AppText variant="micro" color={DarkTheme.textPrimary}>
                Share
              </AppText>
            </Pressable>

            {activeItem.messageId ? (
              <Pressable
                onPress={() => setConfirmDeleteOpen((v) => !v)}
                disabled={Boolean(busyAction)}
                style={styles.actionBtn}
              >
                {busyAction === 'delete' ? (
                  <ActivityIndicator size="small" color={DarkTheme.danger} />
                ) : (
                  <AppSymbol name="trash" size={18} color={DarkTheme.danger} />
                )}
                <AppText variant="micro" color={DarkTheme.danger}>
                  Delete
                </AppText>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {status ? (
        <View style={[styles.toast, { bottom: Math.max(128, insets.bottom + 118) }]}>
          <AppText variant="micro" color={DarkTheme.textPrimary}>
            {status}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: DarkTheme.bgCanvas },
  flex: { flex: 1 },
  metaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: DarkTheme.bgSurface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: DarkTheme.border,
  },
  stage: {
    flex: 1,
    position: 'relative',
    justifyContent: 'center',
  },
  slide: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  emptyStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  mediaWrap: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  media: { width: '100%', height: '100%' },
  zoomed: { transform: [{ scale: 1.85 }] },
  navArrow: {
    position: 'absolute',
    top: '46%',
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(18, 20, 28, 0.72)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: DarkTheme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navArrowLeft: { left: 12 },
  navArrowRight: { right: 12 },
  docBox: { alignItems: 'center', gap: 12, padding: 24, maxWidth: 320 },
  docCircle: {
    width: 80,
    height: 80,
    borderRadius: 24,
    borderCurve: 'continuous',
    backgroundColor: DarkTheme.bgBrandSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerText: { textAlign: 'center' },
  openBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: Radius.full,
    marginTop: 8,
  },
  filmstripWrap: {
    maxHeight: 64,
    backgroundColor: DarkTheme.bgSurface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: DarkTheme.border,
  },
  filmstrip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 8,
    alignItems: 'center',
  },
  thumbTile: {
    width: 48,
    height: 48,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: DarkTheme.border,
    position: 'relative',
  },
  thumbImg: { width: '100%', height: '100%' },
  thumbPlayBadge: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.42)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteConfirmBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: DarkTheme.bgSurface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: DarkTheme.border,
  },
  deleteOptionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
  },
  cancelDeleteBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomDock: {
    backgroundColor: DarkTheme.bgSurface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: DarkTheme.border,
    paddingTop: 10,
    paddingHorizontal: 14,
    gap: 10,
  },
  reactionRow: {
    gap: 8,
    alignItems: 'center',
  },
  reactionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: Radius.full,
    backgroundColor: DarkTheme.bgSurfaceAlt,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: DarkTheme.border,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    backgroundColor: DarkTheme.bgSurfaceAlt,
  },
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: DarkTheme.bgSurfaceAlt,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: DarkTheme.border,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.full,
  },
});
