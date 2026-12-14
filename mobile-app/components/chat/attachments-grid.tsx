import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { CanonicalFileIcon, resolveCanonicalFileKind } from '@/components/ui/file-type-icon';
import { useAppTheme } from '@/hooks/use-app-theme';
import { useAppStore } from '@/store/app-store';
import { useChatViewerStore } from '@/store/chat-viewer-store';
import { DarkTheme, Radius } from '@/theme/tokens';
import type { ChatAttachment } from '@/types/chat';

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AttachmentsGrid({
  messageId,
  attachments,
  mine,
  canDeleteEveryone,
  onOpenAttachment,
  onLongPress,
  onDeleteAttachment,
}: {
  messageId: string;
  attachments: ChatAttachment[];
  mine: boolean;
  canDeleteEveryone: boolean;
  onOpenAttachment?: (originalIndex: number) => void;
  onLongPress?: () => void;
  onDeleteAttachment?: (index: number, scope: 'me' | 'everyone') => void;
}) {
  const theme = useAppTheme();
  const router = useRouter();
  const token = useAppStore((s) => s.token);
  const tenantSlug = useAppStore((s) => s.tenant.slug);

  const imageHeaders = useMemo(() => {
    const h: Record<string, string> = {};
    if (token) h.Authorization = `Bearer ${token}`;
    if (tenantSlug) h['x-tenant-slug'] = tenantSlug;
    return Object.keys(h).length > 0 ? h : undefined;
  }, [tenantSlug, token]);

  const visible = attachments
    .map((att, originalIndex) => ({ att, originalIndex }))
    .filter(({ att }) => !att.deletedForMe);

  if (visible.length === 0) return null;

  const mediaItems = visible.filter(
    ({ att }) => !att.deletedForEveryone && (att.category === 'image' || att.category === 'video')
  );
  const docItems = visible.filter(
    ({ att }) => att.deletedForEveryone || (att.category !== 'image' && att.category !== 'video')
  );

  const openViewer = (att: ChatAttachment, idx: number) => {
    if (onOpenAttachment) {
      onOpenAttachment(idx);
      return;
    }
    // Fallback: populate Zustand store cleanly so signed URLs are never mangled by query params
    useChatViewerStore.getState().openGallery({
      threadId: '',
      items: [
        {
          key: `${messageId}:${idx}`,
          messageId,
          attachmentIndex: idx,
          attachment: att,
          senderName: att.name,
          createdAt: '',
          mine,
          canDeleteEveryone,
          reactions: [],
        },
      ],
      initialIndex: 0,
    });
    router.push('/chat/attachment-viewer' as never);
  };

  const handleTileLongPress = (originalIndex: number) => {
    if (onLongPress) {
      onLongPress();
      return;
    }
    onDeleteAttachment?.(originalIndex, canDeleteEveryone ? 'everyone' : 'me');
  };

  const isTwoUp = mediaItems.length === 2;

  return (
    <View style={styles.wrap}>
      {/* WhatsApp-style 1-up, 2-up side-by-side, or 2x2 Media Grid */}
      {mediaItems.length > 0 ? (
        <View
          style={
            mediaItems.length === 1
              ? styles.singleWrap
              : isTwoUp
                ? styles.twoUpWrap
                : styles.gridWrap
          }
        >
          {mediaItems.slice(0, 4).map(({ att, originalIndex }, idx) => {
            const extraCount = idx === 3 && mediaItems.length > 4 ? mediaItems.length - 4 : 0;
            const uri = att.signedPreviewUrl || att.signedDownloadUrl || att.url;
            return (
              <Pressable
                key={`${att.id || att.mediaId || att.name}-${originalIndex}`}
                accessibilityRole="button"
                accessibilityLabel={`Open ${att.name || 'media'} full screen`}
                onPress={() => openViewer(att, originalIndex)}
                onLongPress={() => handleTileLongPress(originalIndex)}
                delayLongPress={320}
                style={[
                  mediaItems.length === 1
                    ? styles.singleTile
                    : isTwoUp
                      ? styles.twoUpTile
                      : styles.gridTile,
                  { backgroundColor: theme.bgSurfaceAlt },
                ]}
              >
                <Image
                  source={{ uri, headers: imageHeaders }}
                  style={
                    mediaItems.length === 1
                      ? styles.singleImg
                      : isTwoUp
                        ? styles.twoUpImg
                        : styles.gridImg
                  }
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
                {att.category === 'video' ? (
                  <View style={styles.videoOverlay}>
                    <AppSymbol name="play.fill" size={22} color={DarkTheme.textPrimary} />
                  </View>
                ) : null}
                {extraCount > 0 ? (
                  <View style={styles.moreOverlay}>
                    <AppText variant="heading" color={DarkTheme.textPrimary}>
                      {`+${extraCount}`}
                    </AppText>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* Document & Deleted Attachment Cards */}
      {docItems.map(({ att, originalIndex }) => {
        if (att.deletedForEveryone) {
          return (
            <View
              key={`del-${originalIndex}`}
              style={[
                styles.docCard,
                {
                  backgroundColor: mine ? 'rgba(255,255,255,0.12)' : theme.bgCanvas,
                  borderColor: theme.border,
                },
              ]}
            >
              <AppSymbol
                name="nosign"
                size={16}
                color={mine ? 'rgba(255,255,255,0.75)' : theme.textMuted}
              />
              <AppText variant="micro" color={mine ? 'rgba(255,255,255,0.75)' : theme.textMuted}>
                Attachment deleted
              </AppText>
            </View>
          );
        }
        const canonicalKind = resolveCanonicalFileKind(att.name || att.mimeType);
        return (
          <Pressable
            key={`${att.id || att.mediaId || att.name}-${originalIndex}`}
            accessibilityRole="button"
            accessibilityLabel={`Open document ${att.name}`}
            onPress={() => openViewer(att, originalIndex)}
            onLongPress={() => handleTileLongPress(originalIndex)}
            delayLongPress={320}
            style={[
              styles.docCard,
              {
                backgroundColor: mine ? 'rgba(255,255,255,0.14)' : theme.bgCanvas,
                borderColor: mine ? 'rgba(255,255,255,0.22)' : theme.border,
              },
            ]}
          >
            <View
              style={[
                styles.docIcon,
                { backgroundColor: mine ? 'rgba(255,255,255,0.2)' : theme.bgBrandSoft },
              ]}
            >
              {canonicalKind ? (
                <CanonicalFileIcon kind={canonicalKind} size={22} />
              ) : (
                <AppSymbol name="doc" size={18} color={mine ? theme.textOnBrand : theme.brandPrimary} />
              )}
            </View>
            <View style={styles.flex}>
              <AppText
                variant="captionSemiBold"
                color={mine ? theme.textOnBrand : theme.textPrimary}
                numberOfLines={1}
              >
                {att.name}
              </AppText>
              <AppText variant="micro" color={mine ? 'rgba(255,255,255,0.75)' : theme.textMuted}>
                {formatBytes(att.size) || att.mimeType}
              </AppText>
            </View>
            <AppSymbol
              name={canonicalKind ? 'arrow.up.right' : 'arrow.down.circle'}
              size={canonicalKind ? 16 : 18}
              color={mine ? theme.textOnBrand : theme.brandPrimary}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { gap: 6 },
  singleWrap: {
    width: '100%',
    maxWidth: 244,
    aspectRatio: 4 / 3,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  singleTile: { width: '100%', height: '100%', position: 'relative', overflow: 'hidden' },
  singleImg: { width: '100%', height: '100%', borderRadius: Radius.lg },
  twoUpWrap: {
    width: 234,
    flexDirection: 'row',
    gap: 4,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  twoUpTile: {
    width: 115,
    height: 138,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    overflow: 'hidden',
    position: 'relative',
  },
  twoUpImg: { width: '100%', height: '100%', borderRadius: Radius.md },
  gridWrap: {
    width: 230,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  gridTile: {
    width: 113,
    height: 113,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    overflow: 'hidden',
    position: 'relative',
  },
  gridImg: { width: '100%', height: '100%', borderRadius: Radius.md },
  videoOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.52)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  docCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 9,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    minWidth: 210,
  },
  docIcon: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
