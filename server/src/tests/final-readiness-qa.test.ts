import { describe, expect, it, afterEach, vi } from "vitest";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  computePiiBlindIndex,
  decryptPii,
  encryptPii,
  extractPiiKeyVersion,
  reencryptPii,
  validatePiiEncryptionConfig,
} from "../lib/pii-encryption";
import { TracesMergeService } from "../services/statutory/traces-merge.service";
import {
  HttpSelfHostedFaceProvider,
  verifyFaceWithIndependentLiveness,
} from "../services/smart-attendance/face-provider.interface";

const ROOT = path.resolve(__dirname, "../../..");
const PY = process.platform === "win32" ? "py" : "python3";

function sha256File(filePath: string): string {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

describe("Final Production Readiness QA — FIX-017, FIX-019, FIX-035", () => {
  afterEach(() => {
    delete process.env.PII_ENCRYPTION_KEY;
    delete process.env.PII_ENCRYPTION_KEY_PREVIOUS;
    delete process.env.PII_KEY_VERSION;
    delete process.env.PII_KEY_RING;
    delete process.env.PII_BLIND_INDEX_KEY;
    vi.restoreAllMocks();
  });

  it("FIX-017: Legacy unversioned enc:v1: decrypts across rotation & dedicated blind index stays stable", () => {
    const oldKey = "unit-test-old-v1-key-at-least-32-bytes-long";
    const newKey = "unit-test-new-v2-key-at-least-32-bytes-long";
    const bidxKey = "unit-test-dedicated-bidx-key-32-bytes-long";

    // Build a genuine legacy unversioned `enc:v1:<iv>:<tag>:<ct>` envelope encrypted with oldKey
    const derivedOld = crypto.createHash("sha256").update(`masterhrms:pii:enc:v1:${oldKey}`, "utf8").digest();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", derivedOld, iv);
    const ct = Buffer.concat([cipher.update("ABCDE1234F", "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    const legacyEnvelope = `enc:v1:${iv.toString("hex")}:${tag.toString("hex")}:${ct.toString("hex")}`;
    expect(extractPiiKeyVersion(legacyEnvelope)).toBe("1");

    // Step 1: Rotate to v2 with dedicated blind index key
    process.env.PII_KEY_VERSION = "2";
    process.env.PII_ENCRYPTION_KEY = newKey;
    process.env.PII_ENCRYPTION_KEY_PREVIOUS = oldKey;
    process.env.PII_BLIND_INDEX_KEY = bidxKey;

    const cfg = validatePiiEncryptionConfig();
    expect(cfg.ok).toBe(true);
    expect(cfg.dedicatedBlindIndexKeyConfigured).toBe(true);
    expect(JSON.stringify(cfg)).not.toContain(newKey);
    expect(JSON.stringify(cfg)).not.toContain(oldKey);
    expect(JSON.stringify(cfg)).not.toContain(bidxKey);

    expect(decryptPii(legacyEnvelope)).toBe("ABCDE1234F");
    const rotated = reencryptPii(legacyEnvelope)!;
    expect(rotated.startsWith("enc:v1:k2:")).toBe(true);
    expect(decryptPii(rotated)).toBe("ABCDE1234F");

    const bidxV2 = computePiiBlindIndex("tenant-a", "pan", "abcde1234f");

    // Step 2: Rotate again to v3 — dedicated blind index remains identical!
    process.env.PII_KEY_VERSION = "3";
    process.env.PII_ENCRYPTION_KEY = "unit-test-third-v3-key-at-least-32-bytes";
    process.env.PII_KEY_RING = JSON.stringify({ "1": oldKey, "2": newKey });
    expect(computePiiBlindIndex("tenant-a", "pan", "ABCDE1234F")).toBe(bidxV2);
    expect(decryptPii(rotated)).toBe("ABCDE1234F");
    expect(decryptPii(legacyEnvelope)).toBe("ABCDE1234F");

    // Idempotent encryptPii skips already-encrypted envelopes
    const once = encryptPii("999988887777")!;
    expect(encryptPii(once)).toBe(once);
  });

  it("FIX-017: All secondary employee write paths include dual-write helper", () => {
    const empRoutes = fs.readFileSync(path.join(ROOT, "server/src/routes/employees.routes.ts"), "utf8");
    const matches = empRoutes.match(/buildEmployeePiiDualWriteData\(/g) || [];
    expect(matches.length).toBeGreaterThanOrEqual(4);

    const preboard = fs.readFileSync(path.join(ROOT, "server/src/routes/preboarding-bgv.routes.ts"), "utf8");
    expect(preboard).toContain("buildEmployeePiiDualWriteData(tenantId,");

    const ecr = fs.readFileSync(path.join(ROOT, "server/src/services/employee-change-request.service.ts"), "utf8");
    expect(ecr).toContain("buildEmployeePiiDualWriteData(input.tenantId,");
  });

  it("FIX-019: Real pypdf Part A ZIP + Part B merge preserves originals and matches PAN", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "traces-real-"));
    const zipPath = path.join(tmpDir, "partA.zip");
    const partBDir = path.join(tmpDir, "partB");
    const outDir = path.join(tmpDir, "out");
    fs.mkdirSync(partBDir, { recursive: true });

    try {
      // Create genuine PDF fixtures & ZIP using installed pypdf
      execFileSync(PY, [
        "-c",
        `
import os, zipfile
from pypdf import PdfWriter

tmp = r"${tmpDir}"
partb = r"${partBDir}"
zpath = r"${zipPath}"

def make_pdf(p):
    w = PdfWriter()
    w.add_blank_page(width=300, height=400)
    with open(p, "wb") as f:
        w.write(f)

a1 = os.path.join(tmp, "ABCDE1234F_PartA.pdf")
a2 = os.path.join(tmp, "ZZZZZ9999Z_PartA.pdf")
b1 = os.path.join(partb, "ABCDE1234F_PartB.pdf")
make_pdf(a1); make_pdf(a2); make_pdf(b1)
with zipfile.ZipFile(zpath, "w") as zf:
    zf.write(a1, arcname="ABCDE1234F_PartA.pdf")
    zf.write(a2, arcname="ZZZZZ9999Z_PartA.pdf")
`,
      ]);

      const partBPath = path.join(partBDir, "ABCDE1234F_PartB.pdf");
      const zipHashBefore = sha256File(zipPath);
      const partBHashBefore = sha256File(partBPath);

      const res = await TracesMergeService.mergePartAZipWithPartB({
        tracesZipPath: zipPath,
        partBDir,
        outputDir: outDir,
      });

      expect(res.status).toBe("ok");
      expect(res.merged).toBe(true);
      expect(res.mergedCount).toBe(1);
      expect(res.originalsPreserved).toBe(true);
      expect(res.unmatchedPartA).toContain("ZZZZZ9999Z_PartA.pdf");
      expect(sha256File(zipPath)).toBe(zipHashBefore);
      expect(sha256File(partBPath)).toBe(partBHashBefore);

      // Verify merged PDF actually contains 2 pages
      const mergedPdf = res.mergedFiles![0].outputPath;
      const pages = execFileSync(PY, [
        "-c",
        `from pypdf import PdfReader; print(len(PdfReader(r"${mergedPdf}").pages))`,
      ]).toString().trim();
      expect(pages).toBe("2");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("FIX-019: Zip-Slip traversal and malformed ZIP fail cleanly with structured JSON", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "traces-sec-"));
    const evilZip = path.join(tmpDir, "evil.zip");
    const badZip = path.join(tmpDir, "corrupt.zip");
    const partBDir = path.join(tmpDir, "partB");
    const outDir = path.join(tmpDir, "out");
    fs.mkdirSync(partBDir, { recursive: true });
    fs.writeFileSync(badZip, "NOT_A_VALID_ZIP_HEADER", "utf8");

    try {
      execFileSync(PY, [
        "-c",
        `import zipfile
with zipfile.ZipFile(r"${evilZip}", "w") as zf:
    zf.writestr("../../escaped_evil.pdf", b"%PDF-1.4")`,
      ]);

      const slipRes = await TracesMergeService.mergePartAZipWithPartB({
        tracesZipPath: evilZip,
        partBDir,
        outputDir: outDir,
      });
      expect(slipRes.merged).toBe(false);
      expect(slipRes.status).toBe("invalid_input");
      expect(slipRes.error?.toLowerCase()).toContain("traversal");

      const badRes = await TracesMergeService.mergePartAZipWithPartB({
        tracesZipPath: badZip,
        partBDir,
        outputDir: outDir,
      });
      expect(badRes.merged).toBe(false);
      expect(badRes.status).toBe("invalid_input");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("FIX-035: HttpSelfHostedFaceProvider sends internal auth headers and fails closed on 503/network error", async () => {
    const capturedHeaders: Record<string, string>[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url: any, init: any) => {
      capturedHeaders.push(init?.headers || {});
      return new Response(JSON.stringify({ isLive: false, code: "LIVENESS_MODEL_NOT_CONFIGURED" }), { status: 503 });
    });

    const provider = new HttpSelfHostedFaceProvider(
      "https://face.internal",
      "https://liveness.internal",
      2000,
      "face-secret-key",
      "live-secret-key"
    );

    const out = await verifyFaceWithIndependentLiveness({
      enrolledEmbedding: [0.1, 0.2, 0.3],
      liveSelfieUrl: "data:image/png;base64,abc",
      providers: { face: provider, liveness: provider },
    });

    expect(out.faceMatchStatus).toBe("provider_unavailable");
    expect(out.livenessPassed).toBe(false);
    expect(capturedHeaders[0]["Authorization"]).toBe("Bearer live-secret-key");
    expect(capturedHeaders[0]["X-Internal-Service-Key"]).toBe("live-secret-key");

    // Network outage fails closed
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("ECONNREFUSED"));
    const downRes = await provider.generateEmbedding("data:image/png;base64,abc");
    expect(downRes.ok).toBe(false);
  });

  it("FIX-035: Dockerized YuNet + SFace artifacts enforce non-root & exclude prohibited weights", () => {
    const base = path.join(ROOT, "services/face-recognition");
    expect(fs.existsSync(path.join(base, "Dockerfile"))).toBe(true);
    expect(fs.existsSync(path.join(base, "requirements.txt"))).toBe(true);
    expect(fs.existsSync(path.join(base, "MODEL_LICENSES.md"))).toBe(true);
    expect(fs.existsSync(path.join(base, "README.md"))).toBe(true);
    const dockerfile = fs.readFileSync(path.join(base, "Dockerfile"), "utf8");
    expect(dockerfile).toContain("USER appuser");
    expect(dockerfile).toContain("HEALTHCHECK");
    const reqs = fs.readFileSync(path.join(base, "requirements.txt"), "utf8");
    expect(reqs.toLowerCase()).not.toContain("insightface");
  });
});
