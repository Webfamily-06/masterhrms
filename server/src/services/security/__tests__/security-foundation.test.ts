import { describe, it, expect, beforeEach, afterEach } from "vitest";
import crypto from "crypto";
import { CryptoConfigurationError } from "../../../lib/crypto-config";
import {
  CredentialVaultService,
  CredentialVaultError,
} from "../credential-vault.service";
import {
  assertSafeOutboundUrl,
  verifyHmacSignature,
  computeHmacSignature,
  isBlockedIpAddress,
  SsrfGuardError,
  type DnsLookupFn,
} from "../ssrf-guard.service";
import {
  sanitizeWidgetEmbed,
  validateChatProviderConfig,
  sanitizeTemplateHtml,
  HtmlSanitizerError,
} from "../html-sanitizer.service";

// ─── Helper: Deterministic Mock DNS Resolver for SSRF Tests ─────────
function mockDns(map: Record<string, Array<{ address: string; family: number }>>): DnsLookupFn {
  return async (hostname: string) => {
    const key = hostname.toLowerCase().replace(/\.+$/, "");
    const records = map[key];
    if (!records) {
      const err: NodeJS.ErrnoException = new Error(`getaddrinfo ENOTFOUND ${hostname}`);
      err.code = "ENOTFOUND";
      throw err;
    }
    return records;
  };
}

