/**
 * Shared strong password policy enforced across Auth, Onboarding, Super Admin,
 * Workspace User Management, and Employee Account Provisioning.
 */
export const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$/;

export const STRONG_PASSWORD_MESSAGE =
  "Password must be 8–128 characters and include at least one uppercase letter, lowercase letter, number, and special character.";

export function isStrongPassword(password: string): boolean {
  return STRONG_PASSWORD_REGEX.test(String(password || ""));
}
