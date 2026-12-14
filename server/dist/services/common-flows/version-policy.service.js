"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VersionPolicyService = exports.versionPolicySchema = void 0;
exports.parseSemver = parseSemver;
exports.compareSemver = compareSemver;
exports.getDefaultPolicies = getDefaultPolicies;
const zod_1 = require("zod");
const prisma_1 = require("../../prisma");
const SETTING_KEY = "platform_version_policy_v1";
const SETTING_GROUP = "version_policy";
const SEMVER_REGEX = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
exports.versionPolicySchema = zod_1.z.object({
    platform: zod_1.z.enum(["android", "ios", "web"]),
    latestVersion: zod_1.z.string().regex(SEMVER_REGEX, "Must be valid semantic version (e.g. 2.0.6)"),
    minimumSupportedVersion: zod_1.z.string().regex(SEMVER_REGEX, "Must be valid semantic version"),
    recommendedVersion: zod_1.z.string().regex(SEMVER_REGEX, "Must be valid semantic version"),
    forceUpdate: zod_1.z.boolean().default(false),
    deprecatedVersions: zod_1.z.array(zod_1.z.string().regex(SEMVER_REGEX)).max(50).default([]),
    releaseNotes: zod_1.z.array(zod_1.z.string().trim().min(1).max(300)).max(20).default([]),
    storeUrl: zod_1.z.string().trim().url().max(1000),
    androidPackageId: zod_1.z.string().trim().max(160).optional(),
    updateDeadline: zod_1.z
        .string()
        .refine((v) => !Number.isNaN(Date.parse(v)), "Invalid ISO timestamp")
        .nullable()
        .optional(),
    rolloutPercentage: zod_1.z.number().int().min(0).max(100).default(100),
});
/**
 * Parses a semantic version string (`major.minor.patch[-prerelease]`) into numeric tuples.
 * Never performs lexicographical string comparison!
 */
function parseSemver(raw) {
    if (!raw || typeof raw !== "string")
        return null;
    const cleaned = raw.trim().replace(/^v/i, "");
    const match = cleaned.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/);
    if (!match)
        return null;
    return [Number(match[1]), Number(match[2]), Number(match[3]), match[4] || ""];
}
/**
 * Compares two semantic versions.
 * Returns -1 if a < b, 0 if a === b, 1 if a > b.
 */
