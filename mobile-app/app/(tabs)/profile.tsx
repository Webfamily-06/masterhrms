import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  CloudOff,
  Fingerprint,
  Globe,
  LogOut,
  Moon,
  QrCode,
  ShieldCheck,
  Sun,
} from 'lucide-react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { AppBadge } from '@/components/ui/badge';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { useAppTheme } from '@/hooks/use-app-theme';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore, WorkerLanguage } from '@/store/app-store';
import { Radius, ThemeMode } from '@/theme/tokens';

const LANGUAGES: { code: WorkerLanguage; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'ta', label: 'தமிழ்' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'te', label: 'తెలుగు' },
  { code: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'ml', label: 'മലയാളം' },
];

export default function ProfileTabScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const user = useAppStore((s) => s.user);
  const tenant = useAppStore((s) => s.tenant);
  const biometricEnabled = useAppStore((s) => s.biometricEnabled);
  const setBiometricEnabled = useAppStore((s) => s.setBiometricEnabled);
  const themeMode = useAppStore((s) => s.themeMode);
  const setThemeMode = useAppStore((s) => s.setThemeMode);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const signOut = useAppStore((s) => s.signOut);

  const [qrOpen, setQrOpen] = useState(false);

  const fullName = user?.fullName || 'Employee';
  const initials = fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join('')
    .toUpperCase();

  const handleSignOut = async () => {
    await hrmsApi.logout().catch(() => ({}));
    await signOut();
    router.replace('/auth/login');
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <OfflineBanner />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        decelerationRate="normal"
        keyboardDismissMode="on-drag"
      >
        <AppText variant="h1">My Profile &amp; Settings</AppText>

        {/* 1. Digital Employee ID Card */}
        <AppCard
          padding={18}
          elevated
          style={[styles.idCard, { backgroundColor: '#0F172A', borderColor: '#1E293B' }]}
        >
          <View style={styles.idTop}>
            <View style={[styles.avatar, { backgroundColor: theme.brandPrimary }]}>
              <AppText variant="h2" color="#FFFFFF">
                {initials || 'EM'}
              </AppText>
            </View>
            <View style={styles.flex}>
              <AppText variant="h3" color="#FFFFFF">
                {fullName}
              </AppText>
              <AppText variant="caption" color="#94A3B8">
                {user?.designation || 'Employee'}
                {user?.department ? ` · ${user.department}` : ''}
              </AppText>
              <AppText variant="micro" color="#FF6B00" selectable>
                {user?.employeeCode ? `${user.employeeCode} · ` : ''}
                {tenant.name}
              </AppText>
            </View>
            <Pressable
              accessibilityLabel="Show Employee QR Badge"
              onPress={() => setQrOpen(true)}
              style={styles.qrBtn}
            >
              <QrCode size={22} color="#FFFFFF" />
            </Pressable>
          </View>

          <View style={styles.idMetaRow}>
            <View style={styles.metaCol}>
              <AppText variant="micro" color="#94A3B8">
                Email
              </AppText>
              <AppText variant="captionSemiBold" color="#FFFFFF" numberOfLines={1} selectable>
                {user?.email || '—'}
              </AppText>
            </View>
            <View style={styles.metaCol}>
              <AppText variant="micro" color="#94A3B8">
                Manager
              </AppText>
              <AppText variant="captionSemiBold" color="#FFFFFF" numberOfLines={1}>
                {user?.managerName || '—'}
              </AppText>
            </View>
          </View>
        </AppCard>

        {/* 2. Security & Biometric Controls */}
        <AppCard padding={16} style={styles.sectionCard}>
          <View style={styles.rowBetween}>
            <View style={styles.rowGap}>
              <Fingerprint size={20} color={theme.accentInfo} />
              <View>
                <AppText variant="bodySemiBold">Biometric App Unlock</AppText>
                <AppText variant="caption" color={theme.textSecondary}>
                  Require Face ID / Fingerprint on resume
                </AppText>
              </View>
            </View>
            <Switch
              value={biometricEnabled}
              onValueChange={(v) => void setBiometricEnabled(v)}
              trackColor={{ false: theme.border, true: theme.brandPrimary }}
            />
          </View>

          <View style={styles.btnPair}>
            <AppButton
              label="Biometric Lock"
              variant="info"
              onPress={() => router.push('/auth/biometric-unlock')}
              style={styles.flex}
            />
            <AppButton
              label="Offline Buffer"
              variant="outline"
              onPress={() => router.push('/offline')}
              icon={<CloudOff size={16} color={theme.textPrimary} />}
              style={styles.flex}
            />
          </View>
        </AppCard>

        {/* 3. Theme Mode Switcher */}
        <AppCard padding={16} style={styles.sectionCard}>
          <View style={styles.rowGap}>
            {theme.mode === 'dark' ? (
              <Moon size={18} color={theme.brandPrimary} />
            ) : (
              <Sun size={18} color={theme.brandPrimary} />
            )}
            <AppText variant="cardTitle">Appearance Theme</AppText>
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
        </AppCard>

        {/* 4. 6-Language Worker Mode */}
        <AppCard padding={16} style={styles.sectionCard}>
          <View style={styles.rowBetween}>
            <View style={styles.rowGap}>
              <Globe size={18} color={theme.success} />
              <AppText variant="cardTitle">Worker Mode (6 Languages)</AppText>
            </View>
            <AppBadge label={language.toUpperCase()} tone="success" />
          </View>
          <View style={styles.langGrid}>
            {LANGUAGES.map((l) => {
              const active = language === l.code;
              return (
                <Pressable
                  key={l.code}
                  onPress={() => {
                    void setLanguage(l.code);
                    void hrmsApi.updateLanguagePreference(l.code).catch(() => {});
                  }}
                  style={[
                    styles.langChip,
                    {
                      backgroundColor: active ? theme.bgSuccessSoft : theme.bgCanvas,
                      borderColor: active ? theme.success : theme.border,
                    },
                  ]}
                >
                  <AppText variant="captionSemiBold" color={active ? theme.success : theme.textPrimary}>
                    {l.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </AppCard>

        {/* 5. Sign Out */}
        <AppButton
          label="Sign Out Securely"
          variant="danger"
          onPress={() => void handleSignOut()}
          icon={<LogOut size={18} color="#FFFFFF" />}
        />
      </ScrollView>

      <Modal visible={qrOpen} transparent animationType="fade" onRequestClose={() => setQrOpen(false)}>
        <View style={[styles.modalScrim, { backgroundColor: theme.scrim }]}>
          <AppCard padding={24} style={styles.qrModal}>
            <ShieldCheck size={36} color={theme.brandPrimary} />
            <AppText variant="h2">{fullName}</AppText>
            <AppText variant="caption" color={theme.textSecondary} selectable>
              {user?.employeeCode || user?.email || 'Employee'} · {tenant.name}
            </AppText>
            <View style={[styles.qrFakeBox, { borderColor: theme.border, backgroundColor: theme.bgCanvas }]}>
              <QrCode size={110} color={theme.textPrimary} />
            </View>
            <AppButton label="Close Badge" variant="primary" onPress={() => setQrOpen(false)} style={styles.fullWidth} />
          </AppCard>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 14,
  },
  idCard: {
    gap: 16,
    borderRadius: Radius.xl,
  },
  idTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  idMetaRow: {
    flexDirection: 'row',
    gap: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  metaCol: { flex: 1, gap: 2 },
  sectionCard: { gap: 12 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rowGap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  btnPair: {
    flexDirection: 'row',
    gap: 10,
  },
  themeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  themeChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  langGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  langChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  modalScrim: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  qrModal: {
    alignItems: 'center',
    gap: 12,
  },
  qrFakeBox: {
    padding: 24,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  fullWidth: { width: '100%' },
});
