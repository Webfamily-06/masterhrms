import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { useAppTheme } from '@/hooks/use-app-theme';
import { Radius } from '@/theme/tokens';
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
  onDeleteAttachment,
}: {
  messageId: string;
  attachments: ChatAttachment[];
  mine: boolean;
  canDeleteEveryone: boolean;
  onDeleteAttachment?: (index: number, scope: 'me' | 'everyone') => void;
}) {
  const theme = useAppTheme();
  const router = useRouter();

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
    router.push({
      pathname: '/chat/attachment-viewer' as never,
      params: {
        url: att.signedPreviewUrl || att.signedDownloadUrl || att.url,
        downloadUrl: att.signedDownloadUrl || att.url,
        name: att.name,
        mimeType: att.mimeType,
        index: String(idx),
        messageId,
      },
    });
  };

  return (
    <View style={styles.wrap}>
      {/* WhatsApp-style 1-up or 2x2 Media Grid */}
      {mediaItems.length > 0 ? (
        <View style={mediaItems.length === 1 ? styles.singleWrap : styles.gridWrap}>
          {mediaItems.slice(0, 4).map(({ att, originalIndex }, idx) => {
            const extraCount = idx === 3 && mediaItems.length > 4 ? mediaItems.length - 4 : 0;
            const uri = att.signedPreviewUrl || att.signedDownloadUrl || att.url;
            return (
              <Pressable
                key={`${att.id || att.name}-${originalIndex}`}
                onPress={() => openViewer(att, originalIndex)}
                onLongPress={() =>
                  onDeleteAttachment?.(originalIndex, canDeleteEveryone ? 'everyone' : 'me')
                }
                style={[
                  mediaItems.length === 1 ? styles.singleTile : styles.gridTile,
                  { backgroundColor: theme.bgSurfaceAlt },
                ]}
              >
                <Image
                  source={{ uri }}
                  style={mediaItems.length === 1 ? styles.singleImg : styles.gridImg}
                  contentFit="cover"
                  cachePolicy="memory-disk"
                />
                {att.category === 'video' ? (
                  <View style={styles.videoOverlay}>
                    <AppSymbol name="play.fill" size={22} color="#FFFFFF" />
                  </View>
                ) : null}
                {extraCount > 0 ? (
                  <View style={styles.moreOverlay}>
                    <AppText variant="heading" color="#FFFFFF">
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
              style={[styles.docCard, { backgroundColor: mine ? 'rgba(255,255,255,0.12)' : theme.bgCanvas, borderColor: theme.border }]}
            >
              <AppSymbol name="nosign" size={16} color={mine ? 'rgba(255,255,255,0.75)' : theme.textMuted} />
              <AppText variant="micro" color={mine ? 'rgba(255,255,255,0.75)' : theme.textMuted}>
                Attachment deleted
              </AppText>
            </View>
          );
        }
        return (
          <Pressable
            key={`${att.id || att.name}-${originalIndex}`}
            onPress={() => openViewer(att, originalIndex)}
            onLongPress={() =>
              onDeleteAttachment?.(originalIndex, canDeleteEveryone ? 'everyone' : 'me')
            }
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
              <AppSymbol name="doc" size={18} color={mine ? theme.textOnBrand : theme.brandPrimary} />
            </View>
            <View style={styles.flex}>
              <AppText variant="captionSemiBold" color={mine ? theme.textOnBrand : theme.textPrimary} numberOfLines={1}>
                {att.name}
              </AppText>
              <AppText variant="micro" color={mine ? 'rgba(255,255,255,0.75)' : theme.textMuted}>
                {formatBytes(att.size) || att.mimeType}
              </AppText>
            </View>
            <AppSymbol name="arrow.down.circle" size={18} color={mine ? theme.textOnBrand : theme.brandPrimary} />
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
    alignItems: 'center',
    justifyContent: 'center',
  },
});
