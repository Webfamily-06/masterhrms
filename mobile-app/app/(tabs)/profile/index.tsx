import React, { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { Href, Stack, useRouter } from 'expo-router';
import { WorkspaceModeSwitcher } from '@/components/navigation/workspace-mode-switcher';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { LiquidGlassBackdrop } from '@/components/ui/liquid-glass';
import { LiquidScrollView, SpringPressable } from '@/components/ui/motion-primitives';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  type BiometricCapability,
  getBiometricCapabilities,
  promptBiometricUnlock,
} from '@/services/biometric';
import { hrmsApi } from '@/services/hrms-api';
import { setSecureItem, STORAGE_KEYS } from '@/services/storage';
import { useAppStore } from '@/store/app-store';
import { useSheetStore } from '@/store/sheet-store';
import { Radius, ThemeMode } from '@/theme/tokens';
import { impactLight, notifyError, notifySuccess } from '@/utils/haptics';
import { extractAvatarUrl } from '@/utils/media-url';
import { canAccessHrModule } from '@/utils/permissions';
import { isHrUser } from '@/utils/roles';

/**
 * Talento Screens 76–123: Settings, HR Config, Appearance, Security & Help Hub
 */
export default function ProfileSettingsTabScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const user = useAppStore((s) => s.user);
  const tenant = useAppStore((s) => s.tenant);
  const biometricEnabled = useAppStore((s) => s.biometricEnabled);
  const setBiometricEnabled = useAppStore((s) => s.setBiometricEnabled);
  const lockSession = useAppStore((s) => s.lockSession);
  const themeMode = useAppStore((s) => s.themeMode);
  const setThemeMode = useAppStore((s) => s.setThemeMode);
  const signOut = useAppStore((s) => s.signOut);
  const offlineQueueCount = useAppStore((s) => s.offlineQueue.length);
  const setConfirmAction = useSheetStore((s) => s.setConfirmAction);
  const canAccessHr = isHrUser(user);

  const [bioCap, setBioCap] = useState<BiometricCapability | null>(null);
  const [bioBusy, setBioBusy] = useState(false);
  const [bioNotice, setBioNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [presenceStatus, setPresenceStatus] = useState<'available' | 'busy' | 'dnd' | 'break' | 'ooo'>('available');
  const [presenceNote, setPresenceNote] = useState('');
  const [editingPresence, setEditingPresence] = useState(false);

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

  const renderIcon = (symbol: AppSymbolName, bg: typeof theme.bgBrandSoft, fg: typeof theme.brandPrimary) => (
    <View style={[styles.rowIcon, { backgroundColor: bg }]}>
      <AppSymbol name={symbol} size={17} color={fg} weight="semibold" />
    </View>
  );

  return (
    <View style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <Stack.Screen options={{ title: 'Settings' }} />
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
        {/* 1. Reference Editorial Profile & 2-Column Info Grid Card */}
        <AppCard padding={16} style={styles.idCard}>
          <View style={styles.idTop}>
            <Pressable
              accessibilityLabel="Edit My Profile and Photo"
              onPress={() => router.push('/sheets/my-profile' as never)}
            >
              <TalentoAvatar
                name={fullName}
                avatarUrl={user?.avatarUrl ?? extractAvatarUrl(user)}
                size={58}
              />
            </Pressable>
            <View style={styles.flex}>
              <AppText variant="h3" color={theme.textPrimary}>
                {fullName}
              </AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                {user?.designation || 'Employee'}
                {user?.department ? ` · ${user.department}` : ''}
              </AppText>
              <Pressable
                onPress={() => {
                  impactLight();
                  setEditingPresence((v) => !v);
                }}
                style={styles.presencePill}
              >
                <View style={[styles.presenceDot, { backgroundColor: PRESENCE_META[presenceStatus].dot }]} />
                <AppText variant="micro" color={theme.textPrimary} numberOfLines={1}>
                  {PRESENCE_META[presenceStatus].label}
                  {presenceNote.trim() ? ` · ${presenceNote.trim()}` : ' · Set status'}
                </AppText>
              </Pressable>
            </View>
            <SpringPressable
              accessibilityLabel="Show Employee QR Badge"
              onPress={() => router.push('/sheets/qr-badge')}
              pressScale={0.92}
              style={[styles.qrBtn, { backgroundColor: theme.bgBrandSoft }]}
            >
              <AppSymbol name="qrcode" size={20} color={theme.brandPrimary} weight="semibold" />
            </SpringPressable>
          </View>

          {editingPresence ? (
            <View style={[styles.presenceEditor, { backgroundColor: theme.bgCanvas, borderColor: theme.border }]}>
              <View style={styles.presenceChipRow}>
                {(Object.keys(PRESENCE_META) as Array<keyof typeof PRESENCE_META>).map((k) => {
                  const active = presenceStatus === k;
                  return (
                    <Pressable
                      key={k}
                      onPress={() => {
                        impactLight();
                        setPresenceStatus(k);
                      }}
                      style={[
                        styles.presenceChip,
                        {
                          backgroundColor: active ? theme.brandPrimary : theme.bgSurface,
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
              <TextInput
                value={presenceNote}
                onChangeText={setPresenceNote}
                placeholder="Optional status message (e.g. Back at 3 PM)"
                placeholderTextColor={theme.textMuted}
                autoComplete="off"
                textContentType="none"
                autoCapitalize="sentences"
                returnKeyType="done"
                onSubmitEditing={() => setEditingPresence(false)}
                style={[styles.presenceInput, { backgroundColor: theme.bgSurface, borderColor: theme.border, color: theme.textPrimary }]}
              />
            </View>
          ) : null}

          <View style={[styles.infoDivider, { backgroundColor: theme.borderSubtle }]} />

          <View style={styles.infoGrid}>
            <View style={styles.infoCell}>
              <View style={[styles.infoIconBox, { backgroundColor: theme.bgInfoSoft }]}>
                <AppSymbol name="building" size={14} color={theme.accentInfo} weight="semibold" />
              </View>
              <View style={styles.flex}>
                <AppText variant="micro" color={theme.textMuted}>
                  Department
                </AppText>
                <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                  {user?.department || 'General'}
                </AppText>
              </View>
            </View>
            <View style={styles.infoCell}>
              <View style={[styles.infoIconBox, { backgroundColor: theme.bgVioletSoft }]}>
                <AppSymbol name="person.check" size={14} color={theme.accentViolet} weight="semibold" />
              </View>
              <View style={styles.flex}>
                <AppText variant="micro" color={theme.textMuted}>
                  Employee ID
                </AppText>
                <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                  {user?.employeeCode || 'Assigned'}
                </AppText>
              </View>
            </View>
            <View style={styles.infoCell}>
              <View style={[styles.infoIconBox, { backgroundColor: theme.bgSuccessSoft }]}>
                <AppSymbol name="envelope" size={14} color={theme.success} weight="semibold" />
              </View>
              <View style={styles.flex}>
                <AppText variant="micro" color={theme.textMuted}>
                  Work Email
                </AppText>
                <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                  {user?.email || '—'}
                </AppText>
              </View>
            </View>
            <View style={styles.infoCell}>
              <View style={[styles.infoIconBox, { backgroundColor: theme.bgWarningSoft }]}>
                <AppSymbol name="briefcase" size={14} color={theme.warning} weight="semibold" />
              </View>
              <View style={styles.flex}>
                <AppText variant="micro" color={theme.textMuted}>
                  Workspace
                </AppText>
                <AppText variant="captionSemiBold" color={theme.textPrimary} numberOfLines={1}>
                  {tenant.name}
                </AppText>
              </View>
            </View>
          </View>
        </AppCard>

        {/* Workspace Mode Switcher for authorized dual-mode HR/Admin users */}
        <WorkspaceModeSwitcher />

        {/* 2. Primary Workspace Action Banner */}
        <SpringPressable
          accessibilityRole="button"
          onPress={() =>
            router.push((canAccessHr ? '/hr' : '/sheets/profile-change-request') as never)
          }
          pressScale={0.97}
          style={[styles.workspaceBanner, { backgroundColor: theme.brandPrimary }]}
        >
          <View style={[styles.bannerIcon, { backgroundColor: theme.bgSurface }]}>
            <AppSymbol
              name={canAccessHr ? 'building' : 'person.check'}
              size={20}
              color={theme.brandPrimary}
              weight="semibold"
            />
          </View>
          <View style={styles.flex}>
            <AppText variant="bodySemiBold" color={theme.textOnBrand}>
              {canAccessHr ? 'HR Command Hub' : 'Profile Change Requests'}
            </AppText>
            <AppText variant="caption" color={theme.textOnBrand} style={styles.bannerSub}>
              {canAccessHr
                ? 'Manage approvals, employees, payroll & compliance'
                : 'Update phone, bank details, or personal records'}
            </AppText>
          </View>
          <AppSymbol name="chevron.right" size={16} color={theme.textOnBrand} weight="semibold" />
        </SpringPressable>

        {/* 3. Role-Gated Organization / Employee Workspace Section */}
        {canAccessHr ? (
          <GroupedSection header="HR & Organization" disableViewToggle>
            <GroupedRow
              title="Company Profile"
              subtitle={tenant.name || 'Organization details'}
              leading={renderIcon('building', theme.bgBrandSoft, theme.brandPrimary)}
              onPress={() => router.push('/talento/company-profile' as never)}
              showChevron
            />
            <GroupedRow
              title="Work Patterns & Shifts"
              subtitle="Configured shift schedules"
              leading={renderIcon('clock', theme.bgInfoSoft, theme.accentInfo)}
              onPress={() => router.push('/talento/work-patterns' as never)}
              showChevron
            />
            {canAccessHrModule(user, 'payroll') ? (
              <>
                <GroupedRow
                  title="Salary Components"
                  subtitle="Configured earnings & formulas"
                  leading={renderIcon('banknote', theme.bgWarningSoft, theme.warning)}
                  onPress={() => router.push('/talento/salary-rates' as never)}
                  showChevron
                />
                <GroupedRow
                  title="Statutory & Tax Components"
                  subtitle="EPF, PT & deduction rules"
                  leading={renderIcon('receipt', theme.bgVioletSoft, theme.accentViolet)}
                  onPress={() => router.push('/talento/tax-rates' as never)}
                  showChevron
                />
              </>
            ) : null}
            <GroupedRow
              title="HR Documents"
              subtitle="HR vault, contracts & letters"
              leading={renderIcon('folder.lock', theme.bgBrandSoft, theme.brandPrimary)}
              onPress={() => router.push('/hr/documents' as never)}
              showChevron
            />
            <GroupedRow
              title="Workspace Administrators"
              subtitle="HR & Admin role directory"
              leading={renderIcon('person.check', theme.bgInfoSoft, theme.accentInfo)}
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
              leading={renderIcon('person.text.rectangle', theme.bgVioletSoft, theme.accentViolet)}
              onPress={() => router.push('/sheets/my-profile' as never)}
              showChevron
            />
            <GroupedRow
              title="Work Patterns & Shifts"
              subtitle="View assigned shift timings & policies"
              leading={renderIcon('clock', theme.bgInfoSoft, theme.accentInfo)}
              onPress={() => router.push('/talento/work-patterns' as never)}
              showChevron
            />
            <GroupedRow
              title="My Documents & Contracts"
              subtitle="Employment vault & policy acknowledgements"
              leading={renderIcon('folder.lock', theme.bgBrandSoft, theme.brandPrimary)}
              onPress={() => router.push('/ess/documents' as never)}
              showChevron
            />
            <GroupedRow
              title="Profile Change Requests"
              subtitle="Submit verified phone, address & bank updates"
              leading={renderIcon('person.check', theme.bgSuccessSoft, theme.success)}
              onPress={() => router.push('/ess/profile-requests' as never)}
              showChevron
              isLast
            />
          </GroupedSection>
        )}

        {/* 4. Talento App Preferences & Security (Screens 107–117) */}
        <GroupedSection header="App & Security" disableViewToggle>
          <GroupedRow
            title="Notification Settings"
            subtitle="Attendance, leave, payroll & broadcast alerts"
            leading={renderIcon('bell', theme.bgWarningSoft, theme.warning)}
            onPress={() => router.push('/talento/notification-prefs' as never)}
            showChevron
          />
          <GroupedRow
            title="Biometric App Unlock"
            subtitle={
              bioNotice?.text ||
              (bioCap ? `${bioCap.label} on resume & login` : 'Face ID / Touch ID on resume')
            }
            leading={renderIcon(
              bioCap?.hasFaceId ? 'faceid' : 'touchid',
              bioNotice?.tone === 'error' ? theme.bgDangerSoft : theme.bgInfoSoft,
              bioNotice?.tone === 'error' ? theme.danger : theme.accentInfo
            )}
            trailing={
              <Switch
                value={biometricEnabled}
                disabled={bioBusy}
                onValueChange={(v) => void handleToggleBiometric(v)}
                trackColor={{ false: theme.border, true: theme.brandPrimary }}
              />
            }
          />
          {biometricEnabled ? (
            <GroupedRow
              title={`Lock Now with ${bioCap?.label || (Platform.OS === 'ios' ? 'Face ID' : 'Biometrics')}`}
              subtitle="Lock workspace immediately & test biometric unlock"
              leading={renderIcon('lock', theme.bgBrandSoft, theme.brandPrimary)}
              onPress={handleLockWorkspaceNow}
              showChevron
            />
          ) : null}
          <GroupedRow
            title="Change Password"
            subtitle="Update account password with email OTP verification"
            leading={renderIcon('key', theme.bgVioletSoft, theme.accentViolet)}
            onPress={() => router.push('/sheets/change-password' as never)}
            showChevron
          />
          <GroupedRow
            title="Offline Punch Buffer"
            subtitle="Queued offline check-ins & sync"
            leading={renderIcon('icloud.slash', theme.bgSuccessSoft, theme.success)}
            onPress={() => router.push('/offline')}
            showChevron
          />
          <GroupedRow isLast>
            <View style={styles.themeHeader}>
              {renderIcon(theme.mode === 'dark' ? 'moon' : 'sun', theme.bgBrandSoft, theme.brandPrimary)}
              <View style={styles.flex}>
                <AppText variant="bodySemiBold">App Appearance</AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  Switch between Talento Light, Dark & System
                </AppText>
              </View>
            </View>
            <View style={styles.themeRow}>
              {(['light', 'dark', 'system'] as ThemeMode[]).map((m) => {
                const active = themeMode === m;
                return (
                  <Pressable
                    key={m}
                    onPress={() => void setThemeMode(m)}
                    style={[
                      styles.themeChip,
                      {
                        backgroundColor: active ? theme.brandPrimary : theme.bgCanvas,
                        borderColor: active ? theme.brandPrimary : theme.border,
                      },
                    ]}
                  >
                    <AppText variant="captionSemiBold" color={active ? theme.textOnBrand : theme.textPrimary}>
                      {m.toUpperCase()}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </GroupedRow>
        </GroupedSection>

        {/* 5. Talento Help & Support (Screens 118–123) */}
        <GroupedSection header="Support & Legal" disableViewToggle>
          <GroupedRow
            title="Device Permissions"
            subtitle="Camera, location, microphone, photos & notifications"
            leading={renderIcon('shield.checkmark', theme.bgInfoSoft, theme.accentInfo)}
            onPress={() => router.push('/permissions' as never)}
            showChevron
          />
          <GroupedRow
            title="Report a Bug"
            subtitle="Submit an issue with safe diagnostics"
            leading={renderIcon('exclamationmark.triangle', theme.bgWarningSoft, theme.warning)}
            onPress={() => router.push('/sheets/bug-report' as never)}
            showChevron
          />
          <GroupedRow
            title="Help & Support · FAQ"
            subtitle="Answers, contact support, privacy & terms"
            leading={renderIcon('lifepreserver', theme.bgBrandSoft, theme.brandPrimary)}
            onPress={() => router.push('/talento/help-support' as never)}
            showChevron
            isLast
          />
        </GroupedSection>

        <AppButton
          testID="profile-logout-btn"
          label="Log Out"
          variant="danger"
          onPress={handleSignOutPress}
          icon={<AppSymbol name="logout" size={18} color={theme.textOnBrand} weight="semibold" />}
        />
      </LiquidScrollView>
      <LiquidGlassBackdrop />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 110,
    gap: 14,
  },
  idCard: {
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    gap: 14,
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
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
    columnGap: 10,
  },
  infoCell: {
    width: '48%',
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
    width: 42,
    height: 42,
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
    marginBottom: 8,
  },
  themeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  themeChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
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
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
  },
  presenceInput: {
    height: 40,
    borderRadius: Radius.sm,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 14,
  },
});
