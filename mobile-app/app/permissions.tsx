import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  LayoutChangeEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import { AppSymbol } from '@/components/ui/app-symbol';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { AnimatedCtaButton } from '@/components/ui/animated-cta-button';
import { AppText } from '@/components/ui/app-text';
import { ResponsiveSvg } from '@/components/ui/responsive-svg';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  checkAllPermissions,
  INITIAL_PERMISSION_MAP,
  mapExpoPermission,
  openAppPermissionSettings,
  PERMISSION_DEFINITIONS,
  PermissionDefinition,
  PermissionId,
  PermissionItemState,
  PermissionMap,
  requestPermission,
  subscribePermissionChanges,
} from '@/services/permissions';
import { useAppStore } from '@/store/app-store';
import { FontFamily, LightTheme, Motion, Radius, Shadows } from '@/theme/tokens';

interface PermissionVisualStyle {
  iconBg: string;
  iconColor: string;
  tagBg: string;
  tagColor: string;
}

const PERMISSION_STYLES: Record<PermissionId, PermissionVisualStyle> = {
  location: {
    iconBg: '#EFF6FF',
    iconColor: '#0D6EFD',
    tagBg: '#EFF6FF',
    tagColor: '#0D6EFD',
  },
  camera: {
    iconBg: '#FFF4ED',
    iconColor: '#EA580C',
    tagBg: '#FFF4ED',
    tagColor: '#EA580C',
  },
  microphone: {
    iconBg: '#F0F9FF',
    iconColor: '#0284C7',
    tagBg: '#F0F9FF',
    tagColor: '#0284C7',
  },
  biometrics: {
    iconBg: '#F5F3FF',
    iconColor: '#7C3AED',
    tagBg: '#F5F3FF',
    tagColor: '#7C3AED',
  },
  notifications: {
    iconBg: '#FFFBEB',
    iconColor: '#D97706',
    tagBg: LightTheme.bgSurfaceAlt,
    tagColor: '#475569',
  },
  media: {
    iconBg: '#ECFDF5',
    iconColor: '#059669',
    tagBg: LightTheme.bgSurfaceAlt,
    tagColor: LightTheme.textSecondary,
  },
};

function PermissionIcon({ id, color }: { id: PermissionId; color: string }) {
  switch (id) {
    case 'location':
      return <AppSymbol name="mappin.and.ellipse" size={21} color={color}  weight="medium" />;
    case 'camera':
      return <AppSymbol name="camera" size={21} color={color}  weight="medium" />;
    case 'microphone':
      return (
        <SymbolView
          name={{ ios: 'mic', android: 'mic', web: 'mic' }}
          size={21}
          tintColor={color}
          weight="medium"
          resizeMode="scaleAspectFit"
        />
      );
    case 'biometrics':
      return <AppSymbol name="faceid" size={21} color={color}  weight="medium" />;
    case 'notifications':
      return <AppSymbol name="bell" size={21} color={color}  weight="medium" />;
    case 'media':
      return <AppSymbol name="photo" size={21} color={color}  weight="medium" />;
  }
}

