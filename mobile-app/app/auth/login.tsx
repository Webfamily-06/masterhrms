import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import * as WebBrowser from 'expo-web-browser';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';
import { AppInput, COUNTRY_DIAL_CODES } from '@/components/ui/app-input';
import { AppSymbol } from '@/components/ui/app-symbol';
import { AnimatedCtaButton } from '@/components/ui/animated-cta-button';
import { AppText } from '@/components/ui/app-text';
import { BrandLogo } from '@/components/ui/brand-logo';
import { KeyboardAwareScrollView } from '@/components/ui/keyboard-aware-scroll-view';
import { MorphSegmentedControl } from '@/components/ui/motion-primitives';
import { RadioCardGroup } from '@/components/ui/radio-card';
import { useAppTheme } from '@/hooks/use-app-theme';
import {
  BiometricCapability,
  clearBiometricCredentials,
  getBiometricCapabilities,
  promptBiometricUnlock,
  readBiometricCredentials,
  saveBiometricCredentials,
} from '@/services/biometric';
import { openSafeUrl } from '@/utils/external-links';
import { getApiBaseUrl } from '@/services/env';
import { hrmsApi } from '@/services/hrms-api';
import { getSecureItem, setSecureItem, STORAGE_KEYS } from '@/services/storage';
import { useAppStore } from '@/store/app-store';
import { FontFamily, LightTheme, Motion, Radius } from '@/theme/tokens';
import { isSuperAdminUser } from '@/utils/roles';

type SignInMethod = 'apple' | 'google' | 'microsoft' | 'email';

const PRIVACY_POLICY_URL = 'https://www.masterhrms.com/legal/privacy-policy';
const TERMS_OF_SERVICE_URL = 'https://www.masterhrms.com/legal/terms-of-service';

const ORBIT_DOTS = [
  { id: 'dot-accent', color: '#059669', angleDeg: -158, radius: 112, size: 9.5 },
  { id: 'dot-slate-1', color: '#CBD5E1', angleDeg: -36, radius: 147, size: 8 },
  { id: 'dot-slate-2', color: '#94A3B8', angleDeg: 144, radius: 79, size: 8 },
  { id: 'dot-slate-3', color: '#CBD5E1', angleDeg: 54, radius: 79, size: 8 },
] as const;

function AppleGlyph({ color }: { color: string }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path
        fill={color}
        d="M16.37 1.64c0 1.14-.42 2.21-1.18 3.01-.8.85-2.08 1.5-3.25 1.41-.14-1.11.4-2.29 1.15-3.07.82-.85 2.18-1.46 3.28-1.35Zm3.82 16.01c-.56 1.28-.83 1.85-1.56 2.98-1.01 1.55-2.43 3.48-4.2 3.49-1.57.02-1.97-1.02-4.1-.99-2.13.01-2.57 1.01-4.14.99-1.77-.01-3.12-1.76-4.13-3.31-2.83-4.31-3.13-9.37-1.38-12.06 1.24-1.91 3.19-3.03 5.03-3.03 1.87 0 3.05 1.03 4.6 1.03 1.5 0 2.41-1.03 4.58-1.03 1.63 0 3.36.89 4.6 2.43-4.04 2.22-3.38 7.99.7 9.5Z"
      />
    </Svg>
  );
}

function GoogleGlyph() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
      />
      <Path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3a7.17 7.17 0 0 1-10.67-3.77H1.39v3.09A12 12 0 0 0 12 24Z"
      />
      <Path
        fill="#FBBC05"
        d="M5.39 14.32A7.21 7.21 0 0 1 5.01 12c0-.81.14-1.59.38-2.32V6.59H1.39A12 12 0 0 0 0 12c0 1.94.46 3.77 1.39 5.41l4-3.09Z"
      />
      <Path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.59 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.39 6.59l4 3.09A7.15 7.15 0 0 1 12 4.75Z"
      />
    </Svg>
  );
}

function MicrosoftGlyph() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Rect x={1} y={1} width={10} height={10} fill="#F25022" />
      <Rect x={13} y={1} width={10} height={10} fill="#7FBA00" />
      <Rect x={1} y={13} width={10} height={10} fill="#00A4EF" />
      <Rect x={13} y={13} width={10} height={10} fill="#FFB900" />
    </Svg>
  );
}

function LastUsedBadge({ dark = false }: { dark?: boolean }) {
  const theme = useAppTheme();
  return (
    <View
      testID="last-used-badge"
      style={[
        styles.lastUsedBadge,
        dark
          ? { backgroundColor: 'rgba(255,255,255,0.18)' }
          : { backgroundColor: theme.bgBrandSoft, borderColor: 'rgba(5, 150, 105, 0.24)', borderWidth: StyleSheet.hairlineWidth },
      ]}
    >
      <AppText
        variant="micro"
        color={dark ? '#FFFFFF' : theme.brandPrimary}
        style={styles.lastUsedBadgeText}
      >
        Last used
      </AppText>
    </View>
  );
}

