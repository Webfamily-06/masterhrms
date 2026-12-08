import crypto from "crypto";
import dns from "dns";
import net from "net";
import { timingSafeEqualHex } from "../../lib/crypto-config";

/**
 * MASTERHRMS — SSRF Egress Guard & Webhook HMAC Verification Service
 *
 * Defends all outbound tenant-supplied HTTP integrations (webhooks, custom payment
 * gateways such as PowerTranz/BTCPay/UddoktaPay, biometric sync endpoints, OAuth
 * discovery endpoints) against Server-Side Request Forgery (SSRF) and DNS rebinding,
 * and provides constant-time HMAC signature verification via `crypto-config.ts`.
 */

export type SsrfBlockReason =
  | "INVALID_URL"
  | "PROTOCOL_NOT_ALLOWED"
  | "CREDENTIALS_NOT_ALLOWED"
  | "PORT_NOT_ALLOWED"
  | "INTERNAL_HOSTNAME_BLOCKED"
  | "HOSTNAME_NOT_ALLOWLISTED"
  | "PRIVATE_IP_BLOCKED"
  | "DNS_RESOLUTION_FAILED";

export class SsrfGuardError extends Error {
  public readonly code: SsrfBlockReason;
  public readonly statusCode = 400;

  constructor(code: SsrfBlockReason, message: string) {
    super(message);
    this.name = "SsrfGuardError";
    this.code = code;
  }
}

export interface DnsLookupAddress {
  address: string;
  family: number;
}

export type DnsLookupFn = (
  hostname: string,
  options: { all: true }
) => Promise<DnsLookupAddress[]>;

export interface SsrfGuardOptions {
  /** Allow `http:` ONLY outside production (`NODE_ENV !== "production"`). Default: `false`. */
  allowHttpInDev?: boolean;
  /** Optional override for environment check (defaults to `process.env.NODE_ENV`). */
  nodeEnv?: string;
  /** Optional explicit port allowlist (e.g., `[443, 8443]`). */
  allowedPorts?: number[];
  /** Optional strict hostname allowlist (exact match or `.suffix` subdomain match). */
  allowedHostnames?: string[];
  /** Optional injectable DNS resolver for deterministic testing. */
  dnsLookup?: DnsLookupFn;
}

export interface SafeOutboundUrlResult {
  url: string;
  parsedUrl: URL;
  hostname: string;
  resolvedAddresses: string[];
}

export type HmacAlgorithm = "sha256" | "sha512";

const MAX_URL_LENGTH = 2048;

const BLOCKED_EXACT_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata.goog",
  "metadata",
  "instance-data",
  "host.docker.internal",
  "gateway.docker.internal",
  "kubernetes.default.svc",
]);

const BLOCKED_HOSTNAME_SUFFIXES = [
  ".localhost",
  ".local",
  ".localdomain",
  ".internal",
  ".home.arpa",
  ".svc.cluster.local",
];

// ─── Mathematical IPv4 Parsing & CIDR Matching ──────────────────────

function ipv4FromOctets(a: number, b: number, c: number, d: number): number {
  return (((a & 0xff) << 24) | ((b & 0xff) << 16) | ((c & 0xff) << 8) | (d & 0xff)) >>> 0;
}

function uint32ToIpv4String(num: number): string {
  return [
    (num >>> 24) & 0xff,
    (num >>> 16) & 0xff,
    (num >>> 8) & 0xff,
    num & 0xff,
  ].join(".");
}

function parseIpv4Part(part: string): number | null {
  if (!part || part.length === 0) return null;
  if (/^0x[0-9a-f]+$/i.test(part)) {
    const val = Number.parseInt(part.slice(2), 16);
    return Number.isSafeInteger(val) && val >= 0 ? val : null;
  }
  if (/^0[0-7]+$/.test(part)) {
    const val = Number.parseInt(part, 8);
    return Number.isSafeInteger(val) && val >= 0 ? val : null;
  }
  if (/^(0|[1-9][0-9]*)$/.test(part)) {
    const val = Number.parseInt(part, 10);
    return Number.isSafeInteger(val) && val >= 0 ? val : null;
  }
  return null;
}

