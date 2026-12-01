import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';

export interface BiometricCapability {
  supported: boolean;
  enrolled: boolean;
  hasFaceId: boolean;
  hasFingerprint: boolean;
  label: string;
}

export async function getBiometricCapabilities(): Promise<BiometricCapability> {
  if (Platform.OS === 'web') {
    return {
      supported: true,
      enrolled: true,
      hasFaceId: true,
      hasFingerprint: true,
      label: 'Biometric Passkey (Web Preview)',
    };
  }

  try {
    const [hasHardware, isEnrolled, types, securityLevel] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
      LocalAuthentication.getEnrolledLevelAsync().catch(() => 0),
    ]);

    const hasFaceId =
      types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION) ||
      types.includes(LocalAuthentication.AuthenticationType.IRIS);
    const hasFingerprint = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);
    const supported = Boolean(hasHardware || Number(securityLevel) >= 1);

    let label = 'Biometric Unlock';
    if (hasFaceId && hasFingerprint) label = 'Face ID & Fingerprint';
    else if (hasFaceId) label = Platform.OS === 'ios' ? 'Face ID' : 'Face Unlock';
    else if (hasFingerprint) label = Platform.OS === 'ios' ? 'Touch ID' : 'Fingerprint';
    else if (supported) label = 'Device Passcode';

    return {
      supported,
      enrolled: Boolean(isEnrolled || Number(securityLevel) >= 1),
      hasFaceId,
      hasFingerprint,
      label,
    };
  } catch {
    return {
      supported: false,
      enrolled: false,
      hasFaceId: false,
      hasFingerprint: false,
      label: 'Biometric Unavailable',
    };
  }
}

export async function promptBiometricUnlock(reason = 'Unlock Master HRMS Employee Workspace'): Promise<{
  success: boolean;
  error?: string;
}> {
  if (Platform.OS === 'web') {
    return { success: true };
  }

  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: reason,
      fallbackLabel: 'Use Password',
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
    });
    if (result.success) return { success: true };
    return { success: false, error: result.error || 'Biometric authentication cancelled' };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Biometric authentication failed',
    };
  }
}
