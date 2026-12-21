"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildVerificationPayload = buildVerificationPayload;
exports.verifyDigitalIdToken = verifyDigitalIdToken;
exports.generateDigitalIdQrDataUrl = generateDigitalIdQrDataUrl;
exports.buildGoogleWalletPass = buildGoogleWalletPass;
exports.getAppleWalletConfig = getAppleWalletConfig;
exports.buildApplePassJson = buildApplePassJson;
exports.generateApplePkpassBuffer = generateApplePkpassBuffer;
exports.generateWalletCardPdfBuffer = generateWalletCardPdfBuffer;
exports.generateEmployeeVCard = generateEmployeeVCard;
const crypto_1 = __importDefault(require("crypto"));
const child_process_1 = require("child_process");
const fs_1 = __importDefault(require("fs"));
const os_1 = __importDefault(require("os"));
const path_1 = __importDefault(require("path"));
const zlib_1 = __importDefault(require("zlib"));
const archiver_1 = __importDefault(require("archiver"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const pdfkit_1 = __importDefault(require("pdfkit"));
const qrcode_1 = __importDefault(require("qrcode"));
const media_service_1 = require("./media/media.service");
const crypto_config_1 = require("../lib/crypto-config");
const ssrf_guard_service_1 = require("./security/ssrf-guard.service");
// ── Helpers ──────────────────────────────────────────────────────────────────
function resolvePemEnv(envName) {
    const raw = (process.env[envName] || "").trim();
    if (!raw)
        return null;
    // Support raw PEM, escaped \n PEM, base64-encoded PEM, or local file path
    if (raw.includes("-----BEGIN")) {
        return raw.replace(/\\n/g, "\n");
    }
    if (fs_1.default.existsSync(raw)) {
        return fs_1.default.readFileSync(raw, "utf8");
    }
    try {
        const decoded = Buffer.from(raw, "base64").toString("utf8");
        if (decoded.includes("-----BEGIN"))
            return decoded;
    }
    catch {
        // fall through
    }
    return null;
}
function hexToRgbTuple(hex) {
    const clean = String(hex || "#6C61FE").replace(/^#/, "").trim();
    if (/^[0-9a-fA-F]{6}$/.test(clean)) {
        return [
            parseInt(clean.slice(0, 2), 16),
            parseInt(clean.slice(2, 4), 16),
            parseInt(clean.slice(4, 6), 16),
        ];
    }
    return [108, 97, 254];
}
function normalizeHex(hex) {
    const clean = String(hex || "#6C61FE").replace(/^#/, "").trim();
    return /^[0-9a-fA-F]{6}$/.test(clean) ? `#${clean.toUpperCase()}` : "#6C61FE";
}
function tintHexWithWhite(hex, whiteRatio) {
    const [r, g, b] = hexToRgbTuple(hex);
    const mix = (c) => Math.round(c + (255 - c) * Math.min(1, Math.max(0, whiteRatio)));
    const to2 = (n) => n.toString(16).padStart(2, "0").toUpperCase();
    return `#${to2(mix(r))}${to2(mix(g))}${to2(mix(b))}`;
}
function sanitizeWalletId(input) {
    return input.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 48) || "id";
}
/**
 * Generates a compact, standards-compliant RGBA PNG buffer in pure Node.js (zero native canvas deps).
 * Used for mandatory Apple Wallet pass images (icon.png, icon@2x.png, logo.png).
 */
function createSolidBadgePng(width, height, rgb) {
    const [r, g, b] = rgb;
    const raw = Buffer.alloc((width * 4 + 1) * height);
    const cx = width / 2;
    const cy = height / 2;
    const innerRadius = Math.min(width, height) * 0.28;
    for (let y = 0; y < height; y++) {
        const rowStart = y * (width * 4 + 1);
        raw[rowStart] = 0; // PNG filter type 0 (None)
        for (let x = 0; x < width; x++) {
            const px = rowStart + 1 + x * 4;
            const dx = x - cx;
            const dy = y - cy;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist <= innerRadius) {
                // Crisp white center emblem dot
                raw[px] = 255;
                raw[px + 1] = 255;
                raw[px + 2] = 255;
                raw[px + 3] = 255;
            }
            else {
                raw[px] = r;
                raw[px + 1] = g;
                raw[px + 2] = b;
                raw[px + 3] = 255;
            }
        }
    }
    const crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) {
            c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        crcTable[n] = c >>> 0;
    }
    const crc32 = (buf) => {
        let c = 0xffffffff;
        for (let i = 0; i < buf.length; i++) {
            c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
        }
        return (c ^ 0xffffffff) >>> 0;
    };
    const makeChunk = (type, data) => {
        const len = Buffer.alloc(4);
        len.writeUInt32BE(data.length, 0);
        const typeBuf = Buffer.from(type, "ascii");
        const crcBuf = Buffer.alloc(4);
        crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
        return Buffer.concat([len, typeBuf, data, crcBuf]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    ihdr[10] = 0;
    ihdr[11] = 0;
    ihdr[12] = 0;
    const compressed = zlib_1.default.deflateSync(raw);
    return Buffer.concat([
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
        makeChunk("IHDR", ihdr),
        makeChunk("IDAT", compressed),
        makeChunk("IEND", Buffer.alloc(0)),
    ]);
}
// ── Signed Employee Verification Token ───────────────────────────────────────
function getSigningSecret() {
    return (0, crypto_config_1.getDigitalIdSigningSecret)();
}
function buildVerificationPayload(data) {
    const payload = {
        t: data.tenantId,
        e: data.employeeId,
        c: data.employeeCode,
        n: data.fullName,
        d: data.designation,
        dep: data.department,
        org: data.tenantName,
        st: data.status,
    };
    const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
    const sig = crypto_1.default
        .createHmac("sha256", getSigningSecret())
        .update(encoded)
        .digest("base64url")
        .slice(0, 22);
    const verificationToken = `${encoded}.${sig}`;
    const base = data.publicBaseUrl.replace(/\/+$/, "");
    return {
        verificationToken,
        verificationUrl: `${base}/api/v1/digital-id/verify/${verificationToken}`,
    };
}
function verifyDigitalIdToken(token) {
    const parts = String(token || "").split(".");
    if (parts.length !== 2)
        return null;
    const [encoded, sig] = parts;
    const expected = crypto_1.default
        .createHmac("sha256", getSigningSecret())
        .update(encoded)
        .digest("base64url")
        .slice(0, 22);
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto_1.default.timingSafeEqual(sigBuf, expBuf)) {
        return null;
    }
    try {
        return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    }
    catch {
        return null;
    }
}
async function generateDigitalIdQrDataUrl(verificationUrl) {
    return qrcode_1.default.toDataURL(verificationUrl, {
        errorCorrectionLevel: "M",
        margin: 2,
        width: 320,
        color: {
            dark: "#111827",
            light: "#FFFFFF",
        },
    });
}
// ── Google Wallet Generic Pass (Save to Google Wallet JWT) ───────────────────
function buildGoogleWalletPass(data, verificationUrl, resolvedConfig) {
    const issuerId = resolvedConfig !== undefined
        ? resolvedConfig.issuerId
        : (process.env.GOOGLE_WALLET_ISSUER_ID || "").trim() || null;
    const serviceEmail = resolvedConfig !== undefined
        ? resolvedConfig.serviceAccountEmail
        : (process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL || "").trim() || null;
    const privateKey = resolvedConfig !== undefined ? resolvedConfig.privateKey : resolvePemEnv("GOOGLE_WALLET_PRIVATE_KEY");
    const isEnabled = resolvedConfig !== undefined ? resolvedConfig.enabled : true;
    const missingEnvVars = [];
    if (!issuerId)
        missingEnvVars.push("GOOGLE_WALLET_ISSUER_ID");
    if (!serviceEmail)
        missingEnvVars.push("GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL");
    if (!privateKey)
        missingEnvVars.push("GOOGLE_WALLET_PRIVATE_KEY");
    const effectiveIssuer = issuerId || "ISSUER_ID";
    const classId = `${effectiveIssuer}.masterhrms_employee_id`;
    const objectId = `${effectiveIssuer}.emp_${sanitizeWalletId(data.tenantId)}_${sanitizeWalletId(data.employeeId)}`;
    const bgHex = normalizeHex(data.tenantPrimaryColor);
    const genericClass = {
        id: classId,
        classTemplateInfo: {
            cardTemplateOverride: {
                cardRowTemplateInfos: [
                    {
                        twoItems: {
                            startItem: {
                                firstValue: {
                                    fields: [{ fieldPath: "object.textModulesData['employee_id']" }],
                                },
                            },
                            endItem: {
                                firstValue: {
                                    fields: [{ fieldPath: "object.textModulesData['department']" }],
                                },
                            },
                        },
                    },
                    {
                        twoItems: {
                            startItem: {
                                firstValue: {
                                    fields: [{ fieldPath: "object.textModulesData['status']" }],
                                },
                            },
                            endItem: {
                                firstValue: {
                                    fields: [{ fieldPath: "object.textModulesData['location']" }],
                                },
                            },
                        },
                    },
                ],
            },
        },
    };
    const logoUri = data.tenantLogoUrl && /^https:\/\//i.test(data.tenantLogoUrl)
        ? data.tenantLogoUrl
        : "https://masterhrms.com/icon-512.png";
    const genericObject = {
        id: objectId,
        classId,
        genericType: "GENERIC_TYPE_UNSPECIFIED",
        hexBackgroundColor: bgHex,
        logo: {
            sourceUri: { uri: logoUri },
            contentDescription: {
                defaultValue: { language: "en-US", value: `${data.tenantName} Logo` },
            },
        },
        cardTitle: {
            defaultValue: { language: "en-US", value: data.tenantName },
        },
        subheader: {
            defaultValue: { language: "en-US", value: data.designation },
        },
        header: {
            defaultValue: { language: "en-US", value: data.fullName },
        },
        textModulesData: [
            { id: "employee_id", header: "EMPLOYEE ID", body: data.employeeCode },
            { id: "department", header: "DEPARTMENT", body: data.department },
            { id: "status", header: "STATUS", body: data.status.toUpperCase() },
            { id: "location", header: "WORKPLACE", body: data.branchName || "Head Office" },
            { id: "email", header: "WORK EMAIL", body: data.email },
            ...(data.phone ? [{ id: "phone", header: "PHONE", body: data.phone }] : []),
        ],
        barcode: {
            type: "QR_CODE",
            value: verificationUrl,
            alternateText: data.employeeCode,
        },
    };
    if (data.avatarUrl && /^https:\/\//i.test(data.avatarUrl)) {
        genericObject.heroImage = {
            sourceUri: { uri: data.avatarUrl },
            contentDescription: {
                defaultValue: { language: "en-US", value: `${data.fullName} Photo` },
            },
        };
    }
    let saveUrl = null;
    const configured = isEnabled && missingEnvVars.length === 0 && Boolean(serviceEmail && privateKey);
    if (configured && serviceEmail && privateKey) {
        const claims = {
            iss: serviceEmail,
            aud: "google",
            typ: "savetowallet",
            iat: Math.floor(Date.now() / 1000),
            origins: [data.publicBaseUrl.replace(/\/+$/, ""), "https://masterhrms.com"],
            payload: {
                genericClasses: [genericClass],
                genericObjects: [genericObject],
            },
        };
        const signedJwt = jsonwebtoken_1.default.sign(claims, privateKey, { algorithm: "RS256" });
        saveUrl = `https://pay.google.com/gp/v/save/${signedJwt}`;
    }
    return {
        configured,
        issuerId,
        saveUrl,
        genericPassPreview: {
            genericClasses: [genericClass],
            genericObjects: [genericObject],
        },
        missingEnvVars,
    };
}
// ── Apple Wallet PassKit (.pkpass) ───────────────────────────────────────────
function getAppleWalletConfig() {
    const passTypeIdentifier = (process.env.APPLE_WALLET_PASS_TYPE_ID || "pass.com.masterhrms.employeeid").trim();
    const teamIdentifier = (process.env.APPLE_WALLET_TEAM_ID || "").trim();
    const passCertPem = resolvePemEnv("APPLE_WALLET_PASS_CERT_PEM");
    const passKeyPem = resolvePemEnv("APPLE_WALLET_PASS_KEY_PEM");
    const wwdrCertPem = resolvePemEnv("APPLE_WALLET_WWDR_CERT_PEM");
    const passKeyPassphrase = (process.env.APPLE_WALLET_KEY_PASSPHRASE || "").trim() || undefined;
    const missingEnvVars = [];
    if (!teamIdentifier)
        missingEnvVars.push("APPLE_WALLET_TEAM_ID");
    if (!passCertPem)
        missingEnvVars.push("APPLE_WALLET_PASS_CERT_PEM");
    if (!passKeyPem)
        missingEnvVars.push("APPLE_WALLET_PASS_KEY_PEM");
    if (!wwdrCertPem)
        missingEnvVars.push("APPLE_WALLET_WWDR_CERT_PEM");
    return {
        configured: missingEnvVars.length === 0,
        passTypeIdentifier,
        teamIdentifier,
        passCertPem,
        passKeyPem,
        wwdrCertPem,
        passKeyPassphrase,
        missingEnvVars,
    };
}
function buildApplePassJson(data, verificationUrl, passTypeIdentifier, teamIdentifier) {
    const [r, g, b] = hexToRgbTuple(data.tenantPrimaryColor);
    return {
        formatVersion: 1,
        passTypeIdentifier,
        serialNumber: `MHRMS-${sanitizeWalletId(data.tenantId).slice(0, 8)}-${sanitizeWalletId(data.employeeCode)}`,
        teamIdentifier: teamIdentifier || "TEAMID0000",
        organizationName: data.tenantName,
        description: `${data.tenantName} Employee ID Card`,
        logoText: data.tenantName,
        foregroundColor: "rgb(255, 255, 255)",
        backgroundColor: `rgb(${r}, ${g}, ${b})`,
        labelColor: "rgb(228, 232, 255)",
        sharingProhibited: false,
        generic: {
            headerFields: [
                {
                    key: "status",
                    label: "STATUS",
                    value: data.status.toUpperCase(),
                },
            ],
            primaryFields: [
                {
                    key: "name",
                    label: "EMPLOYEE",
                    value: data.fullName,
                },
            ],
            secondaryFields: [
                {
                    key: "designation",
                    label: "ROLE",
                    value: data.designation,
                },
                {
                    key: "empCode",
                    label: "EMPLOYEE ID",
                    value: data.employeeCode,
                },
            ],
            auxiliaryFields: [
                {
                    key: "department",
                    label: "DEPARTMENT",
                    value: data.department,
                },
                {
                    key: "branch",
                    label: "LOCATION",
                    value: data.branchName || "Head Office",
                },
            ],
            backFields: [
                { key: "email", label: "Work Email", value: data.email },
                ...(data.phone ? [{ key: "phone", label: "Phone", value: data.phone }] : []),
                ...(data.managerName ? [{ key: "manager", label: "Reporting Manager", value: data.managerName }] : []),
                ...(data.branchAddress ? [{ key: "address", label: "Office Address", value: data.branchAddress }] : []),
                { key: "verify", label: "Verification URL", value: verificationUrl },
                {
                    key: "notice",
                    label: "Issued By",
                    value: `Official digital employee badge issued by ${data.tenantName} via Master HRMS.`,
                },
            ],
        },
        barcodes: [
            {
                format: "PKBarcodeFormatQR",
                message: verificationUrl,
                messageEncoding: "iso-8859-1",
                altText: data.employeeCode,
            },
        ],
    };
}
/**
 * Generates a signed Apple Wallet .pkpass ZIP archive using OpenSSL PKCS#7 signing.
 * Throws a structured error when Apple Pass Type certificates are not configured.
 */
async function generateApplePkpassBuffer(data, verificationUrl, resolvedApple) {
    const cfg = resolvedApple
        ? {
            configured: resolvedApple.configured,
            passTypeIdentifier: resolvedApple.passTypeIdentifier,
            teamIdentifier: resolvedApple.teamIdentifier,
            passCertPem: resolvedApple.passCertPem,
            passKeyPem: resolvedApple.passKeyPem,
            wwdrCertPem: resolvedApple.wwdrCertPem,
            passKeyPassphrase: resolvedApple.passKeyPassphrase,
            missingEnvVars: resolvedApple.missingFields,
        }
        : getAppleWalletConfig();
    if (!cfg.configured || !cfg.passCertPem || !cfg.passKeyPem || !cfg.wwdrCertPem) {
        throw new Error(`Apple Wallet signing certificates are not configured on this server. Missing: ${cfg.missingEnvVars.join(", ")}`);
    }
    const rgb = hexToRgbTuple(data.tenantPrimaryColor);
    const passJsonBuf = Buffer.from(JSON.stringify(buildApplePassJson(data, verificationUrl, cfg.passTypeIdentifier, cfg.teamIdentifier), null, 2), "utf8");
    const iconBuf = createSolidBadgePng(29, 29, rgb);
    const icon2xBuf = createSolidBadgePng(58, 58, rgb);
    const logoBuf = createSolidBadgePng(50, 50, rgb);
    const files = {
        "pass.json": passJsonBuf,
        "icon.png": iconBuf,
        "icon@2x.png": icon2xBuf,
        "logo.png": logoBuf,
    };
    const manifest = {};
    for (const [name, buf] of Object.entries(files)) {
        manifest[name] = crypto_1.default.createHash("sha1").update(buf).digest("hex");
    }
    const manifestBuf = Buffer.from(JSON.stringify(manifest, null, 2), "utf8");
    // Sign manifest.json into detached DER PKCS#7 signature using openssl
    const tmpDir = fs_1.default.mkdtempSync(path_1.default.join(os_1.default.tmpdir(), "mhrms-pkpass-"));
    try {
        const manifestPath = path_1.default.join(tmpDir, "manifest.json");
        const certPath = path_1.default.join(tmpDir, "pass-cert.pem");
        const keyPath = path_1.default.join(tmpDir, "pass-key.pem");
        const wwdrPath = path_1.default.join(tmpDir, "wwdr.pem");
        const sigPath = path_1.default.join(tmpDir, "signature");
        fs_1.default.writeFileSync(manifestPath, manifestBuf);
        fs_1.default.writeFileSync(certPath, cfg.passCertPem);
        fs_1.default.writeFileSync(keyPath, cfg.passKeyPem);
        fs_1.default.writeFileSync(wwdrPath, cfg.wwdrCertPem);
        const args = [
            "smime",
            "-binary",
            "-sign",
            "-certfile",
            wwdrPath,
            "-signer",
            certPath,
            "-inkey",
            keyPath,
            "-in",
            manifestPath,
            "-out",
            sigPath,
            "-outform",
            "DER",
        ];
        if (cfg.passKeyPassphrase) {
            args.push("-passin", `pass:${cfg.passKeyPassphrase}`);
        }
        (0, child_process_1.execFileSync)("openssl", args, { stdio: "pipe" });
        const signatureBuf = fs_1.default.readFileSync(sigPath);
        return await new Promise((resolve, reject) => {
            const chunks = [];
            const archiverFn = typeof archiver_1.default === "function"
                ? archiver_1.default
                : (archiver_1.default.default);
            const archive = archiverFn("zip", { zlib: { level: 9 } });
            archive.on("data", (chunk) => chunks.push(chunk));
            archive.on("end", () => resolve(Buffer.concat(chunks)));
            archive.on("error", reject);
            for (const [name, buf] of Object.entries(files)) {
                archive.append(buf, { name });
            }
            archive.append(manifestBuf, { name: "manifest.json" });
            archive.append(signatureBuf, { name: "signature" });
            void archive.finalize();
        });
    }
    finally {
        fs_1.default.rmSync(tmpDir, { recursive: true, force: true });
    }
}
let cachedSharp;
function loadSharpSafe() {
    if (cachedSharp !== undefined)
        return cachedSharp;
    try {
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        const mod = require("sharp");
        cachedSharp = typeof mod === "function" ? mod : typeof mod?.default === "function" ? mod.default : null;
    }
    catch {
        cachedSharp = null;
    }
    return cachedSharp;
}
function isPdfNativeImage(buf) {
    if (!buf || buf.length < 8)
        return false;
    // PNG magic: 89 50 4E 47
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)
        return true;
    // JPEG magic: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)
        return true;
    return false;
}
function isSvgBuffer(buf) {
    const sample = buf.toString("utf8", 0, Math.min(buf.length, 512)).trimStart().toLowerCase();
    return sample.startsWith("<svg") || (sample.startsWith("<?xml") && sample.includes("<svg"));
}
async function normalizeBufferForPdf(rawBuf, opts) {
    if (!rawBuf || rawBuf.length < 16)
        return null;
    // Guard against accidental HTML error pages returned with 200 OK
    const headText = rawBuf.toString("utf8", 0, Math.min(rawBuf.length, 256)).trimStart().toLowerCase();
    if (headText.startsWith("<!doctype html") || headText.startsWith("<html")) {
        return null;
    }
    const sharpFn = loadSharpSafe();
    if (sharpFn) {
        try {
            let pipeline = sharpFn(rawBuf);
            // Auto-orient EXIF selfies/photos (skip rotate on SVGs where EXIF doesn't exist)
            if (!isSvgBuffer(rawBuf)) {
                pipeline = pipeline.rotate();
            }
            if (opts.fit === "cover") {
                pipeline = pipeline.resize(opts.size, opts.size, {
                    fit: "cover",
                    position: "attention",
                });
            }
            else {
                pipeline = pipeline.resize(opts.size, opts.size, {
                    fit: "contain",
                    background: { r: 255, g: 255, b: 255, alpha: 0 },
                });
            }
            if (opts.backgroundHex) {
                pipeline = pipeline.flatten({ background: opts.backgroundHex });
            }
            const pngBuf = await pipeline.png({ compressionLevel: 6 }).toBuffer();
            if (isPdfNativeImage(pngBuf))
                return pngBuf;
        }
        catch {
            // Fall through to raw native PNG/JPEG passthrough if sharp couldn't decode
        }
    }
    return isPdfNativeImage(rawBuf) ? rawBuf : null;
}
async function fetchImageBytes(url, timeoutMs = 6000) {
    try {
        const safe = await ssrf_guard_service_1.SsrfGuardService.assertSafeOutboundUrl(url, {
            allowHttpInDev: process.env.NODE_ENV !== "production",
        });
        const res = await fetch(safe.url, {
            signal: AbortSignal.timeout(timeoutMs),
            redirect: "error",
            headers: {
                Accept: "image/png,image/jpeg,image/webp,image/svg+xml,image/*;q=0.8",
                "User-Agent": "MasterHRMS-DigitalID/1.0",
            },
        });
        if (!res.ok)
            return null;
        const contentType = String(res.headers.get("content-type") || "").toLowerCase();
        if (contentType.includes("text/html") || contentType.includes("application/json")) {
            return null;
        }
        const arr = await res.arrayBuffer();
        if (!arr || arr.byteLength < 16 || arr.byteLength > 15 * 1024 * 1024)
            return null;
        return Buffer.from(arr);
    }
    catch {
        return null;
    }
}
function safeReadLocalFile(candidatePath) {
    try {
        if (fs_1.default.existsSync(candidatePath) && fs_1.default.statSync(candidatePath).isFile()) {
            const buf = fs_1.default.readFileSync(candidatePath);
            return buf.length >= 16 ? buf : null;
        }
    }
    catch {
        // ignore read failure
    }
    return null;
}
function extractRelativeUploadPath(pathname) {
    const clean = pathname.split("?")[0].split("#")[0];
    const prefixes = ["/api/v1/uploads/", "/api/uploads/", "/uploads/"];
    for (const prefix of prefixes) {
        if (clean.startsWith(prefix)) {
            const rel = decodeURIComponent(clean.slice(prefix.length)).replace(/^[/\\]+/, "");
            if (!rel || rel.includes(".."))
                return null;
            return rel;
        }
    }
    return null;
}
async function resolveUploadBuffer(relPath, tenantId) {
    const diskCandidates = [
        path_1.default.join((0, media_service_1.getUploadsRoot)(), relPath),
        path_1.default.resolve(__dirname, "../../../uploads", relPath),
        path_1.default.resolve(process.cwd(), "uploads", relPath),
        path_1.default.resolve(process.cwd(), "../uploads", relPath),
    ];
    for (const p of diskCandidates) {
        const localBuf = safeReadLocalFile(p);
        if (localBuf)
            return localBuf;
    }
    try {
        const cloudBuf = await media_service_1.MediaService.fetchCloudMediaBuffer(tenantId, relPath);
        if (cloudBuf && cloudBuf.length >= 16)
            return cloudBuf;
    }
    catch {
        // continue
    }
    try {
        const blob = await media_service_1.MediaService.fetchMediaBlobByRelativePath(relPath);
        if (blob?.buffer && blob.buffer.length >= 16)
            return blob.buffer;
    }
    catch {
        // continue
    }
    return null;
}
function resolveCmsStaticBuffer(pathname) {
    const clean = pathname.split("?")[0].split("#")[0].replace(/^[/\\]+/, "");
    if (!clean || clean.includes(".."))
        return null;
    const candidates = [
        path_1.default.resolve(__dirname, "../../../CMS/public", clean),
        path_1.default.resolve(process.cwd(), "../CMS/public", clean),
        path_1.default.resolve(process.cwd(), "CMS/public", clean),
    ];
    for (const p of candidates) {
        const buf = safeReadLocalFile(p);
        if (buf)
            return buf;
    }
    return null;
}
/**
 * Resolves any employee avatar or tenant logo URL (Dicebear SVG, local `/uploads/*`,
 * cloud R2/Supabase/Postgres blobs, CMS `/ui-assets/*`, `data:image/*`, or remote HTTPS)
 * into a crisp, PDFKit-safe PNG/JPEG buffer. Returns `null` safely if unavailable.
 */
async function resolvePdfImageBuffer(rawUrl, tenantId, publicBaseUrl, opts) {
    const trimmed = String(rawUrl || "").trim();
    if (!trimmed || trimmed.startsWith("blob:"))
        return null;
    // 1. Inline data URI (base64 or utf8 SVG)
    if (trimmed.startsWith("data:image/")) {
        const commaIdx = trimmed.indexOf(",");
        if (commaIdx === -1)
            return null;
        const header = trimmed.slice(0, commaIdx).toLowerCase();
        const payload = trimmed.slice(commaIdx + 1);
        try {
            const rawBuf = header.includes(";base64")
                ? Buffer.from(payload, "base64")
                : Buffer.from(decodeURIComponent(payload), "utf8");
            return await normalizeBufferForPdf(rawBuf, opts);
        }
        catch {
            return null;
        }
    }
    // 2. Absolute HTTP(S) URLs
    if (/^https?:\/\//i.test(trimmed)) {
        // 2a. Fast-path: If URL points to `/uploads/*`, check local disk / R2 / Supabase / DB blobs first
        try {
            const parsed = new URL(trimmed);
            const relUpload = extractRelativeUploadPath(parsed.pathname);
            if (relUpload) {
                const localOrCloud = await resolveUploadBuffer(relUpload, tenantId);
                const normalized = await normalizeBufferForPdf(localOrCloud, opts);
                if (normalized)
                    return normalized;
            }
            // 2b. Fast-path: Dicebear `/svg` -> request `/png` directly for crisp raster output even without librsvg
            if (/api\.dicebear\.com$/i.test(parsed.hostname) && /\/svg$/i.test(parsed.pathname)) {
                const pngUrl = new URL(trimmed);
                pngUrl.pathname = parsed.pathname.replace(/\/svg$/i, "/png");
                if (!pngUrl.searchParams.has("size")) {
                    pngUrl.searchParams.set("size", String(Math.max(opts.size, 256)));
                }
                const dicePng = await fetchImageBytes(pngUrl.toString(), 6000);
                const normalizedDice = await normalizeBufferForPdf(dicePng, opts);
                if (normalizedDice)
                    return normalizedDice;
            }
        }
        catch {
            // continue to direct HTTP fetch
        }
        const remoteBuf = await fetchImageBytes(trimmed, 6000);
        return await normalizeBufferForPdf(remoteBuf, opts);
    }
    // 3. Relative path (e.g. `/uploads/...`, `/ui-assets/...`, `/logo.webp`)
    const normalizedPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
    // 3a. Local / cloud uploads
    const relUpload = extractRelativeUploadPath(normalizedPath);
    if (relUpload) {
        const uploadBuf = await resolveUploadBuffer(relUpload, tenantId);
        const normalized = await normalizeBufferForPdf(uploadBuf, opts);
        if (normalized)
            return normalized;
    }
    // 3b. CMS static public assets (e.g. `/ui-assets/avatar-01.jpg`, `/logo.webp`)
    const cmsBuf = resolveCmsStaticBuffer(normalizedPath);
    if (cmsBuf) {
        const normalized = await normalizeBufferForPdf(cmsBuf, opts);
        if (normalized)
            return normalized;
    }
    // 3c. HTTP fallback against publicBaseUrl (and production origin if publicBaseUrl is localhost)
    const baseClean = String(publicBaseUrl || "").replace(/\/+$/, "");
    const httpCandidates = [];
    if (baseClean)
        httpCandidates.push(`${baseClean}${normalizedPath}`);
    if (/localhost|127\.0\.0\.1|^http:\/\/10\.|^http:\/\/192\.168\./i.test(baseClean)) {
        httpCandidates.push(`http://127.0.0.1:3000${normalizedPath}`);
        httpCandidates.push(`https://www.masterhrms.com${normalizedPath}`);
    }
    for (const url of httpCandidates) {
        const fetched = await fetchImageBytes(url, 4000);
        const normalized = await normalizeBufferForPdf(fetched, opts);
        if (normalized)
            return normalized;
    }
    return null;
}
function getInitials(fullName) {
    return (fullName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((s) => s[0]?.toUpperCase() || "")
        .join("") || "EM");
}
function formatVerificationDisplay(verificationUrl) {
    try {
        const u = new URL(verificationUrl);
        const tail = u.pathname.length > 34 ? `${u.pathname.slice(0, 31)}...` : u.pathname;
        return `${u.host}${tail}`;
    }
    catch {
        return verificationUrl.slice(0, 44);
    }
}
/**
 * Mathematically fits text to a single line within `maxWidth` using PDFKit's exact
 * font metrics so long company names, emails, or addresses NEVER wrap or overlap.
 */
function fitSingleLine(doc, raw, maxWidth) {
    const clean = String(raw || "").replace(/\s+/g, " ").trim();
    if (!clean)
        return "";
    if (doc.widthOfString(clean) <= maxWidth)
        return clean;
    const suffix = "...";
    const suffixW = doc.widthOfString(suffix);
    const budget = Math.max(0, maxWidth - suffixW);
    let lo = 0;
    let hi = clean.length;
    while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (doc.widthOfString(clean.slice(0, mid)) <= budget) {
            lo = mid;
        }
        else {
            hi = mid - 1;
        }
    }
    return `${clean.slice(0, lo).trimEnd()}${suffix}`;
}
async function generateWalletCardPdfBuffer(data, verificationUrl) {
    const [qrPng, avatarPng, primaryTenantLogoPng] = await Promise.all([
        qrcode_1.default.toBuffer(verificationUrl, {
            errorCorrectionLevel: "M",
            margin: 1,
            width: 320,
            color: { dark: "#0F172A", light: "#FFFFFF" },
        }),
        resolvePdfImageBuffer(data.avatarUrl, data.tenantId, data.publicBaseUrl, {
            size: 256,
            fit: "cover",
            backgroundHex: "#F4F6FB",
        }),
        resolvePdfImageBuffer(data.tenantLogoUrl, data.tenantId, data.publicBaseUrl, {
            size: 128,
            fit: "contain",
        }),
    ]);
    // If tenant custom logo URL is unset or unreachable, fall back to the bundled platform logo mark
    const tenantLogoPng = primaryTenantLogoPng ||
        (await resolvePdfImageBuffer("/favicon-96x96.png", data.tenantId, data.publicBaseUrl, {
            size: 128,
            fit: "contain",
        })) ||
        (await resolvePdfImageBuffer("/favicon.webp", data.tenantId, data.publicBaseUrl, {
            size: 128,
            fit: "contain",
        }));
    const brandHex = normalizeHex(data.tenantPrimaryColor);
    const brandSoftBg = tintHexWithWhite(brandHex, 0.91);
    const brandSoftBorder = tintHexWithWhite(brandHex, 0.76);
    const initials = getInitials(data.fullName);
    const statusUpper = String(data.status || "ACTIVE").toUpperCase();
    const isActiveStatus = statusUpper === "ACTIVE";
    const statusDotColor = isActiveStatus ? "#34D399" : "#FBBF24";
    const issuedDate = new Date().toISOString().slice(0, 10);
    const drawCardChrome = (doc, sideLabel, pageLabel) => {
        // Full-bleed branded outer frame
        doc.rect(0, 0, 340, 520).fill(brandHex);
        // Subtle geometric highlights on outer frame
        doc.save();
        doc.fillOpacity(0.1).fillColor("#FFFFFF");
        doc.circle(322, 18, 56).fill();
        doc.circle(16, 512, 48).fill();
        doc.restore();
        // Left company logo badge (white rounded container)
        doc.roundedRect(18, 16, 34, 34, 9).fill("#FFFFFF");
        if (tenantLogoPng) {
            try {
                doc.image(tenantLogoPng, 22, 20, {
                    fit: [26, 26],
                    align: "center",
                    valign: "center",
                });
            }
            catch {
                doc
                    .fillColor(brandHex)
                    .font("Helvetica-Bold")
                    .fontSize(12)
                    .text(getInitials(data.tenantName), 18, 27, {
                    width: 34,
                    align: "center",
                    lineBreak: false,
                });
            }
        }
        else {
            doc
                .fillColor(brandHex)
                .font("Helvetica-Bold")
                .fontSize(12)
                .text(getInitials(data.tenantName), 18, 27, {
                width: 34,
                align: "center",
                lineBreak: false,
            });
        }
        // Organization title & side subtitle (auto-scaled & mathematically clamped to 1 line)
        const orgFontSize = data.tenantName.length > 30 ? 9.2 : data.tenantName.length > 21 ? 10.2 : 11.8;
        const orgTitleY = orgFontSize <= 10.2 ? 21 : 19.5;
        doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(orgFontSize);
        const fittedOrgName = fitSingleLine(doc, data.tenantName, 186);
        doc.text(fittedOrgName, 60, orgTitleY, {
            width: 188,
            lineBreak: false,
        });
        doc.save();
        doc.fillOpacity(0.86).fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(7.2);
        doc.text(`EMPLOYEE ID CARD  ·  ${sideLabel}`, 60, 36.5, {
            width: 188,
            lineBreak: false,
        });
        doc.restore();
        // Status pill (top-right)
        doc.save();
        doc.fillOpacity(0.18).roundedRect(252, 23, 70, 20, 10).fill("#FFFFFF");
        doc.strokeOpacity(0.35).roundedRect(252, 23, 70, 20, 10).lineWidth(0.8).stroke("#FFFFFF");
        doc.restore();
        doc.circle(263, 33, 3).fill(statusDotColor);
        doc
            .fillColor("#FFFFFF")
            .font("Helvetica-Bold")
            .fontSize(7.2)
            .text(statusUpper.slice(0, 10), 270, 29.5, {
            width: 48,
            lineBreak: false,
            ellipsis: true,
        });
        // Crisp white elevated inner card
        doc.roundedRect(16, 64, 308, 434, 16).fill("#FFFFFF");
        // Bottom footer label inside outer margin
        doc.save();
        doc.fillOpacity(0.88).fillColor("#FFFFFF").font("Helvetica").fontSize(7);
        doc.text(pageLabel, 16, 504, {
            width: 308,
            align: "center",
            lineBreak: false,
        });
        doc.restore();
    };
    const drawAvatarCircle = (doc, cx, cy, radius, showOuterRing) => {
        if (showOuterRing) {
            doc.circle(cx, cy, radius + 5).fill(brandSoftBg);
            doc.circle(cx, cy, radius + 5).lineWidth(2.2).strokeColor(brandHex).stroke();
        }
        if (avatarPng) {
            try {
                doc.save();
                doc.circle(cx, cy, radius).clip();
                doc.rect(cx - radius, cy - radius, radius * 2, radius * 2).fill("#F4F6FB");
                doc.image(avatarPng, cx - radius, cy - radius, {
                    width: radius * 2,
                    height: radius * 2,
                    cover: [radius * 2, radius * 2],
                    align: "center",
                    valign: "center",
                });
                doc.restore();
                doc.circle(cx, cy, radius).lineWidth(1.5).strokeColor("#FFFFFF").stroke();
                return;
            }
            catch {
                // Fallback to monogram circle if PDFKit rejects buffer unexpectedly
            }
        }
        doc.circle(cx, cy, radius).fill(brandHex);
        const fontSize = Math.max(9, Math.round(radius * 0.58));
        doc
            .fillColor("#FFFFFF")
            .font("Helvetica-Bold")
            .fontSize(fontSize)
            .text(initials, cx - radius, cy - fontSize * 0.36, {
            width: radius * 2,
            align: "center",
            lineBreak: false,
        });
    };
    const drawDetailTile = (doc, opts) => {
        doc.roundedRect(opts.x, opts.y, opts.w, opts.h, 9).fill("#F8FAFC");
        doc.roundedRect(opts.x, opts.y, opts.w, opts.h, 9).lineWidth(0.75).strokeColor("#E2E8F0").stroke();
        // Subtle left semantic accent strip
        doc.roundedRect(opts.x + 5, opts.y + 7, 3, opts.h - 14, 1.5).fill(opts.accent);
        const textX = opts.x + 15;
        const textW = opts.w - 23;
        doc.fillColor("#64748B").font("Helvetica-Bold").fontSize(6.6);
        doc.text(fitSingleLine(doc, opts.label, textW), textX, opts.y + 8, {
            width: textW,
            lineBreak: false,
        });
        doc
            .fillColor(opts.valueColor || "#0F172A")
            .font(opts.monoValue ? "Courier-Bold" : "Helvetica-Bold")
            .fontSize(opts.monoValue ? 7.8 : 9.4);
        doc.text(fitSingleLine(doc, opts.value, textW), textX, opts.y + 19, {
            width: textW,
            lineBreak: false,
        });
        if (opts.subValue) {
            doc.fillColor("#64748B").font("Helvetica").fontSize(7.4);
            doc.text(fitSingleLine(doc, opts.subValue, textW), textX, opts.y + 32, {
                width: textW,
                lineBreak: false,
            });
        }
    };
    return new Promise((resolve, reject) => {
        const doc = new pdfkit_1.default({
            size: [340, 520],
            margin: 0,
            info: {
                Title: `${data.fullName} — Digital Employee ID (${data.employeeCode})`,
                Author: data.tenantName,
                Subject: "Verified Digital Employee ID Card (Front & Back)",
            },
        });
        const chunks = [];
        doc.on("data", (chunk) => chunks.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);
        // ════════════════════════════════════════════════════════════════════════
        // PAGE 1 — FRONT SIDE (Photo, Identity, Code/Department Pill, Scannable QR)
        // ════════════════════════════════════════════════════════════════════════
        drawCardChrome(doc, "FRONT SIDE", `Master HRMS Verified Badge  ·  Front Side (Page 1 of 2)`);
        // Employee circular portrait photo (or monogram initials fallback)
        drawAvatarCircle(doc, 170, 120, 38, true);
        // Employee Identity Block
        const nameFontSize = data.fullName.length > 24 ? 14 : data.fullName.length > 18 ? 15.5 : 17;
        doc.fillColor("#0F172A").font("Helvetica-Bold").fontSize(nameFontSize);
        doc.text(fitSingleLine(doc, data.fullName, 282), 28, 172, {
            width: 284,
            align: "center",
            lineBreak: false,
        });
        doc.fillColor(brandHex).font("Helvetica-Bold").fontSize(10.5);
        doc.text(fitSingleLine(doc, data.designation, 282), 28, 195, {
            width: 284,
            align: "center",
            lineBreak: false,
        });
        // Code · Department badge pill
        doc.font("Helvetica-Bold").fontSize(8.5);
        const pillText = fitSingleLine(doc, `${data.employeeCode}  ·  ${data.department}`, 254);
        const pillTextW = doc.widthOfString(pillText);
        const pillW = Math.min(272, Math.max(126, pillTextW + 26));
        const pillX = 170 - pillW / 2;
        doc.roundedRect(pillX, 214, pillW, 22, 11).fill(brandSoftBg);
        doc.roundedRect(pillX, 214, pillW, 22, 11).lineWidth(0.7).strokeColor(brandSoftBorder).stroke();
        doc
            .fillColor(brandHex)
            .font("Helvetica-Bold")
            .fontSize(8.5)
            .text(pillText, pillX + 8, 220.5, {
            width: pillW - 16,
            align: "center",
            lineBreak: false,
        });
        // Subtle divider
        doc.moveTo(32, 248).lineTo(308, 248).lineWidth(0.6).strokeColor("#E2E8F0").stroke();
        // Quick workplace & joining strip
        doc
            .fillColor("#64748B")
            .font("Helvetica-Bold")
            .fontSize(6.6)
            .text("WORKPLACE", 32, 258, { width: 132, lineBreak: false });
        doc.fillColor("#1E293B").font("Helvetica-Bold").fontSize(8.6);
        doc.text(fitSingleLine(doc, data.branchName || "Head Office", 132), 32, 269, {
            width: 132,
            lineBreak: false,
        });
        doc
            .fillColor("#64748B")
            .font("Helvetica-Bold")
            .fontSize(6.6)
            .text("JOINING DATE", 176, 258, { width: 132, align: "right", lineBreak: false });
        doc.fillColor("#1E293B").font("Helvetica-Bold").fontSize(8.6);
        doc.text(fitSingleLine(doc, data.joiningDate || "Verified", 132), 176, 269, {
            width: 132,
            align: "right",
            lineBreak: false,
        });
        // Scannable Cryptographic Verification QR Code
        doc.roundedRect(92, 294, 156, 156, 14).fill("#F8FAFC");
        doc.roundedRect(92, 294, 156, 156, 14).lineWidth(1).strokeColor("#E2E8F0").stroke();
        doc.image(qrPng, 102, 304, { width: 136, height: 136 });
        doc
            .fillColor("#475569")
            .font("Helvetica-Bold")
            .fontSize(8)
            .text("Scan QR at kiosk or security desk to verify employment", 28, 460, {
            width: 284,
            align: "center",
            lineBreak: false,
            ellipsis: true,
        });
        doc
            .fillColor("#94A3B8")
            .font("Helvetica")
            .fontSize(7.2)
            .text("See Back Side (Page 2) for contact & official issuer details", 28, 474, {
            width: 284,
            align: "center",
            lineBreak: false,
            ellipsis: true,
        });
        // ════════════════════════════════════════════════════════════════════════
        // PAGE 2 — BACK SIDE (Contact, Manager, Branch, Emergency & Issuer Notice)
        // ════════════════════════════════════════════════════════════════════════
        doc.addPage({ size: [340, 520], margin: 0 });
        drawCardChrome(doc, "BACK SIDE", `Master HRMS Verified Badge  ·  Back Side (Page 2 of 2)`);
        // Compact mini identity bar at top of back card
        doc.roundedRect(28, 78, 284, 36, 10).fill("#F8FAFC");
        doc.roundedRect(28, 78, 284, 36, 10).lineWidth(0.75).strokeColor("#E2E8F0").stroke();
        drawAvatarCircle(doc, 48, 96, 12, false);
        doc.fillColor("#0F172A").font("Helvetica-Bold").fontSize(9.5);
        doc.text(fitSingleLine(doc, data.fullName, 156), 67, 85, {
            width: 158,
            lineBreak: false,
        });
        doc.fillColor("#64748B").font("Helvetica").fontSize(7.4);
        doc.text(fitSingleLine(doc, `${data.designation} · ${data.department}`, 156), 67, 98, {
            width: 158,
            lineBreak: false,
        });
        doc.fillColor(brandHex).font("Helvetica-Bold").fontSize(8);
        doc.text(fitSingleLine(doc, data.employeeCode, 74), 228, 92, {
            width: 76,
            align: "right",
            lineBreak: false,
        });
        // Row 1: Employee Code + Employment Status
        drawDetailTile(doc, {
            x: 28,
            y: 122,
            w: 138,
            h: 42,
            accent: brandHex,
            label: "EMPLOYEE CODE",
            value: data.employeeCode,
        });
        drawDetailTile(doc, {
            x: 174,
            y: 122,
            w: 138,
            h: 42,
            accent: isActiveStatus ? "#10B981" : "#F59E0B",
            label: "EMPLOYMENT STATUS",
            value: statusUpper,
            valueColor: isActiveStatus ? "#059669" : "#D97706",
        });
        // Row 2: Work Email
        drawDetailTile(doc, {
            x: 28,
            y: 172,
            w: 284,
            h: 40,
            accent: "#6366F1",
            label: "WORK EMAIL",
            value: data.email || "Not provided",
        });
        // Row 3: Contact Phone + Blood Group
        drawDetailTile(doc, {
            x: 28,
            y: 220,
            w: 172,
            h: 40,
            accent: "#0EA5E9",
            label: "CONTACT PHONE",
            value: data.phone || "Not provided",
        });
        drawDetailTile(doc, {
            x: 208,
            y: 220,
            w: 104,
            h: 40,
            accent: "#EF4444",
            label: "BLOOD GROUP",
            value: data.bloodGroup || "Not specified",
        });
        // Row 4: Department & Reporting Manager
        drawDetailTile(doc, {
            x: 28,
            y: 268,
            w: 284,
            h: 40,
            accent: "#F59E0B",
            label: "DEPARTMENT & REPORTING MANAGER",
            value: `${data.department}  ·  ${data.managerName || "HR Operations"}`,
        });
        // Row 5: Workplace / Branch (+ Address)
        drawDetailTile(doc, {
            x: 28,
            y: 316,
            w: 284,
            h: 48,
            accent: "#14B8A6",
            label: "OFFICE / WORKPLACE",
            value: data.branchName || "Head Office",
            subValue: data.branchAddress || data.tenantName,
        });
        // Row 6: Emergency Contact (when present) OR Live Verification URL
        const emergencyDisplay = [data.emergencyContactName, data.emergencyContactPhone]
            .filter(Boolean)
            .join("  ·  ");
        if (emergencyDisplay) {
            drawDetailTile(doc, {
                x: 28,
                y: 372,
                w: 284,
                h: 38,
                accent: "#EC4899",
                label: "EMERGENCY CONTACT",
                value: emergencyDisplay,
            });
        }
        else {
            drawDetailTile(doc, {
                x: 28,
                y: 372,
                w: 284,
                h: 38,
                accent: "#8B5CF6",
                label: "LIVE VERIFICATION URL",
                value: formatVerificationDisplay(verificationUrl),
                monoValue: true,
            });
        }
        // Official Issuer & Security Notice Card
        doc.roundedRect(28, 418, 284, 68, 10).fill(brandSoftBg);
        doc.roundedRect(28, 418, 284, 68, 10).lineWidth(0.75).strokeColor(brandSoftBorder).stroke();
        doc
            .fillColor(brandHex)
            .font("Helvetica-Bold")
            .fontSize(7)
            .text("OFFICIAL ISSUER & SECURITY NOTICE", 38, 426, {
            width: 264,
            lineBreak: false,
        });
        doc
            .fillColor("#334155")
            .font("Helvetica")
            .fontSize(7.2)
            .text(`This digital badge is issued by ${data.tenantName} via Master HRMS. If found, please return to HR Operations or scan the QR code on the front side to verify live employment status.`, 38, 438, {
            width: 264,
            height: 30,
            lineGap: 1.3,
            ellipsis: true,
        });
        doc
            .fillColor("#64748B")
            .font("Helvetica-Bold")
            .fontSize(6.6)
            .text(`Issued: ${issuedDate}`, 38, 472, {
            width: 120,
            lineBreak: false,
        });
        doc
            .fillColor(brandHex)
            .font("Helvetica-Bold")
            .fontSize(6.6)
            .text("Digitally Signed · Master HRMS", 160, 472, {
            width: 142,
            align: "right",
            lineBreak: false,
        });
        doc.end();
    });
}
// ── Universal vCard 3.0 (.vcf) for iOS & Android Contacts ────────────────────
function generateEmployeeVCard(data, verificationUrl) {
    const esc = (s) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
    const nameParts = data.fullName.trim().split(/\s+/);
    const first = nameParts[0] || "";
    const last = nameParts.slice(1).join(" ");
    const lines = [
        "BEGIN:VCARD",
        "VERSION:3.0",
        `N:${esc(last)};${esc(first)};;;`,
        `FN:${esc(data.fullName)}`,
        `ORG:${esc(data.tenantName)};${esc(data.department)}`,
        `TITLE:${esc(data.designation)}`,
        `EMAIL;TYPE=WORK,INTERNET:${esc(data.email)}`,
        ...(data.phone ? [`TEL;TYPE=WORK,VOICE:${esc(data.phone)}`] : []),
        `URL:${esc(verificationUrl)}`,
        `NOTE:${esc(`Employee ID: ${data.employeeCode} · Status: ${data.status.toUpperCase()} · Verified via Master HRMS`)}`,
        "END:VCARD",
    ];
    return lines.join("\r\n");
}
