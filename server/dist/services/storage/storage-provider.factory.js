"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.StorageProviderFactory = void 0;
const supabase_storage_provider_1 = require("./supabase-storage.provider");
const local_storage_provider_1 = require("./local-storage.provider");
const r2_storage_provider_1 = require("./r2-storage.provider");
const r2_tenant_storage_service_1 = require("./r2-tenant-storage.service");
class StorageProviderFactory {
    static instance = null;
    static localFallbackInstance = null;
    /**
     * Returns the synchronous default storage provider instance (env-driven fallback).
     * Prefer `getProviderForTenant(tenantId)` for dynamic per-organization Cloudflare R2 resolution.
     */
    static getProvider() {
        if (this.instance) {
            return this.instance;
        }
        const storageProviderEnv = String(process.env.STORAGE_PROVIDER || "").trim().toLowerCase();
        const r2AccessKey = process.env.R2_ACCESS_KEY_ID || "";
        const r2SecretKey = process.env.R2_SECRET_ACCESS_KEY || "";
        if ((storageProviderEnv === "r2" || (r2AccessKey && r2SecretKey)) && r2AccessKey && r2SecretKey) {
            const accountId = process.env.R2_ACCOUNT_ID || r2_tenant_storage_service_1.DEFAULT_R2_CONFIG.accountId;
            const bucketName = process.env.R2_BUCKET_NAME || r2_tenant_storage_service_1.DEFAULT_R2_CONFIG.masterBucket;
            const endpoint = process.env.R2_ENDPOINT || `https://${accountId}.r2.cloudflarestorage.com`;
            console.log(`[StorageProviderFactory] Initializing Cloudflare R2 Master Provider (${bucketName}).`);
            this.instance = new r2_storage_provider_1.R2StorageProvider({
                accountId,
                endpoint,
                bucketName,
                accessKeyId: r2AccessKey,
                secretAccessKey: r2SecretKey,
                location: process.env.R2_LOCATION || r2_tenant_storage_service_1.DEFAULT_R2_CONFIG.location,
                publicUrl: process.env.R2_PUBLIC_URL || "",
                cfApiToken: process.env.CLOUDFLARE_API_TOKEN || "",
            });
            return this.instance;
        }
        const supabaseUrl = process.env.SUPABASE_URL;
        const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY ||
            process.env.SUPABASE_ANON_KEY ||
            process.env.SUPABASE_KEY;
        if (supabaseUrl && supabaseKey) {
            console.log("[StorageProviderFactory] Initializing Supabase Storage Provider.");
            this.instance = new supabase_storage_provider_1.SupabaseStorageProvider({
                supabaseUrl,
                supabaseKey,
                bucketName: process.env.SUPABASE_STORAGE_BUCKET || "hrms-files",
            });
            return this.instance;
        }
        // Fallback to LocalStorageProvider for offline / local development
        console.warn("[StorageProviderFactory] Cloud storage credentials not found in environment; using LocalStorageProvider for local development.");
        this.instance = new local_storage_provider_1.LocalStorageProvider();
        return this.instance;
    }
    /**
     * Returns a LocalStorageProvider instance explicitly (used by legacy local stream/upload endpoints).
     */
    static getLocalProvider() {
        if (!this.localFallbackInstance) {
            this.localFallbackInstance = new local_storage_provider_1.LocalStorageProvider();
        }
        return this.localFallbackInstance;
    }
    /**
     * Tenant-aware storage provider resolver.
     *
     * - If Cloudflare R2 is active and credentials are configured (in DB Settings or env),
     *   returns an R2StorageProvider strictly bound to:
     *     - Organization's dedicated R2 bucket (when tenantId is provided)
     *     - Super Admin master R2 bucket `masterhrms` (when tenantId is null)
     * - Otherwise falls back cleanly to getProvider() (Supabase / LocalStorageProvider).
     */
    static async getProviderForTenant(tenantId) {
        try {
            const r2Provider = await r2_tenant_storage_service_1.R2TenantStorageService.getProviderForScope(tenantId);
            if (r2Provider) {
                return r2Provider;
            }
        }
        catch (err) {
            console.warn(`[StorageProviderFactory] Dynamic R2 provider resolution failed for tenant=${tenantId || "platform"}:`, err?.message);
        }
        return this.getProvider();
    }
    /**
     * Invalidates cached storage providers after Super Admin or Tenant R2 configuration updates.
     */
    static invalidate(tenantId) {
        this.instance = null;
        r2_tenant_storage_service_1.R2TenantStorageService.invalidateCache(tenantId);
    }
    /**
     * For testing or dynamic reconfiguration: set or reset the provider instance.
     */
    static setProvider(provider) {
        this.instance = provider;
    }
}
exports.StorageProviderFactory = StorageProviderFactory;
