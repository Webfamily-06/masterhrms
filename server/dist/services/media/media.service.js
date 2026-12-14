"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MediaService = void 0;
exports.getUploadsRoot = getUploadsRoot;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const os_1 = __importDefault(require("os"));
const crypto_1 = __importDefault(require("crypto"));
const prisma_1 = require("../../prisma");
const prisma = prisma_1.rawPrisma || prisma_1.prisma;
const integrity_hasher_1 = require("../storage/integrity-hasher");
const supabase_js_1 = require("@supabase/supabase-js");
const r2_tenant_storage_service_1 = require("../storage/r2-tenant-storage.service");
let supabaseMediaClient = null;
function getSupabaseMediaClient() {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY ||
        process.env.SUPABASE_ANON_KEY ||
        process.env.SUPABASE_KEY;
    if (!supabaseUrl || !supabaseKey)
        return null;
    if (!supabaseMediaClient) {
        supabaseMediaClient = (0, supabase_js_1.createClient)(supabaseUrl, supabaseKey, {
            auth: { persistSession: false, autoRefreshToken: false },
        });
    }
    const bucket = process.env.SUPABASE_STORAGE_BUCKET || "hrms-files";
    return { client: supabaseMediaClient, bucket };
}
let mediaBlobsTableReadyPromise = null;
let supabaseStorageSkipUntil = 0;
async function ensureMediaBlobsTable() {
    if (!mediaBlobsTableReadyPromise) {
        mediaBlobsTableReadyPromise = (async () => {
            try {
                await prisma.$executeRawUnsafe(`
          CREATE TABLE IF NOT EXISTS "chat_media_blobs" (
            "media_id" TEXT PRIMARY KEY,
            "tenant_id" TEXT,
            "file_path" TEXT NOT NULL,
            "mime_type" TEXT NOT NULL,
            "byte_size" INTEGER NOT NULL,
            "content" BYTEA NOT NULL,
            "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
                await prisma.$executeRawUnsafe(`
          CREATE INDEX IF NOT EXISTS "idx_chat_media_blobs_file_path"
          ON "chat_media_blobs" ("file_path")
        `);
            }
            catch (err) {
                mediaBlobsTableReadyPromise = null;
                console.warn("⚠️ [MediaService] Ensure chat_media_blobs table warning:", err?.message);
            }
        })();
    }
    return mediaBlobsTableReadyPromise;
}
function getUploadsRoot() {
    if (process.env.VERCEL) {
        const tmpUploads = path_1.default.join(os_1.default.tmpdir(), "uploads");
        try {
            if (!fs_1.default.existsSync(tmpUploads)) {
                fs_1.default.mkdirSync(tmpUploads, { recursive: true });
            }
        }
        catch { }
        return tmpUploads;
    }
    const cwd = process.cwd();
    if (fs_1.default.existsSync(path_1.default.join(cwd, "src", "index.ts"))) {
        return path_1.default.resolve(cwd, "../uploads");
    }
    return path_1.default.resolve(cwd, "uploads");
}
class MediaService {
    /**
     * Validate buffer headers for safety (Images, PDFs, Office Documents, Plain Text, CSV, Audio)
     */
    static validateImageBuffer(buffer, declaredMime, originalName, context) {
        if (!buffer || buffer.length === 0) {
            return { isValid: false, mimeType: "", extension: "", error: "File buffer is empty" };
        }
        // 30 MB max limit
        if (buffer.length > 30 * 1024 * 1024) {
            return { isValid: false, mimeType: "", extension: "", error: "File size exceeds 30MB limit" };
        }
        const name = (originalName || "").toLowerCase();
        const lastDot = name.lastIndexOf(".");
        const ext = lastDot !== -1 ? name.slice(lastDot) : "";
        // Prohibited extensions
        const RESTRICTED = [
            ".exe", ".bat", ".cmd", ".sh", ".bin", ".msi", ".apk", ".com", ".vbs", ".ps1",
            ".env", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".php", ".py", ".pyc", ".rb",
            ".jar", ".html", ".htm", ".vbe", ".jse", ".wsf", ".wsh"
        ];
        if (RESTRICTED.includes(ext) || name.startsWith(".env")) {
            return { isValid: false, mimeType: "", extension: "", error: `Files with extension '${ext}' are strictly restricted for security.` };
        }
        // 1. PNG check: 89 50 4E 47 0D 0A 1A 0A
        if (buffer.length >= 8 &&
            buffer[0] === 0x89 &&
            buffer[1] === 0x50 &&
            buffer[2] === 0x4e &&
            buffer[3] === 0x47) {
            return { isValid: true, mimeType: "image/png", extension: ".png" };
        }
        // 2. JPEG check: FF D8 FF
        if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
            return { isValid: true, mimeType: "image/jpeg", extension: ".jpg" };
        }
        // 3. WebP check: "RIFF" .... "WEBP"
        if (buffer.length >= 12 &&
            buffer.toString("ascii", 0, 4) === "RIFF" &&
            buffer.toString("ascii", 8, 12) === "WEBP") {
            return { isValid: true, mimeType: "image/webp", extension: ".webp" };
        }
        // 4. GIF check: GIF87a or GIF89a
        if (buffer.length >= 6 && buffer.toString("ascii", 0, 3) === "GIF") {
            return { isValid: true, mimeType: "image/gif", extension: ".gif" };
        }
        // 5. ICO check: 00 00 01 00
        if (buffer.length >= 4 &&
            buffer[0] === 0x00 &&
            buffer[1] === 0x00 &&
            buffer[2] === 0x01 &&
            buffer[3] === 0x00) {
            return { isValid: true, mimeType: "image/x-icon", extension: ".ico" };
        }
        // 6. SVG check: look for <svg and reject malicious scripts / chat SVGs
        const textSample = buffer.toString("utf8", 0, Math.min(buffer.length, 2048)).toLowerCase();
        if (textSample.includes("<svg") || ext === ".svg") {
            if (context?.isChat) {
                return {
                    isValid: false,
                    mimeType: "",
                    extension: "",
                    error: "SVG uploads are disabled in chat attachments for XSS protection. Please upload PNG, JPG, WebP, or PDF.",
                };
            }
            const fullText = buffer.toString("utf8").toLowerCase();
            if (fullText.includes("<script") ||
                fullText.includes("<foreignobject") ||
                fullText.includes("<iframe") ||
                fullText.includes("<embed") ||
                fullText.includes("<object") ||
                fullText.includes("javascript:") ||
                fullText.includes("data:text/html") ||
                /\bon[a-z]+\s*=/i.test(fullText)) {
                return {
                    isValid: false,
                    mimeType: "",
                    extension: "",
                    error: "Malicious script or active content detected in SVG file",
                };
            }
            return { isValid: true, mimeType: "image/svg+xml", extension: ".svg" };
        }
        // 7. PDF check: %PDF- (25 50 44 46 2D), allowing small leading whitespace / UTF-8 BOM
        const pdfSearchWindow = buffer.subarray(0, Math.min(buffer.length, 64));
        if (pdfSearchWindow.includes(Buffer.from("%PDF-", "ascii"))) {
            return { isValid: true, mimeType: "application/pdf", extension: ".pdf" };
        }
        // 7b. BMP / TIFF images
        if (buffer.length >= 2 && buffer[0] === 0x42 && buffer[1] === 0x4d) {
            return { isValid: true, mimeType: "image/bmp", extension: ".bmp" };
        }
        if (buffer.length >= 4 &&
            ((buffer[0] === 0x49 && buffer[1] === 0x49 && buffer[2] === 0x2a && buffer[3] === 0x00) ||
                (buffer[0] === 0x4d && buffer[1] === 0x4d && buffer[2] === 0x00 && buffer[3] === 0x2a))) {
            return { isValid: true, mimeType: "image/tiff", extension: ".tiff" };
        }
        // 7c. RTF Document: {\rtf
        if (buffer.length >= 5 && buffer.toString("ascii", 0, 5) === "{\\rtf") {
            return { isValid: true, mimeType: "application/rtf", extension: ".rtf" };
        }
        // 8. ZIP-based Office OpenXML, OpenDocument & Apple iWork (.docx, .xlsx, .pptx, .odt, .ods, .odp, .pages, .numbers, .key, .zip)
        // Magic: 50 4B 03 04 or 50 4B 05 06 or 50 4B 07 08
        if (buffer.length >= 4 &&
            buffer[0] === 0x50 &&
            buffer[1] === 0x4b &&
            (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07)) {
            if (ext === ".docx" || declaredMime?.includes("wordprocessingml")) {
                return {
                    isValid: true,
                    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    extension: ".docx",
                };
            }
            if (ext === ".xlsx" || declaredMime?.includes("spreadsheetml")) {
                return {
                    isValid: true,
                    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    extension: ".xlsx",
                };
            }
            if (ext === ".pptx" || declaredMime?.includes("presentationml")) {
                return {
                    isValid: true,
                    mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
                    extension: ".pptx",
                };
            }
            if (ext === ".odt") {
                return { isValid: true, mimeType: "application/vnd.oasis.opendocument.text", extension: ".odt" };
            }
            if (ext === ".ods") {
                return { isValid: true, mimeType: "application/vnd.oasis.opendocument.spreadsheet", extension: ".ods" };
            }
            if (ext === ".odp") {
                return { isValid: true, mimeType: "application/vnd.oasis.opendocument.presentation", extension: ".odp" };
            }
            if (ext === ".pages" || ext === ".numbers" || ext === ".key") {
                return { isValid: true, mimeType: declaredMime || "application/zip", extension: ext };
            }
            return { isValid: true, mimeType: "application/zip", extension: ".zip" };
        }
        // 9. Legacy Office Compound File Binary (DOC, XLS, PPT)
        // Magic: D0 CF 11 E0 A1 B1 1A E1
        if (buffer.length >= 8 &&
            buffer[0] === 0xd0 &&
            buffer[1] === 0xcf &&
            buffer[2] === 0x11 &&
            buffer[3] === 0xe0 &&
            buffer[4] === 0xa1 &&
            buffer[5] === 0xb1 &&
            buffer[6] === 0x1a &&
            buffer[7] === 0xe1) {
            if (ext === ".xls" || declaredMime?.includes("excel") || declaredMime?.includes("ms-excel")) {
                return { isValid: true, mimeType: "application/vnd.ms-excel", extension: ".xls" };
            }
            if (ext === ".ppt" || declaredMime?.includes("powerpoint")) {
                return { isValid: true, mimeType: "application/vnd.ms-powerpoint", extension: ".ppt" };
            }
            return { isValid: true, mimeType: "application/msword", extension: ".doc" };
        }
        // 10. WebM / Matroska (Audio or Video): strict EBML magic header 1A 45 DF A3
        if (buffer.length >= 4 &&
            buffer[0] === 0x1a &&
            buffer[1] === 0x45 &&
            buffer[2] === 0xdf &&
            buffer[3] === 0xa3) {
            if (ext === ".weba" || declaredMime?.startsWith("audio/")) {
                return { isValid: true, mimeType: "audio/webm", extension: ".webm" };
            }
            return { isValid: true, mimeType: "video/webm", extension: ".webm" };
        }
        // 11. OGG Audio: OggS
        if (buffer.length >= 4 && buffer.toString("ascii", 0, 4) === "OggS") {
            return { isValid: true, mimeType: "audio/ogg", extension: ".ogg" };
        }
        // 12. MP3 Audio: ID3 or sync frame FF FB / FF F3
        if ((buffer.length >= 3 && buffer.toString("ascii", 0, 3) === "ID3") ||
            (buffer.length >= 2 && buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)) {
            return { isValid: true, mimeType: "audio/mpeg", extension: ".mp3" };
        }
        // 13. WAV Audio: RIFF .... WAVE
        if (buffer.length >= 12 &&
            buffer.toString("ascii", 0, 4) === "RIFF" &&
            buffer.toString("ascii", 8, 12) === "WAVE") {
            return { isValid: true, mimeType: "audio/wav", extension: ".wav" };
        }
        // 13b. AVI Video: RIFF .... AVI
        if (buffer.length >= 12 &&
            buffer.toString("ascii", 0, 4) === "RIFF" &&
            buffer.toString("ascii", 8, 12) === "AVI ") {
            return { isValid: true, mimeType: "video/x-msvideo", extension: ".avi" };
        }
        // 13c. AMR Audio (Android voice notes): #!AMR
        if (buffer.length >= 5 && buffer.toString("ascii", 0, 5) === "#!AMR") {
            return { isValid: true, mimeType: "audio/amr", extension: ".amr" };
        }
        // 13d. Core Audio Format (iOS .caf): caff
        if (buffer.length >= 4 && buffer.toString("ascii", 0, 4) === "caff") {
            return { isValid: true, mimeType: "audio/x-caf", extension: ".caf" };
        }
        // 13e. FLAC Audio: fLaC
        if (buffer.length >= 4 && buffer.toString("ascii", 0, 4) === "fLaC") {
            return { isValid: true, mimeType: "audio/flac", extension: ".flac" };
        }
        // 14. MP4 / M4A / MOV / 3GP / HEIC / AVIF / AAC (ISO Base Media File Format `ftyp` or QuickTime atom or ADTS AAC)
        const boxType = buffer.length >= 8 ? buffer.toString("ascii", 4, 8) : "";
        if (boxType === "ftyp" || boxType === "wide" || boxType === "moov" || boxType === "mdat" || boxType === "free") {
            const brand = boxType === "ftyp" && buffer.length >= 12 ? buffer.toString("ascii", 8, 12).toLowerCase() : "";
            if (ext === ".heic" ||
                ext === ".heif" ||
                brand.startsWith("hei") ||
                brand === "mif1" ||
                brand === "msf1" ||
                declaredMime === "image/heic" ||
                declaredMime === "image/heif") {
                return { isValid: true, mimeType: "image/heic", extension: ext === ".heif" ? ".heif" : ".heic" };
            }
            if (ext === ".avif" || brand === "avif" || brand === "avis" || declaredMime === "image/avif") {
                return { isValid: true, mimeType: "image/avif", extension: ".avif" };
            }
            if (ext === ".m4a" ||
                ext === ".aac" ||
                brand.startsWith("m4a") ||
                declaredMime?.startsWith("audio/")) {
                return {
                    isValid: true,
                    mimeType: ext === ".3gp" ? "audio/3gpp" : "audio/mp4",
                    extension: ext === ".aac" ? ".aac" : ext === ".3gp" ? ".3gp" : ".m4a",
                };
            }
            if (ext === ".3gp" || ext === ".3g2" || brand.startsWith("3gp") || brand.startsWith("3g2")) {
                return { isValid: true, mimeType: "video/3gpp", extension: ext === ".3g2" ? ".3g2" : ".3gp" };
            }
            if (ext === ".mov" || brand === "qt  " || declaredMime === "video/quicktime" || boxType === "wide") {
                return { isValid: true, mimeType: "video/quicktime", extension: ".mov" };
            }
            return { isValid: true, mimeType: "video/mp4", extension: ext === ".m4v" ? ".m4v" : ".mp4" };
        }
        if (buffer.length >= 2 && buffer[0] === 0xff && (buffer[1] & 0xf6) === 0xf0) {
            return { isValid: true, mimeType: "audio/aac", extension: ".aac" };
        }
        // 15. Text, CSV & Markdown Files (Ensure valid utf8 without null bytes)
        if (ext === ".txt" ||
            ext === ".csv" ||
            ext === ".md" ||
            declaredMime === "text/csv" ||
            declaredMime === "text/plain" ||
            declaredMime === "text/markdown") {
            let isBinary = false;
            const checkLen = Math.min(buffer.length, 4096);
            for (let i = 0; i < checkLen; i++) {
                if (buffer[i] === 0x00) {
                    isBinary = true;
                    break;
                }
            }
            if (!isBinary) {
                if (ext === ".csv" || declaredMime === "text/csv") {
                    return { isValid: true, mimeType: "text/csv", extension: ".csv" };
                }
                if (ext === ".md" || declaredMime === "text/markdown") {
                    return { isValid: true, mimeType: "text/markdown", extension: ".md" };
                }
                return { isValid: true, mimeType: "text/plain", extension: ".txt" };
            }
        }
        return {
            isValid: false,
            mimeType: "",
            extension: "",
            error: "Unsupported file format. Supported: PNG, JPG, HEIC, WebP, GIF, MP4, MOV, 3GP, WebM, M4A, AAC, MP3, WAV, OGG, AMR, PDF, DOCX, XLSX, PPTX, DOC, XLS, PPT, RTF, TXT, CSV, ZIP.",
        };
    }
    /**
     * Alias for backwards compatibility
     */
    static validateMediaBuffer(buffer, declaredMime, originalName, context) {
        return this.validateImageBuffer(buffer, declaredMime, originalName, context);
    }
    /**
     * Save an uploaded file to local disk and create MediaFile record.
     * Performs deduplication within the target tenant+folder scope for non-chat assets.
     */
    static async uploadMedia(buffer, originalName, options = {}) {
        const folder = (options.folder || "system/branding")
            .replace(/[^a-zA-Z0-9_\-\/]/g, "")
            .replace(/\.\./g, "");
        const isChatUpload = options.systemModule === "chat" ||
            folder.toLowerCase().includes("communication") ||
            (Array.isArray(options.tags) && options.tags.includes("chat"));
        const validation = this.validateImageBuffer(buffer, options.mimeType, originalName, {
            isChat: isChatUpload,
        });
        if (!validation.isValid) {
            throw new Error(validation.error || "Invalid file");
        }
        const checksumSha = (0, integrity_hasher_1.computeSha256)(buffer);
        // Never deduplicate private chat attachments across threads/users (each thread has independent FileAcl & lifecycle)
        if (!isChatUpload && !options.skipDeduplication) {
            const existing = await prisma.mediaFile.findFirst({
                where: {
                    tenantId: options.tenantId || null,
                    folder,
                    checksumSha,
                    fileName: originalName,
                    deletedAt: null,
                },
                include: {
                    usages: true,
                },
            });
            if (existing) {
                return existing;
            }
        }
        const uploadsRoot = getUploadsRoot();
        const targetDir = path_1.default.join(uploadsRoot, folder);
        const uniqueFileName = `${Date.now()}-${crypto_1.default.randomBytes(4).toString("hex")}${validation.extension}`;
        const relativeFilePath = `${folder}/${uniqueFileName}`;
        const publicUrl = `/uploads/${folder}/${uniqueFileName}`;
        try {
            if (!fs_1.default.existsSync(targetDir)) {
                fs_1.default.mkdirSync(targetDir, { recursive: true });
            }
            const fullDiskPath = path_1.default.join(targetDir, uniqueFileName);
            // Write file to disk
            await fs_1.default.promises.writeFile(fullDiskPath, buffer);
        }
        catch (fsErr) {
            console.warn("⚠️ [MediaService] Disk write warning:", fsErr?.message);
            if (!process.env.VERCEL && !getSupabaseMediaClient()) {
                throw new Error(`Failed to write uploaded media to persistent storage: ${fsErr?.message || "disk error"}`);
            }
        }
        // Primary Cloud Target: Dedicated Cloudflare R2 bucket for this organization (or Super Admin master bucket)
        let storageDisk = "LOCAL";
        try {
            const r2Provider = await r2_tenant_storage_service_1.R2TenantStorageService.getProviderForScope(options.tenantId || null);
            if (r2Provider) {
                const r2Key = `media/${relativeFilePath}`;
                await r2Provider.uploadBuffer(r2Key, buffer, validation.mimeType);
                storageDisk = "R2";
            }
        }
        catch (r2Err) {
            console.warn("⚠️ [MediaService] Dedicated Cloudflare R2 mirror warning:", r2Err?.message);
        }
        // Secondary Mirror: Supabase Storage when configured and R2 not active
        const supa = storageDisk !== "R2" && Date.now() >= supabaseStorageSkipUntil ? getSupabaseMediaClient() : null;
        if (supa) {
            try {
                const storageKey = `media/${options.tenantId || "global"}/${relativeFilePath}`;
                let { error } = await supa.client.storage.from(supa.bucket).upload(storageKey, buffer, {
                    contentType: validation.mimeType,
                    upsert: true,
                });
                if (error && String(error.message || "").toLowerCase().includes("bucket")) {
                    const created = await supa.client.storage.createBucket(supa.bucket, { public: false }).catch(() => null);
                    if (created && !created.error) {
                        const retry = await supa.client.storage.from(supa.bucket).upload(storageKey, buffer, {
                            contentType: validation.mimeType,
                            upsert: true,
                        });
                        error = retry.error;
                    }
                    else {
                        supabaseStorageSkipUntil = Date.now() + 5 * 60 * 1000;
                    }
                }
                else if (error) {
                    supabaseStorageSkipUntil = Date.now() + 5 * 60 * 1000;
                }
                if (!error) {
                    storageDisk = "SUPABASE";
                }
            }
            catch (cloudErr) {
                supabaseStorageSkipUntil = Date.now() + 5 * 60 * 1000;
                console.warn("⚠️ [MediaService] Cloud storage mirror warning:", cloudErr?.message);
            }
        }
        // Save record to DB
        const mediaFile = await prisma.mediaFile.create({
            data: {
                tenantId: options.tenantId || null,
                storageDisk,
                filePath: relativeFilePath,
                url: publicUrl,
                fileName: originalName,
                mimeType: validation.mimeType,
                fileSize: buffer.length,
                checksumSha,
                folder,
                tags: options.tags || ["branding"],
                uploadedBy: options.uploadedBy || "system",
                ...(isChatUpload || options.systemModule
                    ? { systemModule: options.systemModule || "chat" }
                    : {}),
            },
            include: {
                usages: true,
            },
        });
        // Durable PostgreSQL binary persistence so Vercel serverless Lambdas never 404 when `/tmp/uploads` is ephemeral
        if (buffer.length <= 30 * 1024 * 1024) {
            try {
                await ensureMediaBlobsTable();
                await prisma.$executeRaw `
          INSERT INTO "chat_media_blobs" ("media_id", "tenant_id", "file_path", "mime_type", "byte_size", "content")
          VALUES (${mediaFile.id}, ${options.tenantId || null}, ${relativeFilePath}, ${validation.mimeType}, ${buffer.length}, ${buffer})
          ON CONFLICT ("media_id") DO UPDATE
          SET "content" = EXCLUDED."content",
              "byte_size" = EXCLUDED."byte_size",
              "mime_type" = EXCLUDED."mime_type",
              "file_path" = EXCLUDED."file_path"
        `;
            }
            catch (blobErr) {
                console.warn("⚠️ [MediaService] PostgreSQL media blob mirror warning:", blobErr?.message);
            }
        }
        return mediaFile;
    }
    /**
     * Fetches file buffer from Supabase Storage or PostgreSQL `chat_media_blobs` if missing from local/serverless `/tmp` disk.
     */
    static async fetchCloudMediaBuffer(tenantId, relativeFilePath, mediaId) {
        const cleanRel = String(relativeFilePath || "").replace(/^[/\\]+/, "");
        // 1. Check dedicated Cloudflare R2 bucket first when active
        if (cleanRel) {
            try {
                const r2Provider = await r2_tenant_storage_service_1.R2TenantStorageService.getProviderForScope(tenantId || null);
                if (r2Provider) {
                    const r2Buf = (await r2Provider.getObjectBuffer(`media/${cleanRel}`)) ||
                        (await r2Provider.getObjectBuffer(cleanRel));
                    if (r2Buf) {
                        return r2Buf;
                    }
                }
            }
            catch { }
        }
        const supa = getSupabaseMediaClient();
        if (supa && cleanRel) {
            try {
                const storageKey = `media/${tenantId || "global"}/${cleanRel}`;
                const { data, error } = await supa.client.storage.from(supa.bucket).download(storageKey);
                if (!error && data) {
                    const arrayBuf = await data.arrayBuffer();
                    return Buffer.from(arrayBuf);
                }
            }
            catch { }
        }
        try {
            await ensureMediaBlobsTable();
            const rows = mediaId
                ? await prisma.$queryRaw `
            SELECT "content" FROM "chat_media_blobs"
            WHERE ("media_id" = ${mediaId} OR "file_path" = ${cleanRel})
            LIMIT 1
          `
                : await prisma.$queryRaw `
            SELECT "content" FROM "chat_media_blobs"
            WHERE "file_path" = ${cleanRel}
            LIMIT 1
          `;
            if (rows && rows.length > 0 && rows[0].content) {
                return Buffer.isBuffer(rows[0].content)
                    ? rows[0].content
                    : Buffer.from(rows[0].content);
            }
        }
        catch { }
        return null;
    }
    /**
     * Persists a raw relative upload buffer into `chat_media_blobs` so two-step local/serverless uploads survive `/tmp` eviction.
     */
    static async persistRelativeMediaBlob(relativeFilePath, buffer, mimeType = "application/octet-stream", tenantId, mediaId) {
        const cleanRel = String(relativeFilePath || "").replace(/^[/\\]+/, "");
        if (!cleanRel || !buffer || buffer.length === 0 || buffer.length > 30 * 1024 * 1024)
            return;
        const blobKey = mediaId ||
            `path:${crypto_1.default.createHash("sha256").update(cleanRel).digest("hex").slice(0, 28)}`;
        try {
            await ensureMediaBlobsTable();
            await prisma.$executeRaw `
        INSERT INTO "chat_media_blobs" ("media_id", "tenant_id", "file_path", "mime_type", "byte_size", "content")
        VALUES (${blobKey}, ${tenantId || null}, ${cleanRel}, ${mimeType || "application/octet-stream"}, ${buffer.length}, ${buffer})
        ON CONFLICT ("media_id") DO UPDATE
        SET "content" = EXCLUDED."content",
            "byte_size" = EXCLUDED."byte_size",
            "mime_type" = EXCLUDED."mime_type",
            "file_path" = EXCLUDED."file_path"
      `;
        }
        catch (err) {
            console.warn("⚠️ [MediaService] persistRelativeMediaBlob warning:", err?.message);
        }
    }
    /**
     * Resolves a public/protected `/uploads/*` file from PostgreSQL `chat_media_blobs` when local `/tmp/uploads` is empty.
     */
    static async fetchMediaBlobByRelativePath(relativeFilePath) {
        const cleanRel = String(relativeFilePath || "").replace(/^[/\\]+/, "");
        if (!cleanRel)
            return null;
        try {
            await ensureMediaBlobsTable();
            const rows = await prisma.$queryRaw `
        SELECT "content", "mime_type" FROM "chat_media_blobs"
        WHERE "file_path" = ${cleanRel}
        ORDER BY "created_at" DESC
        LIMIT 1
      `;
            if (rows && rows.length > 0 && rows[0].content) {
                return {
                    buffer: Buffer.isBuffer(rows[0].content) ? rows[0].content : Buffer.from(rows[0].content),
                    mimeType: rows[0].mime_type || "application/octet-stream",
                };
            }
        }
        catch { }
        return null;
    }
    /**
     * Get a single media file by ID with usages
     */
    static async getMedia(id) {
        return await prisma.mediaFile.findFirst({
            where: { id, deletedAt: null },
            include: {
                usages: true,
            },
        });
    }
    /**
     * List media library files with usages
     */
    static async listMedia(options = {}) {
        const where = {
            deletedAt: null,
        };
        if (options.tenantId !== undefined) {
            where.tenantId = options.tenantId;
        }
        if (options.folder && options.folder !== "All") {
            if (options.folder.endsWith("/*")) {
                where.folder = { startsWith: options.folder.slice(0, -2) };
            }
            else {
                where.folder = options.folder;
            }
        }
        const files = await prisma.mediaFile.findMany({
            where,
            include: {
                usages: true,
            },
            orderBy: { createdAt: "desc" },
        });
        return files;
    }
    /**
     * Delete media with usage check (returns 409 Conflict if in use, unless force=true).
     * Enforces cross-tenant and platform media deletion protection.
     */
    static async deleteMedia(id, optionsOrTenantId = {}) {
        const options = typeof optionsOrTenantId === "string"
            ? { force: false, isSuper: false, requestedByTenantId: optionsOrTenantId }
            : optionsOrTenantId === null
                ? { force: false, isSuper: true, requestedByTenantId: null }
                : optionsOrTenantId || {};
        const file = await prisma.mediaFile.findUnique({
            where: { id },
            include: { usages: true },
        });
        if (!file) {
            const error = new Error("Media file not found");
            error.status = 404;
            throw error;
        }
        // Tenant isolation & access control check (when invoked in context of a user/tenant request)
        if (options.isSuper === false || options.requestedByTenantId !== undefined) {
            if (!options.isSuper) {
                if (file.tenantId === null) {
                    const error = new Error("Forbidden: Cannot delete platform media");
                    error.status = 403;
                    throw error;
                }
                if (file.tenantId !== options.requestedByTenantId) {
                    const error = new Error("Forbidden: Cannot delete media belonging to another workspace");
                    error.status = 403;
                    throw error;
                }
            }
        }
        if (file.usages.length > 0 && !options.force) {
            const error = new Error(`Cannot delete media: File is currently in use by ${file.usages.length} item(s).`);
            error.code = "MEDIA_IN_USE";
            error.status = 409;
            error.usages = file.usages;
            throw error;
        }
        // Soft delete
        await prisma.mediaFile.update({
            where: { id },
            data: { deletedAt: new Date() },
        });
        if (options.force) {
            await prisma.mediaUsage.deleteMany({
                where: { mediaId: id },
            });
        }
        return { success: true, id };
    }
}
exports.MediaService = MediaService;
