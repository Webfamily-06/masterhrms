import React, { useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { getAuthHeaders } from '@/services/api';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

function VideoStage({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
  });
  return <VideoView player={player} style={styles.media} nativeControls contentFit="contain" />;
}

export default function AttachmentViewerScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const stageW = Math.max(280, width - 24);
  const stageH = Math.max(280, height - 140);
  const params = useLocalSearchParams<{
    url?: string;
    downloadUrl?: string;
    name?: string;
    mimeType?: string;
  }>();

  const url = String(params.url || '');
  const downloadUrl = String(params.downloadUrl || url);
  const name = String(params.name || 'Attachment');
  const mimeType = String(params.mimeType || '').toLowerCase();

  const isImage = mimeType.startsWith('image/') || /\.(png|jpe?g|webp|gif|heic)$/i.test(name);
  const isVideo = mimeType.startsWith('video/') || /\.(mp4|mov|webm|mkv)$/i.test(name);

  const [zoomed, setZoomed] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const handleDownloadShare = async () => {
    if (!downloadUrl || sharing) return;
    setSharing(true);
    setStatus(null);
    try {
      if (Platform.OS === 'web') {
        await Linking.openURL(downloadUrl);
        return;
      }
      const headers = await getAuthHeaders();
      const safeName = name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const target = new FileSystem.File(FileSystem.Paths.cache, `${Date.now()}_${safeName}`);
      const downloaded = await FileSystem.File.downloadFileAsync(downloadUrl, target, { headers });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(downloaded.uri);
        void notifySuccess();
      } else {
        setStatus(`Saved to ${downloaded.uri}`);
      }
    } catch (e) {
      void notifyError();
      setStatus(e instanceof Error ? e.message : 'Unable to download file.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <View style={styles.safe}>
      <Stack.Screen
        options={{
          title: name,
          headerStyle: { backgroundColor: '#11131A' },
          headerTintColor: '#FFFFFF',
        }}
      />
      <HeaderToolbar
        placement="left"
        tintColor="#FFFFFF"
        items={[
          { key: 'close', icon: 'xmark', accessibilityLabel: 'Close', onPress: () => router.back() },
        ]}
      />
      <HeaderToolbar
        placement="right"
        tintColor="#FFFFFF"
        items={[
          {
            key: 'share',
            icon: 'square.and.arrow.up',
            accessibilityLabel: 'Share or download',
            onPress: () => void handleDownloadShare(),
          },
        ]}
      />

      <View style={styles.stage}>
        {isImage ? (
          <Pressable onPress={() => setZoomed((z) => !z)} style={styles.mediaWrap}>
            <Image
              source={{ uri: url }}
              style={[{ width: stageW, height: stageH }, zoomed && styles.zoomed]}
              contentFit="contain"
              cachePolicy="memory-disk"
            />
          </Pressable>
        ) : isVideo ? (
          <View style={{ width: stageW, height: stageH }}>
            <VideoStage uri={url} />
          </View>
        ) : (
          <View style={styles.docBox}>
            <AppSymbol name="doc" size={52} color="#6C61FE" />
            <AppText variant="cardTitle" color="#FFFFFF">
              {name}
            </AppText>
            <AppText variant="caption" color="#94A3B8">
              {mimeType || 'Document'}
            </AppText>
            <Pressable
              onPress={() => void handleDownloadShare()}
              disabled={sharing}
              style={styles.openBtn}
            >
              <AppSymbol name="square.and.arrow.up" size={16} color="#FFFFFF" />
              <AppText variant="captionSemiBold" color="#FFFFFF">
                {sharing ? 'Downloading...' : 'Open / Share File'}
              </AppText>
            </Pressable>
          </View>
        )}
      </View>

      {status ? (
        <View style={styles.toast}>
          <AppText variant="micro" color="#FFFFFF">
            {status}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0E1016' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 12 },
  mediaWrap: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  media: { width: '100%', height: '100%' },
  zoomed: { transform: [{ scale: 1.85 }] },
  docBox: { alignItems: 'center', gap: 12, padding: 24 },
  openBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#6C61FE',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: Radius.full,
    marginTop: 8,
  },
  toast: {
    position: 'absolute',
    bottom: 28,
    alignSelf: 'center',
    backgroundColor: 'rgba(15,23,42,0.88)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radius.full,
  },
});