function LoginOrbitalHero({ scale }: { scale: number }) {
  const theme = useAppTheme();
  const logoScale = useSharedValue(0.92);

  useEffect(() => {
    logoScale.set(withSpring(1, Motion.springSettle));
  }, [logoScale]);

  const logoAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: logoScale.get() }],
  }));

  const stageHeight = Math.round(256 * scale);
  const ringBorder = theme.mode === 'dark' ? 'rgba(255, 255, 255, 0.09)' : 'rgba(15, 23, 42, 0.07)';

  return (
    <View style={[styles.heroStageWrap, { height: stageHeight }]}>
      <View style={[styles.heroStage, { transform: [{ scale }] }]}>
        {/* Concentric Orbit Rings */}
        <View style={styles.ringsWrap} pointerEvents="none">
          <View style={[styles.orbitRing, styles.orbitRingOuter, { borderColor: ringBorder }]} />
          <View style={[styles.orbitRing, styles.orbitRingMid, { borderColor: ringBorder }]} />
          <View style={[styles.orbitRing, styles.orbitRingInner, { borderColor: ringBorder }]} />
        </View>

        {/* Accent Dots */}
        <View
          style={styles.orbitDotsLayer}
          pointerEvents="none"
          renderToHardwareTextureAndroid
          shouldRasterizeIOS
        >
          {ORBIT_DOTS.map((dot) => {
            const rad = (dot.angleDeg * Math.PI) / 180;
            const x = Math.cos(rad) * dot.radius;
            const y = Math.sin(rad) * dot.radius;
            return (
              <View
                key={dot.id}
                style={[
                  styles.orbitDot,
                  {
                    width: dot.size,
                    height: dot.size,
                    borderRadius: dot.size / 2,
                    backgroundColor: dot.color,
                    marginLeft: -dot.size / 2,
                    marginTop: -dot.size / 2,
                    transform: [{ translateX: x }, { translateY: y }],
                  },
                ]}
              />
            );
          })}
        </View>

        {/* Center Flat Squircle Logo Tile */}
        <Animated.View style={[styles.logoTileOuter, logoAnimStyle]}>
          <View
            style={[
              styles.logoTile,
              { backgroundColor: theme.bgSurface, borderColor: theme.border },
            ]}
          >
            <BrandLogo size={86} />
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

type TextInputInstance = React.ComponentRef<typeof TextInput>;

export default function LoginScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const searchParams = useLocalSearchParams<{
    code?: string;
    oauth_code?: string;
    token?: string;
    provider?: string;
    error?: string;
  }>();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const tenant = useAppStore((s) => s.tenant);
  const token = useAppStore((s) => s.token);
  const user = useAppStore((s) => s.user);
  const setMfaPending = useAppStore((s) => s.setMfaPending);
  const setSession = useAppStore((s) => s.setSession);

  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  const [emailFormOpen, setEmailFormOpen] = useState(false);
  const [credentialMode, setCredentialMode] = useState<'email' | 'phone'>('email');
  const [lastUsedMethod, setLastUsedMethod] = useState<SignInMethod | null>(null);
  const [email, setEmail] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [countryIso, setCountryIso] = useState('IN');
  const [dialCode, setDialCode] = useState('+91');
  const [dialPickerOpen, setDialPickerOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [identifierError, setIdentifierError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [rememberMe, setRememberMe] = useState(true);
  const [verifyCodeOpen, setVerifyCodeOpen] = useState(false);
  const [verifyEmailAddr, setVerifyEmailAddr] = useState('');
  const [verifyEmailToken, setVerifyEmailToken] = useState('');
  const [verifyingEmail, setVerifyingEmail] = useState(false);
  const [oauthEnabled, setOauthEnabled] = useState<{
    apple: boolean;
    google: boolean;
    microsoft: boolean;
  }>({ apple: true, google: true, microsoft: false });
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<'apple' | 'google' | 'microsoft' | null>(null);
  const [bioLoading, setBioLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [bioCap, setBioCap] = useState<BiometricCapability>({
    supported: true,
    enrolled: true,
    deviceAuthAvailable: true,
    hasFaceId: true,
    hasFingerprint: false,
    label: 'Face ID',
  });

  const contentTranslateY = useSharedValue(10);

  const persistLastMethod = useCallback(async (method: SignInMethod) => {
    setLastUsedMethod(method);
    try {
      await setSecureItem(STORAGE_KEYS.LAST_SIGN_IN_METHOD, method);
    } catch {}
  }, []);

  useEffect(() => {
    contentTranslateY.set(withSpring(0, Motion.springSettle));
    void getBiometricCapabilities().then(setBioCap);
    void getSecureItem(STORAGE_KEYS.LAST_SIGN_IN_METHOD).then((saved) => {
      if (saved === 'apple' || saved === 'google' || saved === 'microsoft' || saved === 'email') {
        setLastUsedMethod(saved);
      }
    });
    void getSecureItem(STORAGE_KEYS.REMEMBER_EMAIL).then((savedEmail) => {
      if (savedEmail && savedEmail.trim()) {
        setEmail(savedEmail.trim());
        setVerifyEmailAddr(savedEmail.trim());
        setRememberMe(true);
      }
    });
    void hrmsApi.getOAuthConfig()
      .then((cfg) => {
        if (!cfg || typeof cfg !== 'object') return;
        setOauthEnabled({
          apple: cfg.apple ? Boolean(cfg.apple.enabled) : true,
          google: cfg.google ? Boolean(cfg.google.enabled) : true,
          microsoft: Boolean(cfg.microsoft?.enabled),
        });
      })
      .catch(() => {});
  }, [contentTranslateY]);

  const completeOAuthHandoffOrToken = useCallback(
    async (params: { code?: string | null; token?: string | null; provider?: string | null }) => {
      const oauthProv = String(params.provider || '').toLowerCase();
      if (oauthProv === 'apple' || oauthProv === 'google' || oauthProv === 'microsoft') {
        await persistLastMethod(oauthProv);
      }

      let issuedToken = '';
      let refreshToken: string | undefined;
      let sessionId: string | undefined;

      if (params.code && params.code.trim()) {
        const exchanged = await hrmsApi.exchangeHandoff(params.code.trim());
        if (exchanged.requires2FA && exchanged.mfaToken) {
          setMfaPending({
            mfaToken: String(exchanged.mfaToken),
            email: String(exchanged.email || ''),
            maskedEmail: String(exchanged.maskedEmail || exchanged.email || ''),
            twoFactorMethod: exchanged.twoFactorMethod === 'TOTP' ? 'TOTP' : 'EMAIL_OTP',
            isSetup: Boolean(exchanged.isSetup),
          });
          setOauthLoading(null);
          router.push('/auth/otp');
          return;
        }
        issuedToken = String(exchanged.token || '');
        refreshToken = typeof exchanged.refreshToken === 'string' ? exchanged.refreshToken : undefined;
        sessionId = typeof exchanged.sessionId === 'string' ? exchanged.sessionId : undefined;
      } else if (params.token && params.token.trim()) {
        issuedToken = params.token.trim();
      }

      if (!issuedToken) {
        throw new Error('OAuth sign-in did not return an active session token.');
      }

      await setSecureItem(STORAGE_KEYS.AUTH_TOKEN, issuedToken);
      const me = await hrmsApi.getAuthMe();
      const rawUser = ((me as Record<string, unknown>).user as Record<string, unknown>) || me;
      const mappedUser = hrmsApi.mapLoginUser(
        { user: rawUser, roles: (me as Record<string, unknown>).roles },
        String(rawUser.email || ''),
      );
      if (isSuperAdminUser(mappedUser)) {
        await setSecureItem(STORAGE_KEYS.AUTH_TOKEN, '');
        throw new Error('Super Admin accounts cannot sign into the MasterHRMS Mobile App. Please use the Web Portal.');
      }

      await setSession({
        token: issuedToken,
        refreshToken,
        sessionId,
        user: mappedUser,
      });

      if (useAppStore.getState().biometricEnabled && refreshToken && mappedUser.email) {
        void saveBiometricCredentials({
          email: mappedUser.email.trim(),
          refreshToken,
          sessionId,
          userName: mappedUser.fullName,
        });
      }

      router.replace('/loading');
    },
    [persistLastMethod, router, setMfaPending, setSession]
  );

  // Complete OAuth callback sign-in when redirected back with ?code=... (primary) or legacy ?token=...
  useEffect(() => {
    const oauthErr = typeof searchParams.error === 'string' ? searchParams.error : '';
    const oauthCode =
      (typeof searchParams.code === 'string' && searchParams.code) ||
      (typeof searchParams.oauth_code === 'string' && searchParams.oauth_code) ||
      '';
    const oauthToken = typeof searchParams.token === 'string' ? searchParams.token : '';
    const oauthProv =
      typeof searchParams.provider === 'string' ? searchParams.provider.toLowerCase() : '';

    if (oauthErr) {
      setOauthLoading(null);
      setErrorMsg(oauthErr);
      return;
    }

    if (!oauthCode && !oauthToken) return;

    let cancelled = false;
    (async () => {
      setOauthLoading(
        oauthProv === 'apple' ? 'apple' : oauthProv === 'microsoft' ? 'microsoft' : 'google'
      );
      try {
        await completeOAuthHandoffOrToken({
          code: oauthCode || null,
          token: oauthToken || null,
          provider: oauthProv || null,
        });
      } catch (err: unknown) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'OAuth sign-in failed.');
          setOauthLoading(null);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    searchParams.code,
    searchParams.oauth_code,
    searchParams.token,
    searchParams.provider,
    searchParams.error,
    completeOAuthHandoffOrToken,
  ]);

  const contentAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: contentTranslateY.get() }],
  }));

  const heroScale = useMemo(() => {
    const byWidth = width / 390;
    const byHeight = height / 844;
    return Math.min(1.04, Math.max(0.76, Math.min(byWidth, byHeight)));
  }, [height, width]);

  const bioShortLabel = useMemo(() => {
    if (Platform.OS === 'web') return 'Face ID';
    if (bioCap.hasFaceId) return Platform.OS === 'ios' ? 'Face ID' : 'Face Unlock';
    if (bioCap.hasFingerprint) return Platform.OS === 'ios' ? 'Touch ID' : 'Fingerprint';
    return 'Biometrics';
  }, [bioCap.hasFaceId, bioCap.hasFingerprint]);

  const useFaceIcon = Platform.OS === 'web' || bioCap.hasFaceId || !bioCap.hasFingerprint;
  const brandTitle = tenant.resolved && tenant.name ? tenant.name : 'Master HRMS';

  const triggerErrorHaptic = () => {
    if (Platform.OS !== 'web') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  const handleOAuthPress = async (provider: 'apple' | 'google' | 'microsoft') => {
    if (loading || oauthLoading || bioLoading) return;
    Keyboard.dismiss();
    setErrorMsg(null);
    setInfoMsg(null);
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

    await persistLastMethod(provider);
    setOauthLoading(provider);

    try {
      const apiBase = getApiBaseUrl().replace(/\/+$/, '');
      const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';
      const redirectUri = isWeb ? `${window.location.origin}/auth/login` : 'masterhrms://auth/login';
      const startUrl = isWeb
        ? `${apiBase}/api/auth/oauth/${provider}?returnOrigin=${encodeURIComponent(window.location.origin)}&returnPath=${encodeURIComponent('/auth/login')}`
        : `${apiBase}/api/auth/oauth/${provider}?client=mobile&returnOrigin=${encodeURIComponent('masterhrms://auth/login')}`;

      if (isWeb) {
        window.location.href = startUrl;
        return;
      }

      const result = await WebBrowser.openAuthSessionAsync(startUrl, redirectUri);
      if (result.type === 'success' && result.url) {
        const parsed = new URL(result.url);
        const nextErr = parsed.searchParams.get('error');
        const nextCode = parsed.searchParams.get('code') || parsed.searchParams.get('oauth_code');
        const nextToken = parsed.searchParams.get('token');
        if (nextErr) {
          setErrorMsg(nextErr);
        } else if (nextCode || nextToken) {
          await completeOAuthHandoffOrToken({
            code: nextCode,
            token: nextToken,
            provider,
          });
          return;
        }
      }
      setOauthLoading(null);
    } catch (err: unknown) {
      triggerErrorHaptic();
      setOauthLoading(null);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : `Unable to sign in with ${provider === 'apple' ? 'Apple' : provider === 'microsoft' ? 'Microsoft' : 'Google'}.`,
      );
    }
  };

  const handleSignIn = async () => {
    Keyboard.dismiss();
    setErrorMsg(null);
    setInfoMsg(null);
    setIdentifierError(null);
    setPasswordError(null);

    const identifier = credentialMode === 'phone' ? phoneNumber.trim() : email.trim();
    const digitsOnly = phoneNumber.replace(/\D/g, '');
    let hasErr = false;

    if (credentialMode === 'phone') {
      if (digitsOnly.length < 7 || digitsOnly.length > 15) {
        setIdentifierError('Enter a valid mobile number (7–15 digits).');
        hasErr = true;
      }
    } else if (!identifier || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) {
      setIdentifierError('Enter a valid work email address.');
      hasErr = true;
    }

    if (!password) {
      setPasswordError('Enter your account password.');
      hasErr = true;
    }

    if (hasErr) {
      triggerErrorHaptic();
      return;
    }

    setLoading(true);
    try {
      const res = await hrmsApi.login(identifier, password, tenant.slug || undefined, {
        mode: credentialMode,
        dialCode,
      });
      await persistLastMethod('email');
      if (credentialMode === 'email') {
        await setSecureItem(STORAGE_KEYS.REMEMBER_EMAIL, rememberMe ? email.trim() : '');
      }

      if (res.requires2FA) {
        const devOtp =
          typeof __DEV__ !== 'undefined' &&
          __DEV__ &&
          typeof res.devOtp === 'string' &&
          res.devOtp.trim()
            ? res.devOtp.trim()
            : undefined;
        setMfaPending({
          mfaToken: String(res.mfaToken || ''),
          email: String(res.email || email.trim()),
          maskedEmail: String(res.maskedEmail || res.email || identifier),
          twoFactorMethod: res.twoFactorMethod === 'TOTP' ? 'TOTP' : 'EMAIL_OTP',
          isSetup: Boolean(res.isSetup),
          devOtp,
        });
        router.push('/auth/otp');
        return;
      }

      const nextToken = String(res.token || '');
      if (!nextToken) {
        throw new Error('Authentication did not return a session token.');
      }

      const resolvedUserEmail = String(
        (res.user as Record<string, unknown> | undefined)?.email || email.trim() || identifier
      ).trim();
      const mappedUser = hrmsApi.mapLoginUser(res, resolvedUserEmail);
      if (isSuperAdminUser(mappedUser)) {
        throw new Error('Super Admin accounts cannot sign into the MasterHRMS Mobile App. Please use the Web Portal.');
      }

      await setSession({
        token: nextToken,
        refreshToken: typeof res.refreshToken === 'string' ? res.refreshToken : undefined,
        sessionId: typeof res.sessionId === 'string' ? res.sessionId : undefined,
        user: mappedUser,
      });

      const biometricEmail = (mappedUser.email || resolvedUserEmail || email).trim();
      if (
        useAppStore.getState().biometricEnabled &&
        typeof res.refreshToken === 'string' &&
        res.refreshToken &&
        biometricEmail
      ) {
        void saveBiometricCredentials({
          email: biometricEmail,
          refreshToken: res.refreshToken,
          sessionId: typeof res.sessionId === 'string' ? res.sessionId : undefined,
          userName: mappedUser.fullName,
        });
      }

      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      if (res.requiresOnboarding) {
        setInfoMsg(
          'Your organization setup is pending on the Web Portal. Ask your Tenant Admin to complete onboarding.'
        );
      }
      router.replace('/loading');
    } catch (err: unknown) {
      triggerErrorHaptic();
      const msg = err instanceof Error ? err.message : 'Sign-in failed. Please try again.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleBiometricPress = async () => {
    if (loading || bioLoading || oauthLoading) return;
    Keyboard.dismiss();
    setErrorMsg(null);
    setInfoMsg(null);
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

    setBioLoading(true);
    try {
      const freshCap = await getBiometricCapabilities();
      setBioCap(freshCap);

      if (!freshCap.supported || !freshCap.deviceAuthAvailable) {
        triggerErrorHaptic();
        setErrorMsg(`${freshCap.label} is not available or enrolled on this device.`);
        return;
      }

      if (token && user) {
        const res = await promptBiometricUnlock(`Unlock ${brandTitle}`);
        if (!res.success) {
          triggerErrorHaptic();
          setErrorMsg(res.error || 'Biometric verification cancelled.');
          return;
        }
        await setSecureItem(STORAGE_KEYS.BIOMETRIC_PERMISSION_GRANTED, 'true');
        useAppStore.getState().unlockSession();
        router.replace('/loading');
        return;
      }

      const savedCreds = await readBiometricCredentials();
      if (!savedCreds) {
        setEmailFormOpen(true);
        setInfoMsg(`Sign in once with your email to enable instant ${freshCap.label} sign-in.`);
        return;
      }

      const auth = await promptBiometricUnlock(`Sign in as ${savedCreds.userName || savedCreds.email}`);
      if (!auth.success) {
        triggerErrorHaptic();
        setErrorMsg(auth.error || 'Biometric verification cancelled.');
        return;
      }

      const res = await hrmsApi.refreshAccessToken(savedCreds.refreshToken, savedCreds.sessionId);
      await persistLastMethod('email');

      if (res.requires2FA) {
        setMfaPending({
          mfaToken: String(res.mfaToken || ''),
          email: String(res.email || savedCreds.email),
          maskedEmail: String(res.maskedEmail || savedCreds.email),
          twoFactorMethod: res.twoFactorMethod === 'TOTP' ? 'TOTP' : 'EMAIL_OTP',
          isSetup: Boolean(res.isSetup),
        });
        router.push('/auth/otp');
        return;
      }

      const nextToken = String(res.token || '');
      if (!nextToken) {
        await clearBiometricCredentials();
        setEmailFormOpen(true);
        throw new Error('Your saved biometric session expired. Please sign in with your email and password.');
      }
      const mappedUser = hrmsApi.mapLoginUser(res, savedCreds.email);
      if (isSuperAdminUser(mappedUser)) {
        await clearBiometricCredentials();
        throw new Error('Super Admin accounts cannot sign into the MasterHRMS Mobile App. Please use the Web Portal.');
      }
      const rotatedRefreshToken =
        typeof res.refreshToken === 'string' && res.refreshToken
          ? res.refreshToken
          : savedCreds.refreshToken;
      const rotatedSessionId =
        typeof res.sessionId === 'string' && res.sessionId
          ? res.sessionId
          : savedCreds.sessionId;
      await setSession({
        token: nextToken,
        refreshToken: rotatedRefreshToken,
        sessionId: rotatedSessionId,
        user: mappedUser,
      });
      if (useAppStore.getState().biometricEnabled && rotatedRefreshToken) {
        void saveBiometricCredentials({
          email: savedCreds.email,
          refreshToken: rotatedRefreshToken,
          sessionId: rotatedSessionId,
          userName: mappedUser.fullName,
        });
      }
      router.replace('/loading');
    } catch (err: unknown) {
      triggerErrorHaptic();
      setErrorMsg(err instanceof Error ? err.message : `${bioShortLabel} sign-in failed.`);
    } finally {
      setBioLoading(false);
    }
  };

  const openLegalUrl = (url: string) => {
    void openSafeUrl(url);
  };

  const isDark = theme.mode === 'dark';

  return (
    <View style={[styles.root, { backgroundColor: theme.bgCanvas }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Subtle corner workspace config trigger (no extra headings/cards) */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Workspace settings"
        onPress={() => router.push('/sheets/workspace-config')}
        hitSlop={10}
        style={({ pressed }) => [
          styles.cornerConfigBtn,
          { top: Math.max(insets.top + 8, 16) },
          pressed ? styles.pressedOpacity : undefined,
        ]}
      >
        <AppSymbol name="gear" size={18} color={theme.textMuted} weight="medium" />
      </Pressable>

      <KeyboardAwareScrollView
        style={styles.flex}
        extraScrollHeight={90}
        contentContainerStyle={[
          styles.scrollContent,
          {
            minHeight: height,
            paddingTop: Math.max(insets.top + 28, 44),
            paddingBottom: Math.max(insets.bottom + 18, 26),
          },
        ]}
      >
        <Animated.View style={[styles.mainColumn, contentAnimStyle]}>
          {/* Top Hero Artwork Region */}
          <View style={styles.heroTopRegion}>
            <LoginOrbitalHero scale={heroScale} />
          </View>

          {/* Bottom Thumb-Height Action Stack */}
          <View style={styles.thumbStack}>
            {errorMsg ? (
              <View
                testID="login-error-banner"
                style={[styles.errorBanner, { backgroundColor: theme.bgDangerSoft, borderColor: theme.danger }]}
              >
                <AppSymbol name="exclamationmark.circle" size={16} color={theme.danger} weight="semibold" />
                <AppText variant="captionSemiBold" color={theme.danger} style={styles.bannerText} selectable>
                  {errorMsg}
                </AppText>
                <Pressable onPress={() => setErrorMsg(null)} hitSlop={8}>
                  <AppSymbol name="xmark" size={15} color={theme.danger} weight="semibold" />
                </Pressable>
              </View>
            ) : infoMsg ? (
              <View
                testID="login-info-banner"
                style={[styles.infoBanner, { backgroundColor: theme.bgInfoSoft, borderColor: theme.accentInfo }]}
              >
                <AppSymbol name="info.circle" size={16} color={theme.accentInfo} weight="semibold" />
                <AppText variant="caption" color={theme.accentInfo} style={styles.bannerText}>
                  {infoMsg}
                </AppText>
                <Pressable onPress={() => setInfoMsg(null)} hitSlop={8}>
                  <AppSymbol name="xmark" size={15} color={theme.accentInfo} weight="semibold" />
                </Pressable>
              </View>
            ) : null}

            {/* Primary Social Buttons: Configured Providers */}
            {oauthEnabled.apple ? (
              <Pressable
                testID="login-apple-btn"
                accessibilityRole="button"
                accessibilityLabel="Continue with Apple"
                disabled={loading || Boolean(oauthLoading) || bioLoading}
                onPress={() => void handleOAuthPress('apple')}
                style={({ pressed }) => [
                  styles.mainAuthBtn,
                  {
                    backgroundColor: isDark ? '#F8FAFC' : '#0F172A',
                    opacity: oauthLoading === 'apple' ? 0.78 : 1,
                  },
                  pressed ? styles.pressedScale : undefined,
                ]}
              >
                {oauthLoading === 'apple' ? (
                  <ActivityIndicator size="small" color={isDark ? '#0F172A' : '#FFFFFF'} />
                ) : (
                  <AppleGlyph color={isDark ? '#0F172A' : '#FFFFFF'} />
                )}
                <AppText
                  variant="bodySemiBold"
                  color={isDark ? '#0F172A' : '#FFFFFF'}
                  style={styles.mainAuthBtnLabel}
                >
                  Continue with Apple
                </AppText>
                {lastUsedMethod === 'apple' ? (
                  <View style={styles.lastUsedRightWrap}>
                    <LastUsedBadge dark={!isDark} />
                  </View>
                ) : null}
              </Pressable>
            ) : null}

            {oauthEnabled.google ? (
              <Pressable
                testID="login-google-btn"
                accessibilityRole="button"
                accessibilityLabel="Continue with Google"
                disabled={loading || Boolean(oauthLoading) || bioLoading}
                onPress={() => void handleOAuthPress('google')}
                style={({ pressed }) => [
                  styles.mainAuthBtn,
                  {
                    backgroundColor: theme.bgSurface,
                    borderWidth: 1.15,
                    borderColor: theme.border,
                    opacity: oauthLoading === 'google' ? 0.78 : 1,
                  },
                  pressed ? styles.pressedScale : undefined,
                ]}
              >
                {oauthLoading === 'google' ? (
                  <ActivityIndicator size="small" color={theme.textPrimary} />
                ) : (
                  <GoogleGlyph />
                )}
                <AppText variant="bodySemiBold" color={theme.textPrimary} style={styles.mainAuthBtnLabel}>
                  Continue with Google
                </AppText>
                {lastUsedMethod === 'google' ? (
                  <View style={styles.lastUsedRightWrap}>
                    <LastUsedBadge dark={false} />
                  </View>
                ) : null}
              </Pressable>
            ) : null}

            {oauthEnabled.microsoft ? (
              <Pressable
                testID="login-microsoft-btn"
                accessibilityRole="button"
                accessibilityLabel="Continue with Microsoft"
                disabled={loading || Boolean(oauthLoading) || bioLoading}
                onPress={() => void handleOAuthPress('microsoft')}
                style={({ pressed }) => [
                  styles.mainAuthBtn,
                  {
                    backgroundColor: theme.bgSurface,
                    borderWidth: 1.15,
                    borderColor: theme.border,
                    opacity: oauthLoading === 'microsoft' ? 0.78 : 1,
                  },
                  pressed ? styles.pressedScale : undefined,
                ]}
              >
                {oauthLoading === 'microsoft' ? (
                  <ActivityIndicator size="small" color={theme.textPrimary} />
                ) : (
                  <MicrosoftGlyph />
                )}
                <AppText variant="bodySemiBold" color={theme.textPrimary} style={styles.mainAuthBtnLabel}>
                  Continue with Microsoft
                </AppText>
                {lastUsedMethod === 'microsoft' ? (
                  <View style={styles.lastUsedRightWrap}>
                    <LastUsedBadge dark={false} />
                  </View>
                ) : null}
              </Pressable>
            ) : null}

            {/* Quieter "Continue with email" button that toggles open the email form */}
            {!emailFormOpen ? (
              <Pressable
                testID="login-email-toggle-btn"
                accessibilityRole="button"
                accessibilityLabel="Continue with email"
                disabled={loading || Boolean(oauthLoading)}
                onPress={() => {
                  setErrorMsg(null);
                  setEmailFormOpen(true);
                  setTimeout(() => emailRef.current?.focus(), 120);
                }}
                style={({ pressed }) => [
                  styles.quietEmailBtn,
                  { borderColor: theme.border },
                  pressed ? styles.pressedOpacity : undefined,
                ]}
              >
                <AppSymbol name="envelope" size={17} color={theme.textSecondary} weight="medium" />
                <AppText variant="bodySemiBold" color={theme.textSecondary} style={styles.quietEmailLabel}>
                  Continue with email or mobile
                </AppText>
                {lastUsedMethod === 'email' ? (
                  <View style={styles.lastUsedRightWrap}>
                    <LastUsedBadge dark={false} />
                  </View>
                ) : null}
              </Pressable>
            ) : (
              <View testID="login-email-form" style={styles.emailFormRegion}>
                <View style={styles.emailFormHeaderRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setEmailFormOpen(false)}
                    hitSlop={8}
                    style={({ pressed }) => [styles.emailBackBtn, pressed ? styles.pressedOpacity : undefined]}
                  >
                    <AppSymbol name="arrow.left" size={14} color={theme.textSecondary} weight="semibold" />
                    <AppText variant="captionSemiBold" color={theme.textSecondary}>
                      Other options
                    </AppText>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void handleBiometricPress()}
                    hitSlop={8}
                    style={({ pressed }) => [styles.emailBioLink, pressed ? styles.pressedOpacity : undefined]}
                  >
                    {bioLoading ? (
                      <ActivityIndicator size="small" color={theme.accentViolet} />
                    ) : (
                      <AppSymbol
                        name={useFaceIcon ? 'faceid' : 'touchid'}
                        size={14}
                        color={theme.accentViolet}
                        weight="medium"
                      />
                    )}
                    <AppText variant="captionSemiBold" color={theme.accentViolet}>
                      {bioShortLabel}
                    </AppText>
                  </Pressable>
                </View>

                <MorphSegmentedControl<'email' | 'phone'>
                  value={credentialMode}
                  onChange={(next) => {
                    setCredentialMode(next);
                    setIdentifierError(null);
                    setErrorMsg(null);
                  }}
                  options={[
                    { value: 'email', label: 'Work Email' },
                    { value: 'phone', label: `Mobile (${dialCode})` },
                  ]}
                />

                {credentialMode === 'email' ? (
                  <AppInput
                    ref={emailRef}
                    testID="login-email-input"
                    label="Work Email"
                    required
                    leadingIcon="envelope"
                    placeholder="name@company.com"
                    value={email}
                    onChangeText={(txt) => {
                      setEmail(txt);
                      if (identifierError) setIdentifierError(null);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    error={identifierError}
                    clearable
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    returnKeyType="next"
                    editable={!loading}
                    onSubmitEditing={() => passwordRef.current?.focus()}
                  />
                ) : (
                  <AppInput
                    ref={emailRef}
                    testID="login-phone-input"
                    label="Mobile Number"
                    required
                    variant="phone"
                    countryCode={countryIso}
                    dialCode={dialCode}
                    onPressDialCode={() => setDialPickerOpen(true)}
                    placeholder="98765 43210"
                    value={phoneNumber}
                    onChangeText={(txt) => {
                      setPhoneNumber(txt.replace(/[^\d\s-]/g, '').slice(0, 16));
                      if (identifierError) setIdentifierError(null);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    error={identifierError}
                    clearable
                    returnKeyType="next"
                    editable={!loading}
                    onSubmitEditing={() => passwordRef.current?.focus()}
                  />
                )}

                <AppInput
                  ref={passwordRef}
                  testID="login-password-input"
                  label="Password"
                  required
                  variant="password"
                  leadingIcon="lock"
                  placeholder="Enter your password"
                  value={password}
                  onChangeText={(txt) => {
                    setPassword(txt);
                    if (passwordError) setPasswordError(null);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  error={passwordError}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="password"
                  returnKeyType="go"
                  editable={!loading}
                  onSubmitEditing={() => void handleSignIn()}
                />

                <View style={[styles.forgotRow, { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: rememberMe }}
                    onPress={() => setRememberMe((v) => !v)}
                    hitSlop={8}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}
                  >
                    <AppSymbol
                      name={rememberMe ? 'checkmark.circle' : 'circle'}
                      filled={rememberMe}
                      size={18}
                      color={rememberMe ? theme.brandPrimary : theme.textMuted}
                    />
                    <AppText variant="caption" color={theme.textSecondary}>
                      Remember me
                    </AppText>
                  </Pressable>
                  <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setVerifyEmailAddr(email.trim());
                        setVerifyCodeOpen((v) => !v);
                      }}
                      hitSlop={8}
                      style={{ minHeight: 44, justifyContent: 'center' }}
                    >
                      <AppText variant="captionSemiBold" color={theme.textSecondary}>
                        Verify email code
                      </AppText>
                    </Pressable>
                    <Pressable
                      testID="login-forgot-btn"
                      accessibilityRole="link"
                      accessibilityLabel="Forgot password"
                      onPress={() => router.push('/auth/forgot-password')}
                      hitSlop={10}
                      style={({ pressed }) => [
                        { minHeight: 44, justifyContent: 'center' },
                        pressed ? styles.pressedOpacity : undefined,
                      ]}
                    >
                      <AppText variant="captionSemiBold" color="#1D6FD8">
                        Forgot password?
                      </AppText>
                    </Pressable>
                  </View>
                </View>

                {verifyCodeOpen ? (
                  <View
                    style={{
                      padding: 12,
                      borderRadius: 14,
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: theme.border,
                      backgroundColor: theme.bgSurface,
                      gap: 10,
                    }}
                  >
                    <AppText variant="captionSemiBold">Activate Invited Account via Email Code</AppText>
                    <AppInput
                      label="Work Email"
                      value={verifyEmailAddr}
                      onChangeText={setVerifyEmailAddr}
                      placeholder="Work email address"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      clearable
                    />
                    <AppInput
                      label="Verification Code"
                      value={verifyEmailToken}
                      onChangeText={(txt) => setVerifyEmailToken(txt.replace(/[^0-9]/g, '').slice(0, 6))}
                      placeholder="6-digit verification code"
                      keyboardType="number-pad"
                      maxLength={6}
                      showCounter
                    />
                    <AnimatedCtaButton
                      label={verifyingEmail ? 'Verifying...' : 'Verify Email Code'}
                      variant="brand-tri"
                      centerLabel
                      loading={verifyingEmail}
                      disabled={verifyingEmail || !verifyEmailAddr.trim() || verifyEmailToken.trim().length < 6}
                      onPress={async () => {
                        setErrorMsg(null);
                        setInfoMsg(null);
                        setVerifyingEmail(true);
                        try {
                          await hrmsApi.verifyEmailCode(verifyEmailAddr.trim(), verifyEmailToken.trim());
                          setEmail(verifyEmailAddr.trim());
                          setVerifyCodeOpen(false);
                          setVerifyEmailToken('');
                          setInfoMsg('Email verified! You can now sign in with your password.');
                        } catch (err: unknown) {
                          setErrorMsg(err instanceof Error ? err.message : 'Unable to verify email code.');
                        } finally {
                          setVerifyingEmail(false);
                        }
                      }}
                    />
                  </View>
                ) : null}

                <AnimatedCtaButton
                  testID="login-submit-btn"
                  label={
                    loading
                      ? 'Signing In...'
                      : credentialMode === 'phone'
                        ? `Sign In with Mobile (${dialCode})`
                        : 'Sign In with Email'
                  }
                  variant="brand-tri"
                  centerLabel
                  loading={loading}
                  disabled={loading}
                  onPress={() => void handleSignIn()}
                  style={styles.signInBtn}
                />

                <Modal
                  visible={dialPickerOpen}
                  animationType="slide"
                  presentationStyle="pageSheet"
                  onRequestClose={() => setDialPickerOpen(false)}
                >
                  <View style={{ flex: 1, backgroundColor: theme.bgCanvas, padding: 16, gap: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <AppText variant="h2">Select Country Code</AppText>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Close country code selector"
                        onPress={() => setDialPickerOpen(false)}
                        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                      >
                        <AppSymbol name="xmark" size={18} color={theme.textPrimary} weight="semibold" />
                      </Pressable>
                    </View>
                    <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
                      <RadioCardGroup
                        value={`${countryIso}:${dialCode}`}
                        onChange={(picked) => {
                          const [iso, code] = picked.split(':');
                          if (iso && code) {
                            setCountryIso(iso);
                            setDialCode(code);
                          }
                          setDialPickerOpen(false);
                        }}
                        options={COUNTRY_DIAL_CODES.map((c) => ({
                          value: `${c.iso}:${c.dialCode}`,
                          title: `${c.name} (${c.iso})`,
                          subtitle: `Dial code ${c.dialCode}`,
                          badgeText: c.dialCode,
                        }))}
                      />
                    </ScrollView>
                  </View>
                </Modal>
              </View>
            )}

            {/* Legal Footer Links anchored cleanly at the bottom */}
            <View testID="login-legal-links" style={styles.legalRow}>
              <Pressable
                accessibilityRole="link"
                onPress={() => openLegalUrl(PRIVACY_POLICY_URL)}
                hitSlop={8}
                style={({ pressed }) => (pressed ? styles.pressedOpacity : undefined)}
              >
                <AppText variant="caption" color={theme.textSecondary} style={styles.legalLink}>
                  Privacy Policy
                </AppText>
              </Pressable>
              <AppText variant="caption" color={theme.textMuted}>
                ·
              </AppText>
              <Pressable
                accessibilityRole="link"
                onPress={() => openLegalUrl(TERMS_OF_SERVICE_URL)}
                hitSlop={8}
                style={({ pressed }) => (pressed ? styles.pressedOpacity : undefined)}
              >
                <AppText variant="caption" color={theme.textSecondary} style={styles.legalLink}>
                  Terms of Service
                </AppText>
              </Pressable>
            </View>
          </View>
        </Animated.View>
      </KeyboardAwareScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  auroraBg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  cornerConfigBtn: {
    position: 'absolute',
    right: 16,
    zIndex: 20,
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 22,
  },
  mainColumn: {
    flex: 1,
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    justifyContent: 'space-between',
  },

  // ── Orbital Artwork at Top ───────────────────────────────────────
  heroTopRegion: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 240,
  },
  heroStageWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  heroStage: {
    width: 310,
    height: 256,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringsWrap: {
    position: 'absolute',
    width: 304,
    height: 304,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbitRing: {
    position: 'absolute',
    borderRadius: 999,
    borderWidth: 1.1,
  },
  orbitRingInner: {
    width: 158,
    height: 158,
    borderColor: 'rgba(15, 23, 42, 0.085)',
  },
  orbitRingMid: {
    width: 224,
    height: 224,
    borderColor: 'rgba(15, 23, 42, 0.068)',
  },
  orbitRingOuter: {
    width: 294,
    height: 294,
    borderColor: 'rgba(15, 23, 42, 0.052)',
  },
  orbitDotsLayer: {
    position: 'absolute',
    width: 304,
    height: 304,
  },
  orbitDot: {
    position: 'absolute',
    left: '50%',
    top: '50%',
  },
  logoHaloSvg: {
    position: 'absolute',
  },
  logoTileOuter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoTile: {
    width: 104,
    height: 104,
    borderRadius: 28,
    borderCurve: 'continuous',
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },

  // ── Bottom Thumb-Height Action Stack ─────────────────────────────
  thumbStack: {
    width: '100%',
    gap: 11,
    paddingTop: 12,
  },
  mainAuthBtn: {
    width: '100%',
    height: 54,
    borderRadius: Radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 18,
    position: 'relative',
    ...Platform.select({
      web: {
        boxShadow: '0 4px 14px rgba(15, 23, 42, 0.06)',
      },
      default: {},
    }),
  },
  mainAuthBtnLabel: {
    fontSize: 15.5,
    fontFamily: FontFamily.semiBold,
    letterSpacing: -0.2,
  },
  quietEmailBtn: {
    width: '100%',
    height: 48,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
    position: 'relative',
  },
  quietEmailLabel: {
    fontSize: 14.5,
    fontFamily: FontFamily.medium,
    letterSpacing: -0.1,
  },
  lastUsedRightWrap: {
    position: 'absolute',
    right: 14,
  },
  lastUsedBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.full,
  },
  lastUsedBadgeText: {
    fontSize: 10.5,
    fontFamily: FontFamily.semiBold,
    letterSpacing: -0.1,
  },

  // ── Expandable Email Form ────────────────────────────────────────
  emailFormRegion: {
    width: '100%',
    gap: 10,
    paddingTop: 4,
  },
  emailFormHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  emailBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    paddingHorizontal: 4,
  },
  emailBioLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 4,
  },

  // ── Banners ──────────────────────────────────────────────────────
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    borderCurve: 'continuous',
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    borderCurve: 'continuous',
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  bannerText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 17.5,
  },

  // ── Floating Inputs ──────────────────────────────────────────────
  inputBox: {
    height: 54,
    borderRadius: 15,
    borderCurve: 'continuous',
    borderWidth: 1.15,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  inputIconWrap: {
    width: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputSep: {
    width: 1,
    height: 24,
    marginHorizontal: 12,
  },
  inputFieldCol: {
    flex: 1,
    justifyContent: 'center',
    minWidth: 0,
  },
  floatingLabel: {
    fontSize: 11,
    lineHeight: 13,
    marginBottom: 1,
  },
  textInput: {
    color: LightTheme.textPrimary,
    padding: 0,
    margin: 0,
  },
  textInputWithLabel: {
    fontFamily: FontFamily.medium,
    fontSize: 16,
    lineHeight: 21,
    height: 23,
  },
  textInputCentered: {
    fontFamily: FontFamily.regular,
    fontSize: 16,
    lineHeight: 21,
    height: 24,
  },
  textInputWebNoOutline: {
    // @ts-expect-error web-only CSS property for React Native Web
    outlineStyle: 'none',
  },
  inputRightWrap: {
    marginLeft: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyeBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  forgotRow: {
    alignItems: 'flex-end',
    marginTop: -2,
  },
  signInBtn: {
    width: '100%',
    height: 52,
    marginTop: 2,
  },

  // ── Bottom Legal Links ───────────────────────────────────────────
  legalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingTop: 10,
    paddingBottom: 2,
  },
  legalLink: {
    fontSize: 12.5,
    textDecorationLine: 'underline',
  },

  pressedScale: {
    opacity: 0.88,
    transform: [{ scale: 0.985 }],
  },
  pressedOpacity: {
    opacity: 0.65,
  },
});
