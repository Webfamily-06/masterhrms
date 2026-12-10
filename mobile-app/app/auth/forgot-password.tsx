import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import ForgotPasswordScreen from '@/components/patterns/forgot-password';
import { hrmsApi } from '@/services/hrms-api';
import { useAppStore } from '@/store/app-store';
import { openMailComposer, openMailInbox } from '@/utils/external-links';

export default function ForgotPasswordRoute() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const token = useAppStore((s) => s.token);
  const currentEmail = useAppStore((s) => s.user?.email);

  const initialEmail =
    typeof params.email === 'string' && params.email.trim()
      ? params.email.trim()
      : currentEmail || '';

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/auth/login');
    }
  };

  return (
    <ForgotPasswordScreen
      data={{
        email: initialEmail,
        linkMinutes: 60,
        resendSeconds: 30,
      }}
      on={{
        sendLink: async ({ email }) => {
          await hrmsApi.forgotPassword(email);
        },
        openMailApp: () => {
          void openMailInbox();
        },
        contactSupport: () => {
          if (token) {
            router.push('/talento/help-support');
          } else {
            void openMailComposer('support@masterhrms.com', 'MasterHRMS Password Reset Help');
          }
        },
        back: handleBack,
        openSignIn: () => router.replace('/auth/login'),
      }}
    />
  );
}
