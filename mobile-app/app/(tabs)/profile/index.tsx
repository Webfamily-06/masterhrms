import React from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { TalentoAvatar } from '@/components/talento/talento-primitives';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppSymbol, type AppSymbolName } from '@/components/ui/app-symbol';
import { AppText } from '@/components/ui/app-text';
import { HeaderToolbar } from '@/components/ui/header-toolbar';
import { GroupedRow, GroupedSection } from '@/components/ui/grouped-section';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius, ThemeMode } from '@/theme/tokens';
import { extractAvatarUrl } from '@/utils/media-url';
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
  const themeMode = useAppStore((s) => s.themeMode);
  const setThemeMode = useAppStore((s) => s.setThemeMode);
  const signOut = useAppStore((s) => s.signOut);
  const canAccessHr = isHrUser(user);

  const fullName = user?.fullName || 'Employee';

  const handleSignOut = async () => {
    await hrmsApi.logout().catch(() => ({}));
    await signOut();
    router.replace('/auth/login');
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
      <OfflineBanner />

      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Talento Profile & Digital ID Card */}
        <AppCard padding={16} style={styles.idCard}>
          <View style={styles.idTop}>
            <TalentoAvatar
              name={fullName}
              avatarUrl={user?.avatarUrl ?? extractAvatarUrl(user)}
              size={56}
            />
            <View style={styles.flex}>
              <AppText variant="h3" color={theme.textPrimary}>
                {fullName}
              </AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                {user?.designation || 'Employee'}
                {user?.department ? ` · ${user.department}` : ''}
              </AppText>
              <AppText variant="micro" color={theme.brandPrimary} selectable>
                {user?.employeeCode ? `${user.employeeCode} · ` : ''}
                {tenant.name}
              </AppText>
            </View>
            <Pressable
              accessibilityLabel="Show Employee QR Badge"
              onPress={() => router.push('/sheets/qr-badge')}
              style={[styles.qrBtn, { backgroundColor: theme.bgBrandSoft }]}
            >
              <AppSymbol name="qrcode" size={20} color={theme.brandPrimary} weight="semibold" />
            </Pressable>
          </View>
        </AppCard>

        {/* 2. Talento Indigo Workspace Banner (Screen 76–77) */}
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push((canAccessHr ? '/hr' : '/ess/profile-requests') as never)}
          style={[styles.workspaceBanner, { backgroundColor: theme.brandPrimary }]}
        >
          <View style={styles.bannerIcon}>
            <AppSymbol name={canAccessHr ? 'building' : 'person.check'} size={20} color="#6C61FE" weight="semibold" />
          </View>
          <View style={styles.flex}>
            <AppText variant="bodySemiBold" color="#FFFFFF">
              {canAccessHr ? 'HR Command Hub' : 'Profile Change Requests'}
            </AppText>
            <AppText variant="caption" color="rgba(255,255,255,0.86)">
              {canAccessHr
                ? 'Manage approvals, employees, payroll & compliance'
                : 'Update phone, bank details, or personal records'}
            </AppText>
          </View>
          <AppSymbol name="chevron.right" size={16} color="#FFFFFF" weight="semibold" />
        </Pressable>

        {/* 3. Talento HR & Organization Configuration (Screens 82–106) */}
        <GroupedSection header="HR & Organization">
          <GroupedRow
            title="Company Profile"
            subtitle={tenant.name || 'Organization details'}
            leading={renderIcon('building', theme.bgBrandSoft, theme.brandPrimary)}
            onPress={() => router.push('/talento/company-profile' as never)}
            showChevron
          />
          <GroupedRow
            title="Work Patterns"
            subtitle="Shifts, office & flexible schedules"
            leading={renderIcon('clock', theme.bgInfoSoft, theme.accentInfo)}
            onPress={() => router.push('/talento/work-patterns' as never)}
            showChevron
          />
          <GroupedRow
            title="Workday Schedule"
            subtitle="Mon–Sun active working days"
            leading={renderIcon('calendar', theme.bgSuccessSoft, theme.success)}
            onPress={() => router.push('/talento/workday-schedule' as never)}
            showChevron
          />
          <GroupedRow
            title="Manage Salary Rates"
            subtitle="Base pay, HRA & overtime multipliers"
            leading={renderIcon('banknote', theme.bgWarningSoft, theme.warning)}
            onPress={() => router.push('/talento/salary-rates' as never)}
            showChevron
          />
          <GroupedRow
            title="Manage Tax Rates"
            subtitle="EPF, PT & income tax slab rules"
            leading={renderIcon('receipt', theme.bgVioletSoft, theme.accentViolet)}
            onPress={() => router.push('/talento/tax-rates' as never)}
            showChevron
          />
          <GroupedRow
            title="Manage Documents"
            subtitle="HR vault, contracts & acknowledgements"
            leading={renderIcon('folder.lock', theme.bgBrandSoft, theme.brandPrimary)}
            onPress={() => router.push((canAccessHr ? '/hr/documents' : '/ess/documents') as never)}
            showChevron
          />
          <GroupedRow
            title={canAccessHr ? 'Manage Admins' : 'Profile Change Requests'}
            subtitle={canAccessHr ? 'Workspace roles & HR admins' : 'Submit personal record updates'}
            leading={renderIcon('person.check', theme.bgInfoSoft, theme.accentInfo)}
            onPress={() =>
              router.push((canAccessHr ? '/talento/manage-admins' : '/ess/profile-requests') as never)
            }
            showChevron
            isLast
          />
        </GroupedSection>

        {/* 4. Talento App Preferences & Security (Screens 107–117) */}
        <GroupedSection header="App & Security">
          <GroupedRow
            title="Notification Settings"
            subtitle="Attendance, leave, payroll & broadcast alerts"
            leading={renderIcon('bell', theme.bgWarningSoft, theme.warning)}
            onPress={() => router.push('/talento/notification-prefs' as never)}
            showChevron
          />
          <GroupedRow
            title="Biometric App Unlock"
            subtitle="Face ID / Fingerprint on resume"
            leading={renderIcon('touchid', theme.bgInfoSoft, theme.accentInfo)}
            trailing={
              <Switch
                value={biometricEnabled}
                onValueChange={(v) => void setBiometricEnabled(v)}
                trackColor={{ false: theme.border, true: theme.brandPrimary }}
              />
            }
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
                    <AppText variant="captionSemiBold" color={active ? '#FFFFFF' : theme.textPrimary}>
                      {m.toUpperCase()}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </GroupedRow>
        </GroupedSection>

        {/* 5. Talento Help & Support (Screens 118–123) */}
        <GroupedSection header="Support & Legal">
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
          label="Log Out"
          variant="danger"
          onPress={() => void handleSignOut()}
          icon={<AppSymbol name="logout" size={18} color="#FFFFFF" weight="semibold" />}
        />
      </ScrollView>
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
  },
  idTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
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
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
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
});
