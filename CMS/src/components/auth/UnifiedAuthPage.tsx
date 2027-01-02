'use client';

import React, { useEffect, useState, useRef, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, setToken, hasActiveAuthSession, API_BASE } from '@/src/lib/api';
import { sealPqcAuthPayload } from '@/src/lib/pqc-client';
import { resolveTenantSubdomainOrigin, isTenantSubdomainReachable } from '@/src/lib/platform-domain';
import { toast } from 'sonner';
import {
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Smartphone,
  KeyRound,
  ArrowLeft,
  RefreshCw,
  Eye,
  EyeOff,
  Building2,
} from 'lucide-react';
import { useAppConfig } from '@/src/lib/useAppConfig';
import { useTenantBranding } from '@/src/lib/useTenantBranding';
import { ThemeToggle } from '@/src/components/theme-toggle';
import { cn } from '@/src/lib/utils';
import { resolveDefaultRoute, extractRolesFromToken, isSafeRelativeUrl } from '@/src/lib/auth-navigation';
import { TurnstileWidget, TurnstileWidgetRef } from '@/src/components/security/turnstile-widget';
import { AnimatedOtpVerification } from '@/components/otp-verification';
import { PasswordStrengthField } from '@/components/password-strength';

export function UnifiedAuthPage({ defaultMode = 'signin' }: { defaultMode?: 'signin' | 'forgot' | 'reset' | 'verify' }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-light dark:bg-slate-950">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      }
    >
      <UnifiedAuthContent defaultMode={defaultMode} />
    </Suspense>
  );
}

