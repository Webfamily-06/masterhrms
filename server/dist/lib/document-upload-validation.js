"use strict";
/**
 * FIX-039: Server-Side Employee Document Upload Validation.
 *
 * Enforces:
 * - Category-specific format rules:
 *     • Resume: PDF, DOC, DOCX only
 *     • Photograph: JPG, JPEG, PNG, WEBP only
 *     • General documents: safe office/PDF/image formats
 * - Hard blocklist for executable, script, and active HTML/SVG payloads
 * - Actual binary magic-byte inspection (never trusting client-supplied MIME types)
 * - Strict extension ↔ MIME ↔ magic-byte consistency
 * - 10 MB maximum file size enforcement
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.GENERAL_UPLOAD_RULE = exports.PHOTOGRAPH_UPLOAD_RULE = exports.RESUME_UPLOAD_RULE = exports.BLOCKED_DOCUMENT_EXTENSIONS = exports.DEFAULT_MAX_DOCUMENT_BYTES = void 0;
exports.resolveCategoryUploadRule = resolveCategoryUploadRule;
exports.detectMagicByteFormat = detectMagicByteFormat;
exports.validateDocumentUploadPayload = validateDocumentUploadPayload;
const path_1 = __importDefault(require("path"));
exports.DEFAULT_MAX_DOCUMENT_BYTES = 10 * 1024 * 1024; // 10 MB
exports.BLOCKED_DOCUMENT_EXTENSIONS = new Set([
    ".exe",
    ".msi",
    ".bat",
    ".cmd",
    ".sh",
    ".bash",
    ".ps1",
    ".js",
    ".mjs",
    ".cjs",
    ".ts",
    ".php",
    ".phtml",
    ".py",
    ".rb",
    ".pl",
    ".jar",
    ".war",
    ".svg",
    ".svgz",
    ".html",
    ".htm",
    ".xhtml",
    ".dll",
    ".so",
    ".dylib",
    ".vbs",
    ".vbe",
    ".scr",
    ".com",
    ".pif",
    ".hta",
    ".jsp",
    ".asp",
    ".aspx",
]);
const EXTENSION_TO_FORMAT = {
    ".pdf": "pdf",
    ".doc": "doc",
    ".docx": "docx",
    ".jpg": "jpg",
    ".jpeg": "jpg",
    ".png": "png",
    ".webp": "webp",
    ".xls": "xls",
    ".xlsx": "xlsx",
    ".txt": "txt",
    ".csv": "csv",
};
const MIME_TO_FORMAT = {
    "application/pdf": "pdf",
    "application/msword": "doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "application/vnd.ms-excel": "xls",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
    "text/plain": "txt",
    "text/csv": "csv",
};
exports.RESUME_UPLOAD_RULE = {
    categoryKey: "resume",
    label: "Resume",
    allowedExtensions: [".pdf", ".doc", ".docx"],
    allowedMimes: [
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
    allowedFormats: ["pdf", "doc", "docx"],
    maxSizeBytes: exports.DEFAULT_MAX_DOCUMENT_BYTES,
};
exports.PHOTOGRAPH_UPLOAD_RULE = {
    categoryKey: "photograph",
    label: "Photograph",
    allowedExtensions: [".jpg", ".jpeg", ".png", ".webp"],
    allowedMimes: ["image/jpeg", "image/jpg", "image/png", "image/webp"],
    allowedFormats: ["jpg", "png", "webp"],
    maxSizeBytes: exports.DEFAULT_MAX_DOCUMENT_BYTES,
};
exports.GENERAL_UPLOAD_RULE = {
    categoryKey: "general",
    label: "Employee Document",
    allowedExtensions: [
        ".pdf",
        ".png",
        ".jpg",
        ".jpeg",
        ".webp",
        ".doc",
        ".docx",
        ".xls",
        ".xlsx",
        ".txt",
        ".csv",
    ],
    allowedMimes: Object.keys(MIME_TO_FORMAT),
    allowedFormats: ["pdf", "png", "jpg", "webp", "doc", "docx", "xls", "xlsx", "txt", "csv"],
    maxSizeBytes: exports.DEFAULT_MAX_DOCUMENT_BYTES,
};
function resolveCategoryUploadRule(category) {
    const norm = String(category || "").trim().toLowerCase();
    if (norm === "resume" ||
        norm === "resume / cv" ||
        norm === "resume/cv" ||
        norm === "cv" ||
        norm === "curriculum vitae" ||
        norm.includes("resume")) {
        return exports.RESUME_UPLOAD_RULE;
    }
    if (norm === "photograph" ||
        norm === "photo" ||
        norm === "passport photo" ||
        norm === "passport photograph" ||
        norm === "employee photograph" ||
        norm === "profile photo" ||
        norm === "profile photograph") {
        return exports.PHOTOGRAPH_UPLOAD_RULE;
    }
    return exports.GENERAL_UPLOAD_RULE;
}
/**
 * Inspects leading magic bytes of a binary buffer to determine true file signature.
 * Returns null if the buffer does not match any known safe binary document/image header.
 */