/**
 * Parses standard dotted-decimal IPv4 as well as legacy numeric/hex/octal/short
 * IPv4 notations (e.g., `2130706433`, `0x7f000001`, `0177.0.0.1`, `127.1`) into
 * an unsigned 32-bit integer.
 */
function parseIpv4ToUint32(raw: string): number | null {
  const ip = raw.trim();
  if (!ip) return null;

  const segments = ip.split(".");
  if (segments.length < 1 || segments.length > 4) {
    return null;
  }

  const values: number[] = [];
  for (const seg of segments) {
    const parsed = parseIpv4Part(seg);
    if (parsed === null) return null;
    values.push(parsed);
  }

  // Per WHATWG/POSIX inet_aton rules: all leading parts must fit in 8 bits,
  // and the final part fills the remaining (5 - count) * 8 bits.
  for (let i = 0; i < values.length - 1; i++) {
    if (values[i] > 0xff) return null;
  }

  const last = values[values.length - 1];
  if (values.length === 1) {
    return last <= 0xffffffff ? last >>> 0 : null;
  }
  if (values.length === 2) {
    return last <= 0xffffff ? (((values[0] << 24) | last) >>> 0) : null;
  }
  if (values.length === 3) {
    return last <= 0xffff ? (((values[0] << 24) | (values[1] << 16) | last) >>> 0) : null;
  }
  return last <= 0xff ? ipv4FromOctets(values[0], values[1], values[2], last) : null;
}

function parseDottedIpv4Strict(raw: string): number | null {
  const parts = raw.split(".");
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^(0|[1-9][0-9]{0,2})$/.test(part)) return null;
    const n = Number.parseInt(part, 10);
    if (n < 0 || n > 255) return null;
    nums.push(n);
  }
  return ipv4FromOctets(nums[0], nums[1], nums[2], nums[3]);
}

interface Ipv4BlockedRange {
  network: number;
  prefixLen: number;
  label: string;
}

const BLOCKED_IPV4_RANGES: Ipv4BlockedRange[] = [
  { network: ipv4FromOctets(0, 0, 0, 0), prefixLen: 8, label: "unspecified (0.0.0.0/8)" },
  { network: ipv4FromOctets(10, 0, 0, 0), prefixLen: 8, label: "RFC-1918 private (10.0.0.0/8)" },
  { network: ipv4FromOctets(100, 64, 0, 0), prefixLen: 10, label: "RFC-6598 CGNAT (100.64.0.0/10)" },
  { network: ipv4FromOctets(127, 0, 0, 0), prefixLen: 8, label: "loopback (127.0.0.0/8)" },
  { network: ipv4FromOctets(169, 254, 0, 0), prefixLen: 16, label: "link-local/IMDS (169.254.0.0/16)" },
  { network: ipv4FromOctets(172, 16, 0, 0), prefixLen: 12, label: "RFC-1918 private (172.16.0.0/12)" },
  { network: ipv4FromOctets(192, 0, 0, 0), prefixLen: 24, label: "IETF protocol assignment (192.0.0.0/24)" },
  { network: ipv4FromOctets(192, 0, 2, 0), prefixLen: 24, label: "TEST-NET-1 (192.0.2.0/24)" },
  { network: ipv4FromOctets(192, 88, 99, 0), prefixLen: 24, label: "6to4 relay anycast (192.88.99.0/24)" },
  { network: ipv4FromOctets(192, 168, 0, 0), prefixLen: 16, label: "RFC-1918 private (192.168.0.0/16)" },
  { network: ipv4FromOctets(198, 18, 0, 0), prefixLen: 15, label: "benchmarking (198.18.0.0/15)" },
  { network: ipv4FromOctets(198, 51, 100, 0), prefixLen: 24, label: "TEST-NET-2 (198.51.100.0/24)" },
  { network: ipv4FromOctets(203, 0, 113, 0), prefixLen: 24, label: "TEST-NET-3 (203.0.113.0/24)" },
  { network: ipv4FromOctets(224, 0, 0, 0), prefixLen: 4, label: "multicast (224.0.0.0/4)" },
  { network: ipv4FromOctets(240, 0, 0, 0), prefixLen: 4, label: "reserved/broadcast (240.0.0.0/4)" },
];

