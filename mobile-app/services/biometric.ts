import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { STORAGE_KEYS } from '@/services/storage';

export interface BiometricCapability {
  supported: boolean;
  enrolled: boolean;
  deviceAuthAvailable: boolean;
  hasFaceId: boolean;
  hasFingerprint: boolean;
  label: string;
}

export interface BiometricCredentialVault {
  email: string;
  refreshToken: string;
  sessionId?: string;
  userName?: string;
  savedAt: string;
}

function formatBiometricError(code?: string, label = 'Face ID / Touch ID'): string {
  switch (code) {
    case 'not_enrolled':
      return Platform.OS === 'ios'
        ? `${label} is not enrolled on this device. Enable it in iOS Settings (or Simulator → Features → Face ID → Enrolled).`
        : `${label} is not enrolled on this device. Add biometrics in device Settings first.`;
    case 'passcode_not_set':
      return 'Set a device Passcode and enable Face ID / Touch ID in iOS Settings first.';
    case 'lockout':
      return `${label} is temporarily locked after too many failed attempts. Unlock with your device passcode and try again.`;
    case 'not_available':
    case 'missing_usage_description':
      return `${label} is unavailable on this device.`;
    case 'user_cancel':
    case 'system_cancel':
    case 'app_cancel':
      return 'Biometric verification was cancelled.';
    case 'user_fallback':
      return 'Use your work email and password to sign in.';
    case 'authentication_failed':
      return `${label} did not recognize you. Please try again.`;
    default:
      return code ? `Biometric verification failed (${code}).` : 'Biometric authentication cancelled.';
  }
}

export async function getBiometricCapabilities(): Promise<BiometricCapability> {
  if (Platform.OS === 'web') {
    return {
      supported: true,
      enrolled: true,
      deviceAuthAvailable: true,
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
    const deviceAuthAvailable = Boolean(isEnrolled || Number(securityLevel) >= 1);

    let label = 'Biometric Unlock';
    if (hasFaceId && hasFingerprint) label = Platform.OS === 'ios' ? 'Face ID & Touch ID' : 'Face Unlock & Fingerprint';
    else if (hasFaceId) label = Platform.OS === 'ios' ? 'Face ID' : 'Face Unlock';
    else if (hasFingerprint) label = Platform.OS === 'ios' ? 'Touch ID' : 'Fingerprint';
    else if (supported) label = 'Device Passcode';

    return {
      supported,
      enrolled: Boolean(isEnrolled),
      deviceAuthAvailable,
      hasFaceId,
      hasFingerprint,
      label,
    };
  } catch {
    return {
      supported: false,
      enrolled: false,
      deviceAuthAvailable: false,
      hasFaceId: false,
      hasFingerprint: false,
      label: 'Biometric Unavailable',
    };
  }
}

export async function promptBiometricUnlock(reason = 'Unlock Master HRMS Employee Workspace'): Promise<{
  success: boolean;
  error?: string;
  errorCode?: string;
}> {
  if (Platform.OS === 'web') {
    return { success: true };
  }

  try {
    const cap = await getBiometricCapabilities();
    if (!cap.supported) {
      return {
        success: false,
        errorCode: 'not_available',
        error: formatBiometricError('not_available', cap.label),
      };
    }
    if (!cap.deviceAuthAvailable) {
      return {
        success: false,
        errorCode: 'not_enrolled',
        error: formatBiometricError('not_enrolled', cap.label),
      };
    }

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: reason,
      fallbackLabel: Platform.OS === 'ios' ? 'Use Passcode' : 'Use Password',
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
      biometricsSecurityLevel: 'strong',
    });
    if (result.success) return { success: true };
    const code = result.error;
    return {
      success: false,
      errorCode: code,
      error: formatBiometricError(code, cap.label),
    };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Biometric authentication failed',
    };
  }
}

/**
 * Stores a token-backed refresh session strictly inside hardware-backed Keychain / Keystore (`expo-secure-store`),
 * NEVER storing plaintext user passwords and never falling back to unencrypted storage.
 */
export async function saveBiometricCredentials(vault: Omit<BiometricCredentialVault, 'savedAt'>): Promise<void> {
  if (Platform.OS === 'web') return;
  const email = String(vault.email || '').trim();
  const refreshToken = String(vault.refreshToken || '').trim();
  if (!email || !refreshToken) return;
  try {
    const payload: BiometricCredentialVault = {
      email,
      refreshToken,
      ...(vault.sessionId ? { sessionId: String(vault.sessionId) } : {}),
      userName: vault.userName,
      savedAt: new Date().toISOString(),
    };
    await SecureStore.setItemAsync(STORAGE_KEYS.BIOMETRIC_CREDENTIALS, JSON.stringify(payload), {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  } catch {
    // Ignore if Keychain is unavailable on restricted device
  }
}

export async function readBiometricCredentials(): Promise<BiometricCredentialVault | null> {
  if (Platform.OS === 'web') return null;
  try {
    const raw = await SecureStore.getItemAsync(STORAGE_KEYS.BIOMETRIC_CREDENTIALS);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<BiometricCredentialVault> & { password?: unknown };
    // Purge legacy plaintext password entries immediately
    if (parsed?.password && !parsed?.refreshToken) {
      await SecureStore.deleteItemAsync(STORAGE_KEYS.BIOMETRIC_CREDENTIALS).catch(() => {});
      return null;
    }
    if (!parsed?.email || !parsed?.refreshToken) return null;
    return {
      email: String(parsed.email),
      refreshToken: String(parsed.refreshToken),
      sessionId: parsed.sessionId ? String(parsed.sessionId) : undefined,
      userName: parsed.userName ? String(parsed.userName) : undefined,
      savedAt: parsed.savedAt ? String(parsed.savedAt) : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function hasBiometricCredentials(): Promise<boolean> {
  const creds = await readBiometricCredentials();
  return Boolean(creds?.email && creds?.refreshToken);
}

export async function clearBiometricCredentials(): Promise<void> {
  if (Platform.OS === 'web') return;
  await SecureStore.deleteItemAsync(STORAGE_KEYS.BIOMETRIC_CREDENTIALS).catch(() => {});
}
