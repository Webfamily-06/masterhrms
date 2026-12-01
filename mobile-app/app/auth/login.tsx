import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Building2,
  Eye,
  EyeOff,
  Fingerprint,
  Lock,
  Mail,
} from 'lucide-react-native';
import { AppButton } from '@/components/ui/app-button';
import { AppCard } from '@/components/ui/app-card';
import { AppText } from '@/components/ui/app-text';
import { BrandLogo } from '@/components/ui/brand-logo';
import { useAppTheme } from '@/hooks/use-app-theme';
import { getApiBaseUrl, setRuntimeApiOrigin } from '@/services/env';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { Radius } from '@/theme/tokens';

export default function LoginScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const tenant = useAppStore((s) => s.tenant);
  const setTenant = useAppStore((s) => s.setTenant);
  const setMfaPending = useAppStore((s) => s.setMfaPending);
  const setSession = useAppStore((s) => s.setSession);

  const [workspaceSlug, setWorkspaceSlug] = useState(tenant.slug || '');
  const [editingWorkspace, setEditingWorkspace] = useState(false);
  const [apiServerUrl, setApiServerUrl] = useState(getApiBaseUrl());
  const [editingServer, setEditingServer] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleResolveTenant = async () => {
    setErrorMsg(null);
    const clean = workspaceSlug.trim().toLowerCase();
    if (!clean) {
      setEditingWorkspace(false);
      return;
    }
    try {
      const info = await hrmsApi.resolveTenant(clean);
      await setTenant(info);
      setEditingWorkspace(false);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to resolve workspace.');
    }
  };

  const handleSaveServerUrl = () => {
    setRuntimeApiOrigin(apiServerUrl.trim() || null);
    setEditingServer(false);
  };

  const handleSignIn = async () => {
    setErrorMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg('Please enter your work email and password.');
      return;
    }

    setLoading(true);
    try {
      const res = await hrmsApi.login(email, password, workspaceSlug.trim() || undefined);

      if (res.requires2FA) {
        setMfaPending({
          mfaToken: String(res.mfaToken || ''),
          email: String(res.email || email),
          maskedEmail: String(res.maskedEmail || email),
          twoFactorMethod: res.twoFactorMethod === 'TOTP' ? 'TOTP' : 'EMAIL_OTP',
          isSetup: Boolean(res.isSetup),
        });
        router.push('/auth/otp');
        return;
      }

      const token = String(res.token || '');
      if (!token) {
        throw new Error('Authentication did not return a session token.');
      }

      const user = hrmsApi.mapLoginUser(res, email);
      if (user.roles.some((r) => r.toLowerCase() === 'super_admin')) {
        throw new Error('Super Admin accounts cannot sign into the Employee Mobile App.');
      }

      await setSession({
        token,
        refreshToken: typeof res.refreshToken === 'string' ? res.refreshToken : undefined,
        sessionId: typeof res.sessionId === 'string' ? res.sessionId : undefined,
        user,
      });
      router.replace('/loading');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bgCanvas }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Workspace Selector Pill */}
          <AppCard padding={12} style={styles.wsCard}>
            {editingWorkspace ? (
              <View style={styles.wsEditRow}>
                <TextInput
                  value={workspaceSlug}
                  onChangeText={setWorkspaceSlug}
                  placeholder="company-slug"
                  placeholderTextColor={theme.textMuted}
                  autoCapitalize="none"
                  style={[
                    styles.wsInput,
                    { color: theme.textPrimary, borderColor: theme.accentInfo },
                  ]}
                />
                <Pressable
                  onPress={() => void handleResolveTenant()}
                  style={[styles.wsSaveBtn, { backgroundColor: theme.accentInfo }]}
                >
                  <AppText variant="captionSemiBold" color="#FFFFFF">
                    Resolve
                  </AppText>
                </Pressable>
              </View>
            ) : (
              <View style={styles.wsRow}>
                <View style={styles.wsLeft}>
                  <Building2 size={16} color={tenant.resolved ? theme.success : theme.textMuted} />
                  <AppText variant="captionSemiBold">
                    {tenant.slug ? `${tenant.slug}.masterhrms.com` : 'Default Tenant Workspace'}
                  </AppText>
                </View>
                <Pressable onPress={() => setEditingWorkspace(true)} hitSlop={8}>
                  <AppText variant="captionSemiBold" color={theme.accentInfo}>
                    Set Workspace
                  </AppText>
                </Pressable>
              </View>
            )}
          </AppCard>

          {/* Header */}
          <View style={styles.header}>
            <BrandLogo size={50} />
            <View style={styles.headerText}>
              <AppText variant="h1">Sign In to {tenant.name}</AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                Employee Self-Service Portal
              </AppText>
            </View>
          </View>

          {/* Error Banner */}
          {errorMsg ? (
            <View
              style={[
                styles.errorBox,
                { backgroundColor: theme.bgDangerSoft, borderColor: theme.danger },
              ]}
            >
              <AppText variant="captionSemiBold" color={theme.danger} selectable>
                {errorMsg}
              </AppText>
            </View>
          ) : null}

          {/* Login Form */}
          <AppCard padding={18} style={styles.formCard}>
            <View style={styles.field}>
              <AppText variant="captionSemiBold">Work Email</AppText>
              <View
                style={[
                  styles.inputWrap,
                  { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                ]}
              >
                <Mail size={18} color={theme.textMuted} />
                <TextInput
                  testID="login-email-input"
                  value={email}
                  onChangeText={setEmail}
                  placeholder="Enter your work email"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  style={[styles.input, { color: theme.textPrimary }]}
                />
              </View>
            </View>

            <View style={styles.field}>
              <View style={styles.labelRow}>
                <AppText variant="captionSemiBold">Password</AppText>
                <Pressable onPress={() => router.push('/auth/forgot-password')} hitSlop={8}>
                  <AppText variant="captionSemiBold" color={theme.accentInfo}>
                    Forgot Password?
                  </AppText>
                </Pressable>
              </View>
              <View
                style={[
                  styles.inputWrap,
                  { backgroundColor: theme.bgCanvas, borderColor: theme.border },
                ]}
              >
                <Lock size={18} color={theme.textMuted} />
                <TextInput
                  testID="login-password-input"
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Enter your password"
                  placeholderTextColor={theme.textMuted}
                  secureTextEntry={!showPassword}
                  autoComplete="password"
                  style={[styles.input, { color: theme.textPrimary }]}
                />
                <Pressable onPress={() => setShowPassword((s) => !s)} hitSlop={8}>
                  {showPassword ? (
                    <EyeOff size={18} color={theme.textMuted} />
                  ) : (
                    <Eye size={18} color={theme.textMuted} />
                  )}
                </Pressable>
              </View>
            </View>

            <AppButton
              testID="login-submit-btn"
              label="Sign In"
              variant="primary"
              loading={loading}
              onPress={() => void handleSignIn()}
            />
          </AppCard>

          {/* Biometric Unlock Link */}
          <Pressable
            onPress={() => router.push('/auth/biometric-unlock')}
            style={[
              styles.bioCard,
              { backgroundColor: theme.bgInfoSoft, borderColor: theme.accentInfo },
            ]}
          >
            <View style={[styles.bioIcon, { backgroundColor: theme.accentInfo }]}>
              <Fingerprint size={22} color="#FFFFFF" />
            </View>
            <View style={styles.bioCopy}>
              <AppText variant="bodySemiBold">Biometric Quick Unlock</AppText>
              <AppText variant="caption" color={theme.textSecondary}>
                Unlock an existing signed-in device session
              </AppText>
            </View>
          </Pressable>

          {/* Server Endpoint Configuration */}
          <AppCard padding={12} style={styles.wsCard}>
            {editingServer ? (
              <View style={styles.wsEditRow}>
                <TextInput
                  value={apiServerUrl}
                  onChangeText={setApiServerUrl}
                  placeholder="https://www.masterhrms.com"
                  placeholderTextColor={theme.textMuted}
                  autoCapitalize="none"
                  style={[
                    styles.wsInput,
                    { color: theme.textPrimary, borderColor: theme.accentInfo },
                  ]}
                />
                <Pressable
                  onPress={handleSaveServerUrl}
                  style={[styles.wsSaveBtn, { backgroundColor: theme.brandPrimary }]}
                >
                  <AppText variant="captionSemiBold" color="#FFFFFF">
                    Save
                  </AppText>
                </Pressable>
              </View>
            ) : (
              <View style={styles.wsRow}>
                <AppText variant="micro" color={theme.textMuted} numberOfLines={1} style={styles.flex}>
                  API: {apiServerUrl}
                </AppText>
                <Pressable onPress={() => setEditingServer(true)} hitSlop={8}>
                  <AppText variant="micro" color={theme.accentInfo}>
                    Configure API
                  </AppText>
                </Pressable>
              </View>
            )}
          </AppCard>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 16,
  },
  wsCard: {
    borderRadius: Radius.md,
  },
  wsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  wsLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  wsEditRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  wsInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
  },
  wsSaveBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radius.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  errorBox: {
    borderRadius: Radius.md,
    borderWidth: 1,
    padding: 12,
  },
  formCard: {
    gap: 14,
    borderRadius: Radius.xl,
  },
  field: {
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  inputWrap: {
    height: 48,
    borderRadius: Radius.md,
    borderWidth: 1.2,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  input: {
    flex: 1,
    fontSize: 14,
    height: '100%',
  },
  bioCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: Radius.lg,
    borderWidth: 1,
  },
  bioIcon: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bioCopy: {
    flex: 1,
    gap: 2,
  },
});