function checkIpv4Uint32Blocked(ipNum: number): { blocked: boolean; reason?: string; normalizedIp: string } {
  const normalizedIp = uint32ToIpv4String(ipNum);
  for (const range of BLOCKED_IPV4_RANGES) {
    const mask = range.prefixLen === 0 ? 0 : (~0 << (32 - range.prefixLen)) >>> 0;
    if (((ipNum & mask) >>> 0) === ((range.network & mask) >>> 0)) {
      return {
        blocked: true,
        reason: `IPv4 address ${normalizedIp} is in blocked range ${range.label}`,
        normalizedIp,
      };
    }
  }
  return { blocked: false, normalizedIp };
}

// ─── Mathematical 128-bit IPv6 Parsing & Prefix Matching ────────────

function parseIpv6ToBigInt(raw: string): { value: bigint; hasZoneId: boolean } | null {
  let ip = raw.trim();
  if (ip.startsWith("[") && ip.endsWith("]")) {
    ip = ip.slice(1, -1);
  }
  if (!ip || !ip.includes(":")) {
    return null;
  }

  let hasZoneId = false;
  const percentIdx = ip.indexOf("%");
  if (percentIdx !== -1) {
    hasZoneId = true;
    ip = ip.slice(0, percentIdx);
  }

  // Handle IPv4-embedded dotted suffix (e.g., ::ffff:127.0.0.1 or 64:ff9b::169.254.169.254)
  const lastColon = ip.lastIndexOf(":");
  if (lastColon !== -1 && ip.slice(lastColon + 1).includes(".")) {
    const v4Part = ip.slice(lastColon + 1);
    const v4Num = parseDottedIpv4Strict(v4Part);
    if (v4Num === null) return null;
    const highHex = ((v4Num >>> 16) & 0xffff).toString(16);
    const lowHex = (v4Num & 0xffff).toString(16);
    ip = `${ip.slice(0, lastColon + 1)}${highHex}:${lowHex}`;
  }

  const doubleColonParts = ip.split("::");
  if (doubleColonParts.length > 2) {
    return null;
  }

  let groups: string[];
  if (doubleColonParts.length === 2) {
    const left = doubleColonParts[0] ? doubleColonParts[0].split(":") : [];
    const right = doubleColonParts[1] ? doubleColonParts[1].split(":") : [];
    const missing = 8 - (left.length + right.length);
    if (missing <= 0) {
      return null;
    }
    groups = [...left, ...Array<string>(missing).fill("0"), ...right];
  } else {
    groups = ip.split(":");
    if (groups.length !== 8) {
      return null;
    }
  }

  let acc = 0n;
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/i.test(g)) {
      return null;
    }
    acc = (acc << 16n) | BigInt(Number.parseInt(g, 16));
  }

  return { value: acc, hasZoneId };
}

