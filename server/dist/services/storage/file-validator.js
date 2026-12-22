"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.FileValidator = exports.WORKSPACE_BLOCKED_EXTENSIONS = exports.WORKSPACE_ALLOWED_EXTENSIONS = exports.ALLOWED_EXTENSIONS = exports.ALLOWED_MIME_TYPES = exports.MAX_UPLOAD_SIZE_BYTES = void 0;
exports.validateFileBuffer = validateFileBuffer;
exports.validateWorkspaceUploadBuffer = validateWorkspaceUploadBuffer;
const path_1 = __importDefault(require("path"));
exports.MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024; // 10 Megabytes
exports.ALLOWED_MIME_TYPES = [
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/jpg',
];
exports.ALLOWED_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg'];
/**
 * Inspects raw buffer binary magic bytes and validates size/type safety.
 * Rejects executables, scripts, and disguised payloads.
 */
function validateFileBuffer(buffer, originalFilename, declaredMimeType) {
    // 1. Check empty buffer
    if (!buffer || buffer.length === 0) {
        return { isValid: false, error: 'Uploaded file is empty (0 bytes).' };
    }
    // 2. Enforce strict 10MB ceiling
    if (buffer.length > exports.MAX_UPLOAD_SIZE_BYTES) {
        return {
            isValid: false,
            error: `File size exceeds 10MB limit (received ${(buffer.length / (1024 * 1024)).toFixed(2)} MB).`,
        };
    }
    // 3. Reject executable and script signatures immediately
    // DOS / Windows PE executable ("MZ")
    if (buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a) {
        return { isValid: false, error: 'Executable binaries (.exe/.dll) are strictly prohibited.' };
    }
    // Linux ELF binary
    if (buffer.length >= 4 &&
        buffer[0] === 0x7f &&
        buffer[1] === 0x45 &&
        buffer[2] === 0x4c &&
        buffer[3] === 0x46) {
        return { isValid: false, error: 'Executable ELF binaries are strictly prohibited.' };
    }
    // Shell script / PHP / HTML script in headers
    const headerAscii = buffer.slice(0, 100).toString('ascii').toLowerCase();
    if (headerAscii.startsWith('#!/') ||
        headerAscii.includes('<?php') ||
        headerAscii.includes('<script') ||
        headerAscii.includes('<!doctype html')) {
        return { isValid: false, error: 'Script and executable files are strictly prohibited.' };
    }
    // 4. Verify legitimate file magic signatures
    let detectedMime;
    let detectedExt;
    // PDF signature: %PDF- (0x25 0x50 0x44 0x46 0x2D)
    if (buffer.length >= 5 &&
        buffer[0] === 0x25 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x44 &&
        buffer[3] === 0x46 &&
        buffer[4] === 0x2d) {
        detectedMime = 'application/pdf';
        detectedExt = '.pdf';
    }
    // PNG signature: \x89PNG\r\n\x1a\n (0x89 0x50 0x4E 0x47 0x0D 0x0A 0x1A 0x0A)
    else if (buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a) {
        detectedMime = 'image/png';
        detectedExt = '.png';
    }
    // JPEG / JPG signature: \xFF\xD8\xFF (0xFF 0xD8 0xFF)
    else if (buffer.length >= 3 &&
        buffer[0] === 0xff &&
        buffer[1] === 0xd8 &&
        buffer[2] === 0xff) {
        detectedMime = 'image/jpeg';
        detectedExt = '.jpg';
    }
    if (!detectedMime || !detectedExt) {
        return {
            isValid: false,
            error: 'Invalid file signature. Only authentic PDF, PNG, and JPEG documents are permitted.',
        };
    }
    // 5. Cross-check filename extension
    const fileExt = path_1.default.extname(originalFilename || '').toLowerCase();
    if (!exports.ALLOWED_EXTENSIONS.includes(fileExt)) {
        return {
            isValid: false,
            error: `File extension '${fileExt}' is not allowed. Only .pdf, .png, .jpg, and .jpeg are supported.`,
        };
    }
    // 6. Ensure extension matches binary magic bytes (prevent e.g. disguised .exe.pdf or .jpg with pdf header)
    if (detectedExt === '.pdf' && fileExt !== '.pdf') {
        return {
            isValid: false,
            error: `MIME mismatch: File contains PDF binary data but has extension '${fileExt}'.`,
        };
    }
    if (detectedExt === '.jpg' &&
        fileExt !== '.jpg' &&
        fileExt !== '.jpeg') {
        return {
            isValid: false,
            error: `MIME mismatch: File contains JPEG binary data but has extension '${fileExt}'.`,
        };
    }
    if (detectedExt === '.png' && fileExt !== '.png') {
        return {
            isValid: false,
            error: `MIME mismatch: File contains PNG binary data but has extension '${fileExt}'.`,
        };
    }
    return {
        isValid: true,
        detectedMime,
        detectedExt,
    };
}
exports.WORKSPACE_ALLOWED_EXTENSIONS = new Set([
    '.pdf', '.png', '.jpg', '.jpeg', '.webp', '.gif',
    '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
    '.csv', '.txt', '.md', '.json', '.zip', '.mp4', '.mp3', '.wav', '.webm',
]);
exports.WORKSPACE_BLOCKED_EXTENSIONS = new Set([
    '.exe', '.dll', '.bat', '.cmd', '.sh', '.bash', '.ps1', '.vbs', '.msi', '.com',
    '.scr', '.pif', '.jar', '.php', '.phtml', '.jsp', '.asp', '.aspx', '.cgi',
    '.html', '.htm', '.xhtml', '.svg', '.js', '.mjs', '.cjs', '.ts',
]);
/**
 * Broad enterprise upload validator for projects, vault files, and email attachments.
 * Blocks executables, scripts, active HTML/SVG payloads, path traversal, and dangerous extensions,
 * while verifying binary magic bytes for known formats (PDF, PNG, JPEG, GIF, WebP, ZIP/Office).
 */
