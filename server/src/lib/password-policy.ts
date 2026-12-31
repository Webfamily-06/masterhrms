import crypto from "crypto";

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

/**
 * Cryptographically secure temporary password generator (CSPRNG via crypto.randomInt).
 * Always satisfies STRONG_PASSWORD_REGEX with >= 1 uppercase, lowercase, digit, and symbol.
 */
export function generateStrongTemporaryPassword(length = 14): string {
  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const specials = "!@#$%^&*";
  const all = upper + lower + digits + specials;
  const targetLen = Math.max(12, Math.min(64, Math.floor(length)));
  const chars = [
    upper[crypto.randomInt(upper.length)],
    lower[crypto.randomInt(lower.length)],
    digits[crypto.randomInt(digits.length)],
    specials[crypto.randomInt(specials.length)],
  ];
  while (chars.length < targetLen) {
    chars.push(all[crypto.randomInt(all.length)]);
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }
  return chars.join("");
}
