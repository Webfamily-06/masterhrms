import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asStr, statusTone } from '@/components/ess/helpers';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { DateTileBadge } from '@/components/ui/date-tile-badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { EmptyState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';

interface CapturedLocation {
  lat: number;
  lng: number;
  accuracyMeters: number | null;
  address: string | null;
  capturedAt: string;
}

/**
 * Real Smart Selfie & Live GPS Punch Panel (iOS, Android & Web):
 * - Captures front-camera selfie (native ImagePicker / web getUserMedia live viewfinder + file input fallback)
 * - Captures live GPS coordinates & accuracy (native expo-location + reverse geocode / web Geolocation API)
 * - Sends selfiePhotoUrl + latitude + longitude + accuracyMeters to POST /api/v1/me/smart-attendance/punch
 */
export function SmartPunchPanel() {
  const theme = useAppTheme();
  const queryClient = useQueryClient();
  const shiftState = useAppStore((s) => s.shiftState);
  const setShiftState = useAppStore((s) => s.setShiftState);

  const [punchType, setPunchType] = useState<'check_in' | 'check_out'>(
    shiftState.checkedIn ? 'check_out' : 'check_in'
  );
  const [coords, setCoords] = useState<CapturedLocation | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [selfieDataUrl, setSelfieDataUrl] = useState<string | null>(null);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [webCamOpen, setWebCamOpen] = useState(false);

  const [punchError, setPunchError] = useState<string | null>(null);
  const [punchSuccess, setPunchSuccess] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const statusQuery = useQuery({
    queryKey: ['ess-smart-attendance-status'],
    queryFn: () => hrmsApi.getSmartAttendanceStatus(),
    staleTime: 15_000,
  });

  const stopWebCam = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setWebCamOpen(false);
  }, []);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // ── Live GPS Location Capture (Web Geolocation API + Native expo-location) ──
  const handleAcquireGps = useCallback(async () => {
    setGpsBusy(true);
    setGpsError(null);
    setPunchError(null);

    try {
      if (Platform.OS === 'web') {
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
          setGpsError('Browser geolocation is unavailable in this environment.');
          return;
        }
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            enableHighAccuracy: true,
            timeout: 12000,
            maximumAge: 10000,
          });
        });
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const acc = Number.isFinite(pos.coords.accuracy) ? Math.round(pos.coords.accuracy) : null;
        setCoords({
          lat,
          lng,
          accuracyMeters: acc,
          address: `Verified Browser GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
          capturedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        });
        void notifySuccess();
        return;
      }

      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setGpsError('Location permission denied. Enable GPS access in device settings.');
        void notifyError();
        return;
      }

      let loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      }).catch(() => null);
      if (!loc) {
        loc = await Location.getLastKnownPositionAsync();
      }
      if (!loc) {
        setGpsError('Unable to acquire GPS fix. Move near a window or retry.');
        void notifyError();
        return;
      }

      const lat = Number(loc.coords.latitude.toFixed(6));
      const lng = Number(loc.coords.longitude.toFixed(6));
      const acc =
        typeof loc.coords.accuracy === 'number' && Number.isFinite(loc.coords.accuracy)
          ? Math.round(loc.coords.accuracy)
          : null;

      let address: string | null = null;
      try {
        const rev = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
        if (rev[0]) {
          address = [rev[0].name, rev[0].street, rev[0].city, rev[0].region]
            .filter(Boolean)
            .slice(0, 3)
            .join(', ');
        }
      } catch {
        address = null;
      }

      setCoords({
        lat,
        lng,
        accuracyMeters: acc,
        address,
        capturedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      });
      void notifySuccess();
    } catch (err: unknown) {
      void notifyError();
      const msg = err instanceof Error ? err.message : 'Unable to read live GPS coordinates.';
      setGpsError(msg);
    } finally {
      setGpsBusy(false);
    }
  }, []);

  // Auto-acquire GPS once on mount
  useEffect(() => {
    void handleAcquireGps();
  }, [handleAcquireGps]);

  // ── Live Selfie Camera Capture (Web getUserMedia + File fallback; Native Front Camera) ──
  const handleStartCamera = async () => {
    setCameraError(null);
    setPunchError(null);
    void impactLight();

    if (Platform.OS === 'web') {
      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        setCameraBusy(true);
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
            audio: false,
          });
          streamRef.current = stream;
          setWebCamOpen(true);
          setTimeout(() => {
            if (videoRef.current) {
              videoRef.current.srcObject = stream;
              void videoRef.current.play().catch(() => {});
            }
          }, 60);
          return;
        } catch {
          // Camera unavailable/denied in browser -> fall back cleanly to photo picker
          fileInputRef.current?.click();
          return;
        } finally {
          setCameraBusy(false);
        }
      }
      fileInputRef.current?.click();
      return;
    }

    setCameraBusy(true);
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (perm.status !== 'granted') {
        setCameraError('Camera permission denied. Allow camera access or choose a photo.');
        void notifyError();
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        cameraType: ImagePicker.CameraType.front,
        mediaTypes: ['images'],
        base64: true,
        quality: 0.55,
      });
      if (!res.canceled && res.assets[0]) {
        const asset = res.assets[0];
        const payload = asset.base64
          ? `data:image/jpeg;base64,${asset.base64}`
          : asset.uri;
        setSelfieDataUrl(payload);
        void notifySuccess();
      }
    } catch {
      setCameraError('Unable to launch camera on this device. Use Upload Photo instead.');
      void notifyError();
    } finally {
      setCameraBusy(false);
    }
  };

  const handleSnapWebCam = () => {
    const video = videoRef.current;
    if (!video || typeof document === 'undefined') return;
    const w = video.videoWidth || 480;
    const h = video.videoHeight || 360;
    const maxW = 480;
    const scale = w > maxW ? maxW / w : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      setSelfieDataUrl(dataUrl);
      void notifySuccess();
    }
    stopWebCam();
  };

  const handlePickPhoto = async () => {
    setCameraError(null);
    setPunchError(null);
    if (Platform.OS === 'web') {
      fileInputRef.current?.click();
      return;
    }
    setCameraBusy(true);
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        base64: true,
        quality: 0.55,
      });
      if (!res.canceled && res.assets[0]) {
        const asset = res.assets[0];
        setSelfieDataUrl(
          asset.base64 ? `data:image/jpeg;base64,${asset.base64}` : asset.uri
        );
        void notifySuccess();
      }
    } catch {
      setCameraError('Unable to select photo.');
      void notifyError();
    } finally {
      setCameraBusy(false);
    }
  };

  const handleWebFileSelected = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSelfieDataUrl(reader.result);
        setCameraError(null);
        void notifySuccess();
      }
    };
    reader.onerror = () => {
      setCameraError('Could not read selected image file.');
    };
    reader.readAsDataURL(file);
    event.target.value = '';
  };

  const enrollFaceMutation = useMutation({
    mutationFn: (photo: string) => hrmsApi.enrollSmartAttendanceFace(photo),
    onSuccess: async () => {
      void notifySuccess();
      setPunchSuccess('Face baseline enrolled successfully for biometric verification.');
      await queryClient.invalidateQueries({ queryKey: ['ess-smart-attendance-status'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setPunchError(err instanceof Error ? err.message : 'Unable to enroll face profile.');
    },
  });

  const smartPunchMutation = useMutation({
    mutationFn: (captureMode: 'selfie_mobile' | 'field_gps') =>
      hrmsApi.punchAttendance({
        punchType,
        captureMode,
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
        accuracyMeters: coords?.accuracyMeters ?? null,
        selfiePhotoUrl: selfieDataUrl ?? null,
      }),
    onSuccess: async (_res, captureMode) => {
      const isCheckIn = punchType === 'check_in';
      setShiftState({
        checkedIn: isCheckIn,
        checkInTime: isCheckIn ? new Date().toISOString() : shiftState.checkInTime,
        checkOutTime: !isCheckIn ? new Date().toISOString() : null,
        mode: captureMode === 'selfie_mobile' ? 'selfie_smart' : 'field_visit',
      });
      setPunchError(null);
      setPunchSuccess(
        `${isCheckIn ? 'Check-In' : 'Check-Out'} recorded via ${
          captureMode === 'selfie_mobile' ? 'Smart Selfie + GPS' : 'Field GPS'
        }${coords ? ` (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})` : ''}.`
      );
      void notifySuccess();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['me-attendance-records'] }),
        queryClient.invalidateQueries({ queryKey: ['ess-smart-attendance-status'] }),
        queryClient.invalidateQueries({ queryKey: ['me-dashboard'] }),
      ]);
    },
    onError: (err: unknown) => {
      void notifyError();
      setPunchError(err instanceof Error ? err.message : 'Unable to record attendance punch.');
    },
  });

  const triggerSmartPunch = (captureMode: 'selfie_mobile' | 'field_gps') => {
    setPunchError(null);
    setPunchSuccess(null);
    if (captureMode === 'selfie_mobile' && !selfieDataUrl) {
      setPunchError('Capture your live selfie photo first before submitting Smart Selfie Punch.');
      void notifyError();
      return;
    }
    if (!coords) {
      setPunchError('Capture your live GPS location first before punching.');
      void notifyError();
      return;
    }
    smartPunchMutation.mutate(captureMode);
  };

  const recentPunches = Array.isArray(statusQuery.data?.recentPunches)
    ? (statusQuery.data?.recentPunches as Record<string, unknown>[])
    : [];
  const hasFaceEnrolled = Boolean(statusQuery.data?.faceProfile);

  return (
    <View style={styles.stack}>
      <SegmentedControl
        value={punchType}
        onChange={(next) => {
          setPunchType(next);
          setPunchSuccess(null);
          setPunchError(null);
        }}
        options={[
          { key: 'check_in', label: 'Check In' },
          { key: 'check_out', label: 'Check Out' },
        ]}
      />

      {/* Step 1: Live Selfie Verification Card */}
      <AppCard padding={16} style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={[styles.iconTile, { backgroundColor: theme.bgBrandSoft }]}>
            <AppSymbol name="camera" size={18} color={theme.brandPrimary} weight="semibold" />
          </View>
          <View style={styles.flex}>
            <AppText variant="cardTitle">1. Live Selfie Capture</AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              {selfieDataUrl
                ? 'Selfie captured and ready for attendance verification'
                : 'Take a front-camera photo to verify your punch'}
            </AppText>
          </View>
          <AppBadge
            label={selfieDataUrl ? 'CAPTURED' : hasFaceEnrolled ? 'FACE READY' : 'REQUIRED'}
            tone={selfieDataUrl ? 'success' : hasFaceEnrolled ? 'info' : 'warning'}
          />
        </View>

        {Platform.OS === 'web' ? (
          // Hidden native browser photo input (supports mobile browser camera capture="user" + desktop upload)
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="user"
            onChange={handleWebFileSelected}
            style={{ display: 'none' }}
          />
        ) : null}

        {Platform.OS === 'web' && webCamOpen ? (
          <View style={[styles.previewBox, { borderColor: theme.border, backgroundColor: '#0E0F13' }]}>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              style={{ width: '100%', height: 220, objectFit: 'cover', transform: 'scaleX(-1)' }}
            />
            <View style={styles.camOverlayRow}>
              <AppButton
                testID="smart-punch-snap-btn"
                label="Snap Selfie"
                variant="primary"
                onPress={handleSnapWebCam}
                icon={<AppSymbol name="camera.fill" size={15} color={theme.textOnBrand} weight="semibold" />}
                style={styles.flex}
              />
              <AppButton
                label="Cancel"
                variant="outline"
                onPress={stopWebCam}
              />
            </View>
          </View>
        ) : selfieDataUrl ? (
          <View style={[styles.previewBox, { borderColor: theme.border, backgroundColor: theme.bgCanvas }]}>
            <Image
              source={{ uri: selfieDataUrl }}
              style={styles.previewImg}
              contentFit="cover"
              contentPosition="top"
            />
            <View style={styles.previewActions}>
              <Pressable
                onPress={() => void handleStartCamera()}
                style={[styles.miniPill, { backgroundColor: theme.bgBrandSoft }]}
              >
                <AppSymbol name="camera" size={13} color={theme.brandPrimary} weight="semibold" />
                <AppText variant="captionSemiBold" color={theme.brandPrimary}>
                  Retake
                </AppText>
              </Pressable>
              {!hasFaceEnrolled ? (
                <Pressable
                  disabled={enrollFaceMutation.isPending}
                  onPress={() => enrollFaceMutation.mutate(selfieDataUrl)}
                  style={[styles.miniPill, { backgroundColor: theme.bgInfoSoft }]}
                >
                  <AppSymbol name="faceid" size={13} color={theme.accentInfo} weight="semibold" />
                  <AppText variant="captionSemiBold" color={theme.accentInfo}>
                    {enrollFaceMutation.isPending ? 'Enrolling...' : 'Enroll Face'}
                  </AppText>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => setSelfieDataUrl(null)}
                style={[styles.miniPill, { backgroundColor: theme.bgDangerSoft }]}
              >
                <AppSymbol name="xmark" size={13} color={theme.danger} weight="semibold" />
                <AppText variant="captionSemiBold" color={theme.danger}>
                  Clear
                </AppText>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={[styles.emptyPreview, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
            <View style={[styles.camCircle, { backgroundColor: theme.bgBrandSoft }]}>
              <AppSymbol name="camera.fill" size={24} color={theme.brandPrimary} />
            </View>
            <AppText variant="caption" color={theme.textSecondary}>
              No selfie captured yet
            </AppText>
            <View style={styles.rowGap}>
              <AppButton
                testID="smart-punch-capture-selfie-btn"
                label={cameraBusy ? 'Opening...' : 'Capture Selfie'}
                variant="primary"
                loading={cameraBusy}
                onPress={() => void handleStartCamera()}
                icon={<AppSymbol name="camera" size={15} color={theme.textOnBrand} weight="semibold" />}
                style={styles.flex}
              />
              <AppButton
                testID="smart-punch-upload-photo-btn"
                label="Upload Photo"
                variant="outline"
                onPress={() => void handlePickPhoto()}
                icon={<AppSymbol name="photo" size={15} color={theme.textPrimary} weight="medium" />}
                style={styles.flex}
              />
            </View>
          </View>
        )}

        {cameraError ? (
          <AppText variant="caption" color={theme.danger}>
            {cameraError}
          </AppText>
        ) : null}
      </AppCard>

      {/* Step 2: Live GPS Location Card */}
      <AppCard padding={16} style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={[styles.iconTile, { backgroundColor: coords ? theme.bgSuccessSoft : theme.bgInfoSoft }]}>
            <AppSymbol
              name="mappin.and.ellipse"
              size={18}
              color={coords ? theme.success : theme.accentInfo}
              weight="semibold"
            />
          </View>
          <View style={styles.flex}>
            <AppText variant="cardTitle">2. Live GPS Location</AppText>
            <AppText variant="caption" color={theme.textSecondary} numberOfLines={2}>
              {coords
                ? coords.address || `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`
                : gpsBusy
                  ? 'Acquiring live satellite / browser GPS fix...'
                  : 'Tap Capture GPS Location to verify coordinates'}
            </AppText>
          </View>
          <AppBadge
            label={coords ? 'GPS LOCKED' : gpsBusy ? 'LOCATING' : 'PENDING'}
            tone={coords ? 'success' : gpsBusy ? 'info' : 'warning'}
          />
        </View>

        {coords ? (
          <View style={[styles.gpsCoordsRow, { backgroundColor: theme.bgCanvas, borderColor: theme.borderSubtle }]}>
            <View style={styles.flex}>
              <AppText variant="micro" color={theme.textMuted}>
                COORDINATES
              </AppText>
              <AppText variant="captionSemiBold" tabular>
                {`${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`}
              </AppText>
            </View>
            <View style={styles.gpsMetaRight}>
              <AppText variant="micro" color={theme.textMuted}>
                ACCURACY
              </AppText>
              <AppText variant="captionSemiBold" color={theme.success} tabular>
                {coords.accuracyMeters ? `±${coords.accuracyMeters}m` : 'Verified'} · {coords.capturedAt}
              </AppText>
            </View>
          </View>
        ) : null}

        {gpsError ? (
          <AppText variant="caption" color={theme.danger}>
            {gpsError}
          </AppText>
        ) : null}

        <AppButton
          testID="smart-punch-gps-btn"
          label={gpsBusy ? 'Capturing Live GPS...' : coords ? 'Refresh GPS Location' : 'Capture Live GPS'}
          variant="outline"
          loading={gpsBusy}
          onPress={() => void handleAcquireGps()}
          icon={
            gpsBusy ? (
              <ActivityIndicator size="small" color={theme.textPrimary} />
            ) : (
              <AppSymbol name="mappin.and.ellipse" size={16} color={theme.textPrimary} weight="medium" />
            )
          }
        />
      </AppCard>

      {/* Step 3: Submit Verified Smart Punch */}
      <AppCard padding={16} style={styles.card}>
        {punchError ? (
          <View style={[styles.banner, { backgroundColor: theme.bgDangerSoft }]}>
            <AppSymbol name="exclamationmark.circle" size={15} color={theme.danger} />
            <AppText variant="caption" color={theme.danger} style={styles.flex}>
              {punchError}
            </AppText>
          </View>
        ) : null}

        {punchSuccess ? (
          <View style={[styles.banner, { backgroundColor: theme.bgSuccessSoft }]}>
            <AppSymbol name="checkmark.circle" size={15} color={theme.success} filled />
            <AppText variant="captionSemiBold" color={theme.success} style={styles.flex}>
              {punchSuccess}
            </AppText>
          </View>
        ) : null}

        <View style={styles.rowGap}>
          <AppButton
            testID="smart-punch-submit-selfie-btn"
            label={`Selfie ${punchType === 'check_in' ? 'In' : 'Out'}`}
            variant="primary"
            loading={smartPunchMutation.isPending}
            onPress={() => triggerSmartPunch('selfie_mobile')}
            icon={<AppSymbol name="camera.fill" size={15} color={theme.textOnBrand} weight="semibold" />}
            style={styles.flex}
          />
          <AppButton
            testID="smart-punch-submit-field-btn"
            label={`Field ${punchType === 'check_in' ? 'In' : 'Out'}`}
            variant="info"
            loading={smartPunchMutation.isPending}
            onPress={() => triggerSmartPunch('field_gps')}
            icon={<AppSymbol name="mappin.and.ellipse" size={15} color={theme.textOnBrand} weight="semibold" />}
            style={styles.flex}
          />
        </View>
      </AppCard>

      {/* Recent Smart Punches */}
      {recentPunches.length > 0 ? (
        <GroupedSection header={`Recent Smart Punches (${recentPunches.length})`}>
          {recentPunches.slice(0, 10).map((p, idx, arr) => {
            const punchTime = asStr(p.punchTime || p.createdAt);
            const datePart = punchTime.slice(0, 10);
            const timePart = punchTime.length >= 16 ? punchTime.slice(11, 16) : '';
            const modeLabel = asStr(p.captureMode, 'selfie_mobile').replace(/_/g, ' ').toUpperCase();
            const typeLabel = asStr(p.punchType, 'check_in').replace(/_/g, ' ').toUpperCase();
            const status = asStr(p.verificationStatus || p.status, 'VERIFIED').toUpperCase();
            return (
              <GroupedRow
                key={asStr(p.id) || String(idx)}
                leading={<DateTileBadge date={datePart} size={42} />}
                title={`${typeLabel}${timePart ? ` · ${timePart}` : ''}`}
                subtitle={modeLabel}
                trailing={<AppBadge label={status} tone={statusTone(status)} />}
                isLast={idx === arr.length - 1}
              />
            );
          })}
        </GroupedSection>
      ) : !statusQuery.isLoading ? (
        <EmptyState
          illustration="shifts"
          title="No Smart Punches Yet"
          message="Capture your selfie and GPS location above to log your first verified punch."
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  flex: { flex: 1 },
  card: { gap: 12 },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyPreview: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    alignItems: 'center',
    gap: 10,
  },
  camCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewBox: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  previewImg: {
    width: '100%',
    height: 220,
  },
  previewActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 10,
    justifyContent: 'center',
  },
  camOverlayRow: {
    flexDirection: 'row',
    gap: 8,
    padding: 10,
  },
  miniPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
  },
  gpsCoordsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  gpsMetaRight: {
    alignItems: 'flex-end',
  },
  rowGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
  },
});
