import { UnifiedAuthPage } from '@/src/components/auth/UnifiedAuthPage';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Forgot Password — MasterHRMS',
  description: 'Reset your MasterHRMS workspace account password securely.',
};

export default function ForgotPasswordPage() {
  return <UnifiedAuthPage defaultMode="forgot" />;
}
