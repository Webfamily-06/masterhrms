"use strict";
/**
 * FIX-059 (GAP-051): Secure SCORM Package ZIP Validator & Isolated R2 Extractor
 *
 * Security invariants:
 * - Pure built-in `zlib` ZIP parser (zero paid vendors, zero unsafe shell unzip).
 * - Strict Zip-Slip protection: normalizes paths, rejects `..`, absolute roots, drive letters,
 *   null bytes, and verifies every resolved storage key stays inside the tenant+package prefix.
 * - Strict Zip-Bomb & size limits: max archive 25MB, max 500 files, max 50MB uncompressed, max 100x ratio.
 * - Parses and validates `imsmanifest.xml` (SCORM 1.2 / 2004) and sanitizes launch href.
 * - Uploads extracted files strictly under `tenants/<tenantId>/lms/scorm/<packageId>/...`
 *   using the tenant's configured `StorageProviderFactory` (Cloudflare R2 / approved provider).
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ScormSecurityError = exports.SCORM_MAX_COMPRESSION_RATIO = exports.SCORM_MAX_ENTRIES = exports.SCORM_MAX_UNCOMPRESSED_BYTES = exports.SCORM_MAX_ARCHIVE_BYTES = void 0;
exports.sanitizeScormEntryPath = sanitizeScormEntryPath;
exports.parseAndValidateScormZip = parseAndValidateScormZip;
exports.parseScormManifestXml = parseScormManifestXml;
exports.extractAndStoreScormPackage = extractAndStoreScormPackage;
const crypto_1 = __importDefault(require("crypto"));
const path_1 = __importDefault(require("path"));
const zlib_1 = __importDefault(require("zlib"));
const storage_provider_factory_1 = require("../storage/storage-provider.factory");
exports.SCORM_MAX_ARCHIVE_BYTES = 25 * 1024 * 1024; // 25 MB
exports.SCORM_MAX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024; // 50 MB
exports.SCORM_MAX_ENTRIES = 500;
exports.SCORM_MAX_COMPRESSION_RATIO = 100;
const BLOCKED_EXTENSIONS = new Set([
    ".exe",
    ".dll",
    ".bat",
    ".cmd",
    ".sh",
    ".ps1",
    ".php",
    ".jsp",
    ".asp",
    ".aspx",
    ".cgi",
    ".msi",
    ".scr",
]);
const MIME_MAP = {
    ".html": "text/html; charset=utf-8",
    ".htm": "text/html; charset=utf-8",
    ".xml": "application/xml; charset=utf-8",
    ".xsd": "application/xml; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".pdf": "application/pdf",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".txt": "text/plain; charset=utf-8",
};
class ScormSecurityError extends Error {
    statusCode;
    code;
    constructor(message, code, statusCode = 400) {
        super(message);
        this.name = "ScormSecurityError";
        this.code = code;
        this.statusCode = statusCode;
    }
}
exports.ScormSecurityError = ScormSecurityError;
/**
 * Validates and normalizes a ZIP entry path against Zip-Slip traversal attacks.
 */
function sanitizeScormEntryPath(rawPath) {
    if (!rawPath || typeof rawPath !== "string") {
        throw new ScormSecurityError("Empty ZIP entry path rejected.", "SCORM_INVALID_ENTRY_PATH");
    }
    if (rawPath.includes("\0")) {
        throw new ScormSecurityError("Null byte in ZIP entry path rejected.", "SCORM_ZIP_SLIP_BLOCKED");
    }
    const normalizedSlashes = rawPath.replace(/\\/g, "/");
    if (normalizedSlashes.startsWith("/") || /^[a-zA-Z]:/.test(normalizedSlashes)) {
        throw new ScormSecurityError(`Absolute path "${rawPath}" is forbidden in SCORM archive.`, "SCORM_ZIP_SLIP_BLOCKED");
    }
    const segments = normalizedSlashes.split("/").filter((seg) => seg.length > 0 && seg !== ".");
    for (const seg of segments) {
        if (seg === "..") {
            throw new ScormSecurityError(`Path traversal detected in SCORM entry "${rawPath}".`, "SCORM_ZIP_SLIP_BLOCKED");
        }
    }
    const safePath = path_1.default.posix.normalize(segments.join("/"));
    if (!safePath || safePath === "." || safePath.startsWith("..") || safePath.startsWith("/")) {
        throw new ScormSecurityError(`Unsafe normalized SCORM path "${rawPath}".`, "SCORM_ZIP_SLIP_BLOCKED");
    }
    const ext = path_1.default.posix.extname(safePath).toLowerCase();
    if (BLOCKED_EXTENSIONS.has(ext)) {
        throw new ScormSecurityError(`Executable file type "${ext}" is blocked in SCORM packages.`, "SCORM_BLOCKED_FILE_TYPE");
    }
    return safePath;
}
/**
 * Parses and validates a ZIP buffer using ZIP Central Directory headers (supports method 0 store & 8 deflate).
 */
