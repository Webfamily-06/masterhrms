import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { asNum, asStr, statusTone } from '@/components/ess/helpers';
import { CloudSvg } from '@/components/file-upload';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { DateTileBadge } from '@/components/ui/date-tile-badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { MasterHrmsAssetIcon } from '@/components/ui/masterhrms-asset-icon';
import { MasterHrmsHeroBanner } from '@/components/ui/masterhrms-page-kit';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SwipeTabView } from '@/components/ui/swipe-tab-view';
import { EmptyState, ErrorState } from '@/components/ui/state-view';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import {
  completeIslandTask,
  failIslandTask,
  startIslandTask,
} from '@/store/dynamic-island-store';
import { CallSurfaceTokens, DarkTheme, LightTheme, Radius } from '@/theme/tokens';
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

  const [section, setSection] = useState<'punch' | 'visits'>('punch');
  const [punchType, setPunchType] = useState<'check_in' | 'check_out'>(
    shiftState.checkedIn ? 'check_out' : 'check_in'
  );
  // Field Visit fields
  const [clientName, setClientName] = useState('');
  const [siteAddress, setSiteAddress] = useState('');
  const [visitPurpose, setVisitPurpose] = useState('');
  const [visitOutcome, setVisitOutcome] = useState('');
  const [visitError, setVisitError] = useState<string | null>(null);
  const [visitSuccess, setVisitSuccess] = useState<string | null>(null);
  const [coords, setCoords] = useState<CapturedLocation | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [selfieDataUrl, setSelfieDataUrl] = useState<string | null>(null);
  const [cameraBusy, setCameraBusy] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [webCamOpen, setWebCamOpen] = useState(false);
  const [selfieUploadProgress, setSelfieUploadProgress] = useState(0);

  const [punchError, setPunchError] = useState<string | null>(null);
  const [punchSuccess, setPunchSuccess] = useState<string | null>(null);

  // MasterHRMS Attendance Verification Masters (Geofence / Office IP / Rotating Dynamic QR)
  const [qrTokenInput, setQrTokenInput] = useState('');
  const [verifyMsg, setVerifyMsg] = useState<{ tone: 'success' | 'danger' | 'info'; text: string } | null>(null);
  const [verifyBusy, setVerifyBusy] = useState(false);

  const handleRunGeoIpCheck = useCallback(async () => {
    setVerifyBusy(true);
    setVerifyMsg(null);
    try {
      const checks: string[] = [];
      let allOk = true;
      if (coords) {
        const geo = await hrmsApi.validateGeofence({
          latitude: coords.lat,
          longitude: coords.lng,
          accuracyMeters: coords.accuracyMeters,
        });
        if (geo.valid) {
          checks.push(`Geofence OK (${asNum(geo.distanceMeters, 0)}m)`);
        } else {
          allOk = false;
          checks.push(asStr(geo.reason, 'Outside Geofence'));
        }
      } else {
        checks.push('Capture GPS first for Geofence check');
      }
      const ipRes = await hrmsApi.validateOfficeIp();
      if (ipRes.valid) {
        checks.push(`IP ${asStr(ipRes.clientIp, '')} Authorized`);
      } else {
        allOk = false;
        checks.push(`IP ${asStr(ipRes.clientIp, '')} Not Whitelisted`);
      }
      setVerifyMsg({ tone: allOk ? 'success' : 'danger', text: checks.join(' · ') });
      if (allOk) void notifySuccess();
      else void notifyError();
    } catch (err: unknown) {
      void notifyError();
      setVerifyMsg({ tone: 'danger', text: err instanceof Error ? err.message : 'Verification failed.' });
    } finally {
      setVerifyBusy(false);
    }
  }, [coords]);

  const handleVerifyQr = useCallback(async () => {
    if (!qrTokenInput.trim()) return;
    setVerifyBusy(true);
    setVerifyMsg(null);
    try {
      const res = await hrmsApi.verifyQrAttendanceToken(qrTokenInput.trim());
      if (res.valid) {
        void notifySuccess();
        setVerifyMsg({ tone: 'success', text: `Verified ${asStr(res.mode, 'QR')} checkpoint: ${asStr(res.checkpoint, 'Gate')}` });
      } else {
        void notifyError();
        setVerifyMsg({ tone: 'danger', text: asStr(res.error, 'Expired or invalid QR token.') });
      }
    } catch (err: unknown) {
      void notifyError();
      setVerifyMsg({ tone: 'danger', text: err instanceof Error ? err.message : 'QR verification failed.' });
    } finally {
      setVerifyBusy(false);
    }
  }, [qrTokenInput]);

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

  // P4-HR09-017: Check foreground location permission silently on mount without prompting the user.
  // Only call requestForegroundPermissionsAsync() upon explicit user tap via handleAcquireGps().
  useEffect(() => {
    let active = true;
    const silentlyCheckGpsPermission = async () => {
      if (Platform.OS === 'web') return;
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (!active || perm.status !== 'granted') return;
        const loc =
          (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null)) ||
          (await Location.getLastKnownPositionAsync().catch(() => null));
        if (!active || !loc) return;
        const lat = Number(loc.coords.latitude.toFixed(6));
        const lng = Number(loc.coords.longitude.toFixed(6));
        const acc =
          typeof loc.coords.accuracy === 'number' && Number.isFinite(loc.coords.accuracy)
            ? Math.round(loc.coords.accuracy)
            : null;
        setCoords({
          lat,
          lng,
          accuracyMeters: acc,
          address: null,
          capturedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        });
      } catch {
        // Silent mount check never raises error banner
      }
    };
    void silentlyCheckGpsPermission();
    return () => {
      active = false;
    };
  }, []);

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
    mutationFn: async (captureMode: 'selfie_mobile' | 'field_gps') => {
      const taskId = 'smart-punch-upload';
      startIslandTask({
        id: taskId,
        kind: captureMode === 'selfie_mobile' ? 'upload' : 'sync',
        title: punchType === 'check_in' ? 'Clocking In' : 'Clocking Out',
        subtitle:
          captureMode === 'selfie_mobile' ? 'Verifying selfie & GPS...' : 'Verifying GPS punch...',
        progress: 0.45,
        route: '/(tabs)/attendance',
      });
      try {
        const res = await hrmsApi.punchAttendance({
          punchType,
          captureMode,
          latitude: coords?.lat ?? null,
          longitude: coords?.lng ?? null,
          accuracyMeters: coords?.accuracyMeters ?? null,
          selfiePhotoUrl: selfieDataUrl ?? null,
        });
        completeIslandTask(
          taskId,
          punchType === 'check_in' ? 'Shift started' : 'Clocked out'
        );
        return res;
      } catch (err) {
        failIslandTask(
          taskId,
          err instanceof Error ? err.message : 'Punch failed'
        );
        throw err;
      }
    },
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

  const fieldVisitCheckInMutation = useMutation({
    mutationFn: () =>
      hrmsApi.fieldVisitCheckIn({
        clientName: clientName.trim(),
        siteAddress: siteAddress.trim() || coords?.address || undefined,
        purpose: visitPurpose.trim() || undefined,
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
        selfiePhotoUrl: selfieDataUrl ?? null,
      }),
    onSuccess: async () => {
      setClientName('');
      setSiteAddress('');
      setVisitPurpose('');
      setVisitError(null);
      setVisitSuccess('Field visit check-in logged with live GPS coordinates.');
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-smart-attendance-status'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setVisitError(err instanceof Error ? err.message : 'Unable to start field visit.');
    },
  });

  const fieldVisitCheckOutMutation = useMutation({
    mutationFn: (visitId: string) =>
      hrmsApi.fieldVisitCheckOut(visitId, {
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
        outcomeNotes: visitOutcome.trim() || undefined,
      }),
    onSuccess: async () => {
      setVisitOutcome('');
      setVisitError(null);
      setVisitSuccess('Field visit completed and distance travelled recorded.');
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['ess-smart-attendance-status'] });
    },
    onError: (err: unknown) => {
      void notifyError();
      setVisitError(err instanceof Error ? err.message : 'Unable to complete field visit.');
    },
  });

  const recentPunches = Array.isArray(statusQuery.data?.recentPunches)
    ? (statusQuery.data?.recentPunches as Record<string, unknown>[])
    : [];
  const fieldVisits = Array.isArray(statusQuery.data?.fieldVisits)
    ? (statusQuery.data?.fieldVisits as Record<string, unknown>[])
    : [];
  const activeFieldVisit = fieldVisits.find((v) => asStr(v.status).toLowerCase() === 'checked_in') || null;
  const hasFaceEnrolled = Boolean(statusQuery.data?.faceProfile);
  const cloudAccent = (theme.mode === 'dark' ? DarkTheme : LightTheme).accentInfo;
  const selfieUploading = cameraBusy || smartPunchMutation.isPending || enrollFaceMutation.isPending;

  useEffect(() => {
    if (!selfieUploading) {
      setSelfieUploadProgress(selfieDataUrl ? 1 : 0);
      return;
    }
    setSelfieUploadProgress(0.32);
    const timer = setTimeout(() => setSelfieUploadProgress(0.78), 220);
    return () => clearTimeout(timer);
  }, [selfieUploading, selfieDataUrl]);

  const selfieCloudPhase: 'idle' | 'uploading' | 'processing' | 'done' | 'error' = selfieUploading
    ? 'uploading'
    : (cameraError && !selfieDataUrl) || (punchError && Boolean(selfieDataUrl))
      ? 'error'
      : selfieDataUrl
        ? 'done'
        : 'idle';

  return (
    <View style={styles.stack}>
      <MasterHrmsHeroBanner
        asset={section === 'visits' ? 'visit' : 'camera'}
        title={section === 'visits' ? 'Field Visits & Routes' : 'Smart Selfie Attendance'}
        subtitle={
          section === 'visits'
            ? 'GPS-tagged client check-ins & distance tracking'
            : 'Live selfie verification + high-accuracy GPS punch'
        }
        badgeLabel={activeFieldVisit ? 'ON SITE' : selfieDataUrl ? 'VERIFIED' : 'READY'}
        tone={section === 'visits' ? 'info' : 'brand'}
        stats={[
          { label: 'Face ID', value: hasFaceEnrolled ? 'Enrolled' : 'Standard' },
          { label: 'GPS Fix', value: coords ? `${coords.accuracyMeters ?? 15}m` : 'Pending' },
          { label: 'Visits', value: String(fieldVisits.length) },
        ]}
      />

      <SegmentedControl
        value={section}
        onChange={setSection}
        options={[
          { key: 'punch', label: 'Smart Punch' },
          { key: 'visits', label: 'Field Visits', count: fieldVisits.length },
        ]}
      />

      {statusQuery.isError ? (
        <ErrorState
          message="Unable to load smart attendance status from server."
          onRetry={() => void statusQuery.refetch()}
        />
      ) : null}

      <SwipeTabView
        tabs={['punch', 'visits'] as const}
        value={section}
        onChange={setSection}
        style={styles.stack}
      >
      {section === 'visits' ? (
        <>
          {activeFieldVisit ? (
            <AppCard padding={16} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={[styles.iconTile, { backgroundColor: theme.bgSuccessSoft }]}>
                  <AppSymbol name="mappin.and.ellipse" size={18} color={theme.success} weight="semibold" />
                </View>
                <View style={styles.flex}>
                  <AppText variant="cardTitle">{asStr(activeFieldVisit.clientName, 'Active Client Visit')}</AppText>
                  <AppText variant="caption" color={theme.textSecondary}>
                    {asStr(activeFieldVisit.siteAddress, 'Checked in with live GPS')}
                  </AppText>
                </View>
                <AppBadge label="ON SITE" tone="success" />
              </View>
              <TextInput
                value={visitOutcome}
                onChangeText={setVisitOutcome}
                placeholder="Visit outcome / summary notes (optional)..."
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                autoCapitalize="sentences"
                returnKeyType="done"
                multiline
                style={[styles.textArea, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
              {visitError ? <AppText variant="caption" color={theme.danger}>{visitError}</AppText> : null}
              {visitSuccess ? <AppText variant="captionSemiBold" color={theme.success}>{visitSuccess}</AppText> : null}
              <AppButton
                label={fieldVisitCheckOutMutation.isPending ? 'Checking Out...' : 'Complete Field Visit & Log Distance'}
                variant="danger"
                loading={fieldVisitCheckOutMutation.isPending}
                onPress={() => fieldVisitCheckOutMutation.mutate(asStr(activeFieldVisit.id))}
              />
            </AppCard>
          ) : (
            <AppCard padding={16} style={styles.card}>
              <AppText variant="cardTitle">Log Client / Site Field Visit</AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                {coords
                  ? `GPS Ready: ${coords.address || `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`}`
                  : 'Tap Refresh GPS to tag your current site coordinates'}
              </AppText>
              <TextInput
                value={clientName}
                onChangeText={setClientName}
                placeholder="Client or site name *"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="organizationName"
                autoCapitalize="words"
                returnKeyType="next"
                style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
              <TextInput
                value={siteAddress}
                onChangeText={setSiteAddress}
                placeholder="Site address / landmark (optional)"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="fullStreetAddress"
                autoCapitalize="sentences"
                returnKeyType="next"
                style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
              <TextInput
                value={visitPurpose}
                onChangeText={setVisitPurpose}
                placeholder="Purpose of visit (e.g. Onboarding, Audit, Demo)"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                autoCapitalize="sentences"
                returnKeyType="done"
                style={[styles.input, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
              />
              {visitError ? <AppText variant="caption" color={theme.danger}>{visitError}</AppText> : null}
              {visitSuccess ? <AppText variant="captionSemiBold" color={theme.success}>{visitSuccess}</AppText> : null}
              <View style={styles.rowGap}>
                <AppButton
                  label={gpsBusy ? 'Locating...' : 'Refresh GPS'}
                  variant="outline"
                  loading={gpsBusy}
                  onPress={() => void handleAcquireGps()}
                />
                <AppButton
                  label={fieldVisitCheckInMutation.isPending ? 'Checking In...' : 'Check In to Visit'}
                  variant="primary"
                  loading={fieldVisitCheckInMutation.isPending}
                  disabled={!clientName.trim()}
                  onPress={() => fieldVisitCheckInMutation.mutate()}
                  style={styles.flex}
                />
              </View>
            </AppCard>
          )}

          {fieldVisits.length > 0 ? (
            <GroupedSection header={`Field Visit Timeline (${fieldVisits.length})`}>
              {fieldVisits.map((v, idx, arr) => {
                const st = asStr(v.status, 'checked_in').toUpperCase();
                const dist = asNum(v.distanceKm, 0);
                return (
                  <GroupedRow
                    key={asStr(v.id) || String(idx)}
                    leading={<DateTileBadge date={asStr(v.checkInAt).slice(0, 10)} size={42} />}
                    title={asStr(v.clientName, 'Client Visit')}
                    subtitle={[asStr(v.purpose || v.siteAddress, 'Field visit'), dist > 0 ? `${dist.toFixed(1)} km` : null].filter(Boolean).join(' · ')}
                    trailing={<AppBadge label={st.replace('_', ' ')} tone={statusTone(st)} />}
                    isLast={idx === arr.length - 1}
                  />
                );
              })}
            </GroupedSection>
          ) : (
            <EmptyState
              illustration="appointments"
              title="No Field Visits Logged"
              message="Check in at a client or branch location above to track visits and travel distance."
            />
          )}
        </>
      ) : (
      <>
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

      {/* MasterHRMS Geofence, Office IP & Dynamic QR Pre-Check */}
      <AppCard padding={14} style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={[styles.iconTile, { backgroundColor: theme.bgInfoSoft }]}>
            <AppSymbol name="qrcode" size={18} color={theme.accentInfo} weight="semibold" />
          </View>
          <View style={styles.flex}>
            <AppText variant="cardTitle">Geofence, Office IP &amp; Dynamic QR Check</AppText>
            <AppText variant="caption" color={theme.textSecondary}>
              Pre-validate perimeter, Wi-Fi IP whitelist, or rotating kiosk QR token
            </AppText>
          </View>
        </View>
        <View style={styles.rowGap}>
          <TextInput
            value={qrTokenInput}
            onChangeText={setQrTokenInput}
            placeholder="Paste MHRMS-QR:... token (optional)"
            placeholderTextColor={theme.textMuted}
            autoCapitalize="characters"
            autoComplete="off"
            returnKeyType="done"
            style={[styles.input, styles.flex, { backgroundColor: theme.bgCanvas, color: theme.textPrimary, borderColor: theme.border }]}
          />
          <AppButton
            label="Verify QR"
            variant="outline"
            disabled={!qrTokenInput.trim() || verifyBusy}
            onPress={() => void handleVerifyQr()}
          />
        </View>
        <AppButton
          label={verifyBusy ? 'Checking...' : 'Validate Geofence & Office IP'}
          variant="outline"
          loading={verifyBusy}
          onPress={() => void handleRunGeoIpCheck()}
        />
        {verifyMsg ? (
          <AppText
            variant="captionSemiBold"
            color={verifyMsg.tone === 'success' ? theme.success : verifyMsg.tone === 'danger' ? theme.danger : theme.accentInfo}
          >
            {verifyMsg.text}
          </AppText>
        ) : null}
      </AppCard>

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
          <View style={[styles.previewBox, { borderColor: theme.border, backgroundColor: CallSurfaceTokens.stageBg }]}>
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
            <View style={styles.previewMediaWrap}>
              <Image
                source={{ uri: selfieDataUrl }}
                style={styles.previewImg}
                contentFit="cover"
                contentPosition="top"
              />
              {smartPunchMutation.isPending || enrollFaceMutation.isPending ? (
                <View style={[styles.uploadOverlay, { backgroundColor: theme.scrim }]}>
                  <CloudSvg
                    accent={cloudAccent}
                    progress={selfieUploadProgress}
                    phase="uploading"
                    width={92}
                  />
                  <AppText variant="captionSemiBold" color={CallSurfaceTokens.onDark}>
                    {enrollFaceMutation.isPending ? 'Enrolling face baseline…' : 'Uploading selfie proof…'}
                  </AppText>
                </View>
              ) : null}
            </View>
            <View
              style={[
                styles.cloudStatusStrip,
                { backgroundColor: theme.bgSurfaceAlt, borderTopColor: theme.borderSubtle },
              ]}
            >
              <CloudSvg
                accent={cloudAccent}
                progress={selfieUploadProgress}
                phase={selfieCloudPhase}
                width={44}
              />
              <View style={styles.flex}>
                <AppText variant="captionSemiBold" color={theme.textPrimary}>
                  {enrollFaceMutation.isPending
                    ? 'Enrolling biometric face baseline…'
                    : smartPunchMutation.isPending
                      ? 'Uploading verified selfie & GPS…'
                      : punchSuccess
                        ? 'Selfie proof verified & uploaded'
                        : 'Selfie proof ready for punch'}
                </AppText>
                <AppText variant="micro" color={theme.textSecondary}>
                  {hasFaceEnrolled ? 'Face ID baseline active · Encrypted' : 'Captured · Tap Retake or Enroll Face'}
                </AppText>
              </View>
            </View>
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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Capture live selfie photo"
              disabled={cameraBusy}
              onPress={() => void handleStartCamera()}
              style={({ pressed }) => [
                styles.cloudWell,
                {
                  backgroundColor: theme.bgSurfaceAlt,
                  borderColor: cameraError ? theme.danger : theme.border,
                  opacity: pressed ? 0.92 : 1,
                },
              ]}
            >
              <CloudSvg
                accent={cloudAccent}
                progress={selfieUploadProgress}
                phase={selfieCloudPhase}
                width={108}
              />
              <AppText variant="captionSemiBold" color={theme.textPrimary}>
                {cameraBusy ? 'Capturing live selfie…' : 'Tap to capture live selfie'}
              </AppText>
              <AppText variant="micro" color={theme.textSecondary}>
                {Platform.OS === 'web'
                  ? 'Live webcam viewfinder or photo upload fallback'
                  : 'Front camera capture or photo gallery fallback'}
              </AppText>
            </Pressable>
            <View style={styles.rowGap}>
              <AppButton
                testID="smart-punch-capture-selfie-btn"
                label={cameraBusy ? 'Opening...' : 'Take Selfie'}
                variant="primary"
                loading={cameraBusy}
                onPress={() => void handleStartCamera()}
                icon={<AppSymbol name="camera" size={14} color={theme.textOnBrand} weight="semibold" />}
                style={styles.flex}
              />
              <AppButton
                testID="smart-punch-upload-photo-btn"
                label="Gallery"
                variant="outline"
                onPress={() => void handlePickPhoto()}
                icon={<AppSymbol name="photo" size={14} color={theme.textPrimary} weight="medium" />}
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
      </>
      )}
      </SwipeTabView>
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
    padding: 12,
    alignItems: 'center',
    gap: 12,
  },
  cloudWell: {
    width: '100%',
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    paddingVertical: 16,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  previewBox: {
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  previewMediaWrap: {
    position: 'relative',
    width: '100%',
  },
  previewImg: {
    width: '100%',
    height: 220,
  },
  uploadOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
  },
  cloudStatusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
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
  input: {
    minHeight: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 16,
  },
  textArea: {
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 11,
    minHeight: 74,
    textAlignVertical: 'top',
    fontSize: 16,
  },
});