function checkIpv6BigIntBlocked(
  value: bigint,
  hasZoneId: boolean,
  originalIp: string
): { blocked: boolean; reason?: string; normalizedIp: string } {
  const normalizedIp = originalIp.trim().replace(/^\[|\]$/g, "").toLowerCase();

  if (hasZoneId) {
    return {
      blocked: true,
      reason: `Scoped IPv6 address ${normalizedIp} with zone identifier is blocked`,
      normalizedIp,
    };
  }

  // ::/96 — Unspecified (::), Loopback (::1), and deprecated IPv4-compatible (::a.b.c.d)
  if ((value >> 32n) === 0n) {
    return {
      blocked: true,
      reason: `IPv6 address ${normalizedIp} is in blocked unspecified/loopback/IPv4-compatible range (::/96)`,
      normalizedIp,
    };
  }

  // ::ffff:0:0/96 — IPv4-mapped IPv6: inspect embedded 32-bit IPv4 against full IPv4 blocklist
  if ((value >> 32n) === 0xffffn) {
    const embeddedV4 = Number(value & 0xffffffffn) >>> 0;
    const v4Check = checkIpv4Uint32Blocked(embeddedV4);
    if (v4Check.blocked) {
      return {
        blocked: true,
        reason: `IPv4-mapped IPv6 address ${normalizedIp} embeds blocked IPv4 (${v4Check.reason})`,
        normalizedIp,
      };
    }
    return { blocked: false, normalizedIp };
  }

  // ::ffff:0:0:0/96 — RFC 2765 IPv4-translated
  if ((value >> 32n) === 0xffff0000n) {
    return {
      blocked: true,
      reason: `IPv6 address ${normalizedIp} is in blocked IPv4-translated range (::ffff:0:0:0/96)`,
      normalizedIp,
    };
  }

  // 64:ff9b::/96 — RFC 6052 Well-Known NAT64 prefix: inspect embedded 32-bit IPv4
  if ((value >> 32n) === 0x0064ff9b0000000000000000n) {
    const embeddedV4 = Number(value & 0xffffffffn) >>> 0;
    const v4Check = checkIpv4Uint32Blocked(embeddedV4);
    if (v4Check.blocked) {
      return {
        blocked: true,
        reason: `NAT64 IPv6 address ${normalizedIp} embeds blocked IPv4 (${v4Check.reason})`,
        normalizedIp,
      };
    }
    return { blocked: false, normalizedIp };
  }

  // 64:ff9b:1::/48 — RFC 8215 Local-Use NAT64
  if ((value >> 80n) === 0x0064ff9b0001n) {
    return {
      blocked: true,
      reason: `IPv6 address ${normalizedIp} is in blocked local NAT64 range (64:ff9b:1::/48)`,
      normalizedIp,
    };
  }

  // 100::/64 — Discard-Only (RFC 6666)
  if ((value >> 64n) === 0x0100000000000000n) {
    return {
      blocked: true,
      reason: `IPv6 address ${normalizedIp} is in blocked discard-only range (100::/64)`,
      normalizedIp,
    };
  }

  // 2001::/32 — Teredo tunneling
  if ((value >> 96n) === 0x20010000n) {
    return {
      blocked: true,
      reason: `IPv6 address ${normalizedIp} is in blocked Teredo range (2001::/32)`,
      normalizedIp,
    };
  }

  // 2001:10::/28 and 2001:20::/28 — ORCHID / ORCHIDv2
  const top28 = value >> 100n;
  if (top28 === 0x2001001n || top28 === 0x2001002n) {
    return {
      blocked: true,
      reason: `IPv6 address ${normalizedIp} is in blocked ORCHID range`,
      normalizedIp,
    };
  }

  // 2001:db8::/32 — Documentation
  if ((value >> 96n) === 0x20010db8n) {
    return {
      blocked: true,
      reason: `IPv6 address ${normalizedIp} is in blocked documentation range (2001:db8::/32)`,
      normalizedIp,
    };
  }

  // 2002::/16 — 6to4 embeds IPv4 in bits 16..47
  if ((value >> 112n) === 0x2002n) {
    const embeddedV4 = Number((value >> 80n) & 0xffffffffn) >>> 0;
    const v4Check = checkIpv4Uint32Blocked(embeddedV4);
    if (v4Check.blocked) {
      return {
        blocked: true,
        reason: `6to4 IPv6 address ${normalizedIp} embeds blocked IPv4 (${v4Check.reason})`,
        normalizedIp,
      };
    }
    return { blocked: false, normalizedIp };
  }

  // fc00::/7 — Unique Local Address (ULA, including AWS IPv6 IMDS fd00:ec2::254)
  if ((value >> 121n) === 0x7en) {
    return {
      blocked: true,
      reason: `IPv6 address ${normalizedIp} is in blocked Unique Local range (fc00::/7)`,
      normalizedIp,
    };
  }

  // fe80::/10 — Link-Local
  if ((value >> 118n) === 0x3fan) {
    return {
      blocked: true,
      reason: `IPv6 address ${normalizedIp} is in blocked link-local range (fe80::/10)`,
      normalizedIp,
    };
  }

  // fec0::/10 — Deprecated Site-Local
  if ((value >> 118n) === 0x3fbn) {
    return {
      blocked: true,
      reason: `IPv6 address ${normalizedIp} is in blocked site-local range (fec0::/10)`,
      normalizedIp,
    };
  }

  // ff00::/8 — Multicast
  if ((value >> 120n) === 0xffn) {
    return {
      blocked: true,
      reason: `IPv6 address ${normalizedIp} is in blocked multicast range (ff00::/8)`,
      normalizedIp,
    };
  }

  return { blocked: false, normalizedIp };
}

