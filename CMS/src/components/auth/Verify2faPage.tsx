'use client';

import React, { useEffect, useState, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { api, setToken } from '@/src/lib/api';
import { sealPqcAuthPayload } from '@/src/lib/pqc-client';
import { resolveTenantSubdomainOrigin, isTenantSubdomainReachable } from '@/src/lib/platform-domain';
import { toast } from 'sonner';
import {
  Loader2,
  ArrowLeft,
  AlertCircle,
  KeyRound,
  Smartphone,
} from 'lucide-react';
import { ThemeToggle } from '@/src/components/theme-toggle';
import { resolveDefaultRoute, extractRolesFromToken, isSafeRelativeUrl } from '@/src/lib/auth-navigation';
import { AnimatedOtpVerification } from '@/components/otp-verification';

export function Verify2faPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-light dark:bg-slate-950">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      }
    >
      <Verify2faContent />
    </Suspense>
  );
}

function Verify2faContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRedirect = searchParams.get('redirect') || undefined;
  const redirect = rawRedirect && isSafeRelativeUrl(rawRedirect) ? rawRedirect : undefined;
  const qc = useQueryClient();

  const [mfaToken, setMfaToken] = useState('');
  const [maskedEmail, setMaskedEmail] = useState('');
  const [mfaMethod, setMfaMethod] = useState<'TOTP' | 'EMAIL_OTP'>('EMAIL_OTP');
  const [isBackupMode, setIsBackupMode] = useState(false);
  const [backupCode, setBackupCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [pendingRoute, setPendingRoute] = useState<string | null>(null);

  useEffect(() => {
    const token = typeof window !== 'undefined' ? sessionStorage.getItem('mfa_temp_token') : null;
    const email = typeof window !== 'undefined' ? sessionStorage.getItem('mfa_masked_email') : null;
    const method = (typeof window !== 'undefined' ? sessionStorage.getItem('mfa_method') : null) as any;

    if (!token) {
      toast.error('No active verification session. Please sign in first.');
      router.push('/login');
      return;
    }

    setMfaToken(token);
    setMaskedEmail(email || 'registered email');
    if (method === 'TOTP') {
      setMfaMethod('TOTP');
    }
  }, [router]);

  const completeSignIn = async (res: any) => {
    sessionStorage.removeItem('mfa_temp_token');
    sessionStorage.removeItem('mfa_masked_email');
    sessionStorage.removeItem('mfa_is_setup');
    sessionStorage.removeItem('mfa_method');
    sessionStorage.removeItem('mfa_remember_me');

    setToken(res.token, res.pqcProof);
    qc.invalidateQueries({ queryKey: ['current-session-user'] });
    toast.success('Two-factor verification confirmed! Signing in...');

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
              workspaceRoleName: res.workspaceRole?.name || res.user?.workspaceRole?.name || null,
            });

    if (!isSuperAdmin && typeof window !== 'undefined') {
      const targetOrigin = resolveTenantSubdomainOrigin({
        tenantSlug: res.tenantSlug || res.user?.tenantSlug || res.user?.tenant?.slug,
        workspaceUrl: res.workspaceUrl,
      });
      if (targetOrigin && (await isTenantSubdomainReachable(targetOrigin))) {
        try {
          const handoff = await api.post('/auth/handoff-code', {
            redirect: targetRoute,
            pqcProof: res.pqcProof || undefined,
          });
          if (handoff?.code) {
            window.location.href = `${targetOrigin}/auth?code=${encodeURIComponent(handoff.code)}&redirect=${encodeURIComponent(targetRoute)}`;
            return null;
          }
        } catch {
          // Never put raw JWT in query string on fallback
        }
      }
    }
    return targetRoute;
  };

  const verifyOtpCode = async (cleanCode: string) => {
    setErrorMessage('');
    try {
      const mfaPayload = { mfaToken, code: cleanCode };
      const { pqcEnvelope } = await sealPqcAuthPayload(mfaPayload);
      const res = await api.post('/auth/2fa/verify-login', pqcEnvelope ? { pqcEnvelope } : mfaPayload);

      if (res.token) {
        const route = await completeSignIn(res);
        if (route) setPendingRoute(route);
        return { ok: true };
      }
      return { ok: false, error: 'Invalid or expired verification code.' };
    } catch (err: any) {
      const msg = err?.message || 'Invalid or expired verification code.';
      toast.error(msg);
      return { ok: false, error: msg };
    }
  };

  const handleResend = async () => {
    if (!mfaToken) return;
    try {
      await api.post('/auth/2fa/resend', { mfaToken });
      toast.success('New verification code dispatched to your email.');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to resend verification code.');
      throw err;
    }
  };

  const executeBackupVerify = async () => {
    const cleanCode = backupCode.trim();
    if (!cleanCode) {
      setErrorMessage('Please enter your 8-character backup recovery code.');
      return;
    }
    setLoading(true);
    setErrorMessage('');
    try {
      const res = await verifyOtpCode(cleanCode);
      if (res.ok && pendingRoute) {
        router.push(pendingRoute);
      } else if (!res.ok) {
        setErrorMessage(res.error || 'Invalid backup code.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-light dark:bg-slate-950 min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-[420px] space-y-4 relative">
        <div className="flex items-center justify-between px-1">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="size-3.5" />
            <span>Back to sign in</span>
          </Link>
          <ThemeToggle />
        </div>

        {isBackupMode ? (
          <div className="bg-white dark:bg-slate-900 border border-border rounded-[28px] shadow-lg p-7 space-y-5">
            <div className="text-center space-y-1.5">
              <div className="inline-flex items-center justify-center size-12 rounded-2xl bg-primary/10 text-primary border border-primary/20 mb-2">
                <KeyRound className="size-6" />
              </div>
              <h1 className="text-xl font-bold text-foreground">Backup Recovery Code</h1>
              <p className="text-xs text-muted-foreground">
                Enter one of your 8-character backup recovery codes generated during 2FA setup.
              </p>
            </div>

            {errorMessage && (
              <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-start gap-2">
                <AlertCircle className="size-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void executeBackupVerify();
              }}
              className="space-y-4"
            >
              <input
                type="text"
                placeholder="e.g. 8a2f-9c1b"
                value={backupCode}
                onChange={(e) => {
                  setErrorMessage('');
                  setBackupCode(e.target.value);
                }}
                className="w-full text-center text-lg font-mono font-bold tracking-widest uppercase border border-border rounded-xl bg-muted/40 text-foreground p-3 focus:outline-none focus:ring-2 focus:ring-primary"
                autoFocus
              />

              <button
                type="submit"
                disabled={loading || !backupCode.trim()}
                className="w-full bg-primary text-primary-foreground py-3 rounded-full text-sm font-semibold hover:opacity-95 transition-opacity flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {loading ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
                Verify Backup Code
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsBackupMode(false);
                    setErrorMessage('');
                  }}
                  className="text-xs text-primary hover:underline font-semibold cursor-pointer"
                >
                  Use 6-digit verification code instead
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="space-y-3">
            <AnimatedOtpVerification
              asForm
              autoFocus
              title="Two-Factor Verification"
              subtitle={
                mfaMethod === 'TOTP'
                  ? 'Enter the 6-digit code from your Authenticator app.'
                  : `Enter the 6-digit code sent to ${maskedEmail}`
              }
              verifiedTitle="Identity verified"
              verifiedSubtitle="Welcome back. Redirecting to your workspace."
              submitLabel="Confirm & Access Workspace"
              continueLabel="Enter Workspace"
              showResend={mfaMethod !== 'TOTP'}
              initialResendSeconds={mfaMethod !== 'TOTP' ? 30 : 0}
              onVerify={verifyOtpCode}
              onResend={handleResend}
              autoContinueMs={600}
              onContinue={() => {
                if (pendingRoute) router.push(pendingRoute);
              }}
            />

            {mfaMethod === 'TOTP' && (
              <div className="flex flex-col items-center gap-2 text-center">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-muted/60 border border-border/60 text-xs font-mono font-medium text-foreground">
                  <Smartphone className="size-3.5 text-primary" />
                  <span>Authenticator App (Google / Authy)</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsBackupMode(true);
                    setErrorMessage('');
                  }}
                  className="text-xs text-muted-foreground hover:text-foreground hover:underline font-medium cursor-pointer"
                >
                  Lost access to your phone? Use a backup code
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
