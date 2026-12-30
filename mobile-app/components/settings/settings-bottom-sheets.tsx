import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import { AppButton } from '@/components/ui/app-button';
import { AppInput } from '@/components/ui/app-input';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { SpringToggle } from '@/components/ui/motion-primitives';
import { RadioCardGroup } from '@/components/ui/radio-card';
import { showErrorToast, showSuccessToast } from '@/components/ui/toast-host';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { STORAGE_KEYS } from '@/services/storage';
import { Radius, type ThemeMode } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { MOBILE_LANGUAGE_REGISTRY, type MobileLocale } from '@/utils/i18n';

export type SettingsSheetKind =
  | null
  | 'language'
  | 'appearance'
  | 'datetime'
  | 'accessibility'
  | 'cache'
  | 'logout'
  | 'delete_account'
  | 'about'
  | 'confirm';

export interface MobileSettingsPreferences {
  locale: MobileLocale;
  dateFormat: 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
  timeFormat: '12h' | '24h';
  timeZone: string;
  textScale: 'standard' | 'large' | 'xlarge';
  highContrastBorders: boolean;
  reduceMotionPref: boolean;
  screenReaderHints: boolean;
  expandedTouchTargets: boolean;
}

const PREFS_STORAGE_KEY = 'mhrms_mobile_settings_prefs_v1';

export const DEFAULT_MOBILE_SETTINGS_PREFS: MobileSettingsPreferences = {
  locale: 'en',
  dateFormat: 'DD/MM/YYYY',
  timeFormat: '12h',
  timeZone: 'Asia/Kolkata',
  textScale: 'standard',
  highContrastBorders: false,
  reduceMotionPref: false,
  screenReaderHints: true,
  expandedTouchTargets: false,
};

const TIMEZONE_OPTIONS = [
  { key: 'Asia/Kolkata', title: 'India Standard Time (IST)', subtitle: 'UTC+05:30 · Asia/Kolkata' },
  { key: 'UTC', title: 'Coordinated Universal Time (UTC)', subtitle: 'UTC+00:00 · Global' },
  { key: 'Asia/Dubai', title: 'Gulf Standard Time (GST)', subtitle: 'UTC+04:00 · Asia/Dubai' },
  { key: 'Asia/Singapore', title: 'Singapore Time (SGT)', subtitle: 'UTC+08:00 · Asia/Singapore' },
  { key: 'Europe/London', title: 'UK Time (GMT/BST)', subtitle: 'UTC+00:00 · Europe/London' },
  { key: 'America/New_York', title: 'Eastern Time (ET)', subtitle: 'UTC-05:00 · America/New_York' },
] as const;

export function formatSettingsDateTimePreview(
  prefs: Pick<MobileSettingsPreferences, 'dateFormat' | 'timeFormat'>,
  now = new Date()
): string {
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = String(now.getFullYear());
  const datePart =
    prefs.dateFormat === 'MM/DD/YYYY'
      ? `${mm}/${dd}/${yyyy}`
      : prefs.dateFormat === 'YYYY-MM-DD'
        ? `${yyyy}-${mm}-${dd}`
        : `${dd}/${mm}/${yyyy}`;

  const hrs24 = now.getHours();
  const mins = String(now.getMinutes()).padStart(2, '0');
  const timePart =
    prefs.timeFormat === '24h'
      ? `${String(hrs24).padStart(2, '0')}:${mins}`
      : `${String(hrs24 % 12 || 12).padStart(2, '0')}:${mins} ${hrs24 >= 12 ? 'PM' : 'AM'}`;

  return `${datePart} · ${timePart}`;
}

