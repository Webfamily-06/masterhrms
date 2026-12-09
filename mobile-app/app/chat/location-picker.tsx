import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import * as Location from 'expo-location';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { KeyboardInsetSpacer } from '@/components/ui/keyboard-aware-scroll-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { chatApi } from '@/services/chat-api';
import { requestPermission } from '@/services/permissions';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { notifyError, notifySuccess } from '@/utils/haptics';

function LocationMapStage({ latitude, longitude, placeName }: { latitude: number; longitude: number; placeName: string }) {
  const theme = useAppTheme();
  const embedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(`${latitude},${longitude}`)}&z=15&output=embed`;
  if (Platform.OS === 'web') {
    return (
      <View style={styles.mapImg}>
        {React.createElement('iframe', {
          title: placeName || 'Selected Location',
          src: embedUrl,
          width: '100%',
          height: '100%',
          loading: 'lazy',
          referrerPolicy: 'no-referrer-when-downgrade',
          style: { border: 0, width: '100%', height: '100%', display: 'block' },
        })}
      </View>
    );
  }
  return (
    <View style={[styles.mapImg, styles.nativeMapBox, { backgroundColor: theme.bgBrandSoft }]}>
      <AppSymbol name="mappin.and.ellipse" size={32} color={theme.danger} />
      <AppText variant="captionSemiBold" color={theme.textPrimary}>{placeName}</AppText>
      <AppText variant="micro" color={theme.textMuted} tabular>
        {`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`}
      </AppText>
    </View>
  );
}

export default function LocationPickerScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const userId = useAppStore((s) => s.user?.id ?? null);
  const { threadId } = useLocalSearchParams<{ threadId: string }>();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Array<{ latitude: number; longitude: number; placeName: string; address: string }>>([]);
  const [selected, setSelected] = useState<{ latitude: number; longitude: number; placeName: string; address: string } | null>(null);
  const [isLive, setIsLive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUseGps = async () => {
    setLoading(true);
    setError(null);
    try {
      const perm = await requestPermission('location');
      if (perm.status !== 'granted') throw new Error('Location permission is required.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const rev = await chatApi
        .reverseGeocode(pos.coords.latitude, pos.coords.longitude)
        .catch(() => ({ placeName: 'Current Location', address: `${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}` }));
      setSelected({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        placeName: rev.placeName,
        address: rev.address,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to fetch GPS location.');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async () => {
    if (query.trim().length < 2) return;
    setLoading(true);
    setError(null);
    try {
      const list = await chatApi.searchLocation(query.trim());
      setResults(list);
      if (list.length === 0) setError('No matching locations found.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Location search failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async () => {
    if (!selected || !threadId || sending) return;
    setSending(true);
    try {
      const formattedContent = `${isLive ? 'Live Location (1h)' : 'Location'}: ${selected.placeName} [${selected.latitude.toFixed(5)}, ${selected.longitude.toFixed(5)}]`;
      await chatApi.sendMessage(
        {
          threadId,
          content: formattedContent,
          location: {
            latitude: selected.latitude,
            longitude: selected.longitude,
            placeName: selected.placeName,
            address: selected.address,
            isLive,
            liveUntil: isLive ? new Date(Date.now() + 3600000).toISOString() : null,
          },
        },
        userId
      );
      void notifySuccess();
      void queryClient.invalidateQueries({ queryKey: ['chat-messages', threadId] });
      router.back();
    } catch (e) {
      void notifyError();
      setError(e instanceof Error ? e.message : 'Unable to send location.');
      setSending(false);
    }
  };

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: 'Share Location' }} />
      <HeaderToolbar
        placement="left"
        items={[
          { key: 'cancel', icon: 'xmark', accessibilityLabel: 'Cancel', onPress: () => router.back() },
        ]}
      />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'send',
            title: 'Send',
            accessibilityLabel: 'Send location',
            disabled: !selected || sending,
            onPress: () => void handleSend(),
          },
        ]}
      />

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Pressable
          onPress={() => void handleUseGps()}
          disabled={loading}
          style={[styles.gpsBtn, { backgroundColor: theme.brandPrimary }]}
        >
          <AppSymbol name="mappin.and.ellipse" size={16} color={theme.textOnBrand} />
          <AppText variant="captionSemiBold" color={theme.textOnBrand}>
            {loading ? 'Locating...' : 'Use Current GPS Location'}
          </AppText>
        </Pressable>

        <View style={styles.searchRow}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => void handleSearch()}
            placeholder="Search address or landmark..."
            placeholderTextColor={theme.textMuted}
            returnKeyType="search"
            style={[styles.input, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
          />
          <Pressable onPress={() => void handleSearch()} style={[styles.searchBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
            <AppSymbol name="magnifyingglass" size={16} color={theme.brandPrimary} />
          </Pressable>
        </View>

        {error ? (
          <AppText variant="micro" color={theme.danger}>{error}</AppText>
        ) : null}

        {selected ? (
          <View style={[styles.previewCard, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
            <LocationMapStage
              latitude={selected.latitude}
              longitude={selected.longitude}
              placeName={selected.placeName}
            />
            <View style={styles.previewBody}>
              <AppText variant="cardTitle">{selected.placeName}</AppText>
              <AppText variant="caption" color={theme.textSecondary}>{selected.address}</AppText>
              <View style={styles.liveRow}>
                <View style={styles.flex}>
                  <AppText variant="body">Share Live Location (1 hour)</AppText>
                  <AppText variant="micro" color={theme.textMuted}>
                    Tag as live pin for field visits
                  </AppText>
                </View>
                <Switch value={isLive} onValueChange={setIsLive} />
              </View>
              <Pressable
                onPress={() => void handleSend()}
                disabled={sending}
                style={[styles.gpsBtn, { backgroundColor: theme.brandPrimary, opacity: sending ? 0.6 : 1 }]}
              >
                <AppSymbol name="paperplane.fill" size={15} color={theme.textOnBrand} />
                <AppText variant="captionSemiBold" color={theme.textOnBrand}>
                  {sending ? 'Sending Location...' : 'Send Location'}
                </AppText>
              </Pressable>
            </View>
          </View>
        ) : null}

        {results.map((r, i) => (
          <Pressable
            key={`${r.latitude}-${r.longitude}-${i}`}
            onPress={() => setSelected(r)}
            style={[styles.resultRow, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
          >
            <AppSymbol name="mappin.and.ellipse" size={16} color={theme.brandPrimary} />
            <View style={styles.flex}>
              <AppText variant="captionSemiBold">{r.placeName}</AppText>
              <AppText variant="micro" color={theme.textMuted} numberOfLines={2}>{r.address}</AppText>
            </View>
          </Pressable>
        ))}
      </ScrollView>
      <KeyboardInsetSpacer />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: { padding: 16, gap: 12 },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
  },
  searchRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    height: 44,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  searchBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewCard: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  mapImg: { width: '100%', height: 180 },
  nativeMapBox: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  previewBody: { padding: 12, gap: 6 },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 6 },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
