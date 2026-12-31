import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, Share, StyleSheet, View } from 'react-native';
import { Href, Stack, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { WorkspaceModeSwitcher } from '@/components/navigation/workspace-mode-switcher';
import {
  formatSettingsDateTimePreview,
  SettingsBottomSheetHost,
  type SettingsSheetKind,
  useMobileSettingsPrefs,
} from '@/components/settings/settings-bottom-sheets';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
import { AppButton } from '@/components/ui/app-button';
import { AppInput } from '@/components/ui/app-input';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import {
  IOS26_MOTION,
  LiquidScrollView,
  MorphSegmentedControl,
  type MorphSegmentOption,
  MotionLayoutView,
  MotionPresence,
  SpringPressable,
  SpringToggle,
  StaggerReveal,
} from '@/components/ui/motion-primitives';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { MasterHrmsAssetIcon } from '@/components/ui/masterhrms-asset-icon';
import { MasterHrmsQuickActionRow } from '@/components/ui/masterhrms-page-kit';
import { ProfileSkeleton, SkeletonCrossfade } from '@/components/ui/skeletons';
import { type MasterHrmsAssetKey } from '@/constants/masterhrms-assets';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  type BiometricCapability,
  getBiometricCapabilities,
  promptBiometricUnlock,
} from '@/services/biometric';
import { hrmsApi } from '@/services/hrms-api';
import { paydeskApi } from '@/services/paydesk-api';
import { getJsonItem, setJsonItem, setSecureItem, STORAGE_KEYS } from '@/services/storage';
import { useAppStore } from '@/store/app-store';
import { useSheetStore } from '@/store/sheet-store';
import { BrandColors, CallSurfaceTokens, LayoutGrid, Radius, ThemeMode } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { MOBILE_LANGUAGE_REGISTRY } from '@/utils/i18n';
import { extractAvatarUrl } from '@/utils/media-url';
import { canAccessHrModule, isWorkspaceAdmin } from '@/utils/permissions';
import { isHrUser } from '@/utils/roles';

const THEME_SEGMENT_OPTIONS: readonly MorphSegmentOption<ThemeMode>[] = [
  { value: 'light', label: 'Light', icon: 'sun' },
  { value: 'dark', label: 'Dark', icon: 'moon' },
  { value: 'system', label: 'System', icon: 'gear' },
];

function AnimatedThemeGlyph({ isDark }: { isDark: boolean }) {
  const theme = useAppTheme();
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(isDark ? 1 : 0);

  useEffect(() => {
    const target = isDark ? 1 : 0;
    if (reducedMotion) {
      progress.set(withTiming(target, { duration: IOS26_MOTION.reducedDuration }));
    } else {
      progress.set(withSpring(target, IOS26_MOTION.toggleSpring));
    }
  }, [isDark, progress, reducedMotion]);

  const sunStyle = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: 1 - p,
      transform: reducedMotion
        ? []
        : [{ rotate: `${p * 90}deg` }, { scale: 1 - p * 0.35 }],
    };
  });

  const moonStyle = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: p,
      transform: reducedMotion
        ? []
        : [{ rotate: `${(1 - p) * -90}deg` }, { scale: 0.65 + p * 0.35 }],
    };
  });

  return (
    <View
      style={[
        styles.themeGlyphBox,
        { backgroundColor: theme.bgSurfaceAlt },
      ]}
    >
      <Animated.View style={[styles.themeGlyphLayer, sunStyle]}>
        <AppSymbol name="sun" filled size={19} color={theme.warning} weight="semibold" />
      </Animated.View>
      <Animated.View style={[styles.themeGlyphLayer, moonStyle]}>
        <AppSymbol name="moon" filled size={18} color={theme.accentViolet} weight="semibold" />
      </Animated.View>
    </View>
  );
}

/**
 * Talento Screens 76–123: Settings, HR Config, Appearance, Security & Help Hub
 */