function GradientShieldBadge() {
  return (
    <View style={styles.emblemOuter}>
      <Svg
        pointerEvents="none"
        width={112}
        height={112}
        viewBox="0 0 112 112"
        style={styles.emblemHalo}
      >
        <Defs>
          <RadialGradient id="shieldHaloBlue" cx="44%" cy="44%" r="44%">
            <Stop offset="0%" stopColor="#0D6EFD" stopOpacity={0.2} />
            <Stop offset="55%" stopColor="#7C3AED" stopOpacity={0.07} />
            <Stop offset="100%" stopColor="#7C3AED" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="shieldHaloOrange" cx="58%" cy="58%" r="42%">
            <Stop offset="0%" stopColor="#FF6B00" stopOpacity={0.2} />
            <Stop offset="58%" stopColor="#FB923C" stopOpacity={0.06} />
            <Stop offset="100%" stopColor="#7C3AED" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={56} cy={56} r={52} fill="url(#shieldHaloBlue)" />
        <Circle cx={56} cy={56} r={52} fill="url(#shieldHaloOrange)" />
      </Svg>

      <View style={[styles.emblemCard, Shadows.elevatedMd]}>
        <Svg width={27} height={27} viewBox="0 0 24 24" fill="none">
          <Defs>
            <LinearGradient id="shieldStrokeGrad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
              <Stop offset="0%" stopColor="#0D6EFD" />
              <Stop offset="52%" stopColor="#7C3AED" />
              <Stop offset="100%" stopColor="#FF6B00" />
            </LinearGradient>
          </Defs>
          <Path
            d="M12 2.5L4.5 5.6V11.2C4.5 16.2 7.7 20.6 12 22C16.3 20.6 19.5 16.2 19.5 11.2V5.6L12 2.5Z"
            stroke="url(#shieldStrokeGrad)"
            strokeWidth={2.1}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M8.8 12.2L11.1 14.5L15.6 9.8"
            stroke="url(#shieldStrokeGrad)"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </View>
    </View>
  );
}

function PermissionRowCard({
  item,
  state,
  busy,
  onAllow,
  onOpenSettings,
}: {
  item: PermissionDefinition;
  state: PermissionItemState;
  busy: boolean;
  onAllow: (id: PermissionId) => void;
  onOpenSettings: (item: PermissionDefinition) => void;
}) {
  const theme = useAppTheme();
  const palette = PERMISSION_STYLES[item.id];
  const isGranted = state.status === 'granted';
  const isBlocked = state.status === 'blocked';
  const isUnavailable = state.status === 'unavailable';

  return (
    <View
      testID={`permission-card-${item.id}`}
      style={[
        styles.card,
        {
          backgroundColor: theme.bgSurface,
          borderColor: isGranted ? theme.success : theme.border,
        },
      ]}
    >
      <View
        style={[
          styles.iconTile,
          { backgroundColor: theme.mode === 'dark' ? theme.bgSurfaceAlt : palette.iconBg },
        ]}
      >
        <PermissionIcon id={item.id} color={palette.iconColor} />
      </View>

      <View style={styles.cardCopy}>
        <View style={styles.cardTitleRow}>
          <AppText variant="cardTitle" color={theme.textPrimary} style={styles.cardTitle}>
            {item.title}
          </AppText>
          <View
            style={[
              styles.tierPill,
              { backgroundColor: theme.mode === 'dark' ? theme.bgSurfaceAlt : palette.tagBg },
            ]}
          >
            <AppText variant="micro" color={theme.mode === 'dark' ? theme.textSecondary : palette.tagColor} style={styles.tierText}>
              {item.tier}
            </AppText>
          </View>
        </View>
        <AppText variant="caption" color={theme.textSecondary} style={styles.cardDesc} numberOfLines={2}>
          {item.description}
        </AppText>
      </View>

      <View style={styles.cardAction}>
        {busy ? (
          <View style={styles.busyPill}>
            <ActivityIndicator size="small" color="#0D6EFD" />
          </View>
        ) : isGranted ? (
          <View
            testID={`permission-status-${item.id}`}
            accessibilityLabel={`${item.title} allowed`}
            style={styles.allowedPill}
          >
            <View style={styles.allowedCheckCircle}>
              <AppSymbol name="checkmark" size={10} color={theme.textOnBrand}  weight="semibold" />
            </View>
            <AppText variant="captionSemiBold" color="#15803D" style={styles.allowedLabel}>
              Allowed
            </AppText>
          </View>
        ) : isBlocked ? (
          <Pressable
            testID={`permission-settings-${item.id}`}
            accessibilityRole="button"
            accessibilityLabel={`Open settings for ${item.title}`}
            onPress={() => onOpenSettings(item)}
            style={({ pressed }) => [styles.settingsPill, pressed ? styles.pressed : undefined]}
          >
            <AppSymbol name="gear" size={12} color="#B45309"  weight="semibold" />
            <AppText variant="captionSemiBold" color="#B45309" style={styles.settingsLabel}>
              Settings
            </AppText>
          </Pressable>
        ) : isUnavailable ? (
          <View style={styles.naPill}>
            <AppText variant="micro" color={theme.textMuted} style={styles.naLabel}>
              N/A
            </AppText>
          </View>
        ) : (
          <Pressable
            testID={`permission-allow-${item.id}`}
            accessibilityRole="button"
            accessibilityLabel={`Allow ${item.title}`}
            onPress={() => onAllow(item.id)}
            style={({ pressed }) => [
              styles.allowPill,
              { backgroundColor: theme.bgInfoSoft, borderColor: theme.border },
              pressed ? styles.pressed : undefined,
            ]}
          >
            <AppText variant="captionSemiBold" color={theme.accentInfo} style={styles.allowLabel}>
              Allow
            </AppText>
          </Pressable>
        )}
      </View>
    </View>
  );
}

