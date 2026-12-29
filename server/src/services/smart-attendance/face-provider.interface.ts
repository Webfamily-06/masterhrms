/**
 * FIX-035: Commercially Licensed Self-Hosted Face Recognition & Independent Liveness Abstraction.
 *
 * VERIFIED LICENSE POLICY (do NOT violate in commercial production):
 *   - APPROVED (free commercial use — code + weights):
 *       * OpenCV YuNet (MIT License) — face detection
 *       * OpenCV SFace (Apache-2.0 License) — 128-d face embeddings
 *   - PROHIBITED without paid enterprise agreement:
 *       * InsightFace pre-trained weights (e.g. `buffalo_l`, `buffalo_s`, `antelopev2`) — Non-Commercial Research Only!
 *
 * SECURITY RULE:
 *   - Liveness verification is strictly INDEPENDENT from face embedding similarity.
 *   - Missing provider, timeout, HTTP error, or unverified liveness ALWAYS fails closed.
 */

export interface FaceEmbeddingResult {
  ok: boolean;
  provider: string;
  embedding?: number[];
  modelLicense?: string;
  error?: string;
}

export interface LivenessVerificationResult {
  ok: boolean;
  provider: string;
  livenessPassed: boolean;
  confidence?: number;
  error?: string;
}

export interface FaceVerificationOutcome {
  provider: string;
  faceMatchStatus: "matched" | "mismatch" | "not_enrolled" | "provider_unavailable";
  faceMatchScore: number; // 0..100
  livenessPassed: boolean;
  livenessProvider: string;
  modelLicense: string;
  reason?: string;
}

export interface FaceRecognitionProvider {
  readonly name: string;
  readonly modelLicense: string;
  generateEmbedding(imageDataUrl: string): Promise<FaceEmbeddingResult>;
  compareEmbeddings(enrolled: number[], live: number[]): number; // cosine similarity 0..100
}

export interface LivenessVerifier {
  readonly name: string;
  verifyLiveness(imageDataUrl: string): Promise<LivenessVerificationResult>;
}

/**
 * Pure cosine similarity scaled to 0..100 percentage (safe against zero/mismatched vectors).
 */
export function computeEmbeddingCosineSimilarityPct(a: number[], b: number[]): number {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    const va = Number(a[i]);
    const vb = Number(b[i]);
    if (!Number.isFinite(va) || !Number.isFinite(vb)) return 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  if (normA === 0 || normB === 0) return 0;
  const sim = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  return Math.max(0, Math.min(100, Math.round(((sim + 1) / 2) * 1000) / 10));
}

/**
 * Fail-closed provider used whenever no commercially licensed self-hosted service is configured.
 */
export class UnconfiguredFailClosedFaceProvider implements FaceRecognitionProvider, LivenessVerifier {
  readonly name = "unconfigured_fail_closed";
  readonly modelLicense = "none_configured";

  async generateEmbedding(): Promise<FaceEmbeddingResult> {
    return {
      ok: false,
      provider: this.name,
      modelLicense: this.modelLicense,
      error: "No commercially licensed face recognition service configured (FACE_SERVICE_URL unset).",
    };
  }

  compareEmbeddings(): number {
    return 0;
  }

  async verifyLiveness(): Promise<LivenessVerificationResult> {
    return {
      ok: false,
      provider: this.name,
      livenessPassed: false,
      error: "No independent liveness verification service configured (FACE_LIVENESS_SERVICE_URL unset).",
    };
  }
}

/**
 * HTTP client for a self-hosted commercially licensed microservice (recommended: OpenCV YuNet MIT + SFace Apache-2.0).
 * Keeps liveness verification strictly decoupled on its own endpoint (`FACE_LIVENESS_SERVICE_URL`).
 */
export class HttpSelfHostedFaceProvider implements FaceRecognitionProvider, LivenessVerifier {
  readonly name = "self_hosted_yunet_sface";
  readonly modelLicense = "MIT (YuNet) + Apache-2.0 (SFace)";

  constructor(
    private readonly faceServiceUrl: string,
    private readonly livenessServiceUrl: string,
    private readonly timeoutMs = 8000,
    private readonly faceServiceApiKey = "",
    private readonly livenessServiceApiKey = ""
  ) {}