/**
 * Mathematically evaluates whether an IPv4 or IPv6 address falls into any
 * loopback, RFC-1918 private, CGNAT, link-local/IMDS, ULA, multicast,
 * IPv4-mapped IPv6, NAT64, or reserved range.
 */
export function isBlockedIpAddress(ip: string): {
  blocked: boolean;
  reason?: string;
  normalizedIp?: string;
} {
  if (typeof ip !== "string" || ip.trim().length === 0) {
    return { blocked: true, reason: "Empty or invalid IP address" };
  }

  const trimmed = ip.trim();

  // Check IPv6 first when colon or brackets are present
  if (trimmed.includes(":") || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
    const parsedV6 = parseIpv6ToBigInt(trimmed);
    if (!parsedV6) {
      return { blocked: true, reason: `Malformed IPv6 address '${trimmed}'` };
    }
    return checkIpv6BigIntBlocked(parsedV6.value, parsedV6.hasZoneId, trimmed);
  }

  const parsedV4 = parseIpv4ToUint32(trimmed);
  if (parsedV4 !== null) {
    return checkIpv4Uint32Blocked(parsedV4);
  }

  return { blocked: true, reason: `Unrecognized IP address '${trimmed}'` };
}

const defaultDnsLookup: DnsLookupFn = async (hostname) => {
  const results = await dns.promises.lookup(hostname, { all: true, verbatim: true });
  return results.map((entry) => ({
    address: entry.address,
    family: entry.family,
  }));
};

function matchesAllowedHostname(hostname: string, allowlist: string[]): boolean {
  const normalizedHost = hostname.toLowerCase();
  for (const entry of allowlist) {
    const pattern = entry.trim().toLowerCase().replace(/\.+$/, "");
    if (!pattern) continue;
    if (pattern.startsWith("*.")) {
      const suffix = pattern.slice(1); // includes leading dot
      if (normalizedHost.endsWith(suffix) && normalizedHost.length > suffix.length) {
        return true;
      }
    } else if (normalizedHost === pattern) {
      return true;
    }
  }
  return false;
}

/**
 * Validates that a tenant-supplied outbound URL is safe to dial:
 *  - Parses strictly via WHATWG `new URL()`
 *  - Enforces `https:` (allows `http:` ONLY when `allowHttpInDev: true` AND non-production)
 *  - Rejects embedded credentials (`user:pass@host`)
 *  - Rejects internal/localhost/single-label hostnames
 *  - Resolves DNS (or evaluates IP literals directly) and rejects if ANY resolved
 *    IPv4/IPv6 record is loopback, RFC-1918, CGNAT, link-local, ULA, multicast, or IPv4-mapped private
 */