export default function PermissionsScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const token = useAppStore((s) => s.token);
  const isLocked = useAppStore((s) => s.isLocked);
  const completePermissions = useAppStore((s) => s.completePermissions);
  const setBiometricEnabled = useAppStore((s) => s.setBiometricEnabled);

  // Official Context7-verified Expo SDK 58 reactive permission hooks for native platforms
  const [nativeLocationPerm, requestNativeLocationPerm] = Location.useForegroundPermissions({
    get: Platform.OS !== 'web',
  });
  const [nativeCameraPerm, requestNativeCameraPerm] = useCameraPermissions({
    get: Platform.OS !== 'web',
  });

  const [permissions, setPermissions] = useState<PermissionMap>(INITIAL_PERMISSION_MAP);
  const [requestingId, setRequestingId] = useState<PermissionId | null>(null);
  const [requestingAll, setRequestingAll] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [barWidth, setBarWidth] = useState(320);

  const entryTranslateY = useSharedValue(10);
  const progressRatio = useSharedValue(0);

  useEffect(() => {
    entryTranslateY.set(withSpring(0, Motion.springSettle));
  }, [entryTranslateY]);

  // Real-time initial sync + live OS/browser permission change subscription
  useEffect(() => {
    let active = true;
    const syncAll = () => {
      void checkAllPermissions().then((map) => {
        if (active) setPermissions(map);
      });
    };

    syncAll();

    const unsubscribe = subscribePermissionChanges(
      (id, nextState) => {
        if (!active) return;
        setPermissions((prev) => ({ ...prev, [id]: nextState }));
        if (nextState.status === 'granted') {
          setFeedback(null);
        }
      },
      syncAll
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Merge live native Expo hook statuses on top of checked map for instant native reactivity
  const resolvedPermissions = useMemo<PermissionMap>(() => {
    if (Platform.OS === 'web') return permissions;
    return {
      ...permissions,
      location: nativeLocationPerm
        ? mapExpoPermission('location', nativeLocationPerm)
        : permissions.location,
      camera: nativeCameraPerm
        ? mapExpoPermission('camera', nativeCameraPerm)
        : permissions.camera,
    };
  }, [nativeCameraPerm, nativeLocationPerm, permissions]);

  const grantedCount = useMemo(
    () =>
      PERMISSION_DEFINITIONS.filter((def) => resolvedPermissions[def.id]?.status === 'granted')
        .length,
    [resolvedPermissions]
  );

  const totalCount = PERMISSION_DEFINITIONS.length;
  const allGranted = grantedCount === totalCount;

  useEffect(() => {
    progressRatio.set(
      withTiming(grantedCount / totalCount, {
        duration: 420,
        easing: Easing.out(Easing.cubic),
      })
    );
  }, [grantedCount, progressRatio, totalCount]);

  const entryStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: entryTranslateY.get() }],
  }));

  const progressFillStyle = useAnimatedStyle(() => ({
    width: Math.max(0, Math.round(barWidth * progressRatio.get())),
  }));

  const proceedToLogin = useCallback(async () => {
    await completePermissions();
    if (token && isLocked) {
      router.replace('/auth/biometric-unlock');
    } else if (token) {
      router.replace('/loading');
    } else {
      router.replace('/auth/login');
    }
  }, [completePermissions, isLocked, router, token]);

  const handleBack = () => {
    router.replace({ pathname: '/onboarding', params: { slide: '2' } });
  };

  const triggerSinglePermissionRequest = useCallback(
    async (id: PermissionId): Promise<PermissionItemState> => {
      if (Platform.OS !== 'web') {
        try {
          if (id === 'location') {
            const res = await requestNativeLocationPerm();
            return mapExpoPermission('location', res);
          }
          if (id === 'camera') {
            const res = await requestNativeCameraPerm();
            return mapExpoPermission('camera', res);
          }
        } catch {
          return requestPermission(id);
        }
      }
      return requestPermission(id);
    },
    [requestNativeCameraPerm, requestNativeLocationPerm]
  );

  const handleAllowSingle = useCallback(
    async (id: PermissionId) => {
      if (requestingId || requestingAll) return;
      setFeedback(null);
      setRequestingId(id);
      try {
        const result = await triggerSinglePermissionRequest(id);
        setPermissions((prev) => ({ ...prev, [id]: result }));
        if (id === 'biometrics' && result.status === 'granted') {
          await setBiometricEnabled(true);
        }
        if (result.status === 'granted') {
          if (Platform.OS !== 'web') {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          }
        } else if (result.status === 'blocked') {
          const def = PERMISSION_DEFINITIONS.find((d) => d.id === id);
          setFeedback(
            Platform.OS === 'web'
              ? `${def?.title || 'Permission'} is blocked in browser settings — allow it in the address bar; status updates live.`
              : `${def?.title || 'Permission'} was denied. Tap Settings to enable it in device preferences.`
          );
        } else if (result.detail) {
          setFeedback(result.detail);
        }
      } finally {
        setRequestingId(null);
      }
    },
    [requestingAll, requestingId, setBiometricEnabled, triggerSinglePermissionRequest]
  );

  const handleOpenSettings = useCallback(async (item: PermissionDefinition) => {
    const opened = await openAppPermissionSettings();
    if (!opened) {
      setFeedback(
        `Allow ${item.title} from your browser address bar site settings — this checklist updates automatically.`
      );
      const refreshed = await checkAllPermissions();
      setPermissions(refreshed);
    }
  }, []);

  const handleAllowAllAndContinue = useCallback(async () => {
    if (requestingAll || requestingId) return;
    setFeedback(null);

    const pendingIds = PERMISSION_DEFINITIONS.map((d) => d.id).filter((id) => {
      const st = resolvedPermissions[id]?.status;
      return st === 'undetermined' || st === 'denied';
    });

    if (pendingIds.length === 0) {
      await proceedToLogin();
      return;
    }

    setRequestingAll(true);
    try {
      for (const id of pendingIds) {
        setRequestingId(id);
        const result = await triggerSinglePermissionRequest(id);
        setPermissions((prev) => ({ ...prev, [id]: result }));
        if (id === 'biometrics' && result.status === 'granted') {
          await setBiometricEnabled(true);
        }
      }
      setRequestingId(null);
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      await new Promise((resolve) => setTimeout(resolve, 320));
      await proceedToLogin();
    } finally {
      setRequestingId(null);
      setRequestingAll(false);
    }
  }, [
    proceedToLogin,
    requestingAll,
    requestingId,
    resolvedPermissions,
    setBiometricEnabled,
    triggerSinglePermissionRequest,
  ]);

  const handleTrackLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0) setBarWidth(Math.round(w));
  };

  const ctaLabel = requestingAll
    ? 'Enabling Access...'
    : allGranted
      ? 'Continue to Login'
      : 'Allow All & Continue';

  return (
    <View style={[styles.root, { backgroundColor: theme.bgCanvas }]}>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />

      {/* Ultra-soft editorial ambient radial tint matching 01 & 03 mockups */}
      <Svg
        pointerEvents="none"
        width={width}
        height={height}
        viewBox={`0 0 ${Math.max(1, width)} ${Math.max(1, height)}`}
        style={StyleSheet.absoluteFill}
      >
        <Defs>
          <RadialGradient id="permGlowTopLeft" cx="12%" cy="14%" r="52%">
            <Stop offset="0%" stopColor="#3B82F6" stopOpacity={0.11} />
            <Stop offset="55%" stopColor="#7C3AED" stopOpacity={0.045} />
            <Stop offset="100%" stopColor="#7C3AED" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="permGlowRight" cx="92%" cy="22%" r="48%">
            <Stop offset="0%" stopColor="#FF6B00" stopOpacity={0.095} />
            <Stop offset="60%" stopColor="#FB923C" stopOpacity={0.035} />
            <Stop offset="100%" stopColor="#7C3AED" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="permGlowBottom" cx="84%" cy="94%" r="42%">
            <Stop offset="0%" stopColor="#FF6B00" stopOpacity={0.06} />
            <Stop offset="100%" stopColor="#7C3AED" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} fill="url(#permGlowTopLeft)" />
        <Rect x={0} y={0} width={width} height={height} fill="url(#permGlowRight)" />
        <Rect x={0} y={0} width={width} height={height} fill="url(#permGlowBottom)" />
      </Svg>

      <View
        style={[
          styles.container,
          {
            paddingTop: Math.max(insets.top + 8, 20),
            paddingBottom: Math.max(insets.bottom + 14, 24),
          },
        ]}
      >
        {/* Top Bar */}
        <View style={styles.topBar}>
          <Pressable
            testID="permissions-back-btn"
            accessibilityRole="button"
            accessibilityLabel="Back to Onboarding"
            onPress={handleBack}
            hitSlop={10}
            style={({ pressed }) => [styles.backCircle, { backgroundColor: theme.bgSurface, borderColor: theme.border }, pressed ? styles.pressed : undefined]}
          >
            <AppSymbol name="arrow.left" size={18} color={theme.textPrimary} weight="semibold" />
          </Pressable>

          <View
            testID="permissions-ready-pill"
            style={[styles.readyPill, { backgroundColor: allGranted ? theme.bgSuccessSoft : theme.bgInfoSoft, borderColor: theme.border }]}
          >
            <AppText
              variant="captionSemiBold"
              color={allGranted ? theme.success : theme.accentInfo}
              style={styles.readyText}
            >
              {grantedCount} of {totalCount} Ready
            </AppText>
          </View>
        </View>

        {/* Scrollable Hero + 5 Checklist Cards */}
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <Animated.View style={[styles.heroBlock, entryStyle]}>
            <GradientShieldBadge />

            <View style={styles.headlineWrap}>
              <AppText variant="display" color={theme.textPrimary} style={styles.headlineLine1}>
                Workspace Access
              </AppText>
              <Svg width={250} height={36} viewBox="0 0 250 36">
                <Defs>
                  <LinearGradient
                    id="permHeadingGrad"
                    x1="15"
                    y1="0"
                    x2="235"
                    y2="0"
                    gradientUnits="userSpaceOnUse"
                  >
                    <Stop offset="0%" stopColor="#0D6EFD" />
                    <Stop offset="50%" stopColor="#7C3AED" />
                    <Stop offset="100%" stopColor="#FF6B00" />
                  </LinearGradient>
                </Defs>
                <SvgText
                  x={125}
                  y={27}
                  textAnchor="middle"
                  fontSize={28}
                  fontWeight="800"
                  fontFamily={FontFamily.extraBold}
                  fill="url(#permHeadingGrad)"
                >
                  &amp; Permissions
                </SvgText>
              </Svg>
            </View>

            <AppText variant="body" color={theme.textSecondary} style={styles.subtitle}>
              Enable these permissions once for smooth geofence punch-in, selfie attendance, and
              instant HR alerts.
            </AppText>

            {/* Animated Gradient Progress Track */}
            <View
              testID="permissions-progress-bar"
              onLayout={handleTrackLayout}
              style={[styles.progressTrack, { backgroundColor: theme.bgSurfaceAlt }]}
            >
              <Animated.View style={[styles.progressFillWrap, progressFillStyle]}>
                <ResponsiveSvg
                  height={7}
                  viewBox="0 0 100 7"
                  preserveAspectRatio="none"
                >
                  <Defs>
                    <LinearGradient id="permBarGrad" x1="0" y1="0" x2="1" y2="0">
                      <Stop offset="0%" stopColor="#0D6EFD" />
                      <Stop offset="52%" stopColor="#7C3AED" />
                      <Stop offset="100%" stopColor="#FF6B00" />
                    </LinearGradient>
                  </Defs>
                  <Rect x={0} y={0} width={100} height={7} fill="url(#permBarGrad)" />
                </ResponsiveSvg>
              </Animated.View>
            </View>
          </Animated.View>

          {/* 5 Permission Checklist Cards */}
          <View style={styles.cardsStack}>
            {PERMISSION_DEFINITIONS.map((def) => (
              <PermissionRowCard
                key={def.id}
                item={def}
                state={resolvedPermissions[def.id]}
                busy={requestingId === def.id}
                onAllow={(id) => void handleAllowSingle(id)}
                onOpenSettings={(item) => void handleOpenSettings(item)}
              />
            ))}
          </View>

          {feedback ? (
            <View testID="permissions-feedback-banner" style={styles.feedbackBanner}>
              <AppSymbol name="info.circle" size={14} color="#B45309"  weight="semibold" />
              <AppText variant="caption" color="#92400E" style={styles.feedbackText}>
                {feedback}
              </AppText>
            </View>
          ) : null}
        </ScrollView>

        {/* Bottom Dock */}
        <View style={styles.bottomDock}>
          <View style={[styles.divider, { backgroundColor: theme.border }]} />

          <View style={styles.privacyRow}>
            <AppSymbol name="lock" size={12} color={theme.textSecondary} weight="semibold" />
            <AppText variant="caption" color={theme.textSecondary} style={styles.privacyText}>
              Manage anytime in your device settings
            </AppText>
          </View>

          <View style={styles.btnRow}>
            <Pressable
              testID="permissions-skip-btn"
              accessibilityRole="button"
              accessibilityLabel="Skip permissions for now"
              disabled={requestingAll}
              onPress={() => void proceedToLogin()}
              style={({ pressed }) => [
                styles.skipPill,
                { backgroundColor: theme.bgSurfaceAlt, borderColor: theme.border },
                pressed ? styles.pressed : undefined,
                requestingAll ? styles.disabledOpacity : undefined,
              ]}
            >
              <AppText variant="bodySemiBold" color={theme.textPrimary} style={styles.skipLabel}>
                Skip
              </AppText>
            </Pressable>

            <AnimatedCtaButton
              testID="permissions-allow-all-btn"
              label={ctaLabel}
              variant="brand-tri"
              isFinal={false}
              disabled={requestingAll}
              onPress={() => void handleAllowAllAndContinue()}
              style={styles.primaryFlex}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  container: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 4,
  },
  backCircle: {
    width: 38,
    height: 38,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: LightTheme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readyPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: '#EFF6FF',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#DBEAFE',
  },
  readyPillComplete: {
    backgroundColor: '#ECFDF5',
    borderColor: '#BBF7D0',
  },
  readyText: {
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 12,
  },
  heroBlock: {
    alignItems: 'center',
    gap: 6,
  },
  emblemOuter: {
    width: 96,
    height: 76,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  emblemHalo: {
    position: 'absolute',
  },
  emblemCard: {
    width: 52,
    height: 52,
    borderRadius: 16,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: LightTheme.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headlineWrap: {
    alignItems: 'center',
    gap: 0,
  },
  headlineLine1: {
    fontSize: 28,
    lineHeight: 33,
    letterSpacing: -0.75,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18.5,
    textAlign: 'center',
    maxWidth: 344,
    marginTop: 1,
  },
  progressTrack: {
    width: '100%',
    height: 7,
    borderRadius: Radius.full,
    backgroundColor: '#EDF2F7',
    borderWidth: 0.75,
    borderColor: LightTheme.border,
    overflow: 'hidden',
    marginTop: 5,
  },
  progressFillWrap: {
    height: 7,
    borderRadius: Radius.full,
    overflow: 'hidden',
  },
  cardsStack: {
    gap: 9.5,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'transparent',
    borderRadius: 18,
    borderCurve: 'continuous',
    paddingHorizontal: 11,
    paddingVertical: 11,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  cardDefault: {
    borderColor: LightTheme.border,
  },
  cardGranted: {
    borderColor: '#BBF7D0',
    backgroundColor: 'transparent',
  },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardCopy: {
    flex: 1,
    gap: 3,
    minWidth: 0,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexWrap: 'wrap',
  },
  cardTitle: {
    fontSize: 13.5,
    lineHeight: 17.5,
    letterSpacing: -0.25,
    fontFamily: FontFamily.bold,
  },
  tierPill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: Radius.full,
  },
  tierText: {
    fontSize: 9.5,
    lineHeight: 12.5,
    letterSpacing: 0,
  },
  cardDesc: {
    fontSize: 11.5,
    lineHeight: 15.5,
  },
  cardAction: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  allowPill: {
    minWidth: 64,
    paddingHorizontal: 13,
    paddingVertical: 6.5,
    borderRadius: Radius.full,
    backgroundColor: '#EFF6FF',
    borderWidth: 1.2,
    borderColor: '#93C5FD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  allowLabel: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  allowedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4.5,
    paddingHorizontal: 9.5,
    paddingVertical: 6.5,
    borderRadius: Radius.full,
    backgroundColor: '#ECFDF5',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#A7F3D0',
  },
  allowedCheckCircle: {
    width: 15,
    height: 15,
    borderRadius: Radius.full,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  allowedLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  settingsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3.5,
    paddingHorizontal: 9.5,
    paddingVertical: 6.5,
    borderRadius: Radius.full,
    backgroundColor: '#FFFBEB',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#FDE68A',
  },
  settingsLabel: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  busyPill: {
    minWidth: 64,
    paddingVertical: 6.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  naPill: {
    paddingHorizontal: 11,
    paddingVertical: 6.5,
    borderRadius: Radius.full,
    backgroundColor: LightTheme.bgCanvas,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: LightTheme.border,
  },
  naLabel: {
    fontSize: 11,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FFFBEB',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#FDE68A',
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  feedbackText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
  },
  bottomDock: {
    width: '100%',
    paddingHorizontal: 16,
    gap: 11,
    paddingTop: 4,
  },
  divider: {
    width: '100%',
    height: 1,
    backgroundColor: LightTheme.bgSurfaceAlt,
  },
  privacyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  privacyText: {
    fontSize: 12,
  },
  btnRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  skipPill: {
    height: 54,
    minWidth: 96,
    borderRadius: Radius.full,
    backgroundColor: LightTheme.bgCanvas,
    borderWidth: 1.2,
    borderColor: LightTheme.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  skipLabel: {
    fontSize: 15.5,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  primaryFlex: {
    flex: 1,
  },
  pressed: {
    opacity: 0.84,
    transform: [{ scale: 0.97 }],
  },
  disabledOpacity: {
    opacity: 0.55,
  },
});
