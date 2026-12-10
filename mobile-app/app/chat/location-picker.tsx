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
import { openNativeMaps } from '@/utils/external-links';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

function LocationMapStage({
  latitude,
  longitude,
  placeName,
  address,
}: {
  latitude: number;
  longitude: number;
  placeName: string;
  address?: string;
}) {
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
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        Platform.OS === 'ios' ? `Open ${placeName} in Apple Maps` : `Open ${placeName} in Google Maps`
      }
      onPress={() => {
        impactLight();
        void openNativeMaps(latitude, longitude, placeName || address);
      }}
      style={({ pressed }) => [
        styles.mapImg,
        styles.nativeMapBox,
        { backgroundColor: theme.bgBrandSoft, opacity: pressed ? 0.82 : 1 },
      ]}
    >
      <AppSymbol name="mappin.and.ellipse" size={32} color={theme.danger} />
      <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
        {placeName}
      </AppText>
      <AppText variant="micro" color={theme.textMuted} tabular>
        {`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`}
      </AppText>
      <View style={[styles.openMapsPill, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
        <AppSymbol name="map.fill" size={12} color={theme.brandPrimary} />
        <AppText variant="micro" color={theme.brandPrimary}>
          {Platform.OS === 'ios' ? 'Preview in Apple Maps' : 'Preview in Google Maps'}
        </AppText>
      </View>
    </Pressable>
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
      if (perm.status !== 'granted') {
        throw new Error('Location permission is required. Enable Location access in iOS Settings.');
      }

      if (Platform.OS !== 'web') {
        const servicesOn = await Location.hasServicesEnabledAsync().catch(() => true);
        if (!servicesOn) {
          throw new Error('Location Services are turned off on this device.');
        }
      }

      const fetchWithTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T> =>
        new Promise<T>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('GPS timeout')), ms);
          promise.then(
            (val) => {
              clearTimeout(timer);
              resolve(val);
            },
            (err) => {
              clearTimeout(timer);
              reject(err);
            }
          );
        });

      let pos: Location.LocationObject | null = null;
      try {
        pos = await fetchWithTimeout(
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
          8000
        );
      } catch {
        if (Platform.OS !== 'web') {
          pos = await Location.getLastKnownPositionAsync({ maxAge: 300000 }).catch(() => null);
        }
      }

      if (!pos) {
        throw new Error(
          Platform.OS === 'ios'
            ? 'Unable to read GPS fix. Check Location Services (or set Simulator Features → Location) or search an address below.'
            : 'Unable to fetch GPS location. Try searching an address below.'
        );
      }

      const { latitude, longitude } = pos.coords;
      const fallbackAddress = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
      let placeName = 'Current Location';
      let address = fallbackAddress;

      try {
        const rev = await chatApi.reverseGeocode(latitude, longitude);
        if (rev.placeName) placeName = rev.placeName;
        if (rev.address) address = rev.address;
      } catch {
        // Fallback to native iOS/Android reverse geocoder if server proxy is unavailable
        if (Platform.OS !== 'web') {
          const nativeGeo = await Location.reverseGeocodeAsync({ latitude, longitude }).catch(() => []);
          const first = nativeGeo[0];
          if (first) {
            placeName = first.name || first.street || first.district || first.city || 'Current Location';
            address =
              [first.name, first.street, first.city, first.region, first.postalCode, first.country]
                .filter(Boolean)
                .join(', ') || fallbackAddress;
          }
        }
      }

      setSelected({ latitude, longitude, placeName, address });
      void notifySuccess();
    } catch (e) {
      void notifyError();
      setError(e instanceof Error ? e.message : 'Unable to fetch GPS location.');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async () => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    setLoading(true);
    setError(null);
    try {
      let list = await chatApi.searchLocation(trimmed).catch(() => []);

      // Fallback to native CoreLocation / Geocoder if Nominatim returns empty or times out
      if (list.length === 0 && Platform.OS !== 'web') {
        const nativeHits = await Location.geocodeAsync(trimmed).catch(() => []);
        if (nativeHits.length > 0) {
          const resolved = await Promise.all(
            nativeHits.slice(0, 5).map(async (hit) => {
              const rev = await Location.reverseGeocodeAsync({
                latitude: hit.latitude,
                longitude: hit.longitude,
              }).catch(() => []);
              const first = rev[0];
              const formatted = first
                ? [first.name, first.street, first.city, first.region, first.country]
                    .filter(Boolean)
                    .join(', ')
                : `${hit.latitude.toFixed(5)}, ${hit.longitude.toFixed(5)}`;
              return {
                latitude: hit.latitude,
                longitude: hit.longitude,
                placeName: first?.name || first?.city || trimmed,
                address: formatted,
              };
            })
          );
          list = resolved;
        }
      }

      setResults(list);
      if (list.length === 0) {
        setError('No matching locations found. Try a city, landmark, or full address.');
      }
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
    <View
      style={[
        styles.safe,
        Platform.OS !== 'ios' ? { backgroundColor: theme.bgCanvas } : undefined,
      ]}
    >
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

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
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
            autoComplete="street-address"
            textContentType="fullStreetAddress"
            autoCapitalize="words"
            returnKeyType="search"
            style={[styles.input, { backgroundColor: theme.bgSurface, color: theme.textPrimary, borderColor: theme.border }]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Search locations"
            onPress={() => void handleSearch()}
            style={[styles.searchBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
          >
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
              address={selected.address}
            />
            <View style={styles.previewBody}>
              <AppText variant="cardTitle">{selected.placeName}</AppText>
              <AppText variant="caption" color={theme.textSecondary}>{selected.address}</AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={Platform.OS === 'ios' ? 'Open in Apple Maps' : 'Open in Google Maps'}
                onPress={() => {
                  impactLight();
                  void openNativeMaps(selected.latitude, selected.longitude, selected.placeName || selected.address);
                }}
                style={({ pressed }) => [
                  styles.mapsLinkBtn,
                  {
                    backgroundColor: theme.bgSurfaceAlt,
                    borderColor: theme.border,
                    opacity: pressed ? 0.78 : 1,
                  },
                ]}
              >
                <AppSymbol name="map.fill" size={14} color={theme.brandPrimary} />
                <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                  {Platform.OS === 'ios' ? 'Open in Apple Maps' : 'Open in Google Maps'}
                </AppText>
              </Pressable>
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
        <KeyboardInsetSpacer />
      </ScrollView>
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
  nativeMapBox: { alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 16 },
  openMapsPill: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  mapsLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    marginTop: 4,
  },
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