function validateWorkspaceUploadBuffer(buffer, originalFilename, declaredMimeType, maxBytes = 25 * 1024 * 1024) {
    if (!buffer || buffer.length === 0) {
        return { isValid: false, error: 'Uploaded file is empty (0 bytes).' };
    }
    if (buffer.length > maxBytes) {
        return {
            isValid: false,
            error: `File exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`,
        };
    }
    const baseName = path_1.default.basename(originalFilename || '');
    if (!baseName || originalFilename.includes('..') || originalFilename.includes('\0')) {
        return { isValid: false, error: 'Invalid filename detected.' };
    }
    const fileExt = path_1.default.extname(baseName).toLowerCase();
    if (!fileExt || exports.WORKSPACE_BLOCKED_EXTENSIONS.has(fileExt) || !exports.WORKSPACE_ALLOWED_EXTENSIONS.has(fileExt)) {
        return {
            isValid: false,
            error: `File extension '${fileExt || '(none)'}' is not permitted for upload.`,
        };
    }
    // Reject executable magic bytes: PE/MZ, ELF, Mach-O
    if (buffer.length >= 2 && buffer[0] === 0x4d && buffer[1] === 0x5a) {
        return { isValid: false, error: 'Executable binaries (.exe/.dll) are strictly prohibited.' };
    }
    if (buffer.length >= 4 && buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46) {
        return { isValid: false, error: 'Executable ELF binaries are strictly prohibited.' };
    }
    if (buffer.length >= 4 &&
        ((buffer[0] === 0xfe && buffer[1] === 0xed && buffer[2] === 0xfa && (buffer[3] === 0xce || buffer[3] === 0xcf)) ||
            (buffer[0] === 0xcf && buffer[1] === 0xfa && buffer[2] === 0xed && buffer[3] === 0xfe))) {
        return { isValid: false, error: 'Executable Mach-O binaries are strictly prohibited.' };
    }
    // Reject active scripts / HTML / SVG disguised under safe extensions
    const headerText = buffer.subarray(0, Math.min(buffer.length, 512)).toString('utf8').toLowerCase();
    if (headerText.startsWith('#!/') ||
        headerText.includes('<?php') ||
        headerText.includes('<script') ||
        headerText.includes('<!doctype html') ||
        headerText.includes('<html') ||
        headerText.includes('<svg')) {
        return { isValid: false, error: 'Active script, HTML, or SVG payloads are not permitted.' };
    }
    // Verify magic bytes for strict binary formats when declared by extension
    if (fileExt === '.pdf') {
        const isPdf = buffer.length >= 5 && buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46 && buffer[4] === 0x2d;
        if (!isPdf)
            return { isValid: false, error: 'Invalid PDF file signature.' };
    }
    else if (fileExt === '.png') {
        const isPng = buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
        if (!isPng)
            return { isValid: false, error: 'Invalid PNG file signature.' };
    }
    else if (fileExt === '.jpg' || fileExt === '.jpeg') {
        const isJpg = buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
        if (!isJpg)
            return { isValid: false, error: 'Invalid JPEG file signature.' };
    }
    else if (fileExt === '.gif') {
        const isGif = buffer.length >= 4 && buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x38;
        if (!isGif)
            return { isValid: false, error: 'Invalid GIF file signature.' };
    }
    else if (fileExt === '.webp') {
        const isWebp = buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
        if (!isWebp)
            return { isValid: false, error: 'Invalid WebP file signature.' };
    }
    else if (['.zip', '.docx', '.xlsx', '.pptx'].includes(fileExt)) {
        const isZip = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07);
        if (!isZip)
            return { isValid: false, error: `Invalid ZIP/Office signature for '${fileExt}'.` };
    }
    return {
        isValid: true,
        detectedMime: declaredMimeType || 'application/octet-stream',
        detectedExt: fileExt,
    };
}
exports.FileValidator = {
    validateFile: validateFileBuffer,
    validateWorkspaceUpload: validateWorkspaceUploadBuffer,
};