export async function assertSafeOutboundUrl(
  rawUrl: string,
  options: SsrfGuardOptions = {}
): Promise<SafeOutboundUrlResult> {
  if (typeof rawUrl !== "string") {
    throw new SsrfGuardError("INVALID_URL", "Outbound URL must be a string.");
  }

  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH || /[\x00-\x1f\x7f]/.test(trimmed)) {
    throw new SsrfGuardError("INVALID_URL", "Outbound URL is empty, too long, or contains control characters.");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new SsrfGuardError("INVALID_URL", "Outbound URL is not a valid URL.");
  }

  const isProd = (options.nodeEnv ?? process.env.NODE_ENV) === "production";
  const protocol = parsed.protocol.toLowerCase();

  if (protocol === "https:") {
    // Allowed
  } else if (protocol === "http:") {
    if (isProd || !options.allowHttpInDev) {
      throw new SsrfGuardError(
        "PROTOCOL_NOT_ALLOWED",
        "Insecure 'http:' outbound URLs are prohibited; use 'https:'."
      );
    }
  } else {
    throw new SsrfGuardError(
      "PROTOCOL_NOT_ALLOWED",
      `Outbound URL scheme '${protocol}' is prohibited.`
    );
  }

  if (parsed.username || parsed.password) {
    throw new SsrfGuardError(
      "CREDENTIALS_NOT_ALLOWED",
      "Outbound URLs must not contain embedded userinfo credentials."
    );
  }

  if (parsed.port) {
    const portNum = Number.parseInt(parsed.port, 10);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      throw new SsrfGuardError("PORT_NOT_ALLOWED", `Invalid outbound port '${parsed.port}'.`);
    }
    if (options.allowedPorts && options.allowedPorts.length > 0 && !options.allowedPorts.includes(portNum)) {
      throw new SsrfGuardError("PORT_NOT_ALLOWED", `Outbound port ${portNum} is not in allowedPorts.`);
    }
  }

  const rawHostname = parsed.hostname;
  if (!rawHostname) {
    throw new SsrfGuardError("INVALID_URL", "Outbound URL must include a hostname.");
  }

  // Unwrap IPv6 brackets and normalize trailing DNS root dots
  const isBracketedIpv6 = rawHostname.startsWith("[") && rawHostname.endsWith("]");
  const hostname = (isBracketedIpv6 ? rawHostname.slice(1, -1) : rawHostname)
    .toLowerCase()
    .replace(/\.+$/, "");

  if (!hostname) {
    throw new SsrfGuardError("INVALID_URL", "Outbound URL hostname is empty after normalization.");
  }

  if (options.allowedHostnames && options.allowedHostnames.length > 0) {
    if (!matchesAllowedHostname(hostname, options.allowedHostnames)) {
      throw new SsrfGuardError(
        "HOSTNAME_NOT_ALLOWLISTED",
        `Hostname '${hostname}' is not in the configured outbound allowlist.`
      );
    }
  }

  // Direct IP literal check (covers IPv4, IPv6, and WHATWG-canonicalized decimal/hex/octal IPs)
  const ipVersion = net.isIP(hostname);
  if (isBracketedIpv6 || ipVersion !== 0 || parseIpv4ToUint32(hostname) !== null) {
    const ipCheck = isBlockedIpAddress(hostname);
    if (ipCheck.blocked) {
      throw new SsrfGuardError(
        "PRIVATE_IP_BLOCKED",
        ipCheck.reason || `Outbound IP '${hostname}' is blocked.`
      );
    }
    return {
      url: parsed.toString(),
      parsedUrl: parsed,
      hostname,
      resolvedAddresses: [ipCheck.normalizedIp || hostname],
    };
  }

  // Block internal/localhost/reserved hostnames before DNS resolution
  if (
    BLOCKED_EXACT_HOSTNAMES.has(hostname) ||
    BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => hostname.endsWith(suffix)) ||
    !hostname.includes(".")
  ) {
    throw new SsrfGuardError(
      "INTERNAL_HOSTNAME_BLOCKED",
      `Outbound hostname '${hostname}' is blocked as an internal or reserved host.`
    );
  }

  // Resolve ALL DNS records (IPv4 + IPv6) and verify every single record is public
  const resolver = options.dnsLookup ?? defaultDnsLookup;
  let records: DnsLookupAddress[];
  try {
    records = await resolver(hostname, { all: true });
  } catch (err: any) {
    throw new SsrfGuardError(
      "DNS_RESOLUTION_FAILED",
      `Failed to resolve outbound hostname '${hostname}': ${err?.code || err?.message || "DNS error"}`
    );
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new SsrfGuardError(
      "DNS_RESOLUTION_FAILED",
      `Outbound hostname '${hostname}' resolved to zero IP addresses.`
    );
  }

  const resolvedAddresses: string[] = [];
  for (const record of records) {
    const ipCheck = isBlockedIpAddress(record.address);
    if (ipCheck.blocked) {
      throw new SsrfGuardError(
        "PRIVATE_IP_BLOCKED",
        `Outbound hostname '${hostname}' resolved to a blocked IP address: ${ipCheck.reason}`
      );
    }
    resolvedAddresses.push(ipCheck.normalizedIp || record.address);
  }

  return {
    url: parsed.toString(),
    parsedUrl: parsed,
    hostname,
    resolvedAddresses: Array.from(new Set(resolvedAddresses)),
  };
}

