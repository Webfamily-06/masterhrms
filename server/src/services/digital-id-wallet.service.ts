import crypto from "crypto";
import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import zlib from "zlib";
import archiver from "archiver";
import jwt from "jsonwebtoken";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { type ResolvedDigitalWalletConfig } from "./digital-id-wallet-config.service";

export interface DigitalIdEmployeeData {
  tenantId: string;
  tenantName: string;
  tenantPrimaryColor?: string | null;
  tenantLogoUrl?: string | null;
  employeeId: string;
  employeeCode: string;
  fullName: string;
  designation: string;
  department: string;
  email: string;
  phone?: string | null;
  branchName?: string | null;
  branchAddress?: string | null;
  managerName?: string | null;
  joiningDate?: string | null;
  status: string;
  avatarUrl?: string | null;
  publicBaseUrl: string;
}

export interface WalletCapabilities {
  appleWallet: {
    configured: boolean;
    passTypeIdentifier: string;
    teamIdentifier: string;
    downloadPath: string;
    missingEnvVars: string[];
  };
  googleWallet: {
    configured: boolean;
    issuerId: string | null;
    saveUrl: string | null;
    genericPassPreview: Record<string, unknown>;
    missingEnvVars: string[];
  };
  fallbackExports: {
    walletCardPdfPath: string;
    vcardPath: string;
  };
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function resolvePemEnv(envName: string): string | null {
  const raw = (process.env[envName] || "").trim();
  if (!raw) return null;
  // Support raw PEM, escaped \n PEM, base64-encoded PEM, or local file path
  if (raw.includes("-----BEGIN")) {
    return raw.replace(/\\n/g, "\n");
  }
  if (fs.existsSync(raw)) {
    return fs.readFileSync(raw, "utf8");
  }
  try {
    const decoded = Buffer.from(raw, "base64").toString("utf8");
    if (decoded.includes("-----BEGIN")) return decoded;
  } catch {
    // fall through
  }
  return null;
}

function hexToRgbTuple(hex?: string | null): [number, number, number] {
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

function normalizeHex(hex?: string | null): string {
  const clean = String(hex || "#6C61FE").replace(/^#/, "").trim();
  return /^[0-9a-fA-F]{6}$/.test(clean) ? `#${clean.toUpperCase()}` : "#6C61FE";
}

function sanitizeWalletId(input: string): string {
  return input.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 48) || "id";
}

/**
 * Generates a compact, standards-compliant RGBA PNG buffer in pure Node.js (zero native canvas deps).
 * Used for mandatory Apple Wallet pass images (icon.png, icon@2x.png, logo.png).
 */
function createSolidBadgePng(width: number, height: number, rgb: [number, number, number]): Buffer {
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
      } else {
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
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const makeChunk = (type: string, data: Buffer) => {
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

  const compressed = zlib.deflateSync(raw);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", compressed),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ── Signed Employee Verification Token ───────────────────────────────────────

function getSigningSecret(): string {
  return process.env.JWT_SECRET || process.env.SESSION_SECRET || "masterhrms-digital-id-key";
}

export function buildVerificationPayload(data: DigitalIdEmployeeData): {
  verificationToken: string;
  verificationUrl: string;
} {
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
  const sig = crypto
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

export function verifyDigitalIdToken(token: string): Record<string, unknown> | null {
  const parts = String(token || "").split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = crypto
    .createHmac("sha256", getSigningSecret())
    .update(encoded)
    .digest("base64url")
    .slice(0, 22);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function generateDigitalIdQrDataUrl(verificationUrl: string): Promise<string> {
  return QRCode.toDataURL(verificationUrl, {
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

export function buildGoogleWalletPass(
  data: DigitalIdEmployeeData,
  verificationUrl: string,
  resolvedConfig?: ResolvedDigitalWalletConfig["google"]
): WalletCapabilities["googleWallet"] {
  const issuerId =
    resolvedConfig !== undefined
      ? resolvedConfig.issuerId
      : (process.env.GOOGLE_WALLET_ISSUER_ID || "").trim() || null;
  const serviceEmail =
    resolvedConfig !== undefined
      ? resolvedConfig.serviceAccountEmail
      : (process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL || "").trim() || null;
  const privateKey =
    resolvedConfig !== undefined ? resolvedConfig.privateKey : resolvePemEnv("GOOGLE_WALLET_PRIVATE_KEY");
  const isEnabled = resolvedConfig !== undefined ? resolvedConfig.enabled : true;

  const missingEnvVars: string[] = [];
  if (!issuerId) missingEnvVars.push("GOOGLE_WALLET_ISSUER_ID");
  if (!serviceEmail) missingEnvVars.push("GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL");
  if (!privateKey) missingEnvVars.push("GOOGLE_WALLET_PRIVATE_KEY");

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

  const logoUri =
    data.tenantLogoUrl && /^https:\/\//i.test(data.tenantLogoUrl)
      ? data.tenantLogoUrl
      : "https://masterhrms.com/icon-512.png";

  const genericObject: Record<string, unknown> = {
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

  let saveUrl: string | null = null;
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
    const signedJwt = jwt.sign(claims, privateKey, { algorithm: "RS256" });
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

export function getAppleWalletConfig(): {
  configured: boolean;
  passTypeIdentifier: string;
  teamIdentifier: string;
  passCertPem: string | null;
  passKeyPem: string | null;
  wwdrCertPem: string | null;
  passKeyPassphrase?: string;
  missingEnvVars: string[];
} {
  const passTypeIdentifier = (process.env.APPLE_WALLET_PASS_TYPE_ID || "pass.com.masterhrms.employeeid").trim();
  const teamIdentifier = (process.env.APPLE_WALLET_TEAM_ID || "").trim();
  const passCertPem = resolvePemEnv("APPLE_WALLET_PASS_CERT_PEM");
  const passKeyPem = resolvePemEnv("APPLE_WALLET_PASS_KEY_PEM");
  const wwdrCertPem = resolvePemEnv("APPLE_WALLET_WWDR_CERT_PEM");
  const passKeyPassphrase = (process.env.APPLE_WALLET_KEY_PASSPHRASE || "").trim() || undefined;

  const missingEnvVars: string[] = [];
  if (!teamIdentifier) missingEnvVars.push("APPLE_WALLET_TEAM_ID");
  if (!passCertPem) missingEnvVars.push("APPLE_WALLET_PASS_CERT_PEM");
  if (!passKeyPem) missingEnvVars.push("APPLE_WALLET_PASS_KEY_PEM");
  if (!wwdrCertPem) missingEnvVars.push("APPLE_WALLET_WWDR_CERT_PEM");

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

export function buildApplePassJson(
  data: DigitalIdEmployeeData,
  verificationUrl: string,
  passTypeIdentifier: string,
  teamIdentifier: string
): Record<string, unknown> {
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
export async function generateApplePkpassBuffer(
  data: DigitalIdEmployeeData,
  verificationUrl: string,
  resolvedApple?: ResolvedDigitalWalletConfig["apple"]
): Promise<Buffer> {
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
    throw new Error(
      `Apple Wallet signing certificates are not configured on this server. Missing: ${cfg.missingEnvVars.join(", ")}`
    );
  }

  const rgb = hexToRgbTuple(data.tenantPrimaryColor);
  const passJsonBuf = Buffer.from(
    JSON.stringify(
      buildApplePassJson(data, verificationUrl, cfg.passTypeIdentifier, cfg.teamIdentifier),
      null,
      2
    ),
    "utf8"
  );
  const iconBuf = createSolidBadgePng(29, 29, rgb);
  const icon2xBuf = createSolidBadgePng(58, 58, rgb);
  const logoBuf = createSolidBadgePng(50, 50, rgb);

  const files: Record<string, Buffer> = {
    "pass.json": passJsonBuf,
    "icon.png": iconBuf,
    "icon@2x.png": icon2xBuf,
    "logo.png": logoBuf,
  };

  const manifest: Record<string, string> = {};
  for (const [name, buf] of Object.entries(files)) {
    manifest[name] = crypto.createHash("sha1").update(buf).digest("hex");
  }
  const manifestBuf = Buffer.from(JSON.stringify(manifest, null, 2), "utf8");

  // Sign manifest.json into detached DER PKCS#7 signature using openssl
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mhrms-pkpass-"));
  try {
    const manifestPath = path.join(tmpDir, "manifest.json");
    const certPath = path.join(tmpDir, "pass-cert.pem");
    const keyPath = path.join(tmpDir, "pass-key.pem");
    const wwdrPath = path.join(tmpDir, "wwdr.pem");
    const sigPath = path.join(tmpDir, "signature");

    fs.writeFileSync(manifestPath, manifestBuf);
    fs.writeFileSync(certPath, cfg.passCertPem);
    fs.writeFileSync(keyPath, cfg.passKeyPem);
    fs.writeFileSync(wwdrPath, cfg.wwdrCertPem);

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

    execFileSync("openssl", args, { stdio: "pipe" });
    const signatureBuf = fs.readFileSync(sigPath);

    return await new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = [];
      const archiverFn =
        typeof archiver === "function"
          ? (archiver as unknown as (format: string, opts: { zlib: { level: number } }) => archiver.Archiver)
          : ((archiver as unknown as { default: (format: string, opts: { zlib: { level: number } }) => archiver.Archiver }).default);
      const archive = archiverFn("zip", { zlib: { level: 9 } });
      archive.on("data", (chunk: Buffer) => chunks.push(chunk));
      archive.on("end", () => resolve(Buffer.concat(chunks)));
      archive.on("error", reject);

      for (const [name, buf] of Object.entries(files)) {
        archive.append(buf, { name });
      }
      archive.append(manifestBuf, { name: "manifest.json" });
      archive.append(signatureBuf, { name: "signature" });
      void archive.finalize();
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// ── Universal Wallet-Ready ID Card PDF (Works Everywhere Immediately) ────────

export async function generateWalletCardPdfBuffer(
  data: DigitalIdEmployeeData,
  verificationUrl: string
): Promise<Buffer> {
  const qrPng = await QRCode.toBuffer(verificationUrl, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 240,
    color: { dark: "#111827", light: "#FFFFFF" },
  });

  const brandHex = normalizeHex(data.tenantPrimaryColor);

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: [340, 520], margin: 0 });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    // Outer branded frame
    doc.rect(0, 0, 340, 520).fill(brandHex);

    // Header text
    doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(14).text(data.tenantName, 24, 24, {
      width: 292,
      align: "center",
    });
    doc.fillColor("#E0E7FF").font("Helvetica").fontSize(8.5).text("VERIFIED DIGITAL EMPLOYEE ID CARD", 24, 44, {
      width: 292,
      align: "center",
    });

    // Crisp white inner card
    doc.roundedRect(18, 68, 304, 428, 16).fill("#FFFFFF");

    // Monogram circle
    const initials = data.fullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() || "")
      .join("") || "EM";
    doc.circle(170, 124, 34).fill(brandHex);
    doc.fillColor("#FFFFFF").font("Helvetica-Bold").fontSize(22).text(initials, 136, 113, {
      width: 68,
      align: "center",
    });

    // Employee identity
    doc.fillColor("#111827").font("Helvetica-Bold").fontSize(17).text(data.fullName, 32, 170, {
      width: 276,
      align: "center",
    });
    doc.fillColor(brandHex).font("Helvetica-Bold").fontSize(11).text(data.designation, 32, 193, {
      width: 276,
      align: "center",
    });
    doc
      .fillColor("#4B5563")
      .font("Helvetica")
      .fontSize(9.5)
      .text(`${data.employeeCode}  ·  ${data.department}`, 32, 210, {
        width: 276,
        align: "center",
      });

    // Divider
    doc.moveTo(36, 232).lineTo(304, 232).lineWidth(0.6).strokeColor("#E5E7EB").stroke();

    // Details
    doc.fillColor("#6B7280").font("Helvetica-Bold").fontSize(8).text("WORK EMAIL", 36, 244);
    doc.fillColor("#111827").font("Helvetica").fontSize(10).text(data.email, 36, 256, { width: 268 });

    if (data.phone) {
      doc.fillColor("#6B7280").font("Helvetica-Bold").fontSize(8).text("PHONE", 36, 276);
      doc.fillColor("#111827").font("Helvetica").fontSize(10).text(data.phone, 36, 288, { width: 268 });
    }

    // Scannable QR Code
    doc.roundedRect(102, 314, 136, 136, 12).fill("#F9FAFB").strokeColor("#E5E7EB").stroke();
    doc.image(qrPng, 110, 322, { width: 120, height: 120 });

    doc
      .fillColor("#6B7280")
      .font("Helvetica")
      .fontSize(8)
      .text("Scan QR at kiosk or security desk to verify active employment", 32, 462, {
        width: 276,
        align: "center",
      });

    doc.end();
  });
}

// ── Universal vCard 3.0 (.vcf) for iOS & Android Contacts ────────────────────

export function generateEmployeeVCard(data: DigitalIdEmployeeData, verificationUrl: string): string {
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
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
