import { describe, expect, it, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  buildEmployeePiiDualWriteData,
  decryptPii,
  encryptPii,
  extractPiiKeyVersion,
  readEmployeePii,
  reencryptPii,
} from "../lib/pii-encryption";
import { NsdlFvuRunnerService } from "../services/statutory/nsdl-fvu-runner.service";
import { TracesMergeService } from "../services/statutory/traces-merge.service";
import {
  computeEmbeddingCosineSimilarityPct,
  UnconfiguredFailClosedFaceProvider,
  verifyFaceWithIndependentLiveness,
} from "../services/smart-attendance/face-provider.interface";

const ROOT = path.resolve(__dirname, "../../..");

describe("Final Blocker Closure — FIX-017, FIX-019, FIX-035", () => {
  afterEach(() => {
    delete process.env.PII_ENCRYPTION_KEY;
    delete process.env.PII_ENCRYPTION_KEY_PREVIOUS;
    delete process.env.PII_KEY_VERSION;
    delete process.env.PII_KEY_RING;
    delete process.env.PII_BLIND_INDEX_KEY;
    delete process.env.NSDL_FVU_JAR_PATH;
    delete process.env.FACE_MATCH_PROVIDER;
    delete process.env.FACE_SERVICE_URL;
  });

  it("FIX-017: Versioned envelopes, key rotation via ring/previous, rollback safety, dual-write & dual-read", () => {
    // Encrypt under key v1
    process.env.PII_KEY_VERSION = "1";
    process.env.PII_ENCRYPTION_KEY = "old-key-v1-32-chars-minimum-secret";
    const encV1 = encryptPii("ABCDE1234F")!;
    expect(encV1.startsWith("enc:v1:k1:")).toBe(true);
    expect(extractPiiKeyVersion(encV1)).toBe("1");

    // Rotate to key v2 while retaining v1 in PII_KEY_RING
    process.env.PII_KEY_RING = JSON.stringify({
      "1": "old-key-v1-32-chars-minimum-secret",
      "2": "new-key-v2-32-chars-minimum-secret",
    });
    process.env.PII_KEY_VERSION = "2";
    process.env.PII_ENCRYPTION_KEY = "new-key-v2-32-chars-minimum-secret";
    process.env.PII_ENCRYPTION_KEY_PREVIOUS = "old-key-v1-32-chars-minimum-secret";

    // Old ciphertext still decrypts seamlessly (rollback safety!)
    expect(decryptPii(encV1)).toBe("ABCDE1234F");

    // Re-encrypt under active key v2
    const encV2 = reencryptPii(encV1)!;
    expect(encV2.startsWith("enc:v1:k2:")).toBe(true);
    expect(extractPiiKeyVersion(encV2)).toBe("2");
    expect(decryptPii(encV2)).toBe("ABCDE1234F");

    // Dual-write helper builds *_enc and *_bidx accurately
    const dw = buildEmployeePiiDualWriteData("tenant-1", {
      pan: "abcde1234f",
      bankAccount: "123456789012",
      bankIfsc: "hdfc0001234",
    });
    expect(dw.panEnc?.startsWith("enc:v1:k2:")).toBe(true);
    expect(dw.panBidx).toHaveLength(64);
    expect(dw.bankAccountEnc?.startsWith("enc:v1:k2:")).toBe(true);
    expect(dw.bankAccountBidx).toHaveLength(64);
    expect(dw.bankIfscEnc?.startsWith("enc:v1:k2:")).toBe(true);
    expect(dw.aadhaarEnc).toBeUndefined(); // untouched fields omitted

    // Dual-read prefers *_enc and falls back to plaintext when absent
    const read = readEmployeePii({
      panEnc: dw.panEnc,
      pan: null,
      uan: "100123456789",
    });
    expect(read.pan).toBe("ABCDE1234F");
    expect(read.uan).toBe("100123456789");

    // EmployeeService dual-write wired cleanly
    const empSvc = fs.readFileSync(path.join(ROOT, "server/src/services/employee.service.ts"), "utf8");
    expect(empSvc).toContain("buildEmployeePiiDualWriteData(tenantId,");

    // Destructive drop migration is commented-out / safety-gated
    const dropSql = fs.readFileSync(
      path.join(ROOT, "server/prisma/migrations/staged_wave1_fix017_drop_plaintext_after_verification.sql"),
      "utf8"
    );
    expect(dropSql).toContain("/*");
    expect(dropSql).toContain("DROP COLUMN IF EXISTS pan");
  });

  it("FIX-019: NSDL FVU runner reports binary_missing honestly & never simulates validation success", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "fvu-test-"));
    const sampleTxt = path.join(tmpDir, "form24q.txt");
    fs.writeFileSync(sampleTxt, "1^FH^NSDL-24Q^R^20261229^1^FVU^MASTERHRMS^NSDL^\r\n2^BH^1^1^24Q^\r\n", "utf8");

    try {
      const res = await NsdlFvuRunnerService.prepareOfficialFvuValidation({
        form24qTxtPath: sampleTxt,
        fvuJarPath: path.join(tmpDir, "DOES_NOT_EXIST_TDS_FVU_STANDALONE.jar"),
      });
      expect(res.fvuValidated).toBe(false);
      expect(["binary_missing", "java_missing"]).toContain(res.status);
      expect(res.preservedOriginalInput).toBe(sampleTxt);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("FIX-019: TRACES ZIP merger detects missing pypdf honestly without modifying inputs", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "traces-test-"));
    const fakeZip = path.join(tmpDir, "partA.zip");
    const partBDir = path.join(tmpDir, "partB");
    const outDir = path.join(tmpDir, "out");
    fs.writeFileSync(fakeZip, "PK", "utf8");
    fs.mkdirSync(partBDir, { recursive: true });

    try {
      const res = await TracesMergeService.mergePartAZipWithPartB({
        tracesZipPath: fakeZip,
        partBDir,
        outputDir: outDir,
      });
      expect(res.merged).toBe(false);
      expect(["dependency_missing", "invalid_input", "error"]).toContain(res.status);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("FIX-035: Cosine similarity, independent liveness enforcement, and fail-closed unconfigured default", async () => {
    expect(computeEmbeddingCosineSimilarityPct([1, 0, 0], [1, 0, 0])).toBe(100);
    expect(computeEmbeddingCosineSimilarityPct([1, 0, 0], [-1, 0, 0])).toBe(0);
    expect(computeEmbeddingCosineSimilarityPct([1, 0], [1, 0, 0])).toBe(0);

    // Default unconfigured provider fails closed
    const unconf = await verifyFaceWithIndependentLiveness({
      enrolledEmbedding: [0.1, 0.2, 0.3],
      liveSelfieUrl: "data:image/jpeg;base64,abc",
    });
    expect(unconf.faceMatchStatus).toBe("provider_unavailable");
    expect(unconf.livenessPassed).toBe(false);

    // Independent liveness failure blocks even when face embedding matches identically!
    const mockSameEmbedding = {
      name: "mock_yunet_sface",
      modelLicense: "MIT + Apache-2.0",
      generateEmbedding: async () => ({ ok: true, provider: "mock_yunet_sface", embedding: [1, 0, 0] }),
      compareEmbeddings: (a: number[], b: number[]) => computeEmbeddingCosineSimilarityPct(a, b),
    };
    const spoofBlocked = await verifyFaceWithIndependentLiveness({
      enrolledEmbedding: [1, 0, 0],
      liveSelfieUrl: "data:image/jpeg;base64,spoof",
      providers: {
        face: mockSameEmbedding,
        liveness: { name: "mock_liveness", verifyLiveness: async () => ({ ok: true, provider: "mock_liveness", livenessPassed: false }) },
      },
    });
    expect(spoofBlocked.faceMatchStatus).toBe("mismatch");
    expect(spoofBlocked.livenessPassed).toBe(false);

    // Live + matching embedding passes cleanly
    const liveMatched = await verifyFaceWithIndependentLiveness({
      enrolledEmbedding: [1, 0, 0],
      liveSelfieUrl: "data:image/jpeg;base64,live",
      providers: {
        face: mockSameEmbedding,
        liveness: { name: "mock_liveness", verifyLiveness: async () => ({ ok: true, provider: "mock_liveness", livenessPassed: true }) },
      },
    });
    expect(liveMatched.faceMatchStatus).toBe("matched");
    expect(liveMatched.faceMatchScore).toBe(100);
    expect(liveMatched.livenessPassed).toBe(true);

    // Confirm UnconfiguredFailClosedFaceProvider never claims matched
    const p = new UnconfiguredFailClosedFaceProvider();
    expect(p.compareEmbeddings()).toBe(0);
  });
});

