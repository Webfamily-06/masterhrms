import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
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
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Fingerprint,
  Info,
  Lock,
  Mail,
  ScanFace,
  Server,
  ShieldQuestionMark,
  X,
} from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { AnimatedCtaButton } from '@/components/ui/animated-cta-button';
import { AppText } from '@/components/ui/app-text';
import { BrandLogo } from '@/components/ui/brand-logo';
import { BiometricCapability, getBiometricCapabilities } from '@/services/biometric';
import { getApiBaseUrl, setRuntimeApiOrigin } from '@/services/env';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { FontFamily, Motion, Radius, Shadows } from '@/theme/tokens';

const ORBIT_DOTS = [
  { id: 'dot-blue', color: '#2563EB', angleDeg: -158, radius: 112, size: 9.5 },
  { id: 'dot-orange', color: '#F97316', angleDeg: -36, radius: 147, size: 9.5 },
  { id: 'dot-violet', color: '#9333EA', angleDeg: 144, radius: 79, size: 9.5 },
  { id: 'dot-peach', color: '#FB923C', angleDeg: 54, radius: 79, size: 9.5 },
] as const;

function LoginOrbitalHero({ scale }: { scale: number }) {
  const logoScale = useSharedValue(0.92);
  const orbitDeg = useSharedValue(0);

  useEffect(() => {
    logoScale.set(withSpring(1, Motion.springSettle));
    orbitDeg.set(
      withRepeat(withTiming(360, { duration: 56000, easing: Easing.linear }), -1, false)
    );
  }, [logoScale, orbitDeg]);

  const logoAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: logoScale.get() }],
  }));

  const orbitLayerStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${orbitDeg.get()}deg` }],
  }));

  const stageHeight = Math.round(232 * scale);

  return (
    <View style={[styles.heroStageWrap, { height: stageHeight }]}>
      <View style={[styles.heroStage, { transform: [{ scale }] }]}>
        {/* Concentric Orbit Rings */}
        <View style={styles.ringsWrap} pointerEvents="none">
          <View style={[styles.orbitRing, styles.orbitRingOuter]} />
          <View style={[styles.orbitRing, styles.orbitRingMid]} />
          <View style={[styles.orbitRing, styles.orbitRingInner]} />
        </View>

        {/* Slowly Orbiting Accent Dots */}
        <Animated.View
          style={[styles.orbitDotsLayer, orbitLayerStyle]}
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
        </Animated.View>

        {/* Soft Multi-Tone Halo Behind Squircle */}
        <Svg
          pointerEvents="none"
          width={184}
          height={184}
          viewBox="0 0 184 184"
          style={styles.logoHaloSvg}
        >
          <Defs>
            <RadialGradient id="loginLogoHaloBlue" cx="42%" cy="46%" r="48%">
              <Stop offset="0%" stopColor="#3B82F6" stopOpacity={0.22} />
              <Stop offset="55%" stopColor="#7C3AED" stopOpacity={0.11} />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
            </RadialGradient>
            <RadialGradient id="loginLogoHaloOrange" cx="62%" cy="58%" r="46%">
              <Stop offset="0%" stopColor="#FF6B00" stopOpacity={0.2} />
              <Stop offset="60%" stopColor="#FB923C" stopOpacity={0.07} />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={92} cy={92} r={84} fill="url(#loginLogoHaloBlue)" />
          <Circle cx={92} cy={92} r={84} fill="url(#loginLogoHaloOrange)" />
        </Svg>

        {/* Center Frosted Squircle Logo Tile */}
        <Animated.View style={[styles.logoTileOuter, logoAnimStyle]}>
          <View style={styles.logoTile}>
            <Svg
              pointerEvents="none"
              width={96}
              height={96}
              viewBox="0 0 96 96"
              style={StyleSheet.absoluteFill}
            >
              <Defs>
                <LinearGradient id="squircleFill" x1="0" y1="0" x2="96" y2="96" gradientUnits="userSpaceOnUse">
                  <Stop offset="0%" stopColor="#F5F8FF" />
                  <Stop offset="50%" stopColor="#FFFFFF" />
                  <Stop offset="100%" stopColor="#FFF7F2" />
                </LinearGradient>
              </Defs>
              <Rect x={0} y={0} width={96} height={96} rx={26} fill="url(#squircleFill)" />
            </Svg>
            <BrandLogo size={126} />
          </View>
        </Animated.View>
      </View>
    </View>
  );
}

type TextInputInstance = React.ComponentRef<typeof TextInput>;

interface FloatingAuthInputProps {
  label: string;
  placeholderWhenFocused: string;
  value: string;
  onChangeText: (text: string) => void;
  focused: boolean;
  onFocus: () => void;
  onBlur: () => void;
  renderIcon: (isFocused: boolean) => React.ReactNode;
  rightAccessory?: React.ReactNode;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'email-address';
  autoCapitalize?: 'none' | 'sentences';
  autoComplete?: 'email' | 'password' | 'off';
  returnKeyType?: 'next' | 'go' | 'done';
  onSubmitEditing?: () => void;
  inputRef?: React.RefObject<TextInputInstance | null>;
  editable?: boolean;
  testID?: string;
}

function FloatingAuthInput({
  label,
  placeholderWhenFocused,
  value,
  onChangeText,
  focused,
  onFocus,
  onBlur,
  renderIcon,
  rightAccessory,
  secureTextEntry = false,
  keyboardType = 'default',
  autoCapitalize = 'none',
  autoComplete = 'off',
  returnKeyType = 'done',
  onSubmitEditing,
  inputRef,
  editable = true,
  testID,
}: FloatingAuthInputProps) {
  const showFloatingLabel = focused || value.length > 0;

  return (
    <Pressable
      onPress={() => inputRef?.current?.focus()}
      style={[
        styles.inputBox,
        focused ? styles.inputBoxFocused : styles.inputBoxDefault,
      ]}
    >
      <View style={styles.inputIconWrap}>{renderIcon(focused)}</View>

      <View style={[styles.inputSep, focused ? styles.inputSepFocused : undefined]} />

      <View style={styles.inputFieldCol}>
        {showFloatingLabel ? (
          <AppText
            variant="micro"
            color={focused ? '#1D6FD8' : '#64748B'}
            style={styles.floatingLabel}
            numberOfLines={1}
          >
            {label}
          </AppText>
        ) : null}

        <TextInput
          ref={inputRef}
          testID={testID}
          value={value}
          onChangeText={onChangeText}
          onFocus={onFocus}
          onBlur={onBlur}
          editable={editable}
          placeholder={showFloatingLabel ? placeholderWhenFocused : label}
          placeholderTextColor="#94A3B8"
          secureTextEntry={secureTextEntry}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoCorrect={false}
          autoComplete={autoComplete}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          selectionColor="#0D6EFD"
          style={[
            styles.textInput,
            showFloatingLabel ? styles.textInputWithLabel : styles.textInputCentered,
            Platform.OS === 'web' ? (styles.textInputWebNoOutline as never) : undefined,
          ]}
        />
      </View>

      {rightAccessory ? <View style={styles.inputRightWrap}>{rightAccessory}</View> : null}
    </Pressable>
  );
}

export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const tenant = useAppStore((s) => s.tenant);
  const token = useAppStore((s) => s.token);
  const user = useAppStore((s) => s.user);
  const setTenant = useAppStore((s) => s.setTenant);
  const setMfaPending = useAppStore((s) => s.setMfaPending);
  const setSession = useAppStore((s) => s.setSession);

  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<'email' | 'password' | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Organization & Server settings modal state (keeps login canvas pristine like 04-login-screen.png)
  const [orgModalVisible, setOrgModalVisible] = useState(false);
  const [workspaceSlug, setWorkspaceSlug] = useState(tenant.slug || '');
  const [resolvingTenant, setResolvingTenant] = useState(false);
  const [orgModalFeedback, setOrgModalFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [apiServerUrl, setApiServerUrl] = useState(getApiBaseUrl());

  const [bioCap, setBioCap] = useState<BiometricCapability>({
    supported: true,
    enrolled: true,
    hasFaceId: true,
    hasFingerprint: false,
    label: 'Face ID',
  });

  const contentTranslateY = useSharedValue(10);

  useEffect(() => {
    contentTranslateY.set(withSpring(0, Motion.springSettle));
    void getBiometricCapabilities().then(setBioCap);
  }, [contentTranslateY]);

  const contentAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: contentTranslateY.get() }],
  }));

  const heroScale = useMemo(() => {
    const byWidth = width / 390;
    const byHeight = height / 812;
    return Math.min(1, Math.max(0.74, Math.min(byWidth, byHeight)));
  }, [height, width]);

  const bioShortLabel = useMemo(() => {
    if (Platform.OS === 'web') return 'Face ID';
    if (bioCap.hasFaceId) return Platform.OS === 'ios' ? 'Face ID' : 'Face Unlock';
    if (bioCap.hasFingerprint) return Platform.OS === 'ios' ? 'Touch ID' : 'Fingerprint';
    return 'Biometrics';
  }, [bioCap.hasFaceId, bioCap.hasFingerprint]);

  const useFaceIcon = Platform.OS === 'web' || bioCap.hasFaceId || !bioCap.hasFingerprint;

  const brandTitle = tenant.resolved && tenant.name ? tenant.name : 'Master HRMS';
  const brandTitleFontSize = brandTitle.length > 18 ? 24 : brandTitle.length > 14 ? 27 : 31;

  const triggerErrorHaptic = () => {
    if (Platform.OS !== 'web') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
  };

  const handleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);

    if (!email.trim() || !password) {
      triggerErrorHaptic();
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

      const nextToken = String(res.token || '');
      if (!nextToken) {
        throw new Error('Authentication did not return a session token.');
      }

      const mappedUser = hrmsApi.mapLoginUser(res, email);
      if (mappedUser.roles.some((r) => r.toLowerCase() === 'super_admin')) {
        throw new Error('Super Admin accounts cannot sign into the Employee Mobile App.');
      }

      await setSession({
        token: nextToken,
        refreshToken: typeof res.refreshToken === 'string' ? res.refreshToken : undefined,
        sessionId: typeof res.sessionId === 'string' ? res.sessionId : undefined,
        user: mappedUser,
      });

      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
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

  const handleBiometricPress = () => {
    setErrorMsg(null);
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }

    if (token && user) {
      router.push('/auth/biometric-unlock');
      return;
    }

    setInfoMsg(
      `Sign in once with your work email and password to enable ${bioShortLabel} quick unlock on this device.`
    );
  };

  const handleResolveTenant = async () => {
    setOrgModalFeedback(null);
    const clean = workspaceSlug.trim().toLowerCase();
    if (!clean) {
      await setTenant({
        resolved: false,
        name: 'Master HRMS',
        slug: '',
        primaryColor: '#FF6B00',
        timezone: 'Asia/Kolkata',
      });
      setOrgModalFeedback({ tone: 'success', text: 'Reset to default Master HRMS workspace.' });
      return;
    }

    setResolvingTenant(true);
    try {
      const info = await hrmsApi.resolveTenant(clean);
      await setTenant(info);
      setOrgModalFeedback({
        tone: 'success',
        text: `Connected to ${info.name} (${info.slug}.masterhrms.com).`,
      });
    } catch (err: unknown) {
      setOrgModalFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Unable to resolve workspace slug.',
      });
    } finally {
      setResolvingTenant(false);
    }
  };

  const handleSaveServerUrl = () => {
    setRuntimeApiOrigin(apiServerUrl.trim() || null);
    setOrgModalFeedback({
      tone: 'success',
      text: `API endpoint set to ${getApiBaseUrl()}`,
    });
  };

  const auroraHeight = Math.max(360, Math.round(height * 0.54));

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />

      {/* Top Pastel Aurora Glow Backdrop matching 04-login-screen.png */}
      <Svg
        pointerEvents="none"
        width={width}
        height={auroraHeight}
        viewBox={`0 0 ${Math.max(1, width)} ${auroraHeight}`}
        style={styles.auroraBg}
      >
        <Defs>
          <RadialGradient id="loginGlowBlue" cx="14%" cy="32%" r="58%">
            <Stop offset="0%" stopColor="#3B82F6" stopOpacity={0.28} />
            <Stop offset="48%" stopColor="#60A5FA" stopOpacity={0.11} />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="loginGlowViolet" cx="48%" cy="16%" r="48%">
            <Stop offset="0%" stopColor="#A855F7" stopOpacity={0.2} />
            <Stop offset="54%" stopColor="#C084FC" stopOpacity={0.07} />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="loginGlowPeach" cx="88%" cy="34%" r="54%">
            <Stop offset="0%" stopColor="#FB923C" stopOpacity={0.25} />
            <Stop offset="52%" stopColor="#FDBA74" stopOpacity={0.09} />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={auroraHeight} fill="url(#loginGlowBlue)" />
        <Rect x={0} y={0} width={width} height={auroraHeight} fill="url(#loginGlowViolet)" />
        <Rect x={0} y={0} width={width} height={auroraHeight} fill="url(#loginGlowPeach)" />
      </Svg>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingTop: Math.max(insets.top + 8, 22),
              paddingBottom: Math.max(insets.bottom + 16, 24),
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <Animated.View style={[styles.mainInner, contentAnimStyle]}>
            {/* Hero: Concentric Orbit Rings + Floating Dots + Frosted Brand Squircle */}
            <LoginOrbitalHero scale={heroScale} />

            {/* Headline Block */}
            <View style={styles.headlineBlock}>
              <AppText variant="display" color="#0F172A" style={styles.welcomeTitle}>
                Welcome back
              </AppText>

              <Svg
                width={Math.min(340, Math.max(240, width - 48))}
                height={42}
                viewBox="0 0 320 42"
              >
                <Defs>
                  <LinearGradient
                    id="loginBrandTitleGrad"
                    x1="36"
                    y1="0"
                    x2="284"
                    y2="0"
                    gradientUnits="userSpaceOnUse"
                  >
                    <Stop offset="0%" stopColor="#1D6FD8" />
                    <Stop offset="48%" stopColor="#7C3AED" />
                    <Stop offset="100%" stopColor="#EA580C" />
                  </LinearGradient>
                </Defs>
                <SvgText
                  x={160}
                  y={31}
                  textAnchor="middle"
                  fontSize={brandTitleFontSize}
                  fontWeight="800"
                  fontFamily={FontFamily.extraBold}
                  fill="url(#loginBrandTitleGrad)"
                >
                  {brandTitle}
                </SvgText>
              </Svg>

              <AppText variant="body" color="#475569" style={styles.subtitle}>
                Sign in with your work email to continue
              </AppText>

              {tenant.resolved && tenant.slug ? (
                <Pressable
                  onPress={() => {
                    setOrgModalFeedback(null);
                    setOrgModalVisible(true);
                  }}
                  style={({ pressed }) => [styles.tenantChip, pressed ? styles.pressed : undefined]}
                >
                  <Building2 size={12.5} color="#0D6EFD" strokeWidth={2.2} />
                  <AppText variant="micro" color="#0D6EFD" style={styles.tenantChipText}>
                    {tenant.slug}.masterhrms.com
                  </AppText>
                </Pressable>
              ) : null}
            </View>

            {/* Inline Error / Info Feedback Banner */}
            {errorMsg ? (
              <View testID="login-error-banner" style={styles.errorBanner}>
                <AlertCircle size={16} color="#E11D48" strokeWidth={2.2} />
                <AppText variant="captionSemiBold" color="#BE123C" style={styles.bannerText} selectable>
                  {errorMsg}
                </AppText>
                <Pressable onPress={() => setErrorMsg(null)} hitSlop={8}>
                  <X size={15} color="#BE123C" strokeWidth={2.2} />
                </Pressable>
              </View>
            ) : infoMsg ? (
              <View testID="login-info-banner" style={styles.infoBanner}>
                <Info size={16} color="#0D6EFD" strokeWidth={2.2} />
                <AppText variant="caption" color="#1E40AF" style={styles.bannerText}>
                  {infoMsg}
                </AppText>
                <Pressable onPress={() => setInfoMsg(null)} hitSlop={8}>
                  <X size={15} color="#1E40AF" strokeWidth={2.2} />
                </Pressable>
              </View>
            ) : null}

            {/* Input Fields */}
            <View style={styles.formSection}>
              <FloatingAuthInput
                testID="login-email-input"
                inputRef={emailRef}
                label="Work email"
                placeholderWhenFocused="name@company.com"
                value={email}
                onChangeText={(txt) => {
                  setEmail(txt);
                  if (errorMsg) setErrorMsg(null);
                }}
                focused={focusedField === 'email'}
                onFocus={() => setFocusedField('email')}
                onBlur={() => setFocusedField((prev) => (prev === 'email' ? null : prev))}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                returnKeyType="next"
                editable={!loading}
                onSubmitEditing={() => passwordRef.current?.focus()}
                renderIcon={(isFocused) => (
                  <Mail
                    size={20}
                    color={isFocused ? '#1D6FD8' : '#64748B'}
                    strokeWidth={1.9}
                  />
                )}
              />

              <FloatingAuthInput
                testID="login-password-input"
                inputRef={passwordRef}
                label="Password"
                placeholderWhenFocused="Enter your password"
                value={password}
                onChangeText={(txt) => {
                  setPassword(txt);
                  if (errorMsg) setErrorMsg(null);
                }}
                focused={focusedField === 'password'}
                onFocus={() => setFocusedField('password')}
                onBlur={() => setFocusedField((prev) => (prev === 'password' ? null : prev))}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoComplete="password"
                returnKeyType="go"
                editable={!loading}
                onSubmitEditing={() => void handleSignIn()}
                renderIcon={(isFocused) => (
                  <Lock
                    size={20}
                    color={isFocused ? '#1D6FD8' : '#64748B'}
                    strokeWidth={1.9}
                  />
                )}
                rightAccessory={
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                    onPress={() => setShowPassword((prev) => !prev)}
                    hitSlop={10}
                    style={({ pressed }) => [styles.eyeBtn, pressed ? styles.pressed : undefined]}
                  >
                    {showPassword ? (
                      <Eye size={20} color="#475569" strokeWidth={1.9} />
                    ) : (
                      <EyeOff size={20} color="#64748B" strokeWidth={1.9} />
                    )}
                  </Pressable>
                }
              />

              {/* Forgot Password Link */}
              <View style={styles.forgotRow}>
                <Pressable
                  testID="login-forgot-btn"
                  accessibilityRole="link"
                  accessibilityLabel="Forgot password"
                  onPress={() => router.push('/auth/forgot-password')}
                  hitSlop={10}
                  style={({ pressed }) => (pressed ? styles.pressedOpacity : undefined)}
                >
                  <AppText variant="bodySemiBold" color="#1D6FD8" style={styles.forgotText}>
                    Forgot password?
                  </AppText>
                </Pressable>
              </View>
            </View>

            {/* Primary Gradient Sign In CTA */}
            <AnimatedCtaButton
              testID="login-submit-btn"
              label={loading ? 'Signing In...' : 'Sign In'}
              variant="brand-tri"
              centerLabel
              loading={loading}
              disabled={loading}
              onPress={() => void handleSignIn()}
              style={styles.signInBtn}
            />

            {/* "or" Divider */}
            <View style={styles.orRow}>
              <View style={styles.orLine} />
              <AppText variant="caption" color="#64748B" style={styles.orText}>
                or
              </AppText>
              <View style={styles.orLine} />
            </View>

            {/* Biometric Quick Unlock Pill */}
            <Pressable
              testID="login-biometric-btn"
              accessibilityRole="button"
              accessibilityLabel={`Unlock with ${bioShortLabel}`}
              onPress={handleBiometricPress}
              style={({ pressed }) => [
                styles.biometricBtn,
                pressed ? styles.biometricBtnPressed : undefined,
              ]}
            >
              {useFaceIcon ? (
                <ScanFace size={22} color="#7C3AED" strokeWidth={2.05} />
              ) : (
                <Fingerprint size={22} color="#7C3AED" strokeWidth={2.05} />
              )}
              <AppText variant="bodySemiBold" color="#0F172A" style={styles.biometricLabel}>
                Unlock with {bioShortLabel}
              </AppText>
            </Pressable>

            {/* Organization Footer (tappable for Workspace & Server settings) */}
            <Pressable
              testID="login-org-footer"
              accessibilityRole="button"
              accessibilityLabel="Organization workspace and HR access info"
              onPress={() => {
                setOrgModalFeedback(null);
                setOrgModalVisible(true);
              }}
              hitSlop={8}
              style={({ pressed }) => [styles.footerRow, pressed ? styles.pressedOpacity : undefined]}
            >
              <ShieldQuestionMark size={15} color="#64748B" strokeWidth={1.9} />
              <AppText variant="caption" color="#64748B" style={styles.footerText}>
                Managed by your organization · Contact HR for access
              </AppText>
            </Pressable>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Organization Workspace & Connection Sheet Modal */}
      <Modal
        visible={orgModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setOrgModalVisible(false)}
      >
        <View style={styles.modalScrim}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setOrgModalVisible(false)} />
          <View style={[styles.modalSheet, Shadows.elevatedMd]}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleGroup}>
                <View style={styles.modalIconBadge}>
                  <Building2 size={18} color="#0D6EFD" strokeWidth={2.1} />
                </View>
                <View>
                  <AppText variant="h3" color="#0F172A">
                    Organization Workspace
                  </AppText>
                  <AppText variant="caption" color="#64748B">
                    Tenant routing &amp; HR access
                  </AppText>
                </View>
              </View>
              <Pressable
                onPress={() => setOrgModalVisible(false)}
                hitSlop={10}
                style={({ pressed }) => [styles.modalCloseBtn, pressed ? styles.pressed : undefined]}
              >
                <X size={18} color="#475569" strokeWidth={2.2} />
              </Pressable>
            </View>

            <View style={styles.modalHrNote}>
              <ShieldQuestionMark size={16} color="#475569" strokeWidth={2} />
              <AppText variant="caption" color="#475569" style={styles.flex}>
                Employee accounts are provisioned by your company HR administrator. Contact HR if you
                need credentials or your workspace slug.
              </AppText>
            </View>

            <View style={styles.modalFieldBlock}>
              <AppText variant="captionSemiBold" color="#0F172A">
                Company Workspace Slug (Optional)
              </AppText>
              <View style={styles.modalInputRow}>
                <TextInput
                  value={workspaceSlug}
                  onChangeText={setWorkspaceSlug}
                  placeholder="company-slug"
                  placeholderTextColor="#94A3B8"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.modalInput}
                />
                <Pressable
                  disabled={resolvingTenant}
                  onPress={() => void handleResolveTenant()}
                  style={({ pressed }) => [
                    styles.modalActionBtn,
                    pressed ? styles.pressed : undefined,
                  ]}
                >
                  {resolvingTenant ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <AppText variant="captionSemiBold" color="#FFFFFF">
                      Resolve
                    </AppText>
                  )}
                </Pressable>
              </View>
            </View>

            <View style={styles.modalFieldBlock}>
              <View style={styles.modalLabelInline}>
                <Server size={13} color="#64748B" strokeWidth={2} />
                <AppText variant="captionSemiBold" color="#0F172A">
                  API Server Endpoint
                </AppText>
              </View>
              <View style={styles.modalInputRow}>
                <TextInput
                  value={apiServerUrl}
                  onChangeText={setApiServerUrl}
                  placeholder="https://www.masterhrms.com"
                  placeholderTextColor="#94A3B8"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.modalInput}
                />
                <Pressable
                  onPress={handleSaveServerUrl}
                  style={({ pressed }) => [
                    styles.modalActionBtnSecondary,
                    pressed ? styles.pressed : undefined,
                  ]}
                >
                  <AppText variant="captionSemiBold" color="#0F172A">
                    Save
                  </AppText>
                </Pressable>
              </View>
            </View>

            {orgModalFeedback ? (
              <View
                style={[
                  styles.modalFeedback,
                  orgModalFeedback.tone === 'success'
                    ? styles.modalFeedbackSuccess
                    : styles.modalFeedbackError,
                ]}
              >
                {orgModalFeedback.tone === 'success' ? (
                  <CheckCircle2 size={15} color="#15803D" strokeWidth={2.2} />
                ) : (
                  <AlertCircle size={15} color="#BE123C" strokeWidth={2.2} />
                )}
                <AppText
                  variant="caption"
                  color={orgModalFeedback.tone === 'success' ? '#15803D' : '#BE123C'}
                  style={styles.flex}
                >
                  {orgModalFeedback.text}
                </AppText>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FFFFFF',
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
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  mainInner: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },

  // ── Orbital Logo Hero ────────────────────────────────────────────
  heroStageWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
    marginBottom: 4,
  },
  heroStage: {
    width: 310,
    height: 240,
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
    width: 96,
    height: 96,
    borderRadius: 27,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.96)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    ...Platform.select({
      web: {
        boxShadow:
          '0 14px 32px rgba(79, 70, 229, 0.14), 0 6px 16px rgba(249, 115, 22, 0.10), 0 2px 6px rgba(15, 23, 42, 0.06)',
      },
      default: {
        boxShadow: '0 12px 28px rgba(79, 70, 229, 0.14)',
      },
    }),
  },

  // ── Headline Block ───────────────────────────────────────────────
  headlineBlock: {
    alignItems: 'center',
    marginBottom: 22,
  },
  welcomeTitle: {
    fontSize: 31,
    lineHeight: 36,
    letterSpacing: -0.85,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 5,
    letterSpacing: -0.1,
  },
  tenantChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 10,
    paddingHorizontal: 11,
    paddingVertical: 4.5,
    borderRadius: Radius.full,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  tenantChipText: {
    fontSize: 11.5,
  },

  // ── Banners ──────────────────────────────────────────────────────
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 10,
    marginBottom: 14,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 10,
    marginBottom: 14,
  },
  bannerText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 17.5,
  },

  // ── Floating Inputs ──────────────────────────────────────────────
  formSection: {
    gap: 13,
  },
  inputBox: {
    height: 58,
    borderRadius: 15,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  inputBoxDefault: {
    backgroundColor: '#F4F6FA',
    borderWidth: 1.15,
    borderColor: '#D6DEE8',
  },
  inputBoxFocused: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#1D6FD8',
    ...Platform.select({
      web: {
        boxShadow:
          '0 0 0 4px rgba(13, 110, 253, 0.13), 0 6px 18px rgba(13, 110, 253, 0.12)',
      },
      default: {
        boxShadow: '0 4px 16px rgba(13, 110, 253, 0.18)',
      },
    }),
  },
  inputIconWrap: {
    width: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputSep: {
    width: 1,
    height: 26,
    backgroundColor: '#DCE3EC',
    marginHorizontal: 12,
  },
  inputSepFocused: {
    backgroundColor: 'rgba(29, 111, 216, 0.22)',
  },
  inputFieldCol: {
    flex: 1,
    justifyContent: 'center',
    minWidth: 0,
  },
  floatingLabel: {
    fontSize: 11.5,
    lineHeight: 14,
    letterSpacing: 0,
    marginBottom: 1.5,
  },
  textInput: {
    color: '#0F172A',
    padding: 0,
    margin: 0,
  },
  textInputWithLabel: {
    fontFamily: FontFamily.medium,
    fontSize: 15,
    lineHeight: 20,
    height: 22,
  },
  textInputCentered: {
    fontFamily: FontFamily.regular,
    fontSize: 15.5,
    lineHeight: 22,
    height: 26,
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
    padding: 4,
  },

  // ── Forgot Password ──────────────────────────────────────────────
  forgotRow: {
    alignItems: 'flex-end',
    marginTop: -2,
    marginBottom: 4,
  },
  forgotText: {
    fontSize: 13.5,
    fontWeight: '600',
    letterSpacing: -0.1,
  },

  // ── Primary CTA & Divider ────────────────────────────────────────
  signInBtn: {
    width: '100%',
    height: 54,
    marginTop: 10,
  },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 15,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E5EAF1',
  },
  orText: {
    fontSize: 13,
    fontFamily: FontFamily.medium,
  },

  // ── Biometric Button ─────────────────────────────────────────────
  biometricBtn: {
    width: '100%',
    height: 54,
    borderRadius: Radius.full,
    backgroundColor: '#F5F7FA',
    borderWidth: 1.15,
    borderColor: '#DCE3EC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  biometricBtnPressed: {
    backgroundColor: '#EEF2F7',
    transform: [{ scale: 0.985 }],
  },
  biometricLabel: {
    fontSize: 15.5,
    fontFamily: FontFamily.bold,
    letterSpacing: -0.2,
  },

  // ── Footer ───────────────────────────────────────────────────────
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 22,
    paddingVertical: 4,
  },
  footerText: {
    fontSize: 12.5,
    lineHeight: 17,
    letterSpacing: -0.1,
  },

  // ── Organization Settings Modal ──────────────────────────────────
  modalScrim: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
    gap: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  modalTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  modalIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: Radius.full,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalHrNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 11,
  },
  modalFieldBlock: {
    gap: 7,
  },
  modalLabelInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  modalInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  modalInput: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1.15,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    fontSize: 13.5,
    fontFamily: FontFamily.medium,
    color: '#0F172A',
  },
  modalActionBtn: {
    height: 44,
    minWidth: 78,
    borderRadius: 12,
    backgroundColor: '#0D6EFD',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  modalActionBtnSecondary: {
    height: 44,
    minWidth: 68,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  modalFeedback: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
  },
  modalFeedbackSuccess: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  modalFeedbackError: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FECDD3',
  },

  // ── Shared Pressed States ────────────────────────────────────────
  pressed: {
    opacity: 0.82,
    transform: [{ scale: 0.97 }],
  },
  pressedOpacity: {
    opacity: 0.7,
  },
});
