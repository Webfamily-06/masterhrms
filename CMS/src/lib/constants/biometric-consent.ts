export type BiometricConsentStatus = "not_recorded" | "granted" | "declined" | "withdrawn";
export type NonBiometricFallbackMethod = "web_check_in" | "regularization_approval" | "kiosk_pin";

export interface BiometricConsentRecord {
  employeeId: string;
  tenantId: string;
  purpose: string;
  status: BiometricConsentStatus;
  policyVersion: string;
  consentedAt: string | null;
  declinedAt: string | null;
  withdrawnAt: string | null;
  actorUserId: string | null;
  preferredFallbackMethod: NonBiometricFallbackMethod;
  updatedAt: string | null;
}

export interface BiometricConsentNotice {
  policyVersion: string;
  purpose: string;
  processingMode: "unconfigured_fail_closed" | "self_hosted_private_service" | "sandbox_non_production";
  processingDescription: string;
  dataCollected: string;
  usageScope: string;
  accessRestrictions: string;
  retentionPolicyNote: string;
  withdrawalInstructions: string;
  declineConsequences: string;
  legalReviewDisclaimer: string;
  supportedFallbacks: Array<{
    method: NonBiometricFallbackMethod;
    label: string;
    route: string;
    description: string;
  }>;
}

export const BIOMETRIC_CONSENT_POLICY_VERSION = "DPDP-BIO-2026.1";

export const DEFAULT_NON_BIOMETRIC_FALLBACKS: BiometricConsentNotice["supportedFallbacks"] = [
  {
    method: "web_check_in",
    label: "Standard Web Check-In / Check-Out",
    route: "/me/attendance",
    description: "Mark daily attendance through the authenticated web or mobile portal without face capture.",
  },
  {
    method: "regularization_approval",
    label: "Supervisor-Approved Attendance Regularization",
    route: "/me/attendance/regularizations",
    description: "Submit attendance entries for reporting manager or HR approval when biometric capture is declined.",
  },
  {
    method: "kiosk_pin",
    label: "Shared Kiosk Employee Code / PIN Mode",
    route: "/hr/attendance/kiosk",
    description: "Use branch kiosk terminal with Employee ID and PIN where selfie-exempt kiosk mode is configured.",
  },
];