// ─── Constant-Time HMAC Signature Signing & Verification ────────────

const ALLOWED_HMAC_ALGORITHMS: Record<HmacAlgorithm, number> = {
  sha256: 64, // 32 bytes hex
  sha512: 128, // 64 bytes hex
};

/**
 * Computes a lowercase hex HMAC digest using SHA-256 or SHA-512.
 */
export function computeHmacSignature(
  payload: string | Buffer,
  secret: string,
  algorithm: HmacAlgorithm = "sha256"
): string {
  if (typeof secret !== "string" || secret.length === 0) {
    throw new Error("HMAC signing secret must be a non-empty string.");
  }
  if (!Object.prototype.hasOwnProperty.call(ALLOWED_HMAC_ALGORITHMS, algorithm)) {
    throw new Error(`Unsupported HMAC algorithm '${String(algorithm)}'.`);
  }
  if (typeof payload !== "string" && !Buffer.isBuffer(payload)) {
    throw new Error("HMAC payload must be a string or Buffer.");
  }

  return crypto.createHmac(algorithm, secret).update(payload).digest("hex");
}

/**
 * Verifies an inbound webhook or signed request HMAC hex signature in constant time
 * using `timingSafeEqualHex` from `server/src/lib/crypto-config.ts`.
 *
 * Accepts either raw hex (`<hex>`) or algorithm-prefixed hex (`sha256=<hex>`, `sha512=<hex>`),
 * while strictly validating full hex encoding and exact digest length before comparison to
 * avoid Node `Buffer.from(..., "hex")` silent truncation quirks.
 */
export function verifyHmacSignature(
  payload: string | Buffer,
  signatureHex: string,
  secret: string,
  algorithm: HmacAlgorithm = "sha256"
): boolean {
  if (
    (typeof payload !== "string" && !Buffer.isBuffer(payload)) ||
    typeof signatureHex !== "string" ||
    typeof secret !== "string" ||
    secret.length === 0
  ) {
    return false;
  }

  const expectedHexLength = ALLOWED_HMAC_ALGORITHMS[algorithm];
  if (!expectedHexLength) {
    return false;
  }

  const prefix = `${algorithm}=`;
  const normalizedHex = signatureHex.startsWith(prefix)
    ? signatureHex.slice(prefix.length)
    : signatureHex;

  // Strict hex + exact length check before timingSafeEqualHex
  if (
    normalizedHex.length !== expectedHexLength ||
    !/^[0-9a-f]+$/i.test(normalizedHex)
  ) {
    return false;
  }

  const expectedHex = computeHmacSignature(payload, secret, algorithm);
  return timingSafeEqualHex(normalizedHex.toLowerCase(), expectedHex);
}

export class SsrfGuardService {
  static assertSafeOutboundUrl = assertSafeOutboundUrl;
  static isBlockedIpAddress = isBlockedIpAddress;
  static computeHmacSignature = computeHmacSignature;
  static verifyHmacSignature = verifyHmacSignature;
}
