#!/usr/bin/env node
/**
 * MasterHRMS — DEP-001 Local Media Archive & Encryption Utility
 *
 * Read-only over the source uploads directory. Never deletes, modifies, or
 * prints secret material. Defaults to --dry-run unless --out-dir is passed
 * together with --key-file (or --verify).
 *
 * Usage:
 *   node server/scripts/archive-local-uploads.mjs --dry-run
 *   node server/scripts/archive-local-uploads.mjs --source server/uploads --out-dir <external-dir> --key-file <32-byte-key-file>
 *   node server/scripts/archive-local-uploads.mjs --verify --out-dir <external-dir> --key-file <32-byte-key-file>
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const DEFAULT_SOURCE = path.resolve(process.cwd(), "server", "uploads");
const IV_BYTES = 12;
const TAG_BYTES = 16;
const MAGIC_HEADER = Buffer.from("MHRMS-AESGCM-V1\n", "utf8");

function parseArgs(argv) {
  const opts = {
    source: DEFAULT_SOURCE,
    outDir: "",
    keyFile: "",
    dryRun: true,
    verify: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      opts.help = true;
    } else if (arg === "--dry-run") {
      opts.dryRun = true;
    } else if (arg === "--execute") {
      opts.dryRun = false;
    } else if (arg === "--verify") {
      opts.verify = true;
    } else if (arg === "--source" && argv[i + 1]) {
      opts.source = path.resolve(argv[++i]);
    } else if (arg === "--out-dir" && argv[i + 1]) {
      opts.outDir = path.resolve(argv[++i]);
      opts.dryRun = false;
    } else if (arg === "--key-file" && argv[i + 1]) {
      opts.keyFile = path.resolve(argv[++i]);
    }
  }
  return opts;
}

function sha256Buffer(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function loadEncryptionKey(keyFile) {
  if (!keyFile || !fs.existsSync(keyFile)) {
    throw new Error("Encryption key file is missing. Provide a valid --key-file outside Git.");
  }
  const raw = fs.readFileSync(keyFile);
  const text = raw.toString("utf8").trim();
  if (raw.length === 32) {
    return raw;
  }
  if (/^[0-9a-fA-F]{64}$/.test(text)) {
    return Buffer.from(text, "hex");
  }
  const b64 = Buffer.from(text, "base64");
  if (b64.length === 32) {
    return b64;
  }
  throw new Error("Key file must contain 32 raw bytes, 64 hex chars, or base64-encoded 32-byte key.");
}

function isPathInsideRoot(candidatePath, realRoot) {
  const rel = path.relative(realRoot, candidatePath);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

function collectFilesSafely(sourceDir) {
  if (!fs.existsSync(sourceDir)) {
    return { realRoot: sourceDir, files: [], skippedSymlinks: [] };
  }
  const realRoot = fs.realpathSync(sourceDir);
  const files = [];
  const skippedSymlinks = [];

  function walk(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      const lstat = fs.lstatSync(fullPath);

      if (lstat.isSymbolicLink()) {
        let resolved;
        try {
          resolved = fs.realpathSync(fullPath);
        } catch {
          skippedSymlinks.push({ path: path.relative(realRoot, fullPath), reason: "dangling-symlink" });
          continue;
        }
        if (!isPathInsideRoot(resolved, realRoot)) {
          throw new Error(
            `SECURITY_ABORT: Symlink escapes source root: ${path.relative(realRoot, fullPath)}`
          );
        }
        skippedSymlinks.push({ path: path.relative(realRoot, fullPath), reason: "internal-symlink-skipped" });
        continue;
      }

      if (lstat.isDirectory()) {
        walk(fullPath);
      } else if (lstat.isFile()) {
        const relPath = path.relative(realRoot, fullPath).replace(/\\/g, "/");
        files.push({ fullPath, relPath, size: lstat.size, mtime: lstat.mtime.toISOString() });
      }
    }
  }

  walk(realRoot);
  return { realRoot, files, skippedSymlinks };
}

function encryptFile(srcPath, destPath, key) {
  const plaintext = fs.readFileSync(srcPath);
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag(); // 16 bytes
  const envelope = Buffer.concat([MAGIC_HEADER, iv, authTag, ciphertext]);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, envelope);
  return {
    plaintextSha256: sha256Buffer(plaintext),
    plaintextBytes: plaintext.length,
    encryptedSha256: sha256Buffer(envelope),
    encryptedBytes: envelope.length,
  };
}

function verifyEncryptedFile(encPath, key) {
  const buf = fs.readFileSync(encPath);
  if (buf.length < MAGIC_HEADER.length + IV_BYTES + TAG_BYTES) {
    throw new Error(`CORRUPT_ARCHIVE: File too short: ${path.basename(encPath)}`);
  }
  const header = buf.subarray(0, MAGIC_HEADER.length);
  if (!header.equals(MAGIC_HEADER)) {
    throw new Error(`CORRUPT_ARCHIVE: Invalid magic header: ${path.basename(encPath)}`);
  }
  const ivStart = MAGIC_HEADER.length;
  const tagStart = ivStart + IV_BYTES;
  const dataStart = tagStart + TAG_BYTES;
  const iv = buf.subarray(ivStart, tagStart);
  const authTag = buf.subarray(tagStart, dataStart);
  const ciphertext = buf.subarray(dataStart);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return {
    encryptedSha256: sha256Buffer(buf),
    plaintextSha256: sha256Buffer(plaintext),
    plaintextBytes: plaintext.length,
  };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(
      "Usage: node server/scripts/archive-local-uploads.mjs [--dry-run] [--source <dir>] [--out-dir <dir>] [--key-file <file>] [--verify]"
    );
    return;
  }

  if (opts.verify) {
    if (!opts.outDir) throw new Error("--verify requires --out-dir.");
    const key = loadEncryptionKey(opts.keyFile);
    const metaPath = path.join(opts.outDir, "UPLOADS_ARCHIVE_METADATA.json");
    const sumsPath = path.join(opts.outDir, "UPLOADS_SHA256SUMS.txt");
    if (!fs.existsSync(metaPath) || !fs.existsSync(sumsPath)) {
      throw new Error("Archive metadata or UPLOADS_SHA256SUMS.txt missing in --out-dir.");
    }
    const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
    let verifiedCount = 0;
    for (const entry of meta.files || []) {
      const encPath = path.join(opts.outDir, entry.encryptedRelPath);
      const res = verifyEncryptedFile(encPath, key);
      if (res.encryptedSha256 !== entry.encryptedSha256) {
        throw new Error(`ENCRYPTED_CHECKSUM_MISMATCH: ${entry.encryptedRelPath}`);
      }
      if (res.plaintextSha256 !== entry.plaintextSha256) {
        throw new Error(`PLAINTEXT_CHECKSUM_MISMATCH: ${entry.relPath}`);
      }
      verifiedCount++;
    }
    console.log(JSON.stringify({ mode: "verify", status: "ok", verifiedFiles: verifiedCount }, null, 2));
    return;
  }

  const { realRoot, files, skippedSymlinks } = collectFilesSafely(opts.source);
  const totalBytes = files.reduce((sum, f) => sum + f.size, 0);

  if (opts.dryRun) {
    const manifest = {
      mode: "dry-run",
      source: realRoot,
      fileCount: files.length,
      totalBytes,
      skippedSymlinks,
      note: "No files were read, modified, encrypted, or copied. Pass --out-dir and --key-file to create an encrypted archive.",
    };
    console.log(JSON.stringify(manifest, null, 2));
    return;
  }

  if (!opts.outDir) {
    throw new Error("Execution requires --out-dir pointing outside the source directory and Git repo.");
  }
  if (fs.existsSync(opts.source) && isPathInsideRoot(opts.outDir, realRoot)) {
    throw new Error("SECURITY_ABORT: --out-dir must not be inside --source.");
  }
  const key = loadEncryptionKey(opts.keyFile);
  fs.mkdirSync(opts.outDir, { recursive: true });

  const archived = [];
  const checksumLines = [];
  for (const file of files) {
    const encryptedRelPath = path.posix.join("encrypted", `${file.relPath}.enc`);
    const destPath = path.join(opts.outDir, encryptedRelPath);
    const result = encryptFile(file.fullPath, destPath, key);
    archived.push({
      relPath: file.relPath,
      encryptedRelPath,
      size: file.size,
      mtime: file.mtime,
      plaintextSha256: result.plaintextSha256,
      encryptedSha256: result.encryptedSha256,
      encryptedBytes: result.encryptedBytes,
    });
    checksumLines.push(`${result.encryptedSha256}  ${encryptedRelPath}`);
  }

  const sumsPath = path.join(opts.outDir, "UPLOADS_SHA256SUMS.txt");
  fs.writeFileSync(sumsPath, checksumLines.join("\n") + (checksumLines.length ? "\n" : ""), "utf8");

  const meta = {
    schemaVersion: 1,
    createdAt: new Date().toISOString(),
    cipher: "aes-256-gcm",
    ivBytes: IV_BYTES,
    tagBytes: TAG_BYTES,
    fileCount: archived.length,
    totalPlaintextBytes: totalBytes,
    skippedSymlinks,
    files: archived,
  };
  const metaPath = path.join(opts.outDir, "UPLOADS_ARCHIVE_METADATA.json");
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2), "utf8");

  console.log(
    JSON.stringify(
      {
        mode: "archive",
        status: "ok",
        fileCount: archived.length,
        totalPlaintextBytes: totalBytes,
        outDir: opts.outDir,
        checksumsFile: "UPLOADS_SHA256SUMS.txt",
        metadataFile: "UPLOADS_ARCHIVE_METADATA.json",
      },
      null,
      2
    )
  );
}

main();