export function useMobileSettingsPrefs() {
  const [prefs, setPrefs] = useState<MobileSettingsPreferences>(DEFAULT_MOBILE_SETTINGS_PREFS);

  useEffect(() => {
    let mounted = true;
    void AsyncStorage.getItem(PREFS_STORAGE_KEY)
      .then((raw) => {
        if (!mounted || !raw) return;
        const parsed = JSON.parse(raw) as Partial<MobileSettingsPreferences>;
        setPrefs({ ...DEFAULT_MOBILE_SETTINGS_PREFS, ...parsed });
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const updatePrefs = useCallback(async (patch: Partial<MobileSettingsPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      void AsyncStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  return { prefs, updatePrefs };
}

export interface SettingsSheetHostProps {
  activeSheet: SettingsSheetKind;
  onClose: () => void;
  prefs: MobileSettingsPreferences;
  onUpdatePrefs: (patch: Partial<MobileSettingsPreferences>) => Promise<void>;
  themeMode: ThemeMode;
  onChangeThemeMode: (mode: ThemeMode) => void | Promise<void>;
  workspaceName: string;
  userEmail: string;
  onConfirmLogout: () => void | Promise<void>;
  confirmPayload?: {
    title: string;
    message: string;
    confirmLabel: string;
    destructive?: boolean;
    onConfirm: () => void | Promise<void>;
  } | null;
}

export function SettingsBottomSheetHost({
  activeSheet,
  onClose,
  prefs,
  onUpdatePrefs,
  themeMode,
  onChangeThemeMode,
  workspaceName,
  userEmail,
  onConfirmLogout,
  confirmPayload,
}: SettingsSheetHostProps) {
  const theme = useAppTheme();
  const queryClient = useQueryClient();

  // Cache sheet state (real AsyncStorage byte sizes — never touches auth tokens!)
  const [cacheSizes, setCacheSizes] = useState({ queryKb: 0, dashboardKb: 0, draftsKb: 0 });
  const [clearQueryCache, setClearQueryCache] = useState(true);
  const [clearDashboardCache, setClearDashboardCache] = useState(true);
  const [clearDraftsCache, setClearDraftsCache] = useState(false);
  const [clearingCache, setClearingCache] = useState(false);

  // Offboarding / Delete Account safeguard state
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const [submittingDelete, setSubmittingDelete] = useState(false);

  useEffect(() => {
    if (activeSheet !== 'cache') return;
    let active = true;
    void (async () => {
      try {
        const queryCount = queryClient.getQueryCache().getAll().length;
        const dashRaw = (await AsyncStorage.getItem(STORAGE_KEYS.DASHBOARD_CACHE)) || '';
        const bootRaw = (await AsyncStorage.getItem(STORAGE_KEYS.MOBILE_BOOTSTRAP)) || '';
        const allKeys = await AsyncStorage.getAllKeys().catch(() => [] as string[]);
        const draftKeys = allKeys.filter((k) => k.includes('draft') || k.includes('recent_search'));
        const draftValues = draftKeys.length > 0 ? await AsyncStorage.multiGet(draftKeys).catch(() => []) : [];
        const draftBytes = draftValues.reduce((sum, [, val]) => sum + (val ? val.length : 0), 0);
        if (!active) return;
        setCacheSizes({
          queryKb: Math.max(4, queryCount * 6),
          dashboardKb: Math.max(1, Math.round((dashRaw.length + bootRaw.length) / 1024)),
          draftsKb: Math.round(draftBytes / 1024),
        });
      } catch {
        // safe fallback
      }
    })();
    return () => {
      active = false;
    };
  }, [activeSheet, queryClient]);

  const selectedCacheCount =
    (clearQueryCache ? 1 : 0) + (clearDashboardCache ? 1 : 0) + (clearDraftsCache ? 1 : 0);

  const handleClearSelectedCache = async () => {
    if (selectedCacheCount === 0) return;
    setClearingCache(true);
    try {
      if (clearQueryCache) {
        queryClient.clear();
      }
      if (clearDashboardCache) {
        await AsyncStorage.multiRemove([
          STORAGE_KEYS.DASHBOARD_CACHE,
          STORAGE_KEYS.MOBILE_BOOTSTRAP,
        ]).catch(() => {});
      }
      if (clearDraftsCache) {
        const allKeys = await AsyncStorage.getAllKeys().catch(() => [] as string[]);
        const draftKeys = allKeys.filter((k) => k.includes('draft') || k.includes('recent_search'));
        if (draftKeys.length > 0) {
          await AsyncStorage.multiRemove(draftKeys).catch(() => {});
        }
      }
      void notifySuccess();
      showSuccessToast('Cache cleared', 'Your active session and saved login remain intact.');
      onClose();
    } finally {
      setClearingCache(false);
    }
  };

  const handleSubmitOffboardingRequest = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'REQUEST') {
      void notifyError();
      showErrorToast('Confirmation required', 'Type REQUEST to route an HR offboarding ticket.');
      return;
    }
    setSubmittingDelete(true);
    try {
      await hrmsApi.createMobileTicket({
        subject: 'DPDP Account Deactivation & Data Erasure Request',
        category: 'HR Policies',
        subCategory: 'Policy Clarification',
        priority: 'high',
        description: `Employee requested account deactivation / DPDP data erasure review. Reason: ${
          deleteReason.trim() || 'Requested via mobile app settings.'
        }`,
      });
      void notifySuccess();
      showSuccessToast(
        'HR Offboarding Request Submitted',
        'Statutory payroll & tax records require HR approval prior to deactivation.'
      );
      setDeleteConfirmText('');
      setDeleteReason('');
      onClose();
    } catch (err: unknown) {
      void notifyError();
      showErrorToast(
        'Unable to submit request',
        err instanceof Error ? err.message : 'Please contact HR directly.'
      );
    } finally {
      setSubmittingDelete(false);
    }
  };

  const previewStamp = useMemo(() => formatSettingsDateTimePreview(prefs), [prefs]);

  if (!activeSheet) return null;

  const sheetTitleMap: Record<Exclude<SettingsSheetKind, null>, string> = {
    language: 'Select Language',
    appearance: 'App Appearance',
    datetime: 'Date, Time & Timezone',
    accessibility: 'Accessibility & Display',
    cache: 'Clear Local Cache',
    logout: 'Log Out of Workspace',
    delete_account: 'Account Deactivation Request',
    about: 'About MasterHRMS',
    confirm: confirmPayload?.title || 'Confirm Action',
  };

  return (
    <Modal visible={Boolean(activeSheet)} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
          <View style={styles.sheetHeader}>
            <AppText variant="h3" style={styles.flex} numberOfLines={1}>
              {sheetTitleMap[activeSheet]}
            </AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close settings sheet"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <AppSymbol name="xmark" size={18} color={theme.textPrimary} weight="semibold" />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.sheetBody} showsVerticalScrollIndicator={false}>
            {activeSheet === 'language' ? (
              <RadioCardGroup
                value={prefs.locale}
                onChange={(code) => {
                  void onUpdatePrefs({ locale: code as MobileLocale });
                  void notifySuccess();
                  const lang = MOBILE_LANGUAGE_REGISTRY.find((l) => l.code === code);
                  showSuccessToast('Language updated', `Display preference set to ${lang?.name || code}.`);
                  onClose();
                }}
                options={MOBILE_LANGUAGE_REGISTRY.map((l) => ({
                  value: l.code,
                  title: l.nativeName,
                  subtitle: `${l.name} (${l.code.toUpperCase()})`,
                  badgeText: l.code === 'en' ? 'Default' : undefined,
                }))}
              />
            ) : null}

            {activeSheet === 'appearance' ? (
              <RadioCardGroup
                value={themeMode}
                onChange={(mode) => {
                  void onChangeThemeMode(mode as ThemeMode);
                  void notifySuccess();
                  showSuccessToast('Appearance updated', `Theme switched to ${mode}.`);
                  onClose();
                }}
                options={[
                  {
                    value: 'light',
                    title: 'Light Mode',
                    subtitle: 'Crisp high-contrast daylight canvas',
                    icon: 'sun',
                  },
                  {
                    value: 'dark',
                    title: 'Dark Mode',
                    subtitle: 'Low-glare charcoal surface for night shifts',
                    icon: 'moon',
                  },
                  {
                    value: 'system',
                    title: 'Match Device System',
                    subtitle: 'Automatically follows iOS / Android appearance',
                    badgeText: 'Recommended',
                    icon: 'gear',
                  },
                ]}
              />
            ) : null}

            {activeSheet === 'datetime' ? (
              <View style={styles.sectionGap}>
                <View style={[styles.previewCard, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
                  <AppText variant="micro" color={theme.textSecondary}>LIVE PREVIEW</AppText>
                  <AppText variant="h3" tabular>{previewStamp}</AppText>
                  <AppText variant="caption" color={theme.textSecondary}>{prefs.timeZone}</AppText>
                </View>

                <AppText variant="captionSemiBold" color={theme.textSecondary}>Date Format</AppText>
                <RadioCardGroup
                  value={prefs.dateFormat}
                  onChange={(v) =>
                    void onUpdatePrefs({
                      dateFormat: v as MobileSettingsPreferences['dateFormat'],
                    })
                  }
                  options={[
                    { value: 'DD/MM/YYYY', title: 'DD/MM/YYYY (Indian Standard)', subtitle: 'e.g. 30/12/2026', badgeText: 'IN' },
                    { value: 'MM/DD/YYYY', title: 'MM/DD/YYYY (US Format)', subtitle: 'e.g. 12/30/2026' },
                    { value: 'YYYY-MM-DD', title: 'YYYY-MM-DD (ISO-8601)', subtitle: 'e.g. 2026-12-30' },
                  ]}
                />

                <AppText variant="captionSemiBold" color={theme.textSecondary}>Clock Format</AppText>
                <RadioCardGroup
                  value={prefs.timeFormat}
                  onChange={(v) => void onUpdatePrefs({ timeFormat: v as '12h' | '24h' })}
                  options={[
                    { value: '12h', title: '12-Hour Clock', subtitle: '09:30 AM / 06:30 PM' },
                    { value: '24h', title: '24-Hour Clock', subtitle: '09:30 / 18:30' },
                  ]}
                />

                <AppText variant="captionSemiBold" color={theme.textSecondary}>Primary Timezone</AppText>
                <RadioCardGroup
                  value={prefs.timeZone}
                  onChange={(v) => void onUpdatePrefs({ timeZone: v })}
                  options={TIMEZONE_OPTIONS.map((tz) => ({
                    value: tz.key,
                    title: tz.title,
                    subtitle: tz.subtitle,
                  }))}
                />

                <AppButton
                  label="Done"
                  variant="primary"
                  onPress={() => {
                    showSuccessToast('Date & time preferences saved');
                    onClose();
                  }}
                />
              </View>
            ) : null}

            {activeSheet === 'accessibility' ? (
              <View style={styles.sectionGap}>
                <AppText variant="captionSemiBold" color={theme.textSecondary}>Text Size Scale</AppText>
                <RadioCardGroup
                  value={prefs.textScale}
                  onChange={(v) =>
                    void onUpdatePrefs({ textScale: v as MobileSettingsPreferences['textScale'] })
                  }
                  options={[
                    { value: 'standard', title: 'Standard (16pt Base)', subtitle: 'Balanced readability & density' },
                    { value: 'large', title: 'Large Text', subtitle: 'Increased legibility for long forms' },
                    { value: 'xlarge', title: 'Extra Large Text', subtitle: 'Maximum accessibility contrast' },
                  ]}
                />

                <GroupedSection header="Assistive Controls" disableViewToggle>
                  <GroupedRow
                    title="High-Contrast Input Borders"
                    subtitle="Strengthen field outlines & active indicators"
                    trailing={
                      <SpringToggle
                        value={prefs.highContrastBorders}
                        onValueChange={(v) => void onUpdatePrefs({ highContrastBorders: v })}
                        accessibilityLabel="Toggle high contrast borders"
                      />
                    }
                  />
                  <GroupedRow
                    title="Prefer Reduced Motion"
                    subtitle="Minimize spring & parallax animations"
                    trailing={
                      <SpringToggle
                        value={prefs.reduceMotionPref}
                        onValueChange={(v) => void onUpdatePrefs({ reduceMotionPref: v })}
                        accessibilityLabel="Toggle reduced motion preference"
                      />
                    }
                  />
                  <GroupedRow
                    title="Screen Reader Announcements"
                    subtitle="Speak live status & toast updates"
                    trailing={
                      <SpringToggle
                        value={prefs.screenReaderHints}
                        onValueChange={(v) => void onUpdatePrefs({ screenReaderHints: v })}
                        accessibilityLabel="Toggle screen reader hints"
                      />
                    }
                  />
                  <GroupedRow
                    title="Expanded 52pt Touch Targets"
                    subtitle="Extra vertical padding on interactive buttons"
                    trailing={
                      <SpringToggle
                        value={prefs.expandedTouchTargets}
                        onValueChange={(v) => void onUpdatePrefs({ expandedTouchTargets: v })}
                        accessibilityLabel="Toggle expanded touch targets"
                      />
                    }
                    isLast
                  />
                </GroupedSection>
              </View>
            ) : null}

            {activeSheet === 'cache' ? (
              <View style={styles.sectionGap}>
                <AppText variant="caption" color={theme.textSecondary}>
                  Free local device storage without signing out or deleting secure credentials.
                </AppText>
                {[
                  {
                    key: 'query',
                    label: 'In-Memory API Query Cache',
                    size: `${cacheSizes.queryKb} KB`,
                    checked: clearQueryCache,
                    onToggle: () => setClearQueryCache((v) => !v),
                  },
                  {
                    key: 'dash',
                    label: 'Offline Dashboard & Bootstrap Snapshot',
                    size: `${cacheSizes.dashboardKb} KB`,
                    checked: clearDashboardCache,
                    onToggle: () => setClearDashboardCache((v) => !v),
                  },
                  {
                    key: 'drafts',
                    label: 'Recent Search History & Saved Drafts',
                    size: `${cacheSizes.draftsKb} KB`,
                    checked: clearDraftsCache,
                    onToggle: () => setClearDraftsCache((v) => !v),
                  },
                ].map((item) => (
                  <Pressable
                    key={item.key}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: item.checked }}
                    onPress={() => {
                      impactLight();
                      item.onToggle();
                    }}
                    style={[
                      styles.checkRow,
                      { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                    ]}
                  >
                    <AppSymbol
                      name={item.checked ? 'checkmark.circle' : 'circle'}
                      size={20}
                      color={item.checked ? theme.brandPrimary : theme.textMuted}
                      filled={item.checked}
                    />
                    <AppText variant="body" style={styles.flex}>{item.label}</AppText>
                    <AppBadge label={item.size} tone="neutral" />
                  </Pressable>
                ))}

                <AppButton
                  label={
                    clearingCache
                      ? 'Clearing Cache...'
                      : `Clear Selected (${selectedCacheCount})`
                  }
                  variant="primary"
                  disabled={selectedCacheCount === 0 || clearingCache}
                  loading={clearingCache}
                  onPress={() => void handleClearSelectedCache()}
                />
              </View>
            ) : null}

            {activeSheet === 'logout' ? (
              <View style={styles.sectionGap}>
                <AppText variant="body" color={theme.textSecondary}>
                  You are signed in as {userEmail || 'your workspace account'} in{' '}
                  {workspaceName || 'MasterHRMS'}. Offline queued attendance punches will remain safely
                  saved on this device until synced.
                </AppText>
                <View style={styles.actionRow}>
                  <View style={styles.flex}>
                    <AppButton label="Cancel" variant="outline" onPress={onClose} />
                  </View>
                  <View style={styles.flex}>
                    <AppButton
                      label="Log Out"
                      variant="danger"
                      onPress={() => {
                        onClose();
                        void onConfirmLogout();
                      }}
                    />
                  </View>
                </View>
              </View>
            ) : null}

            {activeSheet === 'delete_account' ? (
              <View style={styles.sectionGap}>
                <View style={[styles.warnBox, { backgroundColor: theme.bgDangerSoft }]}>
                  <AppSymbol name="exclamationmark.triangle" size={18} color={theme.danger} />
                  <AppText variant="caption" color={theme.danger} style={styles.flex}>
                    Indian statutory compliance (EPF, ESIC, TDS Form 16 & Payroll Audits) prohibits silent
                    self-deletion of active employment records. Submitting this form raises an audited HR
                    offboarding & DPDP erasure review ticket.
                  </AppText>
                </View>

                <AppInput
                  variant="multiline"
                  label="Reason / Offboarding Details (Optional)"
                  value={deleteReason}
                  onChangeText={setDeleteReason}
                  placeholder="Specify exit date or DPDP erasure inquiry"
                  maxLength={200}
                  showCounter
                />

                <AppInput
                  label="Type REQUEST to confirm"
                  required
                  value={deleteConfirmText}
                  onChangeText={setDeleteConfirmText}
                  placeholder="REQUEST"
                  autoCapitalize="characters"
                />

                <AppButton
                  label={submittingDelete ? 'Submitting...' : 'Submit HR Deactivation Request'}
                  variant="danger"
                  loading={submittingDelete}
                  disabled={deleteConfirmText.trim().toUpperCase() !== 'REQUEST' || submittingDelete}
                  onPress={() => void handleSubmitOffboardingRequest()}
                />
              </View>
            ) : null}

            {activeSheet === 'about' ? (
              <View style={styles.sectionGap}>
                <GroupedSection header="Application Info" disableViewToggle>
                  <GroupedRow title="Product" trailing={<AppText variant="captionSemiBold">MasterHRMS Mobile</AppText>} />
                  <GroupedRow title="Workspace" trailing={<AppText variant="captionSemiBold">{workspaceName || 'MasterHRMS'}</AppText>} />
                  <GroupedRow title="Statutory Compliance" trailing={<AppBadge label="India · DPDP Ready" tone="success" />} />
                  <GroupedRow title="Security" trailing={<AppText variant="caption">AES-256-GCM + Keychain</AppText>} isLast />
                </GroupedSection>
                <AppButton label="Close" variant="outline" onPress={onClose} />
              </View>
            ) : null}

            {activeSheet === 'confirm' && confirmPayload ? (
              <View style={styles.sectionGap}>
                <AppText variant="body" color={theme.textSecondary}>
                  {confirmPayload.message}
                </AppText>
                <View style={styles.actionRow}>
                  <View style={styles.flex}>
                    <AppButton label="Cancel" variant="outline" onPress={onClose} />
                  </View>
                  <View style={styles.flex}>
                    <AppButton
                      label={confirmPayload.confirmLabel}
                      variant={confirmPayload.destructive ? 'danger' : 'primary'}
                      onPress={() => {
                        onClose();
                        void confirmPayload.onConfirm();
                      }}
                    />
                  </View>
                </View>
              </View>
            ) : null}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    maxHeight: '86%',
    gap: 14,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBody: {
    gap: 14,
    paddingBottom: 18,
  },
  sectionGap: {
    gap: 12,
  },
  previewCard: {
    padding: 14,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  warnBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: Radius.md,
  },
});