function compareSemver(a, b) {
    const pa = parseSemver(a);
    const pb = parseSemver(b);
    if (!pa || !pb)
        return 0;
    for (let i = 0; i < 3; i++) {
        if (pa[i] !== pb[i])
            return pa[i] < pb[i] ? -1 : 1;
    }
    // Stable release > prerelease of same version
    if (!pa[3] && pb[3])
        return 1;
    if (pa[3] && !pb[3])
        return -1;
    if (pa[3] === pb[3])
        return 0;
    return pa[3] < pb[3] ? -1 : 1;
}
function getDefaultPolicies() {
    const nowIso = new Date().toISOString();
    const baseAppVersion = process.env.MASTERHRMS_APP_VERSION || "2.0.6";
    const baseMinVersion = process.env.MASTERHRMS_MIN_APP_VERSION || "2.0.0";
    const webVersion = process.env.MASTERHRMS_WEB_VERSION || "2.0.6";
    return {
        android: {
            platform: "android",
            latestVersion: baseAppVersion,
            minimumSupportedVersion: baseMinVersion,
            recommendedVersion: baseAppVersion,
            forceUpdate: false,
            deprecatedVersions: ["1.0.0", "1.1.0", "1.2.0"],
            releaseNotes: [
                "Global Notification & Communication Center with rich alerts and server-backed popups.",
                "Enhanced offline attendance buffer with automatic reconnect synchronization.",
                "Optimized arm64-v8a build size under 40 MB and faster startup bootstrap.",
            ],
            storeUrl: process.env.ANDROID_PLAY_STORE_URL ||
                "https://play.google.com/store/apps/details?id=com.masterhrms.app",
            androidPackageId: process.env.ANDROID_PACKAGE_ID || "com.masterhrms.app",
            updateDeadline: null,
            rolloutPercentage: 100,
            policyUpdatedAt: nowIso,
        },
        ios: {
            platform: "ios",
            latestVersion: baseAppVersion,
            minimumSupportedVersion: baseMinVersion,
            recommendedVersion: baseAppVersion,
            forceUpdate: false,
            deprecatedVersions: ["1.0.0", "1.1.0", "1.2.0"],
            releaseNotes: [
                "Native iOS 26+ Liquid Glass presentation for popups and notification center.",
                "Enhanced Face ID resume lock and secure push tap deep-linking.",
                "Improved offline attendance queue recovery and bug diagnostics.",
            ],
            storeUrl: process.env.IOS_APP_STORE_URL ||
                "https://apps.apple.com/app/master-hrms/id6740000000",
            updateDeadline: null,
            rolloutPercentage: 100,
            policyUpdatedAt: nowIso,
        },
        web: {
            platform: "web",
            latestVersion: webVersion,
            minimumSupportedVersion: baseMinVersion,
            recommendedVersion: webVersion,
            forceUpdate: false,
            deprecatedVersions: [],
            releaseNotes: [
                "Global Notification & Communication Center across Super Admin, HR, and Employee portals.",
                "Centralized Cross-Platform Common Flows for version mismatch, permissions, and bug reporting.",
            ],
            storeUrl: `${(process.env.PUBLIC_APP_URL || "https://www.masterhrms.com").replace(/\/+$/, "")}/changelog`,
            updateDeadline: null,
            rolloutPercentage: 100,
            policyUpdatedAt: nowIso,
        },
    };
}
class VersionPolicyService {
    static async getAllPolicies() {
        const defaults = getDefaultPolicies();
        try {
            const row = await prisma_1.rawPrisma.setting.findFirst({
                where: { scope: "PLATFORM", scopeId: null, key: SETTING_KEY },
            });
            if (row?.valueJson && typeof row.valueJson === "object") {
                const stored = row.valueJson;
                return {
                    android: { ...defaults.android, ...(stored.android || {}), platform: "android" },
                    ios: { ...defaults.ios, ...(stored.ios || {}), platform: "ios" },
                    web: { ...defaults.web, ...(stored.web || {}), platform: "web" },
                };
            }
        }
        catch {
            // Safe fallback to defaults — never lock out users on transient DB issue
        }
        return defaults;
    }
    static async getPolicyForPlatform(platform) {
        const all = await this.getAllPolicies();
        return all[platform] || all.web;
    }
    static async savePolicyForPlatform(input) {
        const current = await this.getAllPolicies();
        const updated = {
            ...current[input.platform],
            ...input,
            updateDeadline: input.updateDeadline ?? null,
            policyUpdatedAt: new Date().toISOString(),
        };
        const nextAll = {
            ...current,
            [input.platform]: updated,
        };
        const existing = await prisma_1.rawPrisma.setting.findFirst({
            where: { scope: "PLATFORM", scopeId: null, key: SETTING_KEY },
        });
        if (existing) {
            await prisma_1.rawPrisma.setting.update({
                where: { id: existing.id },
                data: { valueJson: nextAll, updatedAt: new Date() },
            });
        }
        else {
            await prisma_1.rawPrisma.setting.create({
                data: {
                    scope: "PLATFORM",
                    scopeId: null,
                    group: SETTING_GROUP,
                    key: SETTING_KEY,
                    valueJson: nextAll,
                    valueType: "JSON",
                    isSecret: false,
                },
            });
        }
        return updated;
    }
    /**
     * Evaluates a client version against the server policy using strict semantic versioning.
     */
    static evaluateVersion(policy, currentVersion) {
        if (!currentVersion || !parseSemver(currentVersion)) {
            return {
                decision: "latest",
                blocking: false,
                currentVersion: currentVersion || null,
                policy,
                message: "Version check passed (no valid client version supplied).",
            };
        }
        // 1. Minimum Version Block (strict semver < minimumSupportedVersion)
        if (compareSemver(currentVersion, policy.minimumSupportedVersion) < 0) {
            return {
                decision: "minimum_version_block",
                blocking: true,
                currentVersion,
                policy,
                message: `Master HRMS v${currentVersion} is no longer supported. Please update to v${policy.minimumSupportedVersion} or newer to continue.`,
            };
        }
        // 2. Explicit Force Update policy when behind latestVersion
        if (policy.forceUpdate && compareSemver(currentVersion, policy.latestVersion) < 0) {
            return {
                decision: "force_update",
                blocking: true,
                currentVersion,
                policy,
                message: `A required update (v${policy.latestVersion}) is available. Update now to protect your workspace data and continue.`,
            };
        }
        // 3. Explicitly Deprecated Version (non-blocking warning unless deadline passed)
        if (Array.isArray(policy.deprecatedVersions) &&
            policy.deprecatedVersions.some((v) => compareSemver(v, currentVersion) === 0)) {
            const deadlinePassed = Boolean(policy.updateDeadline && !Number.isNaN(Date.parse(policy.updateDeadline)) && Date.parse(policy.updateDeadline) <= Date.now());
            return {
                decision: deadlinePassed ? "force_update" : "version_deprecated",
                blocking: deadlinePassed,
                currentVersion,
                policy,
                message: deadlinePassed
                    ? `Version v${currentVersion} reached its deprecation deadline. Please update to v${policy.latestVersion}.`
                    : `Version v${currentVersion} is deprecated${policy.updateDeadline ? ` and will stop working after ${new Date(policy.updateDeadline).toLocaleDateString()}` : ""}. Please update to v${policy.latestVersion}.`,
            };
        }
        // 4. Optional / Recommended Update
        if (compareSemver(currentVersion, policy.recommendedVersion) < 0 ||
            compareSemver(currentVersion, policy.latestVersion) < 0) {
            return {
                decision: "optional_update",
                blocking: false,
                currentVersion,
                policy,
                message: `Master HRMS v${policy.latestVersion} is available with new improvements.`,
            };
        }
        return {
            decision: "latest",
            blocking: false,
            currentVersion,
            policy,
            message: "You are running the latest version of Master HRMS.",
        };
    }
}
exports.VersionPolicyService = VersionPolicyService;