function UnifiedAuthContent({ defaultMode }: { defaultMode: 'signin' | 'forgot' | 'reset' | 'verify' }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const qc = useQueryClient();
  const { appConfig } = useAppConfig();
  const { branding } = useTenantBranding();

  const queryMode = searchParams.get('mode') as 'signin' | 'forgot' | 'reset' | 'verify' | null;
  const rawRedirect = searchParams.get('redirect') || undefined;
  const redirect = rawRedirect && isSafeRelativeUrl(rawRedirect) ? rawRedirect : undefined;
  const searchCode = searchParams.get('code') || undefined;
  const searchToken = searchParams.get('token') || undefined;
  const searchOAuthCode = searchParams.get('oauth_code') || undefined;
  const searchError = searchParams.get('error') || undefined;
  const searchProvider = searchParams.get('provider') || undefined;
  const searchTenantSlug = searchParams.get('tenantSlug') || undefined;
  const searchEmail = searchParams.get('email') || undefined;

  const handoffInFlightRef = useRef(false);
  const preservedRedirectRef = useRef<string | undefined>(redirect);
  if (redirect) {
    preservedRedirectRef.current = redirect;
  }

  const issueCrossOriginHandoffUrl = useCallback(
    async (
      targetOrigin: string,
      targetRoute: string,
      opts?: { provider?: string; pqcProof?: any }
    ): Promise<string | null> => {
      const safeTarget = isSafeRelativeUrl(targetRoute) ? targetRoute : '/';
      try {
        const xfer = await api.post('/auth/handoff-code', {
          redirect: safeTarget,
          pqcProof: opts?.pqcProof || undefined,
        });
        if (xfer?.code) {
          const params = new URLSearchParams();
          params.set('code', String(xfer.code));
          if (opts?.provider) params.set('provider', opts.provider);
          params.set('redirect', safeTarget);
          return `${targetOrigin}/auth?${params.toString()}`;
        }
      } catch {
        // Never leak raw JWTs into query strings on fallback
      }
      return null;
    },
    []
  );

  const isResetFlow = queryMode === 'reset' || (queryMode !== 'verify' && Boolean(searchToken) && !searchToken?.includes('.'));
  const resolvedInitialMode: 'signin' | 'forgot' | 'reset' | 'verify' =
    isResetFlow
      ? 'reset'
      : queryMode === 'forgot' || queryMode === 'verify'
        ? queryMode
        : defaultMode;
  const [mode, setMode] = useState<'signin' | 'forgot' | 'reset' | 'verify'>(resolvedInitialMode);

  const [loginMethod, setLoginMethod] = useState<'email' | 'phone'>('email');
  const [email, setEmail] = useState(searchEmail || '');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [dialCode, setDialCode] = useState('+91');
  const [resetToken, setResetToken] = useState(isResetFlow ? (searchToken || '') : '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const isTurnstileDisabledInLocalDev =
    process.env.NODE_ENV === 'development' &&
    process.env.NEXT_PUBLIC_TURNSTILE_ENFORCEMENT_MODE === 'off';
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReady, setTurnstileReady] = useState(isTurnstileDisabledInLocalDev);
  const [turnstileError, setTurnstileError] = useState(false);
  const turnstileRef = useRef<TurnstileWidgetRef>(null);

  // Separate Turnstile state for forgot/reset-otp/resend-verification modes (FIX-011)
  const [actionTurnstileToken, setActionTurnstileToken] = useState('');
  const [actionTurnstileReady, setActionTurnstileReady] = useState(isTurnstileDisabledInLocalDev);
  const [actionTurnstileError, setActionTurnstileError] = useState(false);
  const actionTurnstileRef = useRef<TurnstileWidgetRef>(null);

  const resetActionTurnstile = useCallback(() => {
    actionTurnstileRef.current?.reset();
    setActionTurnstileToken('');
    setActionTurnstileReady(isTurnstileDisabledInLocalDev);
    setActionTurnstileError(false);
  }, [isTurnstileDisabledInLocalDev]);

  const handleActionTurnstileSuccess = useCallback((t: string) => {
    setActionTurnstileToken(t);
    setActionTurnstileReady(true);
    setActionTurnstileError(false);
  }, []);

  const handleActionTurnstileExpire = useCallback(() => {
    setActionTurnstileToken('');
    setActionTurnstileReady(false);
  }, []);

  const handleActionTurnstileError = useCallback(() => {
    setActionTurnstileReady(false);
    setActionTurnstileError(true);
  }, []);

  useEffect(() => {
    resetActionTurnstile();
  }, [mode, resetActionTurnstile]);

  // Sync token from URL query params
  useEffect(() => {
    if (isResetFlow && searchToken) {
      setResetToken(searchToken);
      setMode('reset');
    }
    if (searchEmail) {
      setEmail(searchEmail);
    }
  }, [searchToken, searchEmail, isResetFlow]);

  // OTP Verification state
  const [otpCode, setOtpCode] = useState('');
  const [otpVerified, setOtpVerified] = useState(isResetFlow && Boolean(searchToken));
  const [resendCountdown, setResendCountdown] = useState(30);
  const [canResend, setCanResend] = useState(false);
  const [maskedEmail, setMaskedEmail] = useState('');

  // 2FA / TOTP Challenge State
  const [isMfaStep, setIsMfaStep] = useState(false);
  const [mfaToken, setMfaToken] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [isBackupMode, setIsBackupMode] = useState(false);

  // Countdown timer for OTP resend
  useEffect(() => {
    if (resendCountdown > 0 && !canResend) {
      const timer = setInterval(() => {
        setResendCountdown((prev) => {
          if (prev <= 1) {
            setCanResend(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [resendCountdown, canResend]);

  // Query OAuth config from backend
  const { data: oauthConfig } = useQuery({
    queryKey: ['oauth-config'],
    queryFn: async () => {
      try {
        return await api.get('/auth/oauth/config');
      } catch {
        return null;
      }
    },
  });

  // Query Tenant Login Credentials from DB for the active workspace host
  const { data: tenantCredsData } = useQuery({
    queryKey: ['tenant-public-credentials', branding?.slug],
    queryFn: async () => {
      try {
        const slugParam = branding?.slug ? `?slug=${encodeURIComponent(branding.slug)}` : '';
        return await api.get(`/auth/public/tenant/credentials${slugParam}`);
      } catch {
        return null;
      }
    },
    staleTime: 60 * 1000,
  });

  const tenantAdminCreds = tenantCredsData?.credentials?.tenantAdmin || null;
  const hrAdminCreds = tenantCredsData?.credentials?.hrAdmin || null;
  const employeeCreds = tenantCredsData?.credentials?.employee || null;
  const isResolvedTenantHost = Boolean(
    tenantCredsData?.tenant?.name ||
    (branding?.resolved && branding?.slug && branding.slug !== 'default')
  );
  const resolvedTenantName =
    tenantCredsData?.tenant?.name ||
    (branding?.resolved && branding?.slug && branding.slug !== 'default' ? branding.name : '');
  const hasWorkspaceCreds =
    process.env.NEXT_PUBLIC_ENABLE_DEMO_CREDENTIALS === 'true' &&
    Boolean(tenantAdminCreds || hrAdminCreds || employeeCreds);

  const logoLightUrl =
    (isResolvedTenantHost && branding?.isWhiteLabeled && branding?.logoUrl ? branding.logoUrl : null) ||
    appConfig?.logoLightUrl ||
    branding?.logoUrl ||
    '/logo.webp';
  const logoDarkUrl =
    (isResolvedTenantHost && branding?.isWhiteLabeled && branding?.logoDark ? branding.logoDark : null) ||
    appConfig?.logoDarkUrl ||
    branding?.logoDark ||
    '/white-logo.webp';
  const appName = resolvedTenantName || appConfig?.appName || branding?.name || 'MasterHRMS';
  const rawFooter = (isResolvedTenantHost ? branding?.footerText : null) || appConfig?.footerText || branding?.footerText;
  const footerText =
    rawFooter && !rawFooter.includes("Apex HRMS") && !rawFooter.includes("Persisted Forever")
      ? rawFooter
      : `© ${new Date().getFullYear()} Webfamily Tech Solutions. All rights reserved.`;

  const googleVisible = Boolean(oauthConfig?.google?.enabled);
  const githubVisible = Boolean(oauthConfig?.github?.enabled);
  const microsoftVisible = Boolean(oauthConfig?.microsoft?.enabled);
  const appleVisible = Boolean(oauthConfig?.apple?.enabled);
  const linkedinVisible = Boolean(oauthConfig?.linkedin?.enabled);
  const facebookVisible = Boolean(oauthConfig?.facebook?.enabled);

  type OAuthProviderItem = {
    id: 'google' | 'github' | 'microsoft' | 'apple' | 'linkedin' | 'facebook';
    name: string;
    icon: React.ReactNode;
  };

  const enabledProviders: OAuthProviderItem[] = [
    googleVisible && {
      id: 'google' as const,
      name: 'Google',
      icon: (
        <svg className="size-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z" />
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3a7.17 7.17 0 0 1-10.67-3.77H1.39v3.09A12 12 0 0 0 12 24Z" />
          <path fill="#FBBC05" d="M5.39 14.32A7.21 7.21 0 0 1 5.01 12c0-.81.14-1.59.38-2.32V6.59H1.39A12 12 0 0 0 0 12c0 1.94.46 3.77 1.39 5.41l4-3.09Z" />
          <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.59 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.39 6.59l4 3.09A7.15 7.15 0 0 1 12 4.75Z" />
        </svg>
      ),
    },
    githubVisible && {
      id: 'github' as const,
      name: 'GitHub',
      icon: (
        <svg className="size-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.1.78-.25.78-.55 0-.27-.01-1.17-.02-2.12-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.7 1.25 3.36.96.1-.74.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.18-3.09-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.16 1.18a10.95 10.95 0 0 1 5.76 0c2.19-1.49 3.16-1.18 3.16-1.18.62 1.59.23 2.76.11 3.05.74.8 1.18 1.83 1.18 3.09 0 4.42-2.7 5.39-5.26 5.68.42.36.79 1.07.79 2.15 0 1.55-.01 2.8-.01 3.18 0 .31.21.66.79.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
        </svg>
      ),
    },
    microsoftVisible && {
      id: 'microsoft' as const,
      name: 'Microsoft',
      icon: (
        <svg className="size-4 shrink-0" viewBox="0 0 21 21" aria-hidden="true">
          <rect x="1" y="1" width="9" height="9" fill="#F25022" />
          <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
          <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
          <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
        </svg>
      ),
    },
    appleVisible && {
      id: 'apple' as const,
      name: 'Apple',
      icon: (
        <svg className="size-4 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M16.37 1.64c0 1.14-.42 2.21-1.18 3.01-.8.85-2.08 1.5-3.25 1.41-.14-1.11.4-2.29 1.15-3.07.82-.85 2.18-1.46 3.28-1.35Zm3.82 16.01c-.56 1.28-.83 1.85-1.56 2.98-1.01 1.55-2.43 3.48-4.2 3.49-1.57.02-1.97-1.02-4.1-.99-2.13.01-2.57 1.01-4.14.99-1.77-.01-3.12-1.76-4.13-3.31-2.83-4.31-3.13-9.37-1.38-12.06 1.24-1.91 3.19-3.03 5.03-3.03 1.87 0 3.05 1.03 4.6 1.03 1.5 0 2.41-1.03 4.58-1.03 1.63 0 3.36.89 4.6 2.43-4.04 2.22-3.38 7.99.7 9.5Z" />
        </svg>
      ),
    },
    linkedinVisible && {
      id: 'linkedin' as const,
      name: 'LinkedIn',
      icon: (
        <svg className="size-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#0A66C2" d="M20.45 20.45h-3.56v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.72v20.56C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.72V1.72C24 .77 23.2 0 22.22 0Z" />
        </svg>
      ),
    },
    facebookVisible && {
      id: 'facebook' as const,
      name: 'Facebook',
      icon: (
        <svg className="size-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#1877F2" d="M24 12.07C24 5.41 18.63 0 12 0S0 5.41 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.69.24 2.69.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.88v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07Z" />
        </svg>
      ),
    },
  ].filter(Boolean) as OAuthProviderItem[];

  const anySocialVisible = enabledProviders.length > 0;

  useEffect(() => {
    if (isResetFlow) return;
    if (handoffInFlightRef.current) return;

    const completeOAuthSession = async (
      issuedToken: string,
      opts?: { provider?: string; tenantSlug?: string; redirectTarget?: string; pqcProof?: any }
    ) => {
      setToken(issuedToken, opts?.pqcProof);
      const { roles, isImpersonating } = extractRolesFromToken(issuedToken);
      if (isImpersonating) {
        localStorage.setItem('hrms_impersonation_active', 'true');
      }
      qc.invalidateQueries({ queryKey: ['current-session-user'] });
      const prov = opts?.provider || searchProvider;
      toast.success(`Successfully signed in${prov ? ` with ${prov.toUpperCase()}` : ''}!`);
      const requestedRedirect =
        (opts?.redirectTarget && isSafeRelativeUrl(opts.redirectTarget) ? opts.redirectTarget : undefined) ||
        preservedRedirectRef.current ||
        redirect;
      const targetRoute = resolveDefaultRoute(roles, requestedRedirect, { isImpersonating });

      const isSuperAdmin = roles.includes('super_admin');
      const tSlug = opts?.tenantSlug || searchTenantSlug;
      if (!isSuperAdmin && tSlug && typeof window !== 'undefined') {
        const targetOrigin = resolveTenantSubdomainOrigin({ tenantSlug: tSlug });
        if (targetOrigin && targetOrigin !== window.location.origin && (await isTenantSubdomainReachable(targetOrigin))) {
          const handoffUrl = await issueCrossOriginHandoffUrl(targetOrigin, targetRoute, {
            provider: prov,
            pqcProof: opts?.pqcProof,
          });
          if (handoffUrl) {
            window.location.href = handoffUrl;
            return;
          }
        }
      }

      window.location.href = targetRoute;
    };

    const incomingHandoffCode = searchCode || searchOAuthCode;
    if (incomingHandoffCode) {
      handoffInFlightRef.current = true;
      const capturedRedirect = preservedRedirectRef.current || redirect;
      const capturedProvider = searchProvider;
      const capturedTenantSlug = searchTenantSlug;

      (async () => {
        try {
          if (typeof window !== 'undefined') {
            window.history.replaceState({}, '', window.location.pathname);
          }
          const exchanged = await api.post('/auth/exchange-handoff', { code: incomingHandoffCode });
          if (exchanged?.requires2FA && exchanged?.mfaToken) {
            sessionStorage.setItem('mfa_temp_token', exchanged.mfaToken);
            sessionStorage.setItem('mfa_masked_email', exchanged.maskedEmail || exchanged.email || '');
            sessionStorage.setItem('mfa_is_setup', exchanged.isSetup ? 'true' : 'false');
            sessionStorage.setItem('mfa_method', exchanged.twoFactorMethod || 'EMAIL_OTP');
            sessionStorage.setItem('mfa_remember_me', '1');
            toast.info(
              exchanged.twoFactorMethod === 'TOTP'
                ? 'Please enter the 6-digit code from your authenticator app.'
                : 'A 6-digit verification code has been sent to your email.'
            );
            router.push(
              `/verify-2fa${capturedRedirect ? `?redirect=${encodeURIComponent(capturedRedirect)}` : ''}`
            );
            return;
          }
          if (exchanged?.token) {
            const safeExchangedRedirect =
              exchanged.redirect && isSafeRelativeUrl(exchanged.redirect)
                ? exchanged.redirect
                : capturedRedirect;
            await completeOAuthSession(exchanged.token, {
              provider: exchanged.provider || capturedProvider,
              tenantSlug: exchanged.tenantSlug || capturedTenantSlug,
              redirectTarget: safeExchangedRedirect,
              pqcProof: exchanged.pqcProof || undefined,
            });
            return;
          }
          handoffInFlightRef.current = false;
          toast.error('Sign-in handoff code expired or invalid. Please sign in again.');
        } catch (err: any) {
          handoffInFlightRef.current = false;
          toast.error(err?.message || 'Sign-in handoff code expired or invalid. Please sign in again.');
        }
      })();
      return;
    }

    // Safe backward fallback for legacy magic-link ?token= URLs (captures redirect before cleaning URL)
    if (searchToken && searchToken.includes('.')) {
      handoffInFlightRef.current = true;
      const capturedRedirect = preservedRedirectRef.current || redirect;
      (async () => {
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', window.location.pathname);
        }
        await completeOAuthSession(searchToken, { redirectTarget: capturedRedirect });
      })();
      return;
    }

    if (searchError) {
      toast.error(decodeURIComponent(searchError));
    }

    if (typeof window !== 'undefined' && hasActiveAuthSession() && mode === 'signin' && !handoffInFlightRef.current) {
      let cancelled = false;
      (async () => {
        try {
          const me = await api.get('/auth/me');
          if (cancelled || !me?.id) return;
          const roles: string[] = Array.isArray(me.roles) ? me.roles : [];
          const isImpersonating = Boolean(me.isImpersonating);
          const isSuperAdmin = roles.includes('super_admin');
          const onboardingRedirect =
            !isSuperAdmin && !isImpersonating && me.requiresOnboarding
              ? (typeof me.onboardingRoute === 'string' && me.onboardingRoute.startsWith('/onboarding')
                  ? me.onboardingRoute
                  : '/onboarding')
              : null;
          const targetRoute =
            onboardingRedirect ||
            resolveDefaultRoute(roles, preservedRedirectRef.current || redirect, { isImpersonating });
          const tSlug = me.tenant?.slug || me.profile?.tenant?.slug;
          if (!isSuperAdmin && tSlug) {
            const targetOrigin = resolveTenantSubdomainOrigin({ tenantSlug: tSlug });
            if (targetOrigin && targetOrigin !== window.location.origin && (await isTenantSubdomainReachable(targetOrigin))) {
              const handoffUrl = await issueCrossOriginHandoffUrl(targetOrigin, targetRoute);
              if (!cancelled && handoffUrl) {
                window.location.href = handoffUrl;
                return;
              }
            }
          }
          if (!cancelled) {
            window.location.href = targetRoute;
          }
        } catch {
          // Stale or expired cookie — stay on login page
        }
      })();
      return () => {
        cancelled = true;
      };
    }
  }, [searchCode, searchOAuthCode, searchToken, searchError, searchProvider, searchTenantSlug, router, redirect, qc, mode, isResetFlow, issueCrossOriginHandoffUrl]);

  const handleTurnstileSuccess = useCallback((t: string) => {
    setTurnstileToken(t);
    setTurnstileReady(true);
    setTurnstileError(false);
  }, []);

  const handleTurnstileExpire = useCallback(() => {
    setTurnstileToken('');
    setTurnstileReady(false);
  }, []);

  const handleTurnstileError = useCallback(() => {
    setTurnstileReady(false);
    setTurnstileError(true);
    // Do NOT toast here — widget shows its own error UI; toasting creates alarm
  }, []);

  // Sign in / Sign up submit (FIX-082 + Wave FS-1 email/phone parity)
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = email.trim();
    const cleanPhone = phoneNumber.trim();
    const cleanPhoneDigits = cleanPhone.replace(/\D/g, '');
    // P3-AUTH-016: Preserve leading/trailing spaces inside passwords verbatim
    const cleanPassword = password;

    if (loginMethod === 'phone') {
      if (cleanPhoneDigits.length < 7 || cleanPhoneDigits.length > 15) {
        return toast.error('Please enter a valid mobile number (7–15 digits)');
      }
    } else if (!cleanEmail) {
      return toast.error('Please enter your work email address');
    }
    if (!cleanPassword) return toast.error('Please enter your account password');
    // If turnstile widget errored (network/CSP issue), allow submission — backend enforces
    // If token is simply not yet ready (widget still loading), warn and return
    if (!isTurnstileDisabledInLocalDev && !turnstileToken && !turnstileError) {
      toast.error('Please complete the security verification challenge.');
      return;
    }

    setLoading(true);

    try {
      const rawLoginPayload =
        loginMethod === 'phone'
          ? {
              phone: cleanPhone,
              dialCode,
              password: cleanPassword,
              rememberMe,
            }
          : {
              email: cleanEmail,
              password: cleanPassword,
              rememberMe,
            };
      const { pqcEnvelope } = await sealPqcAuthPayload(rawLoginPayload);

      const res = await api.post(
        '/auth/login',
        pqcEnvelope
          ? { pqcEnvelope, rememberMe, turnstileToken: turnstileToken || undefined }
          : { ...rawLoginPayload, turnstileToken: turnstileToken || undefined }
      );

      if (res.requires2FA) {
        sessionStorage.setItem('mfa_temp_token', res.mfaToken);
        sessionStorage.setItem('mfa_masked_email', res.maskedEmail || res.email);
        sessionStorage.setItem('mfa_is_setup', res.isSetup ? 'true' : 'false');
        sessionStorage.setItem('mfa_method', res.twoFactorMethod || 'EMAIL_OTP');
        sessionStorage.setItem('mfa_remember_me', rememberMe ? '1' : '0');
        toast.info(res.message || (res.twoFactorMethod === 'TOTP' ? 'Please enter the 6-digit code from your authenticator app.' : 'A 6-digit verification code has been sent to your email.'));
        router.push(`/verify-2fa${redirect ? `?redirect=${encodeURIComponent(redirect)}` : ''}`);
        return;
      }

      if (res.token) {
        setToken(res.token, res.pqcProof);
        qc.invalidateQueries({ queryKey: ['current-session-user'] });
        toast.success('Signed in successfully!');

        const verifiedRoles = res.roles || res.user?.roles || extractRolesFromToken(res.token).roles;
        const isSuperAdmin = verifiedRoles.includes('super_admin');
        const isImpersonating = res.isImpersonating || extractRolesFromToken(res.token).isImpersonating;

        const normalizedVerified = verifiedRoles.map((r: string) => String(r).toLowerCase().replace(/[-_ ]/g, ''));
        const isTenantAdminRole = normalizedVerified.some((r: string) =>
          ['tenantadmin', 'workspaceadmin', 'organizationadmin', 'admin', 'owner'].includes(r)
        );

        const apiDefaultDashboard =
          typeof res.defaultDashboardRoute === 'string' && isSafeRelativeUrl(res.defaultDashboardRoute)
            ? res.defaultDashboardRoute
            : null;
        const hasExplicitSafeRedirect =
          Boolean(
            redirect &&
              isSafeRelativeUrl(redirect) &&
              redirect !== '/' &&
              !redirect.startsWith('/login') &&
              !redirect.startsWith('/auth')
          );

        const targetRoute =
          !isSuperAdmin && isTenantAdminRole && res.requiresOnboarding
            ? (typeof res.onboardingRoute === 'string' && res.onboardingRoute.startsWith('/onboarding')
                ? res.onboardingRoute
                : '/onboarding')
            : !hasExplicitSafeRedirect && apiDefaultDashboard
              ? apiDefaultDashboard
              : resolveDefaultRoute(verifiedRoles, redirect, {
                  isImpersonating,
                  workspaceRoleName: res.workspaceRole?.name || res.user?.workspaceRole?.name || res.user?.profile?.workspaceRole?.name || null,
                });

        // Redirect non-super-admin tenant users to {companySlug}.{domain} using single-use handoff code
        if (!isSuperAdmin && typeof window !== 'undefined') {
          const targetOrigin = resolveTenantSubdomainOrigin({
            tenantSlug: res.tenantSlug || res.user?.tenantSlug || res.user?.tenant?.slug,
            workspaceUrl: res.workspaceUrl,
          });
          if (targetOrigin && (await isTenantSubdomainReachable(targetOrigin))) {
            const handoffUrl = await issueCrossOriginHandoffUrl(targetOrigin, targetRoute, {
              pqcProof: res.pqcProof,
            });
            if (handoffUrl) {
              window.location.href = handoffUrl;
              return;
            }
          }
        }

        window.location.href = targetRoute;
      }
    } catch (err: any) {
      toast.error(err.message || 'Authentication failed. Please check your credentials.');
      turnstileRef.current?.reset();
      setTurnstileToken('');
      setTurnstileReady(false);
      setTurnstileError(false);
    } finally {
      setLoading(false);
    }
  }

  // Forgot password submit
  async function handleForgotPassword(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return toast.error('Please enter your account email address.');

    setLoading(true);
    try {
      const res = await api.post('/auth/forgot-password', {
        email: cleanEmail,
        turnstileToken: actionTurnstileToken || undefined,
      });
      setMaskedEmail(res.maskedEmail || cleanEmail);
      toast.success(res.message || '6-digit verification code sent to your email.');
      setOtpVerified(false);
      setOtpCode('');
      setResendCountdown(30);
      setCanResend(false);
      setMode('reset');
    } catch (err: any) {
      resetActionTurnstile();
      toast.error(err.message || 'No account found with this email address. Please check your email.');
    } finally {
      setLoading(false);
    }
  }

  // Verify Reset OTP submit (Step 1 of reset)
  async function handleVerifyResetOtp(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return toast.error('Please enter your work email.');
    if (!otpCode || otpCode.trim().length < 6) {
      return toast.error('Please enter the complete 6-digit verification code.');
    }

    setLoading(true);
    try {
      const res = await api.post('/auth/verify-reset-otp', {
        email: cleanEmail,
        code: otpCode.trim(),
        turnstileToken: actionTurnstileToken || undefined,
      });
      if (res.resetToken) {
        setResetToken(res.resetToken);
      }
      setOtpVerified(true);
      toast.success(res.message || 'Verification code confirmed! Please set your new password.');
    } catch (err: any) {
      resetActionTurnstile();
      toast.error(err.message || 'Invalid or expired verification code. Please check and try again.');
    } finally {
      setLoading(false);
    }
  }

  // Reset password submit (Step 2 of reset)
  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) return toast.error('Please enter your work email.');
    if (!password) return toast.error('Please enter a new password.');
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$/.test(password)) {
      return toast.error(
        'Password must be 8–128 characters and include uppercase, lowercase, a number, and a special character.'
      );
    }
    if (password !== confirmPassword) return toast.error('New Password and Confirm Password do not match.');

    setLoading(true);
    try {
      const res = await api.post('/auth/reset-password', {
        email: cleanEmail,
        token: resetToken || undefined,
        code: !resetToken ? otpCode : undefined,
        newPassword: password,
      });

      toast.success(res.message || 'Password updated successfully! You can now sign in.');
      setPassword('');
      setConfirmPassword('');
      setOtpCode('');
      setResetToken('');
      setOtpVerified(false);
      setMode('signin');
      router.push(`/login?email=${encodeURIComponent(cleanEmail)}`);
    } catch (err: any) {
      toast.error(err.message || 'Failed to update password. Please check your reset link or code.');
    } finally {
      setLoading(false);
    }
  }

  // Verify email submit
  async function handleVerifyEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return toast.error('Please enter your email.');
    if (!otpCode || otpCode.length < 6) return toast.error('Please enter the 6-digit verification code.');

    setLoading(true);
    try {
      const res = await api.post('/auth/verify-email', { email, code: otpCode });
      toast.success(res.message || 'Email verified! You can now sign in.');
      setMode('signin');
    } catch (err: any) {
      toast.error(err.message || 'Verification code failed.');
    } finally {
      setLoading(false);
    }
  }

  // Resend email code
  async function handleResendVerification() {
    if (!email) return toast.error('Please specify your email.');
    setLoading(true);
    try {
      const res = await api.post('/auth/resend-verification', {
        email,
        turnstileToken: actionTurnstileToken || undefined,
      });
      toast.success(res.message || 'A new 6-digit code has been sent.');
      setResendCountdown(30);
      setCanResend(false);
    } catch (err: any) {
      toast.error(err.message || 'Failed to resend code.');
    } finally {
      resetActionTurnstile();
      setLoading(false);
    }
  }

  // MFA verify
  async function handleMfaVerify(e: React.FormEvent) {
    e.preventDefault();
    const cleanCode = mfaCode.trim();
    if (!cleanCode) {
      return toast.error(
        isBackupMode ? 'Please enter your emergency backup code' : 'Please enter your 6-digit authenticator code'
      );
    }

    setLoading(true);
    try {
      const mfaPayload = {
        mfaToken,
        code: cleanCode,
      };
      const { pqcEnvelope } = await sealPqcAuthPayload(mfaPayload);
      const res = await api.post('/auth/2fa/verify-login', pqcEnvelope ? { pqcEnvelope } : mfaPayload);

      if (res.token) {
        setToken(res.token, res.pqcProof);
        qc.invalidateQueries({ queryKey: ['current-session-user'] });
        toast.success('Identity verified! Signed in successfully.');

        const verifiedRoles = res.roles || res.user?.roles || extractRolesFromToken(res.token).roles;
        const isSuperAdmin = verifiedRoles.includes('super_admin');
        const isImpersonating = res.isImpersonating || extractRolesFromToken(res.token).isImpersonating;

        const targetRoute = resolveDefaultRoute(verifiedRoles, redirect, { isImpersonating });

        if (!isSuperAdmin && typeof window !== 'undefined') {
          const targetOrigin = resolveTenantSubdomainOrigin({
            tenantSlug: res.tenantSlug || res.user?.tenantSlug || res.user?.tenant?.slug,
            workspaceUrl: res.workspaceUrl,
          });
          if (targetOrigin && (await isTenantSubdomainReachable(targetOrigin))) {
            const handoffUrl = await issueCrossOriginHandoffUrl(targetOrigin, targetRoute, {
              pqcProof: res.pqcProof,
            });
            if (handoffUrl) {
              window.location.href = handoffUrl;
              return;
            }
          }
        }

        router.push(targetRoute);
      }
    } catch (err: any) {
      toast.error(err.message || 'Verification code failed. Please check your Authenticator app.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main
      id="main-content"
      className="min-h-screen w-full bg-[#F8FAFC] dark:bg-slate-950 grid grid-cols-1 lg:grid-cols-12"
    >
      {/* Left Form Column (HumaniZen 01.1 Split Auth) */}
      <div className="lg:col-span-6 xl:col-span-5 flex flex-col items-center justify-center p-4 sm:p-8 lg:p-10 relative">
        <div className="bg-white dark:bg-slate-900 border border-border/80 rounded-2xl shadow-sm w-full max-w-md sm:p-8 p-6 relative">
        {/* Floating Theme Switcher */}
        <div className="absolute top-4 right-4">
          <ThemeToggle />
        </div>

        {/* Brand Logo Header */}
        <div className="text-center mb-6">
          <Link href="/" className="inline-block mb-4">
            <img
              src={logoLightUrl}
              alt={appName}
              className="h-10 max-h-10 w-auto object-contain mx-auto dark:hidden"
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/logo.webp';
              }}
            />
            <img
              src={logoDarkUrl || logoLightUrl}
              alt={appName}
              className="h-10 max-h-10 w-auto object-contain mx-auto hidden dark:block"
              onError={(e) => {
                (e.target as HTMLImageElement).src = '/white-logo.webp';
              }}
            />
          </Link>
          {resolvedTenantName && (
            <div className="mb-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 border border-primary/20 px-3 py-0.5 text-xs font-semibold text-primary">
                <Building2 className="size-3" aria-hidden="true" />
                <span>{resolvedTenantName}</span>
              </span>
            </div>
          )}
          <h1 className="text-[28px] leading-[1.15] font-bold tracking-[-0.03em] text-title mb-2">
            {isMfaStep
              ? 'Two-Factor Authentication'
              : mode === 'forgot'
                ? 'Forgot Password'
                : mode === 'reset'
                  ? 'Reset Password'
                  : mode === 'verify'
                    ? 'Verify Email'
                    : resolvedTenantName
                      ? `Welcome to ${resolvedTenantName}`
                      : 'Welcome Back!'}
          </h1>
          <p className="text-sm text-default mb-0">
            {isMfaStep
              ? 'Enter your 6-digit authenticator or recovery code'
              : mode === 'forgot'
                ? 'Enter your account email to receive reset code'
                : mode === 'reset'
                  ? 'Enter the code and set your new password'
                  : mode === 'verify'
                    ? 'Enter the 6-digit confirmation code'
                    : resolvedTenantName
                      ? `Sign in to your ${resolvedTenantName} workspace`
                      : 'Sign in to your account'}
          </p>
        </div>

        {/* 2FA MFA Step */}
        {isMfaStep ? (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => {
                setIsMfaStep(false);
                setMfaCode('');
              }}
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <ArrowLeft className="size-3.5" />
              <span>Back to sign in</span>
            </button>

            {isBackupMode ? (
              <form onSubmit={handleMfaVerify} className="space-y-4">
                <div>
                  <label className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-1 block">
                    8-Character Recovery Code
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    autoFocus
                    placeholder="ABCD1234"
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    className="min-h-11 w-full px-3 py-2.5 text-center font-mono font-bold tracking-widest text-base border border-border-color rounded-md bg-white dark:bg-slate-800 text-title focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-11 w-full bg-primary text-white py-2.5 rounded-md text-base font-semibold hover:bg-primary/90 cursor-pointer transition-colors flex items-center justify-center gap-2"
                >
                  {loading ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
                  Verify & Sign In
                </button>
              </form>
            ) : (
              <AnimatedOtpVerification
                embedded
                asForm
                autoFocus
                value={mfaCode}
                onChange={setMfaCode}
                title="Two-Factor Security Code"
                subtitle="Enter the 6-digit code from your authenticator or email."
                submitLabel="Verify & Sign In"
                continueLabel="Opening workspace…"
                showResend={false}
                onVerify={async (code) => {
                  try {
                    const mfaPayload = { mfaToken, code };
                    const { pqcEnvelope } = await sealPqcAuthPayload(mfaPayload);
                    const res = await api.post('/auth/2fa/verify-login', pqcEnvelope ? { pqcEnvelope } : mfaPayload);
                    if (res.token) {
                      setToken(res.token, res.pqcProof);
                      qc.invalidateQueries({ queryKey: ['current-session-user'] });
                      toast.success('Identity verified! Signed in successfully.');
                      const verifiedRoles = res.roles || res.user?.roles || extractRolesFromToken(res.token).roles;
                      const isSuperAdmin = verifiedRoles.includes('super_admin');
                      const isImpersonating = res.isImpersonating || extractRolesFromToken(res.token).isImpersonating;
                      const targetRoute = resolveDefaultRoute(verifiedRoles, redirect, { isImpersonating });
                      window.setTimeout(async () => {
                        if (!isSuperAdmin && typeof window !== 'undefined') {
                          const targetOrigin = resolveTenantSubdomainOrigin({
                            tenantSlug: res.tenantSlug || res.user?.tenantSlug || res.user?.tenant?.slug,
                            workspaceUrl: res.workspaceUrl,
                          });
                          if (targetOrigin && (await isTenantSubdomainReachable(targetOrigin))) {
                            const handoffUrl = await issueCrossOriginHandoffUrl(targetOrigin, targetRoute, {
                              pqcProof: res.pqcProof,
                            });
                            if (handoffUrl) {
                              window.location.href = handoffUrl;
                              return;
                            }
                          }
                        }
                        router.push(targetRoute);
                      }, 1400);
                      return { ok: true };
                    }
                    return { ok: false, error: 'Verification code failed.' };
                  } catch (err: any) {
                    const msg = err?.message || 'Verification code failed. Please check your Authenticator app.';
                    toast.error(msg);
                    return { ok: false, error: msg };
                  }
                }}
              />
            )}

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => {
                  setIsBackupMode(!isBackupMode);
                  setMfaCode('');
                }}
                className="text-xs text-primary font-semibold hover:underline cursor-pointer"
              >
                {isBackupMode ? 'Use 6-Digit Authenticator Code' : 'Lost device? Use emergency recovery code'}
              </button>
            </div>
          </div>
        ) : mode === 'forgot' ? (
          /* FORGOT PASSWORD MODE */
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setMode('signin')}
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <ArrowLeft className="size-3.5" />
              <span>Return to sign in</span>
            </button>

            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div>
                <label htmlFor="forgot-email" className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-1 block">Email Address</label>
                <input
                  id="forgot-email"
                  name="email"
                  autoComplete="email"
                  type="email"
                  placeholder="you@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="min-h-11 w-full px-3 py-2.5 text-base border border-border-color rounded-md bg-white dark:bg-slate-800 text-title focus:outline-none focus:ring-1 focus:ring-primary"
                  required
                  autoFocus
                />
              </div>

              {!isTurnstileDisabledInLocalDev && (
                <div className="flex flex-col items-center gap-1.5">
                  <TurnstileWidget
                    ref={actionTurnstileRef}
                    action="forgot_password"
                    onSuccess={handleActionTurnstileSuccess}
                    onExpire={handleActionTurnstileExpire}
                    onError={handleActionTurnstileError}
                    size="flexible"
                    className="w-full"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading || (!isTurnstileDisabledInLocalDev && !actionTurnstileReady && !actionTurnstileError)}
                className="min-h-11 w-full bg-primary text-white py-2.5 rounded-md text-base font-semibold hover:bg-primary/90 disabled:opacity-50 cursor-pointer transition-colors flex items-center justify-center gap-2"
              >
                {loading ? <Loader2 className="size-4 animate-spin" /> : <Mail className="size-4" />}
                Send Reset Instructions
              </button>
            </form>
          </div>
        ) : mode === 'reset' ? (
          /* RESET PASSWORD MODE: STEP 1 (OTP ENTER) OR STEP 2 (NEW PASSWORD SET) */
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => {
                if (otpVerified && !resetToken) {
                  setOtpVerified(false);
                } else {
                  setResetToken('');
                  setMode('signin');
                }
              }}
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <ArrowLeft className="size-3.5" />
              <span>{otpVerified && !resetToken ? 'Back to verification code' : 'Return to sign in'}</span>
            </button>

            {resetToken ? (
              <div className="rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-3 flex items-start gap-2.5">
                <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-semibold text-emerald-900 dark:text-emerald-200">Reset Session Authenticated</p>
                  <p className="text-emerald-700 dark:text-emerald-400 mt-0.5">
                    Your verification is confirmed. Please set your new password below.
                  </p>
                </div>
              </div>
            ) : null}

            {!otpVerified && !resetToken ? (
              /* STEP 1: ANIMATED 3D SHIELD OTP ENTER SCREEN */
              <>
              <AnimatedOtpVerification
                embedded
                asForm
                autoFocus
                value={otpCode}
                onChange={setOtpCode}
                title="Enter 6-Digit Code"
                subtitle={`Enter the verification code sent to ${maskedEmail || email || 'your email'}`}
                verifiedTitle="Code verified"
                verifiedSubtitle="Proceeding to set your new password."
                submitLabel="Verify Code & Continue"
                continueLabel="Set New Password"
                initialResendSeconds={canResend ? 0 : resendCountdown}
                onResend={async () => {
                  const cleanEmail = email.trim().toLowerCase();
                  if (!cleanEmail) {
                    toast.error('Please enter your account email address.');
                    return;
                  }
                  if (!isTurnstileDisabledInLocalDev) {
                    toast.info('Please complete verification to request a new code.');
                    setMode('forgot');
                    return;
                  }
                  const res = await api.post('/auth/forgot-password', { email: cleanEmail });
                  setMaskedEmail(res.maskedEmail || cleanEmail);
                  toast.success(res.message || 'New 6-digit verification code sent.');
                }}
                onVerify={async (code) => {
                  const cleanEmail = email.trim().toLowerCase();
                  if (!cleanEmail) {
                    toast.error('Please enter your work email.');
                    return { ok: false, error: 'Please enter your work email first.' };
                  }
                  try {
                    const res = await api.post('/auth/verify-reset-otp', {
                      email: cleanEmail,
                      code: code.trim(),
                      turnstileToken: actionTurnstileToken || undefined,
                    });
                    if (res.resetToken) setResetToken(res.resetToken);
                    toast.success(res.message || 'Verification code confirmed! Please set your new password.');
                    window.setTimeout(() => setOtpVerified(true), 1200);
                    return { ok: true };
                  } catch (err: any) {
                    resetActionTurnstile();
                    const msg = err?.message || 'Invalid or expired verification code.';
                    toast.error(msg);
                    return { ok: false, error: msg };
                  }
                }}
                onContinue={() => setOtpVerified(true)}
              />
              {!isTurnstileDisabledInLocalDev && (
                <div className="flex flex-col items-center gap-1.5 pt-2">
                  <TurnstileWidget
                    ref={actionTurnstileRef}
                    action="verify_reset_otp"
                    onSuccess={handleActionTurnstileSuccess}
                    onExpire={handleActionTurnstileExpire}
                    onError={handleActionTurnstileError}
                    size="flexible"
                    className="w-full"
                  />
                </div>
              )}
              </>
            ) : (
              /* STEP 2: STARLOOM PASSWORD STRENGTH + CONFIRM */
              <form onSubmit={handleResetPassword} className="space-y-4">
                <div className="text-center pb-1">
                  <h3 className="text-base font-bold text-gray-900 dark:text-gray-100">Set New Password</h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    Enter your new secure password for <span className="font-semibold text-foreground">{email}</span>
                  </p>
                </div>

                <PasswordStrengthField
                  variant="inline"
                  label="New Password"
                  placeholder="Create a strong password"
                  value={password}
                  onChange={setPassword}
                  onSuggest={(generated) => setConfirmPassword(generated)}
                  required
                  inputTestId="reset-new-password-input"
                />

                <div>
                  <label className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-1 block">Confirm Password</label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    placeholder="Confirm new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="min-h-11 w-full px-3 py-2.5 text-base border border-border-color rounded-md bg-white dark:bg-slate-800 text-title focus:outline-none focus:ring-1 focus:ring-primary"
                    required
                  />
                  {password && confirmPassword ? (
                    <p className={`text-xs mt-1.5 font-medium flex items-center gap-1 ${password === confirmPassword ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>
                      {password === confirmPassword ? <CheckCircle2 className="size-3.5 shrink-0" /> : <AlertCircle className="size-3.5 shrink-0" />}
                      <span>{password === confirmPassword ? 'Passwords match' : 'Passwords do not match'}</span>
                    </p>
                  ) : null}
                </div>

                <button
                  type="submit"
                  disabled={loading || password.length < 8 || password !== confirmPassword}
                  className="min-h-11 w-full bg-primary text-white py-2.5 rounded-md text-base font-semibold hover:bg-primary/90 disabled:opacity-50 cursor-pointer transition-colors flex items-center justify-center gap-2"
                >
                  {loading ? <Loader2 className="size-4 animate-spin" /> : <Lock className="size-4" />}
                  Save New Password & Sign In
                </button>
              </form>
            )}
          </div>
        ) : mode === 'verify' ? (
          /* VERIFY EMAIL MODE */
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setMode('signin')}
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <ArrowLeft className="size-3.5" />
              <span>Return to sign in</span>
            </button>

            <div>
              <label htmlFor="verify-email" className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-1 block">Work Email</label>
              <input
                id="verify-email"
                name="email"
                autoComplete="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="min-h-11 w-full px-3 py-2.5 text-base border border-border-color rounded-md bg-white dark:bg-slate-800 text-title focus:outline-none focus:ring-1 focus:ring-primary"
                required
              />
            </div>

            <AnimatedOtpVerification
              embedded
              asForm
              value={otpCode}
              onChange={setOtpCode}
              title="Verify your email"
              subtitle={`Enter the 6-digit code sent to ${email || 'your email'}`}
              verifiedTitle="Email verified"
              verifiedSubtitle="Your account is ready. You can now sign in."
              submitLabel="Confirm Email Address"
              continueLabel="Sign In Now"
              initialResendSeconds={canResend ? 0 : resendCountdown}
              onResend={async () => {
                if (!email) {
                  toast.error('Please specify your email.');
                  return;
                }
                if (!isTurnstileDisabledInLocalDev && !actionTurnstileToken && !actionTurnstileError) {
                  toast.error('Please complete the security check below before resending.');
                  return;
                }
                try {
                  const res = await api.post('/auth/resend-verification', {
                    email,
                    turnstileToken: actionTurnstileToken || undefined,
                  });
                  toast.success(res.message || 'A new 6-digit code has been sent.');
                } finally {
                  resetActionTurnstile();
                }
              }}
              onVerify={async (code) => {
                if (!email) {
                  toast.error('Please enter your email.');
                  return { ok: false, error: 'Please enter your work email above.' };
                }
                try {
                  const res = await api.post('/auth/verify-email', { email, code });
                  toast.success(res.message || 'Email verified! You can now sign in.');
                  window.setTimeout(() => setMode('signin'), 1500);
                  return { ok: true };
                } catch (err: any) {
                  const msg = err?.message || 'Verification code failed.';
                  toast.error(msg);
                  return { ok: false, error: msg };
                }
              }}
              onContinue={() => setMode('signin')}
            />
            {!isTurnstileDisabledInLocalDev && (
              <div className="flex flex-col items-center gap-1.5 pt-2">
                <TurnstileWidget
                  ref={actionTurnstileRef}
                  action="resend_verification"
                  onSuccess={handleActionTurnstileSuccess}
                  onExpire={handleActionTurnstileExpire}
                  onError={handleActionTurnstileError}
                  size="flexible"
                  className="w-full"
                />
              </div>
            )}
          </div>
        ) : (
          /* Main Sign In / Sign Up Form */
          <form className="space-y-4" onSubmit={handleSubmit}>
            {/* Workspace Credentials Switcher (Explicit Demo Mode Only) */}
            {mode === 'signin' && hasWorkspaceCreds && (
              <div className="rounded-md border border-border-color bg-light dark:bg-slate-800/50 p-2.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-title flex items-center gap-1.5 text-[11px]">
                    <ShieldCheck className="size-3.5 text-primary" /> Workspace Credentials
                  </span>
                  <span className="text-[10px] text-default font-mono">Password: admin123</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                  {tenantAdminCreds && (
                    <button
                      type="button"
                      onClick={() => {
                        setEmail(tenantAdminCreds.email);
                        setPassword('admin123');
                      }}
                      className="px-2 py-1.5 rounded border border-border-color bg-white dark:bg-slate-800 hover:border-primary text-left cursor-pointer transition-colors"
                    >
                      <div className="text-[11px] font-bold text-title truncate">{tenantAdminCreds.role || 'Tenant Admin'}</div>
                      <div className="text-[10px] text-default truncate" title={tenantAdminCreds.name}>
                        {tenantAdminCreds.name?.split(' ')[0] || 'Admin'}
                      </div>
                    </button>
                  )}
                  {hrAdminCreds && (
                    <button
                      type="button"
                      onClick={() => {
                        setEmail(hrAdminCreds.email);
                        setPassword('admin123');
                      }}
                      className="px-2 py-1.5 rounded border border-border-color bg-white dark:bg-slate-800 hover:border-primary text-left cursor-pointer transition-colors"
                    >
                      <div className="text-[11px] font-bold text-title truncate">{hrAdminCreds.role || 'HR Admin'}</div>
                      <div className="text-[10px] text-default truncate" title={hrAdminCreds.name}>
                        {hrAdminCreds.name?.split(' ')[0] || 'HR'}
                      </div>
                    </button>
                  )}
                  {employeeCreds && (
                    <button
                      type="button"
                      onClick={() => {
                        setEmail(employeeCreds.email);
                        setPassword('admin123');
                      }}
                      className="px-2 py-1.5 rounded border border-border-color bg-white dark:bg-slate-800 hover:border-primary text-left cursor-pointer transition-colors"
                    >
                      <div className="text-[11px] font-bold text-title truncate">{employeeCreds.role || 'Employee'}</div>
                      <div className="text-[10px] text-default truncate" title={employeeCreds.name}>
                        {employeeCreds.name?.split(' ')[0] || 'Staff'}
                      </div>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Wave FS-1: Email / Mobile (+91) Sign-In Switcher (Web + Mobile API parity) */}
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted/60 p-1">
              <button
                type="button"
                onClick={() => setLoginMethod('email')}
                className={cn(
                  'min-h-11 rounded-md text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5',
                  loginMethod === 'email'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Mail className="size-4" />
                Work Email
              </button>
              <button
                type="button"
                onClick={() => setLoginMethod('phone')}
                className={cn(
                  'min-h-11 rounded-md text-sm font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5',
                  loginMethod === 'phone'
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Smartphone className="size-4" />
                Mobile ({dialCode})
              </button>
            </div>

            {loginMethod === 'email' ? (
              <div>
                <label htmlFor="login-email" className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-1 block">Email Address</label>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="min-h-11 w-full px-3.5 py-2.5 text-base border border-border-color rounded-md bg-white dark:bg-slate-800 text-title focus:outline-none focus:ring-1 focus:ring-primary"
                  required
                  autoFocus={mode === 'signin'}
                />
              </div>
            ) : (
              <div>
                <label htmlFor="login-phone" className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-1 block">Mobile Number</label>
                <div className="flex items-stretch gap-2">
                  <select
                    id="login-dial-code"
                    name="dialCode"
                    aria-label="Country dial code"
                    value={dialCode}
                    onChange={(e) => setDialCode(e.target.value)}
                    className="min-h-11 rounded-md border border-border-color bg-white dark:bg-slate-800 px-2.5 text-base font-medium text-title focus:outline-none focus:ring-1 focus:ring-primary"
                  >
                    <option value="+91">IN +91</option>
                    <option value="+971">AE +971</option>
                    <option value="+65">SG +65</option>
                    <option value="+1">US +1</option>
                    <option value="+44">GB +44</option>
                    <option value="+61">AU +61</option>
                    <option value="+966">SA +966</option>
                  </select>
                  <input
                    id="login-phone"
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    inputMode="tel"
                    placeholder="98765 43210"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value.replace(/[^\d\s-]/g, '').slice(0, 16))}
                    className="min-h-11 flex-1 px-3.5 py-2.5 text-base border border-border-color rounded-md bg-white dark:bg-slate-800 text-title focus:outline-none focus:ring-1 focus:ring-primary"
                    required
                    autoFocus={mode === 'signin'}
                  />
                </div>
              </div>
            )}

            <div>
              <div className="flex justify-between items-center mb-1">
                <label htmlFor="login-password" className="text-sm font-semibold text-gray-900 dark:text-gray-100">Password</label>
                <button
                  type="button"
                  onClick={() => setMode('forgot')}
                  className="inline-flex min-h-11 items-center text-sm text-primary hover:underline cursor-pointer"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="************"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="min-h-11 w-full px-3.5 py-2.5 pe-12 text-base border border-border-color rounded-md bg-white dark:bg-slate-800 text-title focus:outline-none focus:ring-1 focus:ring-primary"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 end-0 flex min-h-11 min-w-11 items-center justify-center px-3 text-muted-foreground hover:text-foreground cursor-pointer"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="remember"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="size-4 rounded border-border-color cursor-pointer text-primary focus:ring-primary"
                />
                <label htmlFor="remember" className="text-sm text-default cursor-pointer">Remember me</label>
              </div>
              <button
                type="button"
                onClick={() => setMode('verify')}
                className="text-xs text-default hover:text-primary cursor-pointer"
              >
                Verify Email Code
              </button>
            </div>

            {!isTurnstileDisabledInLocalDev && (
              <TurnstileWidget
                ref={turnstileRef}
                action="login"
                onSuccess={handleTurnstileSuccess}
                onExpire={handleTurnstileExpire}
                onError={handleTurnstileError}
              />
            )}

            {turnstileError && (
              <div className="flex items-center justify-between text-xs bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg px-3 py-2">
                <span className="text-amber-700 dark:text-amber-400">Security check unavailable.</span>
                <button
                  type="button"
                  onClick={() => {
                    setTurnstileError(false);
                    setTurnstileReady(false);
                    setTurnstileToken('');
                    turnstileRef.current?.reset();
                  }}
                  className="text-amber-700 dark:text-amber-400 font-semibold hover:underline cursor-pointer ml-2"
                >
                  Retry
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || (!isTurnstileDisabledInLocalDev && !turnstileReady && !turnstileError)}
              className="min-h-11 w-full bg-primary text-white py-2.5 rounded-md text-base font-semibold hover:bg-primary/90 cursor-pointer transition-colors flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {loading && <Loader2 className="size-4 animate-spin" />}
              Sign In
            </button>

            {anySocialVisible && (
              <>
                <div className="text-center text-sm text-default">Or sign in with</div>
                <div className={cn(
                  'grid gap-2',
                  enabledProviders.length === 1 ? 'grid-cols-1' : 'grid-cols-2'
                )}>
                  {enabledProviders.map((prov) => (
                    <button
                      key={prov.id}
                      type="button"
                      onClick={() => {
                        const oauthParams = new URLSearchParams();
                        if (typeof window !== 'undefined') {
                          oauthParams.set('returnOrigin', window.location.origin);
                        }
                        if (redirect) {
                          oauthParams.set('redirect', redirect);
                        }
                        const qs = oauthParams.toString();
                        window.location.href = `${API_BASE}/auth/oauth/${prov.id}${qs ? `?${qs}` : ''}`;
                      }}
                      className="min-h-11 border border-border-color rounded-md py-2 px-3 text-sm text-gray-900 dark:text-gray-100 hover:bg-light dark:hover:bg-slate-800 cursor-pointer flex items-center justify-center gap-2 transition-colors"
                    >
                      {prov.icon} {prov.name}
                    </button>
                  ))}
                </div>
              </>
            )}

            <p className="text-center text-xs text-muted-foreground mb-0 pt-1">
              Organizations are provisioned by Platform Administrators. Sign in using your welcome email credentials.
            </p>
          </form>
        )}

        {/* Footer Navigation */}
        <div className="flex items-center justify-between text-xs text-muted-foreground border-t border-border-color pt-4 mt-6">
          <Link href="/help-center" className="hover:text-foreground">
            Help Center
          </Link>
          <Link href="/pricing" className="hover:text-foreground">
            Pricing Plans
          </Link>
          <Link href="/contact" className="hover:text-foreground">
            Contact Support
          </Link>
        </div>

        {/* Dynamic Footer Text */}
        <div className="text-center text-xs text-muted-foreground pt-3" data-testid="auth-footer-text">
          {footerText}
        </div>
        </div>
      </div>

      {/* Right Brand Showcase Panel — Clean flat executive surface, zero ambient glow, 1 accent */}
      <aside className="hidden lg:flex lg:col-span-6 xl:col-span-7 relative overflow-hidden bg-slate-950 text-white p-10 xl:p-16 items-center justify-center border-l border-slate-800">
        <div className="relative z-10 w-full max-w-xl mx-auto space-y-8">
          {/* Top Highlight Pill */}
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-[13px] font-medium text-slate-200">
              <span className="size-2 rounded-full bg-primary" />
              <span>Enterprise Workforce Operations</span>
            </span>
          </div>

          {/* Command Suite Real Workspace Preview Card */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-6 space-y-5">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold tracking-tight text-slate-200">
                {resolvedTenantName ? `${resolvedTenantName} Workspace` : `${appName} Command Suite`}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/15 border border-primary/30 px-2.5 py-0.5 text-[13px] font-medium text-emerald-300">
                <span className="size-1.5 rounded-full bg-emerald-400" />
                Live Sync
              </span>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-[13px] text-slate-400">Workforce</p>
                <p className="text-[20px] font-semibold tracking-[-0.025em] text-white mt-1">HRIS</p>
                <p className="text-[13px] text-slate-400 mt-1">Directory &amp; Org</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-[13px] text-slate-400">Attendance</p>
                <p className="text-[20px] font-semibold tracking-[-0.025em] text-white mt-1">Biometric</p>
                <p className="text-[13px] text-slate-400 mt-1">GPS &amp; Shifts</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-[13px] text-slate-400">Payroll</p>
                <p className="text-[20px] font-semibold tracking-[-0.025em] text-white mt-1">Statutory</p>
                <p className="text-[13px] text-slate-400 mt-1">PF · ESI · TDS</p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="text-[28px] leading-[1.15] font-bold tracking-[-0.03em] text-white">
              Everything your people team needs, in one calm workspace.
            </h2>
            <p className="text-[16px] text-slate-300 leading-relaxed">
              Directory, attendance, shifts, payroll, leave, documents, and performance — connected in real time so HR can focus on people instead of spreadsheets.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { num: "1", label: "Onboard new hires in minutes" },
              { num: "2", label: "Attendance & payroll in sync" },
              { num: "3", label: "Enterprise-grade RBAC & 2FA" },
            ].map((item) => (
              <div
                key={item.num}
                className="flex items-start gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-4 text-[13px] text-slate-200"
              >
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-[13px] font-semibold text-white">
                  {item.num}
                </span>
                <span className="leading-snug">{item.label}</span>
              </div>
            ))}
          </div>

          {/* Security Footer Line */}
          <div className="flex items-center justify-between text-[13px] text-slate-400 border-t border-white/10 pt-5">
            <span>Multi-Tenant Enterprise Security</span>
            <span>Role-Based Access &amp; Tenant Isolation</span>
          </div>
        </div>
      </aside>
    </main>
  );
}