describe("Phase 1.1 — Security Foundation", () => {
  // ═══════════════════════════════════════════════════════════════════
  // 1. CREDENTIAL VAULT SERVICE (AES-256-GCM + Tenant AAD + Masking)
  // ═══════════════════════════════════════════════════════════════════
  describe("CredentialVaultService", () => {
    const originalEnv = { ...process.env };

    beforeEach(() => {
      process.env = { ...originalEnv };
      process.env.NODE_ENV = "test";
      process.env.SETTINGS_ENCRYPTION_KEY = "unit-test-settings-encryption-key-with-high-entropy-64chars!!";
    });

    afterEach(() => {
      process.env = { ...originalEnv };
    });

    it("encrypts and decrypts JSON payloads round-trip with versioned v1 envelope format", () => {
      const payload = {
        provider: "openai",
        apiKey: "sk-proj-SuperSecretValue98765432101234",
        orgId: "org-acme-001",
        budget: 500000,
        flags: ["advisor", "assistant"],
      };

      const envelope = CredentialVaultService.encryptJson("tenant-alpha", "ai_gateway", payload);
      expect(CredentialVaultService.isEncryptedEnvelope(envelope)).toBe(true);

      // Verify exact v1:<ivB64>:<tagB64>:<cipherB64> structure
      const parts = envelope.split(":");
      expect(parts).toHaveLength(4);
      expect(parts[0]).toBe("v1");
      expect(Buffer.from(parts[1], "base64").length).toBe(12); // 96-bit GCM IV
      expect(Buffer.from(parts[2], "base64").length).toBe(16); // 128-bit GCM auth tag
      expect(Buffer.from(parts[3], "base64").length).toBeGreaterThan(0);

      // Ciphertext must not contain plaintext secret fragments
      expect(envelope).not.toContain("SuperSecretValue");
      expect(envelope).not.toContain("openai");

      const decrypted = CredentialVaultService.decryptJson<typeof payload>(
        "tenant-alpha",
        "ai_gateway",
        envelope
      );
      expect(decrypted).toEqual(payload);
    });

    it("uses a fresh random 12-byte IV for every encryption of identical plaintext", () => {
      const payload = { apiKey: "sk-proj-SameKeyEveryTime00001234" };
      const env1 = CredentialVaultService.encryptJson("tenant-alpha", "ai_gateway", payload);
      const env2 = CredentialVaultService.encryptJson("tenant-alpha", "ai_gateway", payload);

      expect(env1).not.toBe(env2);
      expect(env1.split(":")[1]).not.toBe(env2.split(":")[1]);
      expect(env1.split(":")[3]).not.toBe(env2.split(":")[3]);
    });

    it("detects tampered ciphertext and throws CredentialVaultError", () => {
      const envelope = CredentialVaultService.encryptJson("tenant-alpha", "payment_stripe", {
        secretKey: "sk_live_verysecretkey1234",
      });
      const [v, iv, tag, cipherB64] = envelope.split(":");
      const cipherBuf = Buffer.from(cipherB64, "base64");
      cipherBuf[0] ^= 0xff; // Flip bits in ciphertext
      const tampered = `${v}:${iv}:${tag}:${cipherBuf.toString("base64")}`;

      expect(() =>
        CredentialVaultService.decryptJson("tenant-alpha", "payment_stripe", tampered)
      ).toThrow(CredentialVaultError);
    });

    it("detects tampered GCM authentication tag and throws CredentialVaultError", () => {
      const envelope = CredentialVaultService.encryptJson("tenant-alpha", "payment_stripe", {
        secretKey: "sk_live_verysecretkey1234",
      });
      const [v, iv, tagB64, cipher] = envelope.split(":");
      const tagBuf = Buffer.from(tagB64, "base64");
      tagBuf[tagBuf.length - 1] ^= 0x01;
      const tampered = `${v}:${iv}:${tagBuf.toString("base64")}:${cipher}`;

      expect(() =>
        CredentialVaultService.decryptJson("tenant-alpha", "payment_stripe", tampered)
      ).toThrow(CredentialVaultError);
    });

    it("detects tampered IV and malformed envelopes", () => {
      const envelope = CredentialVaultService.encryptJson("tenant-alpha", "smtp", { pass: "s3cr3t" });
      const [v, ivB64, tag, cipher] = envelope.split(":");
      const ivBuf = Buffer.from(ivB64, "base64");
      ivBuf[0] ^= 0x80;
      const tamperedIv = `${v}:${ivBuf.toString("base64")}:${tag}:${cipher}`;

      expect(() => CredentialVaultService.decryptJson("tenant-alpha", "smtp", tamperedIv)).toThrow(
        CredentialVaultError
      );
      expect(() => CredentialVaultService.decryptJson("tenant-alpha", "smtp", "v2:a:b:c")).toThrow(
        CredentialVaultError
      );
      expect(() =>
        CredentialVaultService.decryptJson("tenant-alpha", "smtp", "plaintext-not-encrypted")
      ).toThrow(CredentialVaultError);
      expect(() => CredentialVaultService.decryptJson("tenant-alpha", "smtp", "v1:short:short:abc")).toThrow(
        CredentialVaultError
      );
    });

    it("enforces tenant AAD binding — decrypting tenant A ciphertext with tenant B MUST fail", () => {
      const envelope = CredentialVaultService.encryptJson("tenant-A", "ai_gateway", {
        apiKey: "sk-proj-TenantASecretKey9999",
      });

      // Cross-tenant replay must fail GCM authentication
      expect(() =>
        CredentialVaultService.decryptJson("tenant-B", "ai_gateway", envelope)
      ).toThrow(CredentialVaultError);

      // Cross-namespace replay within same tenant must also fail GCM authentication
      expect(() =>
        CredentialVaultService.decryptJson("tenant-A", "payment_stripe", envelope)
      ).toThrow(CredentialVaultError);
    });

    it("rejects empty tenantId, empty namespace, or colon-injected tenantId", () => {
      expect(() => CredentialVaultService.encryptJson("", "ai_gateway", { k: 1 })).toThrow(
        CredentialVaultError
      );
      expect(() => CredentialVaultService.encryptJson("tenant-a", "   ", { k: 1 })).toThrow(
        CredentialVaultError
      );
      expect(() => CredentialVaultService.encryptJson("tenant:a", "ai_gateway", { k: 1 })).toThrow(
        CredentialVaultError
      );
    });

    it("rotates an encrypted envelope to a fresh IV and new active key", () => {
      const oldKey = crypto.randomBytes(32);
      const newKey = crypto.randomBytes(32);
      const secretPayload = { apiKey: "sk-proj-RotateMeSafely4321" };

      const oldEnvelope = CredentialVaultService.encryptJson("tenant-rot", "ai_gateway", secretPayload, {
        key: oldKey,
      });

      const rotatedEnvelope = CredentialVaultService.rotateSecretEnvelope(
        "tenant-rot",
        "ai_gateway",
        oldEnvelope,
        {
          previousKeys: [oldKey],
          newKey,
        }
      );

      expect(rotatedEnvelope).not.toBe(oldEnvelope);
      expect(rotatedEnvelope.split(":")[1]).not.toBe(oldEnvelope.split(":")[1]);

      // Must decrypt with newKey
      expect(
        CredentialVaultService.decryptJson("tenant-rot", "ai_gateway", rotatedEnvelope, { key: newKey })
      ).toEqual(secretPayload);

      // Must fail with oldKey alone
      expect(() =>
        CredentialVaultService.decryptJson("tenant-rot", "ai_gateway", rotatedEnvelope, { key: oldKey })
      ).toThrow(CredentialVaultError);
    });

    it("masks secrets safely revealing zero raw characters beyond the last 4", () => {
      const rawOpenAiKey = "sk-proj-VerySensitiveMiddleSegmentXYZ1234";
      const maskedDefault = CredentialVaultService.maskSecret(rawOpenAiKey);

      expect(maskedDefault).toBe("****...1234");
      expect(maskedDefault).not.toContain("VerySensitive");
      expect(maskedDefault).not.toContain("sk-proj-");

      // Optional known non-secret prefix mode still hides 100% of random key material beyond last 4
      const maskedWithPrefix = CredentialVaultService.maskSecret(rawOpenAiKey, {
        preserveKnownPrefix: true,
      });
      expect(maskedWithPrefix).toBe("sk-proj-****...1234");
      expect(maskedWithPrefix).not.toContain("VerySensitive");

      // Unknown arbitrary prefixes are NEVER exposed even with preserveKnownPrefix: true
      const maskedArbitrary = CredentialVaultService.maskSecret("mysecret-body-value-9876", {
        preserveKnownPrefix: true,
      });
      expect(maskedArbitrary).toBe("****...9876");
      expect(maskedArbitrary).not.toContain("mysecret");

      // Short secrets (<= 8 chars) must expose ZERO raw characters
      expect(CredentialVaultService.maskSecret("1234")).toBe("****");
      expect(CredentialVaultService.maskSecret("abcd5678")).toBe("****");

      // Null/undefined/empty returns empty string
      expect(CredentialVaultService.maskSecret("")).toBe("");
      expect(CredentialVaultService.maskSecret(null)).toBe("");
      expect(CredentialVaultService.maskSecret(undefined)).toBe("");
    });

    it("fails closed in production when encryption key env vars are missing or too short", () => {
      process.env.NODE_ENV = "production";
      delete process.env.SETTINGS_ENCRYPTION_KEY;
      delete process.env.ENCRYPTION_KEY;

      expect(() =>
        CredentialVaultService.encryptJson("tenant-prod", "ai_gateway", { apiKey: "secret" })
      ).toThrow(CryptoConfigurationError);

      process.env.SETTINGS_ENCRYPTION_KEY = "too-short-key";
      expect(() =>
        CredentialVaultService.encryptJson("tenant-prod", "ai_gateway", { apiKey: "secret" })
      ).toThrow(CryptoConfigurationError);
    });
  });

  // ═══════════════════════════════════════════════════════════════════
  // 2. SSRF EGRESS GUARD & CONSTANT-TIME HMAC VERIFICATION
  // ═══════════════════════════════════════════════════════════════════
  describe("SsrfGuardService — assertSafeOutboundUrl & verifyHmacSignature", () => {
    const publicDns = mockDns({
      "api.stripe.com": [{ address: "93.184.216.34", family: 4 }],
      "hooks.example.com": [
        { address: "93.184.216.34", family: 4 },
        { address: "2606:2800:220:1:248:1893:25c8:1946", family: 6 },
      ],
      "rebind-private.example.com": [
        { address: "93.184.216.34", family: 4 },
        { address: "10.0.0.5", family: 4 },
      ],
      "rebind-v6-mapped.example.com": [
        { address: "::ffff:169.254.169.254", family: 6 },
      ],
      "rebind-cgnat.example.com": [{ address: "100.64.0.10", family: 4 }],
      "rebind-ula.example.com": [{ address: "fd00:ec2::254", family: 6 }],
      "empty-dns.example.com": [],
    });

    it("allows valid public HTTPS URLs resolving to public IPv4 and IPv6 addresses", async () => {
      const res = await assertSafeOutboundUrl("https://api.stripe.com/v1/charges", {
        dnsLookup: publicDns,
      });
      expect(res.hostname).toBe("api.stripe.com");
      expect(res.resolvedAddresses).toEqual(["93.184.216.34"]);
      expect(res.url).toBe("https://api.stripe.com/v1/charges");

      const dualStack = await assertSafeOutboundUrl("https://hooks.example.com:8443/events", {
        dnsLookup: publicDns,
      });
      expect(dualStack.resolvedAddresses).toContain("93.184.216.34");
      expect(dualStack.resolvedAddresses).toContain("2606:2800:220:1:248:1893:25c8:1946");
    });

    it("enforces https: in production even when allowHttpInDev is true, and allows http: only in dev when opted in", async () => {
      await expect(
        assertSafeOutboundUrl("http://api.stripe.com/v1/charges", {
          dnsLookup: publicDns,
          allowHttpInDev: true,
          nodeEnv: "production",
        })
      ).rejects.toThrow(SsrfGuardError);

      await expect(
        assertSafeOutboundUrl("http://api.stripe.com/v1/charges", {
          dnsLookup: publicDns,
          nodeEnv: "development",
        })
      ).rejects.toThrow(SsrfGuardError);

      const devAllowed = await assertSafeOutboundUrl("http://api.stripe.com/v1/charges", {
        dnsLookup: publicDns,
        allowHttpInDev: true,
        nodeEnv: "development",
      });
      expect(devAllowed.hostname).toBe("api.stripe.com");
    });

    it("rejects loopback, localhost, RFC-1918, CGNAT, link-local, cloud metadata, and IPv6 private URLs", async () => {
      const blockedUrls = [
        "http://127.0.0.1",
        "https://127.0.0.1/admin",
        "https://127.255.255.254",
        "https://0.0.0.0:8080",
        "http://localhost",
        "https://localhost/internal",
        "https://localhost./internal",
        "https://app.localhost/api",
        "http://169.254.169.254/latest/meta-data",
        "https://169.254.169.254/latest/meta-data/iam/security-credentials/",
        "https://metadata.google.internal/computeMetadata/v1/",
        "http://10.0.0.5",
        "https://10.255.255.1/secret",
        "https://172.16.0.1",
        "https://172.31.255.254",
        "http://192.168.1.1",
        "https://192.168.0.100/router",
        "https://100.64.0.1",
        "https://100.100.100.200/latest/meta-data/",
        "http://[::1]",
        "https://[::1]:3000/api",
        "https://[::]/",
        "https://[fe80::1]/",
        "https://[fc00::1]/",
        "https://[fd00:ec2::254]/latest/meta-data",
        "https://[ff02::1]/",
        "https://redis:6379",
        "https://postgres:5432",
        "https://host.docker.internal:8000",
      ];

      for (const url of blockedUrls) {
        await expect(
          assertSafeOutboundUrl(url, {
            dnsLookup: publicDns,
            allowHttpInDev: true,
            nodeEnv: "development",
          })
        ).rejects.toThrow(SsrfGuardError);
      }
    });

    it("rejects decimal, hex, octal, short IPv4, IPv4-mapped IPv6, NAT64, and 6to4 SSRF bypass vectors", async () => {
      const bypassUrls = [
        "https://2130706433/", // decimal 127.0.0.1
        "https://2852039166/latest/meta-data", // decimal 169.254.169.254
        "https://0x7f000001/", // hex 127.0.0.1
        "https://0177.0.0.1/", // octal 127.0.0.1
        "https://127.1/", // short IPv4 127.0.0.1
        "https://[::ffff:127.0.0.1]/", // IPv4-mapped IPv6 loopback
        "https://[::ffff:169.254.169.254]/latest/meta-data", // IPv4-mapped IMDS
        "https://[::ffff:10.0.0.5]/", // IPv4-mapped RFC-1918
        "https://[0:0:0:0:0:ffff:192.168.1.1]/", // expanded IPv4-mapped
        "https://[::127.0.0.1]/", // deprecated IPv4-compatible IPv6
        "https://[64:ff9b::169.254.169.254]/", // NAT64 embedding IMDS
        "https://[2002:7f00:0001::1]/", // 6to4 embedding 127.0.0.1
      ];

      for (const url of bypassUrls) {
        await expect(
          assertSafeOutboundUrl(url, { dnsLookup: publicDns })
        ).rejects.toThrow(SsrfGuardError);
      }
    });

    it("rejects non-http(s) schemes and embedded URL credentials", async () => {
      const badSchemes = [
        "file:///etc/passwd",
        "ftp://api.stripe.com/file.txt",
        "gopher://127.0.0.1:6379/_INFO",
        "javascript:alert(1)",
        "data:text/html,<script>alert(1)</script>",
        "https://user:pass@api.stripe.com/v1/charges",
        "https://safe.com@127.0.0.1/",
        "not-a-valid-url",
        "",
      ];

      for (const url of badSchemes) {
        await expect(
          assertSafeOutboundUrl(url, {
            dnsLookup: publicDns,
            allowHttpInDev: true,
            nodeEnv: "development",
          })
        ).rejects.toThrow(SsrfGuardError);
      }
    });

    it("rejects hostnames if ANY resolved DNS record points to a private/blocked IP or DNS fails", async () => {
      await expect(
        assertSafeOutboundUrl("https://rebind-private.example.com/hook", { dnsLookup: publicDns })
      ).rejects.toThrow(SsrfGuardError);

      await expect(
        assertSafeOutboundUrl("https://rebind-v6-mapped.example.com/hook", { dnsLookup: publicDns })
      ).rejects.toThrow(SsrfGuardError);

      await expect(
        assertSafeOutboundUrl("https://rebind-cgnat.example.com/hook", { dnsLookup: publicDns })
      ).rejects.toThrow(SsrfGuardError);

      await expect(
        assertSafeOutboundUrl("https://rebind-ula.example.com/hook", { dnsLookup: publicDns })
      ).rejects.toThrow(SsrfGuardError);

      await expect(
        assertSafeOutboundUrl("https://empty-dns.example.com/hook", { dnsLookup: publicDns })
      ).rejects.toThrow(SsrfGuardError);

      await expect(
        assertSafeOutboundUrl("https://unresolvable.invalid/hook", { dnsLookup: publicDns })
      ).rejects.toThrow(SsrfGuardError);
    });

    it("allows public IPs directly adjacent to private CIDR boundaries", () => {
      expect(isBlockedIpAddress("172.15.255.254").blocked).toBe(false);
      expect(isBlockedIpAddress("172.16.0.0").blocked).toBe(true);
      expect(isBlockedIpAddress("172.31.255.255").blocked).toBe(true);
      expect(isBlockedIpAddress("172.32.0.1").blocked).toBe(false);
      expect(isBlockedIpAddress("100.63.255.255").blocked).toBe(false);
      expect(isBlockedIpAddress("100.64.0.0").blocked).toBe(true);
      expect(isBlockedIpAddress("100.127.255.255").blocked).toBe(true);
      expect(isBlockedIpAddress("100.128.0.1").blocked).toBe(false);
    });

    it("verifies valid SHA-256 and SHA-512 HMAC signatures and rejects tampered/wrong-length/malformed inputs", () => {
      const payload = JSON.stringify({ event: "invoice.paid", amount: 14900, tenantId: "t-1" });
      const secret = "whsec_live_super_secret_signing_key_2026";

      const validSha256 = computeHmacSignature(payload, secret, "sha256");
      const validSha512 = computeHmacSignature(payload, secret, "sha512");

      // Valid cases
      expect(verifyHmacSignature(payload, validSha256, secret, "sha256")).toBe(true);
      expect(verifyHmacSignature(Buffer.from(payload, "utf8"), validSha256.toUpperCase(), secret, "sha256")).toBe(
        true
      );
      expect(verifyHmacSignature(payload, `sha256=${validSha256}`, secret, "sha256")).toBe(true);
      expect(verifyHmacSignature(payload, validSha512, secret, "sha512")).toBe(true);
      expect(verifyHmacSignature(payload, `sha512=${validSha512}`, secret, "sha512")).toBe(true);

      // Tampered single character
      const flipped =
        (validSha256[0] === "a" ? "b" : "a") + validSha256.slice(1);
      expect(verifyHmacSignature(payload, flipped, secret, "sha256")).toBe(false);

      // Tampered payload
      expect(verifyHmacSignature(payload + " ", validSha256, secret, "sha256")).toBe(false);

      // Wrong secret / empty secret
      expect(verifyHmacSignature(payload, validSha256, "wrong-secret", "sha256")).toBe(false);
      expect(verifyHmacSignature(payload, validSha256, "", "sha256")).toBe(false);

      // Wrong length / trailing non-hex garbage (Guards against Node Buffer.from hex silent truncation)
      expect(verifyHmacSignature(payload, validSha256.slice(0, 62), secret, "sha256")).toBe(false);
      expect(verifyHmacSignature(payload, validSha256 + "00", secret, "sha256")).toBe(false);
      expect(verifyHmacSignature(payload, validSha256 + "ZZZZ", secret, "sha256")).toBe(false);
      expect(verifyHmacSignature(payload, "not-even-hex", secret, "sha256")).toBe(false);
      expect(verifyHmacSignature(payload, "", secret, "sha256")).toBe(false);

      // Mismatched algorithm prefix
      expect(verifyHmacSignature(payload, `sha512=${validSha256}`, secret, "sha256")).toBe(false);
      expect(verifyHmacSignature(payload, validSha256, secret, "sha512")).toBe(false);
    });
  });

  // ═══════════════════════════════════════════════════════════════════
  // 3. WIDGET EMBED & TEMPLATE HTML SANITIZER (XSS ELIMINATION)
  // ═══════════════════════════════════════════════════════════════════
  describe("HtmlSanitizerService — sanitizeWidgetEmbed, validateChatProviderConfig & sanitizeTemplateHtml", () => {
    it("validates structured Tawk.to and Crisp provider configs into safe parameterized descriptors", () => {
      const tawk = validateChatProviderConfig({
        provider: "tawkto",
        propertyId: "5f1234567890abcdef123456",
        widgetId: "default",
      });
      expect(tawk.provider).toBe("tawkto");
      expect(tawk.safeEmbedUrl).toBe("https://tawk.to/chat/5f1234567890abcdef123456/default");
      expect(tawk.cspFrameSrc).toContain("https://tawk.to");

      const crisp = sanitizeWidgetEmbed({
        provider: "crisp",
        websiteId: "550e8400-e29b-41d4-a716-446655440000",
      });
      expect(crisp.provider).toBe("crisp");
      expect(crisp.safeEmbedUrl).toBe(
        "https://go.crisp.chat/chat/embed/?website_id=550e8400-e29b-41d4-a716-446655440000"
      );
      expect(crisp.cspFrameSrc).toContain("https://go.crisp.chat");

      const intercom = validateChatProviderConfig({
        provider: "intercom",
        appId: "abc12345",
      });
      expect(intercom.provider).toBe("intercom");
      expect(intercom.safeEmbedUrl).toBe("https://widget.intercom.io/widget/abc12345");
    });

    it("rejects injection attempts inside structured provider configuration fields", () => {
      expect(() =>
        validateChatProviderConfig({
          provider: "tawkto",
          propertyId: '5f1234567890abcdef123456"><script>alert(1)</script>',
          widgetId: "default",
        })
      ).toThrow(HtmlSanitizerError);

      expect(() =>
        validateChatProviderConfig({
          provider: "crisp",
          websiteId: "javascript:alert(1)",
        })
      ).toThrow(HtmlSanitizerError);

      expect(() =>
        validateChatProviderConfig({
          provider: "unknown-chat" as any,
          websiteId: "12345",
        })
      ).toThrow(HtmlSanitizerError);
    });

    it("rejects raw script tags, inline event handlers, javascript:/data: URIs, and untrusted iframes in sanitizeWidgetEmbed", () => {
      const xssPayloads = [
        "<script>alert(1)</script>",
        '<ScRiPt src="https://evil.example/xss.js"></ScRiPt>',
        '<img src="x" onerror="alert(document.cookie)">',
        '<div onmouseover="fetch(\'https://evil.example\')">chat</div>',
        '<a href="javascript:alert(1)">Support</a>',
        '<a href="java\tscript:alert(1)">Support</a>',
        '<a href="&#106;avascript:alert(1)">Support</a>',
        '<iframe src="data:text/html,<script>alert(1)</script>"></iframe>',
        '<iframe src="https://evil.attacker.com/widget"></iframe>',
        '<iframe src="http://go.crisp.chat/chat/embed/?website_id=550e8400-e29b-41d4-a716-446655440000"></iframe>',
        '<iframe src="https://go.crisp.chat/chat/embed/?website_id=550e8400-e29b-41d4-a716-446655440000" onload="alert(1)"></iframe>',
        '<iframe src="https://go.crisp.chat/chat/embed/?website_id=550e8400-e29b-41d4-a716-446655440000" srcdoc="<script>alert(1)</script>"></iframe>',
      ];

      for (const payload of xssPayloads) {
        expect(() => sanitizeWidgetEmbed(payload)).toThrow(HtmlSanitizerError);
      }
    });

    it("allows safe allowlisted HTTPS iframe embeds in sanitizeWidgetEmbed and outputs structured descriptor", () => {
      const iframeHtml =
        '<iframe src="https://go.crisp.chat/chat/embed/?website_id=550e8400-e29b-41d4-a716-446655440000" title="Support Chat"></iframe>';

      const result = sanitizeWidgetEmbed(iframeHtml);
      expect(result.provider).toBe("crisp");
      expect(result.safeEmbedUrl).toBe(
        "https://go.crisp.chat/chat/embed/?website_id=550e8400-e29b-41d4-a716-446655440000"
      );
      expect(result.cspFrameSrc).toContain("https://go.crisp.chat");
    });

    it("strips scripts, event handlers, javascript:/data: URIs, and untrusted iframes in sanitizeTemplateHtml while preserving safe markup & allowlisted iframes", () => {
      const dirtyHtml = [
        "<h2>Welcome</h2>",
        "<p>Hello <strong>Team</strong></p>",
        "<script>alert(1)</script>",
        "<scr<script>ipt>alert(2)</script>",
        '<img src="https://cdn.example.com/logo.png" onerror="alert(3)" alt="Logo">',
        '<a href="javascript:alert(4)" onclick="steal()">Bad Link</a>',
        '<a href="&#106;avascript:alert(5)">Encoded Bad Link</a>',
        '<a href="https://masterhrms.com/docs" target="_blank">Safe Link</a>',
        '<iframe src="https://evil.example.com/phish"></iframe>',
        '<iframe src="https://tawk.to/chat/5f1234567890abcdef123456/default" onload="alert(6)" srcdoc="<script>x</script>"></iframe>',
      ].join("\n");

      const clean = sanitizeTemplateHtml(dirtyHtml);

      // Must NOT contain any XSS vectors
      expect(clean.toLowerCase()).not.toContain("<script");
      expect(clean.toLowerCase()).not.toContain("alert(");
      expect(clean.toLowerCase()).not.toContain("onerror");
      expect(clean.toLowerCase()).not.toContain("onclick");
      expect(clean.toLowerCase()).not.toContain("onload");
      expect(clean.toLowerCase()).not.toContain("javascript:");
      expect(clean.toLowerCase()).not.toContain("srcdoc");
      expect(clean.toLowerCase()).not.toContain("evil.example.com");

      // Must preserve safe structural HTML and allowlisted iframe
      expect(clean).toContain("<h2>Welcome</h2>");
      expect(clean).toContain("<strong>Team</strong>");
      expect(clean).toContain('href="https://masterhrms.com/docs"');
      expect(clean).toContain('rel="noopener noreferrer"');
      expect(clean).toContain('src="https://cdn.example.com/logo.png"');
      expect(clean).toContain('src="https://tawk.to/chat/5f1234567890abcdef123456/default"');
      expect(clean).toContain("sandbox=");
    });
  });
});