  private buildHeaders(apiKey: string): Record<string, string> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (apiKey) {
      headers["Authorization"] = `Bearer ${apiKey}`;
      headers["X-Internal-Service-Key"] = apiKey;
    }
    return headers;
  }

  async generateEmbedding(imageDataUrl: string): Promise<FaceEmbeddingResult> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.faceServiceUrl.replace(/\/+$/, "")}/v1/embed`, {
        method: "POST",
        headers: this.buildHeaders(this.faceServiceApiKey),
        body: JSON.stringify({ image: imageDataUrl }),
        signal: controller.signal,
      });
      if (!res.ok) {
        return { ok: false, provider: this.name, modelLicense: this.modelLicense, error: `Face service HTTP ${res.status}` };
      }
      const json: any = await res.json();
      if (!Array.isArray(json?.embedding) || json.embedding.length === 0) {
        return { ok: false, provider: this.name, modelLicense: this.modelLicense, error: "Invalid embedding payload returned." };
      }
      return { ok: true, provider: this.name, modelLicense: this.modelLicense, embedding: json.embedding };
    } catch (err: any) {
      return { ok: false, provider: this.name, modelLicense: this.modelLicense, error: err?.message || "Face service unreachable." };
    } finally {
      clearTimeout(timer);
    }
  }

  compareEmbeddings(enrolled: number[], live: number[]): number {
    return computeEmbeddingCosineSimilarityPct(enrolled, live);
  }

  async verifyLiveness(imageDataUrl: string): Promise<LivenessVerificationResult> {
    if (!this.livenessServiceUrl) {
      return { ok: false, provider: this.name, livenessPassed: false, error: "Independent liveness endpoint not configured." };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.livenessServiceUrl.replace(/\/+$/, "")}/v1/liveness`, {
        method: "POST",
        headers: this.buildHeaders(this.livenessServiceApiKey),
        body: JSON.stringify({ image: imageDataUrl }),
        signal: controller.signal,
      });
      if (!res.ok) {
        return { ok: false, provider: this.name, livenessPassed: false, error: `Liveness service HTTP ${res.status}` };
      }
      const json: any = await res.json();
      return {
        ok: true,
        provider: this.name,
        livenessPassed: json?.isLive === true,
        confidence: typeof json?.confidence === "number" ? json.confidence : undefined,
      };
    } catch (err: any) {
      return { ok: false, provider: this.name, livenessPassed: false, error: err?.message || "Liveness service unreachable." };
    } finally {
      clearTimeout(timer);
    }
  }
}

export function resolveConfiguredFaceProvider(): {
  face: FaceRecognitionProvider;
  liveness: LivenessVerifier;
} {
  const mode = String(process.env.FACE_MATCH_PROVIDER || "").trim().toLowerCase();
  const faceUrl = String(process.env.FACE_SERVICE_URL || "").trim();
  const liveUrl = String(process.env.FACE_LIVENESS_SERVICE_URL || "").trim();
  const faceKey = String(process.env.FACE_SERVICE_API_KEY || "").trim();
  const liveKey = String(process.env.FACE_LIVENESS_SERVICE_API_KEY || faceKey).trim();
  const timeoutMs = Number(process.env.FACE_SERVICE_TIMEOUT_MS || 8000);

  if (mode === "self_hosted_yunet_sface" && faceUrl) {
    const http = new HttpSelfHostedFaceProvider(
      faceUrl,
      liveUrl,
      Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 8000,
      faceKey,
      liveKey
    );
    return { face: http, liveness: http };
  }

  const fallback = new UnconfiguredFailClosedFaceProvider();
  return { face: fallback, liveness: fallback };
}

/**
 * End-to-end async biometric verification enforcing:
 *   1. Enrolled embedding present
 *   2. Independent liveness check passed
 *   3. Face embedding cosine similarity >= threshold
 *   4. Fail-closed on any provider error or missing configuration
 */
export async function verifyFaceWithIndependentLiveness(input: {
  enrolledEmbedding?: number[] | null;
  liveSelfieUrl?: string | null;
  thresholdPct?: number;
  providers?: { face: FaceRecognitionProvider; liveness: LivenessVerifier };
}): Promise<FaceVerificationOutcome> {
  const { face, liveness } = input.providers || resolveConfiguredFaceProvider();
  const threshold = Number(input.thresholdPct ?? 78);

  if (!Array.isArray(input.enrolledEmbedding) || input.enrolledEmbedding.length === 0) {
    return {
      provider: face.name,
      faceMatchStatus: "not_enrolled",
      faceMatchScore: 0,
      livenessPassed: false,
      livenessProvider: liveness.name,
      modelLicense: face.modelLicense,
      reason: "Employee has no enrolled face embedding vector.",
    };
  }
  if (!input.liveSelfieUrl) {
    return {
      provider: face.name,
      faceMatchStatus: "mismatch",
      faceMatchScore: 0,
      livenessPassed: false,
      livenessProvider: liveness.name,
      modelLicense: face.modelLicense,
      reason: "Live selfie image is required.",
    };
  }

  // Step 1: Independent liveness verification (fails closed!)
  const liveRes = await liveness.verifyLiveness(input.liveSelfieUrl);
  if (!liveRes.ok || !liveRes.livenessPassed) {
    return {
      provider: face.name,
      faceMatchStatus: liveRes.ok ? "mismatch" : "provider_unavailable",
      faceMatchScore: 0,
      livenessPassed: false,
      livenessProvider: liveRes.provider,
      modelLicense: face.modelLicense,
      reason: liveRes.error || "Independent liveness check failed.",
    };
  }

  // Step 2: Live embedding generation & cosine comparison (fails closed!)
  const embedRes = await face.generateEmbedding(input.liveSelfieUrl);
  if (!embedRes.ok || !embedRes.embedding) {
    return {
      provider: face.name,
      faceMatchStatus: "provider_unavailable",
      faceMatchScore: 0,
      livenessPassed: true,
      livenessProvider: liveRes.provider,
      modelLicense: face.modelLicense,
      reason: embedRes.error || "Embedding generation failed.",
    };
  }

  const score = face.compareEmbeddings(input.enrolledEmbedding, embedRes.embedding);
  return {
    provider: face.name,
    faceMatchStatus: score >= threshold ? "matched" : "mismatch",
    faceMatchScore: score,
    livenessPassed: true,
    livenessProvider: liveRes.provider,
    modelLicense: face.modelLicense,
    reason: score >= threshold ? undefined : `Similarity ${score}% below threshold ${threshold}%.`,
  };
}