function parseAndValidateScormZip(zipBuffer, limits) {
    const maxArchiveBytes = limits?.maxArchiveBytes ?? exports.SCORM_MAX_ARCHIVE_BYTES;
    const maxUncompressedBytes = limits?.maxUncompressedBytes ?? exports.SCORM_MAX_UNCOMPRESSED_BYTES;
    const maxEntries = limits?.maxEntries ?? exports.SCORM_MAX_ENTRIES;
    const maxCompressionRatio = limits?.maxCompressionRatio ?? exports.SCORM_MAX_COMPRESSION_RATIO;
    if (!Buffer.isBuffer(zipBuffer) || zipBuffer.length < 22) {
        throw new ScormSecurityError("Invalid or truncated ZIP archive.", "SCORM_INVALID_ZIP");
    }
    if (zipBuffer.length > maxArchiveBytes) {
        throw new ScormSecurityError(`SCORM archive exceeds maximum allowed size (${Math.round(maxArchiveBytes / (1024 * 1024))} MB).`, "SCORM_ARCHIVE_TOO_LARGE", 413);
    }
    if (zipBuffer.readUInt32LE(0) !== 0x04034b50) {
        throw new ScormSecurityError("File does not have a valid ZIP signature.", "SCORM_INVALID_ZIP");
    }
    // Locate End of Central Directory (EOCD) signature 0x06054b50
    const searchStart = Math.max(0, zipBuffer.length - 65557);
    let eocdOffset = -1;
    for (let i = zipBuffer.length - 22; i >= searchStart; i--) {
        if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
            eocdOffset = i;
            break;
        }
    }
    if (eocdOffset < 0) {
        throw new ScormSecurityError("Corrupt ZIP archive: missing central directory.", "SCORM_INVALID_ZIP");
    }
    const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10);
    const cdSize = zipBuffer.readUInt32LE(eocdOffset + 12);
    const cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16);
    if (totalEntries === 0) {
        throw new ScormSecurityError("SCORM ZIP archive is empty.", "SCORM_EMPTY_ARCHIVE");
    }
    if (totalEntries > maxEntries) {
        throw new ScormSecurityError(`SCORM archive contains too many entries (${totalEntries} > ${maxEntries}).`, "SCORM_TOO_MANY_ENTRIES");
    }
    if (cdOffset + cdSize > zipBuffer.length) {
        throw new ScormSecurityError("Corrupt ZIP central directory bounds.", "SCORM_INVALID_ZIP");
    }
    const entries = [];
    const seenPaths = new Set();
    let totalUncompressed = 0;
    let cursor = cdOffset;
    for (let idx = 0; idx < totalEntries; idx++) {
        if (cursor + 46 > zipBuffer.length || zipBuffer.readUInt32LE(cursor) !== 0x02014b50) {
            throw new ScormSecurityError("Corrupt ZIP central directory header.", "SCORM_INVALID_ZIP");
        }
        const compressionMethod = zipBuffer.readUInt16LE(cursor + 10);
        const compressedSize = zipBuffer.readUInt32LE(cursor + 20);
        const uncompressedSize = zipBuffer.readUInt32LE(cursor + 24);
        const nameLen = zipBuffer.readUInt16LE(cursor + 28);
        const extraLen = zipBuffer.readUInt16LE(cursor + 30);
        const commentLen = zipBuffer.readUInt16LE(cursor + 32);
        const externalAttrs = zipBuffer.readUInt32LE(cursor + 38);
        const localHeaderOffset = zipBuffer.readUInt32LE(cursor + 42);
        const rawName = zipBuffer.subarray(cursor + 46, cursor + 46 + nameLen).toString("utf8");
        cursor += 46 + nameLen + extraLen + commentLen;
        // Reject UNIX symlinks (mode 0120000)
        const unixMode = (externalAttrs >>> 16) & 0o170000;
        if (unixMode === 0o120000) {
            throw new ScormSecurityError(`Symlink entry "${rawName}" is forbidden in SCORM archives.`, "SCORM_SYMLINK_BLOCKED");
        }
        // Skip explicit directory entries after checking path safety
        if (rawName.endsWith("/")) {
            sanitizeScormEntryPath(rawName.slice(0, -1));
            continue;
        }
        const safePath = sanitizeScormEntryPath(rawName);
        if (seenPaths.has(safePath)) {
            throw new ScormSecurityError(`Duplicate entry "${safePath}" detected in SCORM archive.`, "SCORM_DUPLICATE_ENTRY");
        }
        seenPaths.add(safePath);
        if (uncompressedSize > maxUncompressedBytes || totalUncompressed + uncompressedSize > maxUncompressedBytes) {
            throw new ScormSecurityError(`Uncompressed SCORM content exceeds limit (${Math.round(maxUncompressedBytes / (1024 * 1024))} MB).`, "SCORM_BOMB_LIMIT_EXCEEDED", 413);
        }
        if (compressedSize > 0 && uncompressedSize / compressedSize > maxCompressionRatio) {
            throw new ScormSecurityError(`Suspicious compression ratio detected for "${safePath}".`, "SCORM_BOMB_LIMIT_EXCEEDED", 413);
        }
        if (localHeaderOffset + 30 > zipBuffer.length || zipBuffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
            throw new ScormSecurityError("Corrupt local file header in SCORM ZIP.", "SCORM_INVALID_ZIP");
        }
        const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26);
        const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28);
        const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
        const dataEnd = dataStart + compressedSize;
        if (dataEnd > zipBuffer.length) {
            throw new ScormSecurityError("Truncated compressed data in SCORM ZIP.", "SCORM_INVALID_ZIP");
        }
        const rawData = zipBuffer.subarray(dataStart, dataEnd);
        let content;
        if (compressionMethod === 0) {
            content = Buffer.from(rawData);
        }
        else if (compressionMethod === 8) {
            try {
                content = zlib_1.default.inflateRawSync(rawData, { maxOutputLength: maxUncompressedBytes - totalUncompressed });
            }
            catch {
                throw new ScormSecurityError(`Failed to decompress SCORM entry "${safePath}" (corrupt or oversized).`, "SCORM_DECOMPRESS_ERROR");
            }
        }
        else {
            throw new ScormSecurityError(`Unsupported ZIP compression method (${compressionMethod}) for "${safePath}".`, "SCORM_UNSUPPORTED_COMPRESSION");
        }
        totalUncompressed += content.length;
        if (totalUncompressed > maxUncompressedBytes) {
            throw new ScormSecurityError("Extracted SCORM size exceeded safe limit.", "SCORM_BOMB_LIMIT_EXCEEDED", 413);
        }
        const ext = path_1.default.posix.extname(safePath).toLowerCase();
        entries.push({
            relativePath: safePath,
            content,
            mimeType: MIME_MAP[ext] || "application/octet-stream",
            sizeBytes: content.length,
        });
    }
    return entries;
}
/**
 * Extracts minimal SCORM metadata from `imsmanifest.xml`.
 */
