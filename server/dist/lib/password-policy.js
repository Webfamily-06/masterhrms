"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.STRONG_PASSWORD_MESSAGE = exports.STRONG_PASSWORD_REGEX = void 0;
exports.isStrongPassword = isStrongPassword;
/**
 * Shared strong password policy enforced across Auth, Onboarding, Super Admin,
 * Workspace User Management, and Employee Account Provisioning.
 */
exports.STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$/;
exports.STRONG_PASSWORD_MESSAGE = "Password must be 8–128 characters and include at least one uppercase letter, lowercase letter, number, and special character.";
function isStrongPassword(password) {
    return exports.STRONG_PASSWORD_REGEX.test(String(password || ""));
}
