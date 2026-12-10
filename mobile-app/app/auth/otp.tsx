import React, { useEffect, useRef } from 'react';
import { useRouter } from 'expo-router';
import OtpVerificationScreen from '@/components/patterns/otp-verification';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { isSuperAdminUser } from '@/utils/roles';

export default function OtpScreen() {
  const router = useRouter();
  const mfaPending = useAppStore((s) => s.mfaPending);
  const setSession = useAppStore((s) => s.setSession);
  const navTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (navTimerRef.current) clearTimeout(navTimerRef.current);
    };
  }, []);

  const destination =
    mfaPending?.maskedEmail || mfaPending?.email || 'your registered email';

  const isTotp = mfaPending?.twoFactorMethod === 'TOTP';

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/auth/login');
    }
  };

  return (
    <OtpVerificationScreen
      data={{
        destination: isTotp ? `${destination} (Authenticator)` : destination,
        verifiedSubtitle: 'Identity confirmed. Opening your workspace.',
        resendSeconds: 45,
        changeLabel: 'Change',
      }}
      on={{
        verify: async ({ code }) => {
          if (!mfaPending?.mfaToken) {
            throw new Error('No active 2FA session found. Please sign in again.');
          }
          const res = await hrmsApi.verifyOtp(mfaPending.mfaToken, code);
          const token = String(res.token || '');
          if (!token) {
            throw new Error('Verification did not issue an access token.');
          }
          const user = hrmsApi.mapLoginUser(res, mfaPending.email);
          if (isSuperAdminUser(user)) {
            throw new Error(
              'Super Admin accounts cannot sign into the MasterHRMS Mobile App. Please use the Web Portal.'
            );
          }
          await setSession({
            token,
            refreshToken:
              typeof res.refreshToken === 'string' ? res.refreshToken : undefined,
            sessionId:
              typeof res.sessionId === 'string' ? res.sessionId : undefined,
            user,
          });
          // Let the green box wave and self-drawing checkmark complete before entering the workspace
          navTimerRef.current = setTimeout(() => {
            router.replace('/loading');
          }, 1250);
        },
        resend: async () => {
          if (!mfaPending?.mfaToken) {
            throw new Error('No active 2FA session found. Please sign in again.');
          }
          if (isTotp) {
            throw new Error(
              'Authenticator app codes refresh automatically every 30 seconds.'
            );
          }
          await hrmsApi.resendOtp(mfaPending.mfaToken);
        },
        changeNumber: () => router.replace('/auth/login'),
        back: handleBack,
      }}
    />
  );
}