function parseScormManifestXml(xml) {
    const versionMatch = xml.match(/<schemaversion>([^<]+)<\/schemaversion>/i);
    const versionRaw = versionMatch?.[1]?.trim() || "";
    const scormVersion = /2004|1\.3/i.test(versionRaw) ? "2004" : "1.2";
    const titleMatch = xml.match(/<title>([^<]+)<\/title>/i);
    const title = (titleMatch?.[1] || "SCORM Learning Module").trim();
    const hrefMatch = xml.match(/<resource[^>]*\bhref\s*=\s*["']([^"']+)["']/i);
    const rawHref = (hrefMatch?.[1] || "index.html").trim();
    if (/^(?:javascript|data|http|https):/i.test(rawHref)) {
        throw new ScormSecurityError(`Forbidden external/script launch href "${rawHref}" in imsmanifest.xml.`, "SCORM_UNSAFE_LAUNCH_HREF");
    }
    const launchHref = sanitizeScormEntryPath(rawHref.split("?")[0]);
    return { scormVersion, title, launchHref };
}
/**
 * Validates, extracts, and uploads a SCORM ZIP package into an isolated tenant R2/storage prefix.
 */
async function extractAndStoreScormPackage(params) {
    const cleanTenant = String(params.tenantId || "").replace(/[^a-zA-Z0-9_-]/g, "");
    if (!cleanTenant) {
        throw new ScormSecurityError("Valid tenantId is required for SCORM extraction.", "SCORM_TENANT_REQUIRED", 403);
    }
    const entries = parseAndValidateScormZip(params.zipBuffer);
    const manifestEntry = entries.find((e) => e.relativePath.toLowerCase() === "imsmanifest.xml" || e.relativePath.toLowerCase().endsWith("/imsmanifest.xml"));
    if (!manifestEntry) {
        throw new ScormSecurityError("SCORM package must include an imsmanifest.xml descriptor.", "SCORM_MISSING_MANIFEST");
    }
    const manifestXml = manifestEntry.content.toString("utf8");
    const parsedManifest = parseScormManifestXml(manifestXml);
    const manifestDir = path_1.default.posix.dirname(manifestEntry.relativePath);
    const resolvedLaunchPath = manifestDir && manifestDir !== "."
        ? sanitizeScormEntryPath(`${manifestDir}/${parsedManifest.launchHref}`)
        : parsedManifest.launchHref;
    const packageId = (params.packageId || `scorm-${crypto_1.default.randomUUID().slice(0, 12)}`).replace(/[^a-zA-Z0-9_-]/g, "");
    const storagePrefix = `tenants/${cleanTenant}/lms/scorm/${packageId}/`;
    const provider = params.storageProvider || (await storage_provider_factory_1.StorageProviderFactory.getProviderForTenant(cleanTenant));
    if (typeof provider.uploadBuffer !== "function") {
        throw new ScormSecurityError("Configured storage provider does not support isolated server-side SCORM extraction.", "SCORM_STORAGE_UNSUPPORTED", 500);
    }
    const uploadedFiles = [];
    let totalExtractedBytes = 0;
    for (const entry of entries) {
        const storageKey = path_1.default.posix.normalize(`${storagePrefix}${entry.relativePath}`);
        if (!storageKey.startsWith(storagePrefix)) {
            throw new ScormSecurityError(`Storage prefix escape blocked for "${entry.relativePath}".`, "SCORM_PREFIX_ESCAPE_BLOCKED");
        }
        const ok = await provider.uploadBuffer(storageKey, entry.content, entry.mimeType);
        if (!ok) {
            throw new ScormSecurityError(`Failed to store extracted SCORM asset "${entry.relativePath}".`, "SCORM_STORAGE_UPLOAD_FAILED", 502);
        }
        totalExtractedBytes += entry.sizeBytes;
        uploadedFiles.push({
            relativePath: entry.relativePath,
            storageKey,
            sizeBytes: entry.sizeBytes,
            mimeType: entry.mimeType,
        });
    }
    const launchStorageKey = path_1.default.posix.normalize(`${storagePrefix}${resolvedLaunchPath}`);
    if (!launchStorageKey.startsWith(storagePrefix)) {
        throw new ScormSecurityError("Launch storage key escaped package prefix.", "SCORM_PREFIX_ESCAPE_BLOCKED");
    }
    return {
        packageId,
        scormVersion: parsedManifest.scormVersion,
        title: parsedManifest.title,
        launchHref: resolvedLaunchPath,
        storagePrefix,
        launchStorageKey,
        fileCount: uploadedFiles.length,
        totalExtractedBytes,
        manifestSha256: crypto_1.default.createHash("sha256").update(manifestEntry.content).digest("hex"),
        files: uploadedFiles,
    };
}