function detectMagicByteFormat(buf) {
    if (!buf || buf.length < 4)
        return null;
    // Reject executable headers immediately (Windows PE MZ, Linux ELF, Mach-O, shebang scripts)
    if (buf[0] === 0x4d && buf[1] === 0x5a)
        return "executable"; // MZ (PE/EXE/DLL)
    if (buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46)
        return "executable"; // ELF
    if ((buf[0] === 0xcf && buf[1] === 0xfa && buf[2] === 0xed && buf[3] === 0xfe) ||
        (buf[0] === 0xfe && buf[1] === 0xed && buf[2] === 0xfa && buf[3] === 0xcf)) {
        return "executable"; // Mach-O
    }
    if (buf[0] === 0x23 && buf[1] === 0x21)
        return "executable"; // #! shell script
    // PDF: "%PDF"
    if (buf.subarray(0, 4).equals(Buffer.from("%PDF")))
        return "pdf";
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (buf.length >= 8 &&
        buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
        return "png";
    }
    // JPEG: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)
        return "jpg";
    // WEBP: "RIFF" + 4-byte size + "WEBP"
    if (buf.length >= 12 &&
        buf.subarray(0, 4).equals(Buffer.from("RIFF")) &&
        buf.subarray(8, 12).equals(Buffer.from("WEBP"))) {
        return "webp";
    }
    // Legacy MS Office OLE2 Compound Document (.doc, .xls): D0 CF 11 E0 A1 B1 1A E1
    if (buf.length >= 8 &&
        buf.subarray(0, 8).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]))) {
        return "ole2";
    }
    // OOXML ZIP container (.docx, .xlsx): PK\x03\x04
    if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
        return "zip";
    }
    return null;
}
function magicMatchesExpectedFormat(magic, expected, buf) {
    if (magic === "executable")
        return false;
    switch (expected) {
        case "pdf":
            return magic === "pdf";
        case "png":
            return magic === "png";
        case "jpg":
            return magic === "jpg";
        case "webp":
            return magic === "webp";
        case "doc":
        case "xls":
            return magic === "ole2";
        case "docx":
        case "xlsx":
            return magic === "zip";
        case "txt":
        case "csv": {
            if (magic !== null)
                return false;
            // Reject NUL bytes or active HTML/script payloads masquerading as plain text
            if (buf.includes(0x00))
                return false;
            const head = buf.subarray(0, 512).toString("utf8").trimStart().toLowerCase();
            if (head.startsWith("<script") || head.startsWith("<html") || head.startsWith("<!doctype html") || head.startsWith("<svg")) {
                return false;
            }
            return true;
        }
        default:
            return false;
    }
}
function validateDocumentUploadPayload(input) {
    const rule = resolveCategoryUploadRule(input.category);
    const maxBytes = input.maxSizeBytes ?? rule.maxSizeBytes;
    const rawFileName = String(input.fileName || "").trim();
    if (rawFileName.includes("\0") || rawFileName.includes("..") || /[\\/]/.test(rawFileName)) {
        return {
            valid: false,
            statusCode: 400,
            code: "INVALID_DOCUMENT_FILENAME",
            error: "Document file name contains disallowed path characters.",
            resolvedCategoryRule: rule,
        };
    }
    const ext = rawFileName ? path_1.default.extname(rawFileName).toLowerCase() : "";
    if (ext && exports.BLOCKED_DOCUMENT_EXTENSIONS.has(ext)) {
        return {
            valid: false,
            statusCode: 400,
            code: "UNSAFE_DOCUMENT_EXTENSION",
            error: `Blocked file extension '${ext}'. Executable and active script files are not allowed.`,
            resolvedCategoryRule: rule,
        };
    }
    if (ext && !rule.allowedExtensions.includes(ext)) {
        return {
            valid: false,
            statusCode: 400,
            code: "INVALID_CATEGORY_EXTENSION",
            error: `${rule.label} only supports ${rule.allowedExtensions.join(", ")} files (received '${ext}').`,
            resolvedCategoryRule: rule,
        };
    }
    const declaredMime = input.fileType ? String(input.fileType).toLowerCase().trim() : "";
    if (declaredMime && !rule.allowedMimes.includes(declaredMime)) {
        return {
            valid: false,
            statusCode: 400,
            code: "UNSUPPORTED_DOCUMENT_MIME",
            error: `Unsupported MIME type '${declaredMime}' for ${rule.label}. Allowed: ${rule.allowedExtensions.join(", ")}.`,
            resolvedCategoryRule: rule,
        };
    }
    const extFormat = ext ? EXTENSION_TO_FORMAT[ext] : undefined;
    const mimeFormat = declaredMime ? MIME_TO_FORMAT[declaredMime] : undefined;
    if (extFormat && mimeFormat && extFormat !== mimeFormat) {
        return {
            valid: false,
            statusCode: 400,
            code: "MIME_EXTENSION_MISMATCH",
            error: `Declared MIME type '${declaredMime}' does not match file extension '${ext}'.`,
            resolvedCategoryRule: rule,
        };
    }
    if (typeof input.declaredSizeBytes === "number" && input.declaredSizeBytes > maxBytes) {
        return {
            valid: false,
            statusCode: 413,
            code: "DOCUMENT_TOO_LARGE",
            error: `Document exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB size limit.`,
            resolvedCategoryRule: rule,
            byteLength: input.declaredSizeBytes,
        };
    }
    let binaryBuf = input.fileBuffer ?? null;
    let dataUriMime = "";
    if (!binaryBuf && typeof input.fileUrl === "string" && input.fileUrl.trim().toLowerCase().startsWith("data:")) {
        const match = input.fileUrl.trim().match(/^data:([^;]+);base64,(.+)$/i);
        if (!match) {
            return {
                valid: false,
                statusCode: 400,
                code: "INVALID_DATA_URI",
                error: "Malformed inline document data URI.",
                resolvedCategoryRule: rule,
            };
        }
        dataUriMime = match[1].toLowerCase().trim();
        if (!rule.allowedMimes.includes(dataUriMime)) {
            return {
                valid: false,
                statusCode: 400,
                code: "UNSUPPORTED_DOCUMENT_MIME",
                error: `Inline MIME type '${dataUriMime}' is not permitted for ${rule.label}.`,
                resolvedCategoryRule: rule,
            };
        }
        const dataUriFormat = MIME_TO_FORMAT[dataUriMime];
        if (extFormat && dataUriFormat && extFormat !== dataUriFormat) {
            return {
                valid: false,
                statusCode: 400,
                code: "MIME_EXTENSION_MISMATCH",
                error: `Inline data URI type '${dataUriMime}' does not match file extension '${ext}'.`,
                resolvedCategoryRule: rule,
            };
        }
        binaryBuf = Buffer.from(match[2], "base64");
    }
    const expectedFormat = extFormat || mimeFormat || (dataUriMime ? MIME_TO_FORMAT[dataUriMime] : undefined);
    if (binaryBuf) {
        if (binaryBuf.length === 0) {
            return {
                valid: false,
                statusCode: 400,
                code: "EMPTY_DOCUMENT_FILE",
                error: "Uploaded document file is empty.",
                resolvedCategoryRule: rule,
                byteLength: 0,
            };
        }
        if (binaryBuf.length > maxBytes) {
            return {
                valid: false,
                statusCode: 413,
                code: "DOCUMENT_TOO_LARGE",
                error: `Document exceeds the ${Math.round(maxBytes / (1024 * 1024))} MB size limit.`,
                resolvedCategoryRule: rule,
                byteLength: binaryBuf.length,
            };
        }
        const detectedMagic = detectMagicByteFormat(binaryBuf);
        if (detectedMagic === "executable") {
            return {
                valid: false,
                statusCode: 400,
                code: "EXECUTABLE_PAYLOAD_BLOCKED",
                error: "Uploaded binary content matches an executable or script signature and has been blocked.",
                resolvedCategoryRule: rule,
                byteLength: binaryBuf.length,
            };
        }
        // Never trust client-provided MIME: verify actual file bytes match expected format and category allowlist
        if (expectedFormat) {
            if (!rule.allowedFormats.includes(expectedFormat)) {
                return {
                    valid: false,
                    statusCode: 400,
                    code: "INVALID_CATEGORY_FORMAT",
                    error: `Format '${expectedFormat}' is not permitted for ${rule.label}.`,
                    resolvedCategoryRule: rule,
                    byteLength: binaryBuf.length,
                };
            }
            if (!magicMatchesExpectedFormat(detectedMagic, expectedFormat, binaryBuf)) {
                return {
                    valid: false,
                    statusCode: 400,
                    code: "INVALID_DOCUMENT_SIGNATURE",
                    error: "Uploaded file content bytes do not match the declared file extension or format.",
                    resolvedCategoryRule: rule,
                    byteLength: binaryBuf.length,
                };
            }
        }
        else {
            // No extension or MIME provided — infer strictly from magic bytes and verify category allows it
            const inferred = detectedMagic === "pdf"
                ? "pdf"
                : detectedMagic === "png"
                    ? "png"
                    : detectedMagic === "jpg"
                        ? "jpg"
                        : detectedMagic === "webp"
                            ? "webp"
                            : detectedMagic === "ole2"
                                ? "doc"
                                : detectedMagic === "zip"
                                    ? "docx"
                                    : undefined;
            if (!inferred || !rule.allowedFormats.includes(inferred)) {
                return {
                    valid: false,
                    statusCode: 400,
                    code: "INVALID_DOCUMENT_SIGNATURE",
                    error: `Unable to verify valid ${rule.label} file signature.`,
                    resolvedCategoryRule: rule,
                    byteLength: binaryBuf.length,
                };
            }
            return {
                valid: true,
                resolvedCategoryRule: rule,
                detectedFormat: inferred,
                byteLength: binaryBuf.length,
            };
        }
        return {
            valid: true,
            resolvedCategoryRule: rule,
            detectedFormat: expectedFormat,
            byteLength: binaryBuf.length,
        };
    }
    return {
        valid: true,
        resolvedCategoryRule: rule,
        detectedFormat: expectedFormat,
    };
}
