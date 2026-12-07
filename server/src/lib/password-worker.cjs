const { parentPort } = require("worker_threads");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const { argon2id } = require("@noble/hashes/argon2");

const DEFAULT_ARGON2_M = 19456; // 19 MiB (OWASP minimum recommended for Argon2id)
const DEFAULT_ARGON2_T = 2;
const DEFAULT_ARGON2_P = 1;
const DEFAULT_ARGON2_DKLEN = 32;

function toUnpaddedBase64(buf) {
  return Buffer.from(buf).toString("base64").replace(/=+$/, "");
}

function fromUnpaddedBase64(str) {
  const padLen = (4 - (str.length % 4)) % 4;
  return Buffer.from(str + "=".repeat(padLen), "base64");
}

function hashArgon2id(password) {
  const salt = crypto.randomBytes(16);
  const digest = argon2id(String(password ?? ""), new Uint8Array(salt), {
    t: DEFAULT_ARGON2_T,
    m: DEFAULT_ARGON2_M,
    p: DEFAULT_ARGON2_P,
    dkLen: DEFAULT_ARGON2_DKLEN,
  });
  return `$argon2id$v=19$m=${DEFAULT_ARGON2_M},t=${DEFAULT_ARGON2_T},p=${DEFAULT_ARGON2_P}$${toUnpaddedBase64(salt)}$${toUnpaddedBase64(digest)}`;
}

function verifyArgon2id(password, encodedHash) {
  const parts = String(encodedHash || "").split("$");
  // Format: ["", "argon2id", "v=19", "m=...,t=...,p=...", "<salt>", "<hash>"]
  if (parts.length !== 6 || parts[1] !== "argon2id") {
    return false;
  }

  const paramMap = Object.create(null);
  for (const kv of parts[3].split(",")) {
    const [k, v] = kv.split("=");
    if (k && v) paramMap[k] = Number(v);
  }

  const m = paramMap.m;
  const t = paramMap.t;
  const p = paramMap.p;
  if (
    !Number.isInteger(m) ||
    !Number.isInteger(t) ||
    !Number.isInteger(p) ||
    m < 1024 ||
    m > 262144 ||
    t < 1 ||
    t > 16 ||
    p < 1 ||
    p > 8
  ) {
    return false;
  }

  const saltBuf = fromUnpaddedBase64(parts[4]);
  const expectedBuf = fromUnpaddedBase64(parts[5]);
  if (saltBuf.length < 8 || expectedBuf.length < 16 || expectedBuf.length > 64) {
    return false;
  }

  const actual = Buffer.from(
    argon2id(String(password ?? ""), new Uint8Array(saltBuf), {
      t,
      m,
      p,
      dkLen: expectedBuf.length,
    })
  );

  return actual.length === expectedBuf.length && crypto.timingSafeEqual(actual, expectedBuf);
}

parentPort.on("message", async (msg) => {
  const { id, op, password, hash, algorithm } = msg || {};
  try {
    if (op === "compare") {
      const target = String(hash ?? "");
      const ok = target.startsWith("$argon2id$")
        ? verifyArgon2id(String(password ?? ""), target)
        : await bcrypt.compare(String(password ?? ""), target);
      parentPort.postMessage({ id, ok: true, result: ok });
    } else if (op === "hash") {
      const hashed =
        algorithm === "bcrypt"
          ? await bcrypt.hash(String(password ?? ""), Number(msg?.rounds) || 10)
          : hashArgon2id(String(password ?? ""));
      parentPort.postMessage({ id, ok: true, result: hashed });
    } else {
      parentPort.postMessage({ id, ok: false, error: `Unknown worker op: ${op}` });
    }
  } catch (err) {
    parentPort.postMessage({
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
});