export default function ProfileSettingsTabScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const hydrated = useAppStore((s) => s.hydrated);
  const user = useAppStore((s) => s.user);
  const tenant = useAppStore((s) => s.tenant);
  const activeWorkspaceMode = useAppStore((s) => s.activeWorkspaceMode);
  const biometricEnabled = useAppStore((s) => s.biometricEnabled);
  const setBiometricEnabled = useAppStore((s) => s.setBiometricEnabled);
  const lockSession = useAppStore((s) => s.lockSession);
  const themeMode = useAppStore((s) => s.themeMode);
  const setThemeMode = useAppStore((s) => s.setThemeMode);
  const signOut = useAppStore((s) => s.signOut);
  const offlineQueueCount = useAppStore((s) => s.offlineQueue.length);
  const setConfirmAction = useSheetStore((s) => s.setConfirmAction);
  const canAccessHr = isHrUser(user);
  const canManageBilling = isWorkspaceAdmin(user);
  const isHrMode = canAccessHr && activeWorkspaceMode === 'hr';

  const [bioCap, setBioCap] = useState<BiometricCapability | null>(null);
  const [bioBusy, setBioBusy] = useState(false);
  const [bioNotice, setBioNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [presenceStatus, setPresenceStatus] = useState<'available' | 'busy' | 'dnd' | 'break' | 'ooo'>('available');
  const [presenceNote, setPresenceNote] = useState('');
  const [presenceError, setPresenceError] = useState<string | null>(null);
  const [editingPresence, setEditingPresence] = useState(false);
  const [optimisticDigest, setOptimisticDigest] = useState<boolean | null>(null);
  const [settingsSearch, setSettingsSearch] = useState('');
  const [activeSettingsSheet, setActiveSettingsSheet] = useState<SettingsSheetKind>(null);
  const { prefs: settingsPrefs, updatePrefs: updateSettingsPrefs } = useMobileSettingsPrefs();

  const currentLanguageLabel = useMemo(() => {
    const found = MOBILE_LANGUAGE_REGISTRY.find((l) => l.code === settingsPrefs.locale);
    return found ? `${found.nativeName} (${found.name})` : 'English';
  }, [settingsPrefs.locale]);

  const dateTimePreviewLabel = useMemo(
    () => formatSettingsDateTimePreview(settingsPrefs),
    [settingsPrefs]
  );

  const searchableSettings = useMemo(
    () => [
      { key: 'profile', title: 'My Profile, Contacts & Bank', keywords: 'profile bank pan aadhaar phone', onPress: () => router.push('/sheets/my-profile' as never) },
      { key: 'language', title: 'Select Language', keywords: 'language locale tamil hindi english', onPress: () => setActiveSettingsSheet('language') },
      { key: 'appearance', title: 'App Appearance (Light / Dark / System)', keywords: 'theme dark light appearance mode', onPress: () => setActiveSettingsSheet('appearance') },
      { key: 'datetime', title: 'Date, Time & Timezone Format', keywords: 'date time clock timezone ist format', onPress: () => setActiveSettingsSheet('datetime') },
      { key: 'accessibility', title: 'Accessibility & Display Controls', keywords: 'accessibility font text size contrast motion touch', onPress: () => setActiveSettingsSheet('accessibility') },
      { key: 'cache', title: 'Clear Local Cache & Storage', keywords: 'cache storage clear memory drafts', onPress: () => setActiveSettingsSheet('cache') },
      { key: 'password', title: 'Change Password', keywords: 'password otp security reset', onPress: () => router.push('/sheets/change-password' as never) },
      { key: '2fa', title: 'Two-Factor Authentication (TOTP)', keywords: '2fa totp authenticator security', onPress: () => router.push('/sheets/two-factor-auth' as never) },
      { key: 'sessions', title: 'Active Devices & Sessions', keywords: 'sessions devices sign out revoke history security', onPress: () => router.push('/sheets/active-sessions' as never) },
      { key: 'offline', title: 'Offline Sync Dashboard', keywords: 'offline sync queue punch', onPress: () => router.push('/offline') },
      { key: 'about', title: 'About MasterHRMS', keywords: 'about version app compliance dpdp', onPress: () => setActiveSettingsSheet('about') },
      { key: 'deactivate', title: 'Account Deactivation Request (DPDP)', keywords: 'delete deactivate account offboarding dpdp', onPress: () => setActiveSettingsSheet('delete_account') },
      { key: 'logout', title: 'Log Out', keywords: 'logout sign out exit', onPress: () => setActiveSettingsSheet('logout') },
    ],
    [router]
  );

  const filteredSettingsMatches = useMemo(() => {
    const q = settingsSearch.trim().toLowerCase();
    if (!q) return [];
    return searchableSettings.filter(
      (item) => item.title.toLowerCase().includes(q) || item.keywords.includes(q)
    );
  }, [searchableSettings, settingsSearch]);

  const chatPrefsQuery = useQuery({
    queryKey: ['chat-user-preferences', user?.id],
    queryFn: () => hrmsApi.getChatUserPreferences(),
    enabled: Boolean(user?.id),
    retry: false,
  });

  useEffect(() => {
    let active = true;
    void getJsonItem<{
      userId?: string;
      status?: 'available' | 'busy' | 'dnd' | 'break' | 'ooo';
      note?: string;
    }>(STORAGE_KEYS.USER_PRESENCE).then((saved) => {
      if (!active || !saved) return;
      if (saved.userId && user?.id && saved.userId !== user.id) return;
      if (saved.status) setPresenceStatus(saved.status);
      if (typeof saved.note === 'string') setPresenceNote(saved.note);
    });
    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    const prefs = chatPrefsQuery.data;
    if (!prefs) return;
    if (prefs.doNotDisturb) {
      setPresenceStatus('dnd');
    } else if (!prefs.activeStatus) {
      setPresenceStatus((prev) => (prev === 'break' || prev === 'ooo' ? prev : 'ooo'));
    } else {
      setPresenceStatus((prev) => (prev === 'dnd' || prev === 'ooo' ? 'available' : prev));
    }
  }, [chatPrefsQuery.data]);

  const updatePresenceMutation = useMutation({
    mutationFn: async (next: {
      status: 'available' | 'busy' | 'dnd' | 'break' | 'ooo';
      note: string;
    }) => {
      const activeStatus = next.status !== 'ooo';
      const doNotDisturb = next.status === 'dnd';
      await Promise.all([
        hrmsApi.updateChatUserPreferences({ activeStatus, doNotDisturb }),
        hrmsApi.updateChatPresence(activeStatus ? 'online' : 'offline'),
      ]);
      await setJsonItem(STORAGE_KEYS.USER_PRESENCE, {
        userId: user?.id || '',
        status: next.status,
        note: next.note.trim(),
      });
      return next;
    },
    onSuccess: async () => {
      setPresenceError(null);
      void notifySuccess();
      await queryClient.invalidateQueries({ queryKey: ['chat-user-preferences', user?.id] });
    },
    onError: (err: unknown, _vars, context: { prevStatus: 'available' | 'busy' | 'dnd' | 'break' | 'ooo'; prevNote: string } | undefined) => {
      void notifyError();
      if (context) {
        setPresenceStatus(context.prevStatus);
        setPresenceNote(context.prevNote);
      }
      setPresenceError(err instanceof Error ? err.message : 'Unable to save presence status.');
    },
    onMutate: (next) => {
      const prevStatus = presenceStatus;
      const prevNote = presenceNote;
      setPresenceStatus(next.status);
      setPresenceNote(next.note);
      setPresenceError(null);
      return { prevStatus, prevNote };
    },
  });

  const notifPrefsQuery = useQuery({
    queryKey: ['paydesk-notification-prefs'],
    queryFn: () => paydeskApi.getNotificationPrefs(),
    retry: false,
  });

  const updateNotifPrefsMutation = useMutation({
    mutationFn: async (patch: Record<string, unknown>) => {
      return paydeskApi.updateNotificationPrefs(patch);
    },
    onSuccess: (updated) => {
      void notifySuccess();
      queryClient.setQueryData(['paydesk-notification-prefs'], updated);
      setOptimisticDigest(null);
    },
    onError: () => {
      void notifyError();
      setOptimisticDigest(null);
    },
  });

  const serverDigestEnabled = useMemo(() => {
    const data = notifPrefsQuery.data;
    if (!data) return true;
    if (typeof data.dailyEmailSummary === 'boolean') return data.dailyEmailSummary;
    if (typeof data.emailDailySummary === 'boolean') return data.emailDailySummary;
    if (typeof data.autopilotDailyDigest === 'boolean') return data.autopilotDailyDigest;
    return true;
  }, [notifPrefsQuery.data]);

  const notifChannels = useMemo(() => {
    const raw = notifPrefsQuery.data?.channels;
    const ch = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    return {
      inApp: typeof ch.inApp === 'boolean' ? ch.inApp : true,
      push: typeof ch.push === 'boolean' ? ch.push : true,
      email: typeof ch.email === 'boolean' ? ch.email : true,
    };
  }, [notifPrefsQuery.data]);

  const quietHoursEnabled = useMemo(() => {
    const qh = notifPrefsQuery.data?.quietHours;
    if (qh && typeof qh === 'object' && typeof (qh as Record<string, unknown>).enabled === 'boolean') {
      return Boolean((qh as Record<string, unknown>).enabled);
    }
    if (typeof notifPrefsQuery.data?.quietHoursEnabled === 'boolean') {
      return Boolean(notifPrefsQuery.data.quietHoursEnabled);
    }
    return false;
  }, [notifPrefsQuery.data]);

  const digestEnabled = optimisticDigest ?? serverDigestEnabled;

  // P0-NOTIF-005: Toggle ONLY daily email digest — NEVER overwrite channels.push!
  const handleToggleDigest = (next: boolean) => {
    setOptimisticDigest(next);
    updateNotifPrefsMutation.mutate({
      dailyEmailSummary: next,
      autopilotDailyDigest: next,
      emailDailySummary: next,
    });
  };

  const handleToggleChannel = (channel: 'inApp' | 'push' | 'email', next: boolean) => {
    updateNotifPrefsMutation.mutate({
      channels: {
        ...notifChannels,
        [channel]: next,
      },
    });
  };

  const handleToggleQuietHours = (next: boolean) => {
    const existingQh =
      notifPrefsQuery.data?.quietHours && typeof notifPrefsQuery.data.quietHours === 'object'
        ? (notifPrefsQuery.data.quietHours as Record<string, unknown>)
        : {};
    updateNotifPrefsMutation.mutate({
      quietHours: {
        enabled: next,
        start: typeof existingQh.start === 'string' ? existingQh.start : '21:00',
        end: typeof existingQh.end === 'string' ? existingQh.end : '08:00',
      },
    });
  };

  const PRESENCE_META = {
    available: { label: 'Available', dot: theme.success },
    busy: { label: 'Busy', dot: theme.warning },
    dnd: { label: 'Do Not Disturb', dot: theme.danger },
    break: { label: 'On a Break', dot: theme.accentInfo },
    ooo: { label: 'Out of Office', dot: theme.accentViolet },
  } as const;

  useEffect(() => {
    void getBiometricCapabilities().then(setBioCap);
  }, []);

  const handleToggleBiometric = async (next: boolean) => {
    if (bioBusy) return;
    setBioNotice(null);

    if (!next) {
      impactLight();
      await setBiometricEnabled(false);
      setBioNotice({ tone: 'success', text: 'Biometric app unlock disabled.' });
      return;
    }

    setBioBusy(true);
    try {
      const cap = await getBiometricCapabilities();
      setBioCap(cap);
      if (!cap.supported) {
        void notifyError();
        setBioNotice({ tone: 'error', text: 'Face ID / Touch ID is not supported on this device.' });
        return;
      }
      if (!cap.deviceAuthAvailable) {
        void notifyError();
        setBioNotice({
          tone: 'error',
          text:
            Platform.OS === 'ios'
              ? `Enable ${cap.label} in iOS Settings first (or Simulator → Features → Face ID → Enrolled).`
              : `Enroll ${cap.label} in device Settings first.`,
        });
        return;
      }

      const auth = await promptBiometricUnlock(`Enable ${cap.label} for Master HRMS`);
      if (!auth.success) {
        void notifyError();
        setBioNotice({ tone: 'error', text: auth.error || 'Biometric verification cancelled.' });
        return;
      }

      await setSecureItem(STORAGE_KEYS.BIOMETRIC_PERMISSION_GRANTED, 'true');
      await setBiometricEnabled(true);
      void notifySuccess();
      setBioNotice({ tone: 'success', text: `${cap.label} unlock verified and enabled.` });
    } finally {
      setBioBusy(false);
    }
  };

  const handleLockWorkspaceNow = () => {
    impactLight();
    lockSession();
    router.replace('/auth/biometric-unlock');
  };

  const fullName = user?.fullName || 'Employee';

  const performSignOut = async () => {
    const activeToken = useAppStore.getState().token;
    await signOut();
    if (activeToken) {
      void hrmsApi.logout(activeToken).catch(() => ({}));
    }
    router.replace('/auth/login');
  };

  const handleSignOutPress = () => {
    setConfirmAction({
      title: 'Sign Out of Master HRMS?',
      message: 'You will be signed out of this device and cached workspace data will be cleared.',
      detailLabel: 'Signed In Account',
      detailValue: `${fullName}${user?.email ? ` · ${user.email}` : ''}`,
      warningText:
        offlineQueueCount > 0
          ? `You have ${offlineQueueCount} unsynced offline punch(es) waiting to upload. Sync them before signing out.`
          : undefined,
      confirmLabel: 'Sign Out',
      cancelLabel: 'Stay Signed In',
      tone: 'danger',
      icon: 'logout',
      onConfirm: performSignOut,
    });
    router.push('/sheets/confirm-action' as Href);
  };

  const renderAssetIcon = (asset: MasterHrmsAssetKey, bg: typeof theme.bgBrandSoft) => (
    <MasterHrmsAssetIcon name={asset} size={20} containerSize={36} backgroundColor={bg} radius={Radius.sm} />
  );

  const handleShareApp = async () => {
    impactLight();
    try {
      await Share.share({
        title: 'Master HRMS Mobile App',
        message: `Access ${tenant.name || 'Master HRMS'} workspace on mobile for attendance, payslips, leave & team chat.`,
      });
    } catch {
      // ignore cancelled share
    }
  };

  const isDark = theme.mode === 'dark';

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: 'More' }} />
      <HeaderToolbar
        placement="right"
        items={[
          {
            key: 'qr',
            icon: 'qrcode',
            accessibilityLabel: 'Show Employee QR Badge',
            onPress: () => router.push('/sheets/qr-badge'),
          },
        ]}
      />
      <LiquidScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <OfflineBanner />
        <SkeletonCrossfade isLoading={!hydrated} skeleton={<ProfileSkeleton />}>
          <MotionLayoutView style={styles.contentStack}>
            {/* 1. Flat Branded Profile Identity Hero */}
            <StaggerReveal index={0}>
              <View
                style={[
                  styles.profileHero,
                  {
                    backgroundColor: isDark ? theme.bgElevated : BrandColors.indigo,
                  },
                  isDark ? { borderWidth: StyleSheet.hairlineWidth, borderColor: theme.border } : null,
                ]}
              >
                <View style={styles.idTop}>
                  <Pressable
                    accessibilityLabel="Edit My Profile and Photo"
                    onPress={() => router.push('/sheets/my-profile' as never)}
                    style={styles.heroAvatarRing}
                  >
                    <TalentoAvatar
                      name={fullName}
                      avatarUrl={user?.avatarUrl ?? extractAvatarUrl(user)}
                      size={60}
                    />
                  </Pressable>
                  <View style={styles.flex}>
                    <AppText variant="h3" color={CallSurfaceTokens.onDark} numberOfLines={1}>
                      {fullName}
                    </AppText>
                    <AppText variant="caption" color={CallSurfaceTokens.onDarkMuted} numberOfLines={2}>
                      {user?.designation || 'Employee'}
                      {tenant.name ? ` · ${tenant.name}` : ''}
                    </AppText>
                    <Pressable
                      onPress={() => {
                        impactLight();
                        setEditingPresence((v) => !v);
                      }}
                      style={styles.heroPresencePill}
                    >
                      <View style={[styles.presenceDot, { backgroundColor: PRESENCE_META[presenceStatus].dot }]} />
                      <AppText variant="micro" color={CallSurfaceTokens.onDark} numberOfLines={1}>
                        {PRESENCE_META[presenceStatus].label}
                        {presenceNote.trim() ? ` · ${presenceNote.trim()}` : ' · Set status'}
                      </AppText>
                    </Pressable>
                  </View>
                  <SpringPressable
                    accessibilityLabel="Show Employee QR Badge"
                    onPress={() => router.push('/sheets/qr-badge')}
                    pressScale={0.92}
                    style={styles.heroQrBtn}
                  >
                    <AppSymbol name="qrcode" size={20} color={CallSurfaceTokens.onDark} weight="semibold" />
                  </SpringPressable>
                </View>

                <MotionPresence visible={editingPresence}>
                  <View style={[styles.presenceEditor, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
                    <View style={styles.presenceChipRow}>
                      {(Object.keys(PRESENCE_META) as Array<keyof typeof PRESENCE_META>).map((k) => {
                        const active = presenceStatus === k;
                        return (
                          <Pressable
                            key={k}
                            disabled={updatePresenceMutation.isPending}
                            onPress={() => {
                              impactLight();
                              updatePresenceMutation.mutate({ status: k, note: presenceNote });
                            }}
                            style={[
                              styles.presenceChip,
                              {
                                backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                                borderColor: active ? theme.brandPrimary : theme.border,
                              },
                            ]}
                          >
                            <View
                              style={[
                                styles.presenceDot,
                                { backgroundColor: active ? theme.textOnBrand : PRESENCE_META[k].dot },
                              ]}
                            />
                            <AppText variant="micro" color={active ? theme.textOnBrand : theme.textSecondary}>
                              {PRESENCE_META[k].label}
                            </AppText>
                          </Pressable>
                        );
                      })}
                    </View>
                    <AppInput
                      value={presenceNote}
                      onChangeText={setPresenceNote}
                      placeholder="Optional status message (e.g. Back at 3 PM)"
                      autoCapitalize="sentences"
                      returnKeyType="done"
                      onSubmitEditing={() => {
                        updatePresenceMutation.mutate({
                          status: presenceStatus,
                          note: presenceNote,
                        });
                        setEditingPresence(false);
                      }}
                    />
                    <AppButton
                      label={updatePresenceMutation.isPending ? 'Saving Status...' : 'Save Status'}
                      variant="soft"
                      loading={updatePresenceMutation.isPending}
                      onPress={() => {
                        updatePresenceMutation.mutate({
                          status: presenceStatus,
                          note: presenceNote,
                        });
                        setEditingPresence(false);
                      }}
                    />
                    {presenceError ? (
                      <AppText variant="caption" color={theme.danger}>
                        {presenceError}
                      </AppText>
                    ) : null}
                  </View>
                </MotionPresence>

                <View style={styles.heroStatRow}>
                  <View style={styles.heroStatTile}>
                    <AppText variant="micro" color={CallSurfaceTokens.onDarkMuted} numberOfLines={1}>
                      Employee ID
                    </AppText>
                    <AppText variant="captionSemiBold" color={CallSurfaceTokens.onDark} numberOfLines={1}>
                      {user?.employeeCode || 'Assigned'}
                    </AppText>
                  </View>
                  <View style={styles.heroStatTile}>
                    <AppText variant="micro" color={CallSurfaceTokens.onDarkMuted} numberOfLines={1}>
                      Department
                    </AppText>
                    <AppText variant="captionSemiBold" color={CallSurfaceTokens.onDark} numberOfLines={1}>
                      {user?.department || 'General'}
                    </AppText>
                  </View>
                </View>
              </View>
            </StaggerReveal>

            {/* Quick Settings Search */}
            <StaggerReveal index={1}>
              <View style={{ gap: 10 }}>
                <AppInput
                  testID="profile-settings-search"
                  variant="search"
                  value={settingsSearch}
                  onChangeText={setSettingsSearch}
                  placeholder="Search settings, language, security, cache..."
                  clearable
                />
                {settingsSearch.trim().length > 0 ? (
                  <GroupedSection header={`Settings Matches (${filteredSettingsMatches.length})`} disableViewToggle>
                    {filteredSettingsMatches.length === 0 ? (
                      <GroupedRow
                        title="No matching settings found"
                        subtitle="Try language, theme, password, cache, or accessibility"
                        isLast
                      />
                    ) : (
                      filteredSettingsMatches.map((item, idx) => (
                        <GroupedRow
                          key={item.key}
                          title={item.title}
                          onPress={() => {
                            impactLight();
                            setSettingsSearch('');
                            item.onPress();
                          }}
                          showChevron
                          isLast={idx === filteredSettingsMatches.length - 1}
                        />
                      ))
                    )}
                  </GroupedSection>
                ) : null}
              </View>
            </StaggerReveal>

            {/* Quick Account Shortcuts (Cloned MasterHRMS 3D Action Strip) */}
            <StaggerReveal index={1}>
              <MasterHrmsQuickActionRow
                actions={[
                  {
                    key: 'profile',
                    label: 'Profile',
                    asset: 'team',
                    bg: theme.bgBrandSoft,
                    onPress: () => router.push('/sheets/my-profile' as never),
                  },
                  {
                    key: 'id',
                    label: 'Digital ID',
                    asset: 'profile',
                    bg: theme.bgInfoSoft,
                    onPress: () => router.push('/sheets/qr-badge'),
                  },
                  {
                    key: 'offline',
                    label: 'Sync',
                    asset: 'location_routes',
                    bg: theme.bgSuccessSoft,
                    onPress: () => router.push('/offline'),
                  },
                  {
                    key: 'password',
                    label: 'Password',
                    asset: 'mobile_security_lock',
                    bg: theme.bgVioletSoft,
                    onPress: () => router.push('/sheets/change-password' as never),
                  },
                ]}
              />
            </StaggerReveal>

            {/* Workspace Mode Switcher for authorized dual-mode HR/Admin users */}
            <WorkspaceModeSwitcher />

            {/* 2. Primary Workspace Action Banner */}
            <StaggerReveal index={2}>
              <SpringPressable
                accessibilityRole="button"
                onPress={() =>
                  router.push((isHrMode ? '/hr' : '/sheets/profile-change-request') as never)
                }
                pressScale={0.97}
                style={[styles.workspaceBanner, { backgroundColor: theme.brandPrimary }]}
              >
                <MasterHrmsAssetIcon
                  name={isHrMode ? 'business_building' : 'clipboard'}
                  size={22}
                  containerSize={40}
                  backgroundColor={theme.bgSurface}
                  radius={Radius.md}
                />
                <View style={styles.flex}>
                  <AppText variant="bodySemiBold" color={theme.textOnBrand}>
                    {isHrMode ? 'HR Command Hub' : 'Profile Change Requests'}
                  </AppText>
                  <AppText variant="caption" color={theme.textOnBrand} style={styles.bannerSub}>
                    {isHrMode
                      ? 'Manage approvals, employees, payroll & compliance'
                      : 'Update phone, bank details, or personal records'}
                  </AppText>
                </View>
                <AppSymbol name="chevron.right" size={16} color={theme.textOnBrand} weight="semibold" />
              </SpringPressable>
            </StaggerReveal>

            {/* 2b. Phase 3 Workspace Hubs (1:1 Coaching, LMS Learning Plans, Alumni Archive, Apps & Search) */}
            <StaggerReveal index={2}>
              <GroupedSection header="Growth, Archive & Explore" disableViewToggle>
                <GroupedRow
                  title="1:1 Coaching Notes"
                  subtitle="Recurring check-ins, shared agendas & action items"
                  leading={
                    <View style={[styles.rowIcon, { backgroundColor: theme.bgInfoSoft }]}>
                      <AppSymbol name="person.2" size={18} color={theme.accentInfo} weight="semibold" />
                    </View>
                  }
                  onPress={() => router.push('/one-on-ones' as never)}
                  showChevron
                />
                <GroupedRow
                  title="LMS Learning Plans & Quizzes"
                  subtitle="Assigned courses, SCORM progress & quiz certificates"
                  leading={
                    <View style={[styles.rowIcon, { backgroundColor: theme.bgSuccessSoft }]}>
                      <AppSymbol name="graduationcap" size={18} color={theme.success} weight="semibold" />
                    </View>
                  }
                  onPress={() => router.push('/learning-plans' as never)}
                  showChevron
                />
                <GroupedRow
                  title="Read-Only Alumni Archive"
                  subtitle="Historical payslips, Form 16, F&F & relieving letters"
                  leading={
                    <View style={[styles.rowIcon, { backgroundColor: theme.bgWarningSoft }]}>
                      <AppSymbol name="archivebox" size={18} color={theme.warning} weight="semibold" />
                    </View>
                  }
                  onPress={() => router.push('/alumni' as never)}
                  showChevron
                />
                <GroupedRow
                  title="Directory & All Apps"
                  subtitle="Projects, team chat, calendar, mail & HR suites"
                  leading={
                    <View style={[styles.rowIcon, { backgroundColor: theme.bgVioletSoft }]}>
                      <AppSymbol name="safari" size={18} color={theme.accentViolet} weight="semibold" />
                    </View>
                  }
                  onPress={() => router.push('/(tabs)/apps' as never)}
                  showChevron
                />
                <GroupedRow
                  title="Global Search"
                  subtitle="Search people, payslips, pay runs & workspace actions"
                  leading={
                    <View style={[styles.rowIcon, { backgroundColor: theme.bgBrandSoft }]}>
                      <AppSymbol name="magnifyingglass" size={18} color={theme.brandPrimary} weight="semibold" />
                    </View>
                  }
                  onPress={() => router.push('/(tabs)/search' as never)}
                  showChevron
                />
                <GroupedRow
                  title="Saved Bookmarks"
                  subtitle="Pinned feed cards & PEEK gesture shortcuts"
                  leading={
                    <View style={[styles.rowIcon, { backgroundColor: theme.bgInfoSoft }]}>
                      <AppSymbol name="bookmark" size={18} color={theme.accentInfo} weight="semibold" />
                    </View>
                  }
                  onPress={() => router.push('/(tabs)/saved' as never)}
                  showChevron
                  isLast
                />
              </GroupedSection>
            </StaggerReveal>

            {/* 3. Role-Gated Organization / Employee Workspace Section */}
            <StaggerReveal index={3}>
              {isHrMode ? (
                <GroupedSection header="HR & Organization" disableViewToggle>
                  <GroupedRow
                    title="Company Profile"
                    subtitle={tenant.name || 'Organization details'}
                    leading={renderAssetIcon('business_building', theme.bgBrandSoft)}
                    onPress={() => router.push('/talento/company-profile' as never)}
                    showChevron
                  />
                  <GroupedRow
                    title="Work Patterns & Shifts"
                    subtitle="Configured shift schedules"
                    leading={renderAssetIcon('time', theme.bgInfoSoft)}
                    onPress={() => router.push('/talento/work-patterns' as never)}
                    showChevron
                  />
                  {canAccessHrModule(user, 'payroll') ? (
                    <>
                      <GroupedRow
                        title="Salary Components"
                        subtitle="Configured earnings & formulas"
                        leading={renderAssetIcon('salary', theme.bgWarningSoft)}
                        onPress={() => router.push('/talento/salary-rates' as never)}
                        showChevron
                      />
                      <GroupedRow
                        title="Statutory & Tax Components"
                        subtitle="EPF, PT & deduction rules"
                        leading={renderAssetIcon('expense', theme.bgVioletSoft)}
                        onPress={() => router.push('/talento/tax-rates' as never)}
                        showChevron
                      />
                    </>
                  ) : null}
                  <GroupedRow
                    title="HR Documents"
                    subtitle="HR vault, contracts & letters"
                    leading={renderAssetIcon('file_doc', theme.bgBrandSoft)}
                    onPress={() => router.push('/hr/documents' as never)}
                    showChevron
                  />
                  <GroupedRow
                    title="Workspace Administrators"
                    subtitle="HR & Admin role directory"
                    leading={renderAssetIcon('team', theme.bgInfoSoft)}
                    onPress={() => router.push('/talento/manage-admins' as never)}
                    showChevron
                    isLast
                  />
                </GroupedSection>
              ) : (
                <GroupedSection header="My Employment & Records" disableViewToggle>
                  <GroupedRow
                    title="My Profile, Contacts & Bank"
                    subtitle="Update photo, phone, emergency contact & bank details"
                    leading={renderAssetIcon('profile', theme.bgVioletSoft)}
                    onPress={() => router.push('/sheets/my-profile' as never)}
                    showChevron
                  />
                  <GroupedRow
                    title="Work Patterns & Shifts"
                    subtitle="View assigned shift timings & policies"
                    leading={renderAssetIcon('time', theme.bgInfoSoft)}
                    onPress={() => router.push('/talento/work-patterns' as never)}
                    showChevron
                  />
                  <GroupedRow
                    title="My Documents & Contracts"
                    subtitle="Employment vault & policy acknowledgements"
                    leading={renderAssetIcon('file_doc', theme.bgBrandSoft)}
                    onPress={() => router.push('/ess/documents' as never)}
                    showChevron
                  />
                  <GroupedRow
                    title="Profile Change Requests"
                    subtitle="Submit verified phone, address & bank updates"
                    leading={renderAssetIcon('clipboard', theme.bgSuccessSoft)}
                    onPress={() => router.push('/ess/profile-requests' as never)}
                    showChevron
                    isLast
                  />
                </GroupedSection>
              )}
            </StaggerReveal>

            {/* 4. App Preferences & Security */}
            <StaggerReveal index={4}>
              <GroupedSection header="App & Security" disableViewToggle>
                <GroupedRow
                  title="Daily Email Summary"
                  subtitle="Morning email digest for approvals, payroll & shifts"
                  leading={renderAssetIcon('notification', theme.bgWarningSoft)}
                  trailing={
                    <SpringToggle
                      testID="profile-notifications-toggle"
                      accessibilityLabel="Toggle daily email summary"
                      value={digestEnabled}
                      disabled={updateNotifPrefsMutation.isPending}
                      onValueChange={handleToggleDigest}
                    />
                  }
                />
                <GroupedRow
                  title="Push Alerts"
                  subtitle="Deliver live mobile & browser push alerts"
                  leading={renderAssetIcon('notification', theme.bgBrandSoft)}
                  trailing={
                    <SpringToggle
                      testID="profile-channel-push-toggle"
                      accessibilityLabel="Toggle push alerts"
                      value={notifChannels.push}
                      disabled={updateNotifPrefsMutation.isPending}
                      onValueChange={(v) => handleToggleChannel('push', v)}
                    />
                  }
                />
                <GroupedRow
                  title="In-App Alerts"
                  subtitle="Show inbox alerts and in-app banners"
                  leading={renderAssetIcon('notification', theme.bgInfoSoft)}
                  trailing={
                    <SpringToggle
                      testID="profile-channel-inapp-toggle"
                      accessibilityLabel="Toggle in-app alerts"
                      value={notifChannels.inApp}
                      disabled={updateNotifPrefsMutation.isPending}
                      onValueChange={(v) => handleToggleChannel('inApp', v)}
                    />
                  }
                />
                <GroupedRow
                  title="Email Notifications"
                  subtitle="Receive transactional notification emails"
                  leading={renderAssetIcon('terms', theme.bgInfoSoft)}
                  trailing={
                    <SpringToggle
                      testID="profile-channel-email-toggle"
                      accessibilityLabel="Toggle email notifications"
                      value={notifChannels.email}
                      disabled={updateNotifPrefsMutation.isPending}
                      onValueChange={(v) => handleToggleChannel('email', v)}
                    />
                  }
                />
                <GroupedRow
                  title="Quiet Hours (21:00 – 08:00)"
                  subtitle="Silence non-critical push & email alerts overnight"
                  leading={renderAssetIcon('time', theme.bgVioletSoft)}
                  trailing={
                    <SpringToggle
                      testID="profile-quiet-hours-toggle"
                      accessibilityLabel="Toggle notification quiet hours"
                      value={quietHoursEnabled}
                      disabled={updateNotifPrefsMutation.isPending}
                      onValueChange={handleToggleQuietHours}
                    />
                  }
                />
                <GroupedRow
                  title="Notification Channels"
                  subtitle="Fine-tune attendance, leave, payroll & broadcast alerts"
                  leading={renderAssetIcon('notification', theme.bgInfoSoft)}
                  onPress={() => router.push('/talento/notification-prefs' as never)}
                  showChevron
                />
                <GroupedRow
                  title="Biometric App Unlock"
                  subtitle={
                    bioNotice?.text ||
                    (bioCap ? `${bioCap.label} on resume & login` : 'Face ID / Touch ID on resume')
                  }
                  leading={renderAssetIcon(
                    'shield',
                    bioNotice?.tone === 'error' ? theme.bgDangerSoft : theme.bgInfoSoft
                  )}
                  trailing={
                    <SpringToggle
                      testID="profile-biometric-toggle"
                      accessibilityLabel="Toggle biometric app unlock"
                      value={biometricEnabled}
                      disabled={bioBusy}
                      onValueChange={(v) => void handleToggleBiometric(v)}
                    />
                  }
                />
                {biometricEnabled ? (
                  <GroupedRow
                    title={`Lock Now with ${bioCap?.label || (Platform.OS === 'ios' ? 'Face ID' : 'Biometrics')}`}
                    subtitle="Lock workspace immediately & test biometric unlock"
                    leading={renderAssetIcon('mobile_security_lock', theme.bgBrandSoft)}
                    onPress={handleLockWorkspaceNow}
                    showChevron
                  />
                ) : null}
                <GroupedRow
                  title="Preferred Mail Senders & Accounts"
                  subtitle="Manage MasterHRMS Default Mail & connected inboxes"
                  leading={renderAssetIcon('terms', theme.bgInfoSoft)}
                  onPress={() => router.push('/apps/mail' as never)}
                  showChevron
                />
                <GroupedRow
                  title="Two-Factor Authentication (TOTP)"
                  subtitle="Authenticator QR setup, backup codes & 2FA lock"
                  leading={renderAssetIcon('mobile_security_lock', theme.bgSuccessSoft)}
                  onPress={() => router.push('/sheets/two-factor-auth' as never)}
                  showChevron
                />
                <GroupedRow
                  title="Active Devices & Sessions"
                  subtitle="Review signed-in devices & revoke unrecognized sessions"
                  leading={renderAssetIcon('shield', theme.bgBrandSoft)}
                  onPress={() => router.push('/sheets/active-sessions' as never)}
                  showChevron
                />
                <GroupedRow
                  title="Change Password"
                  subtitle="Update account password with email OTP verification"
                  leading={renderAssetIcon('mobile_security_lock', theme.bgVioletSoft)}
                  onPress={() => router.push('/sheets/change-password' as never)}
                  showChevron
                />
                <GroupedRow
                  title="Offline Sync Dashboard"
                  subtitle="Queued offline check-ins & local punch buffer"
                  leading={renderAssetIcon('location_routes', theme.bgSuccessSoft)}
                  onPress={() => router.push('/offline')}
                  showChevron
                />
                <GroupedRow isLast>
                  <View style={styles.themeHeader}>
                    <AnimatedThemeGlyph isDark={isDark} />
                    <View style={styles.flex}>
                      <AppText variant="bodySemiBold">App Appearance</AppText>
                      <AppText variant="caption" color={theme.textSecondary}>
                        {themeMode === 'system'
                          ? `Following System (${isDark ? 'Dark' : 'Light'})`
                          : themeMode === 'dark'
                            ? 'Dark Mode active across workspace'
                            : 'Light Mode active across workspace'}
                      </AppText>
                    </View>
                  </View>
                  <MorphSegmentedControl<ThemeMode>
                    testID="mobile-theme-segmented"
                    options={THEME_SEGMENT_OPTIONS}
                    value={themeMode}
                    onChange={(m) => {
                      void setThemeMode(m);
                    }}
                  />
                </GroupedRow>
              </GroupedSection>
            </StaggerReveal>

            {/* 4b. Display, Language, Accessibility & Storage Sheets */}
            <StaggerReveal index={4}>
              <GroupedSection header="Language, Display & Storage" disableViewToggle>
                <GroupedRow
                  title="App Language"
                  subtitle={currentLanguageLabel}
                  leading={
                    <View style={[styles.rowIcon, { backgroundColor: theme.bgBrandSoft }]}>
                      <AppSymbol name="globe" size={18} color={theme.brandPrimary} weight="semibold" />
                    </View>
                  }
                  onPress={() => {
                    impactLight();
                    setActiveSettingsSheet('language');
                  }}
                  showChevron
                />
                <GroupedRow
                  title="Appearance Sheet"
                  subtitle={`Current: ${themeMode.toUpperCase()}`}
                  leading={
                    <View style={[styles.rowIcon, { backgroundColor: theme.bgVioletSoft }]}>
                      <AppSymbol name={isDark ? 'moon' : 'sun'} size={18} color={theme.accentViolet} weight="semibold" />
                    </View>
                  }
                  onPress={() => {
                    impactLight();
                    setActiveSettingsSheet('appearance');
                  }}
                  showChevron
                />
                <GroupedRow
                  title="Date, Time & Timezone"
                  subtitle={`${dateTimePreviewLabel} · ${settingsPrefs.timeZone}`}
                  leading={
                    <View style={[styles.rowIcon, { backgroundColor: theme.bgInfoSoft }]}>
                      <AppSymbol name="clock" size={18} color={theme.accentInfo} weight="semibold" />
                    </View>
                  }
                  onPress={() => {
                    impactLight();
                    setActiveSettingsSheet('datetime');
                  }}
                  showChevron
                />
                <GroupedRow
                  title="Accessibility & Display"
                  subtitle={`Text: ${settingsPrefs.textScale} · Contrast & touch targets`}
                  leading={
                    <View style={[styles.rowIcon, { backgroundColor: theme.bgSuccessSoft }]}>
                      <AppSymbol name="eye" size={18} color={theme.success} weight="semibold" />
                    </View>
                  }
                  onPress={() => {
                    impactLight();
                    setActiveSettingsSheet('accessibility');
                  }}
                  showChevron
                />
                <GroupedRow
                  title="Clear Local Cache"
                  subtitle="Free query cache, snapshots & local search history"
                  leading={
                    <View style={[styles.rowIcon, { backgroundColor: theme.bgWarningSoft }]}>
                      <AppSymbol name="trash" size={18} color={theme.warning} weight="semibold" />
                    </View>
                  }
                  onPress={() => {
                    impactLight();
                    setActiveSettingsSheet('cache');
                  }}
                  showChevron
                />
                <GroupedRow
                  title="About MasterHRMS"
                  subtitle="Version, DPDP compliance & encryption details"
                  leading={
                    <View style={[styles.rowIcon, { backgroundColor: theme.bgInfoSoft }]}>
                      <AppSymbol name="info.circle" size={18} color={theme.accentInfo} weight="semibold" />
                    </View>
                  }
                  onPress={() => {
                    impactLight();
                    setActiveSettingsSheet('about');
                  }}
                  showChevron
                />
                <GroupedRow
                  title="Account Deactivation Request"
                  subtitle="Submit audited HR offboarding & DPDP erasure inquiry"
                  leading={
                    <View style={[styles.rowIcon, { backgroundColor: theme.bgDangerSoft }]}>
                      <AppSymbol name="exclamationmark.triangle" size={18} color={theme.danger} weight="semibold" />
                    </View>
                  }
                  onPress={() => {
                    impactLight();
                    setActiveSettingsSheet('delete_account');
                  }}
                  showChevron
                  isLast
                />
              </GroupedSection>
            </StaggerReveal>

            {/* 5. Support, Share & Legal */}
            <StaggerReveal index={5}>
              <GroupedSection header="Support & Legal" disableViewToggle>
                {canManageBilling ? (
                  <GroupedRow
                    title="Workspace Plan & Pro Trial"
                    subtitle="3-day free trial, Yearly & Monthly options"
                    leading={renderAssetIcon('shield', theme.bgBrandSoft)}
                    onPress={() => router.push('/paywall' as never)}
                    showChevron
                  />
                ) : null}
                <GroupedRow
                  title="Device Permissions"
                  subtitle="Camera, location, microphone, photos & notifications"
                  leading={renderAssetIcon('shield', theme.bgInfoSoft)}
                  onPress={() => router.push('/permissions' as never)}
                  showChevron
                />
                <GroupedRow
                  title="Share Master HRMS"
                  subtitle="Invite colleagues to download the mobile app"
                  leading={renderAssetIcon('share', theme.bgSuccessSoft)}
                  onPress={() => void handleShareApp()}
                  showChevron
                />
                <GroupedRow
                  title="Report a Bug"
                  subtitle="Submit an issue with safe diagnostics"
                  leading={renderAssetIcon('info', theme.bgWarningSoft)}
                  onPress={() => router.push('/sheets/bug-report' as never)}
                  showChevron
                />
                <GroupedRow
                  title="Help & Support · FAQ"
                  subtitle="Answers, contact support, privacy & terms"
                  leading={renderAssetIcon('terms', theme.bgBrandSoft)}
                  onPress={() => router.push('/talento/help-support' as never)}
                  showChevron
                  isLast
                />
              </GroupedSection>
            </StaggerReveal>

            <StaggerReveal index={6}>
              <AppButton
                testID="profile-logout-btn"
                label="Log Out"
                variant="danger"
                onPress={() => {
                  impactLight();
                  setActiveSettingsSheet('logout');
                }}
                icon={<AppSymbol name="logout" size={18} color={theme.textOnBrand} weight="semibold" />}
              />
            </StaggerReveal>
          </MotionLayoutView>
        </SkeletonCrossfade>
      </LiquidScrollView>
      <LiquidGlassBackdrop />
      <SettingsBottomSheetHost
        activeSheet={activeSettingsSheet}
        onClose={() => setActiveSettingsSheet(null)}
        prefs={settingsPrefs}
        onUpdatePrefs={updateSettingsPrefs}
        themeMode={themeMode}
        onChangeThemeMode={setThemeMode}
        workspaceName={tenant.name || 'MasterHRMS'}
        userEmail={user?.email || ''}
        onConfirmLogout={performSignOut}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    paddingHorizontal: LayoutGrid.gutter,
    paddingTop: 14,
    paddingBottom: 112,
    gap: 24,
  },
  idCard: {
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    gap: 14,
  },
  profileHero: {
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    padding: LayoutGrid.cardPadding,
    gap: 14,
  },
  heroAvatarRing: {
    padding: 3,
    borderRadius: Radius.full,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.45)',
  },
  heroPresencePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 5,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignSelf: 'flex-start',
  },
  heroQrBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroStatRow: {
    flexDirection: 'row',
    gap: 8,
  },
  heroStatTile: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    gap: 2,
  },
  idTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  infoDivider: {
    height: StyleSheet.hairlineWidth,
  },
  infoGrid: {
    width: '100%',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  infoCell: {
    width: '48.4%',
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  infoIconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  workspaceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: Radius.lg,
    borderCurve: 'continuous',
  },
  bannerIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerSub: {
    opacity: 0.86,
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
  },
  themeGlyphBox: {
    width: 36,
    height: 36,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  themeGlyphLayer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentStack: {
    gap: 24,
  },
  presencePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  presenceDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  presenceEditor: {
    padding: 12,
    borderRadius: Radius.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  presenceChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  presenceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  presenceInput: {
    height: 48,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
});
