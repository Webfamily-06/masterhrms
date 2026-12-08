/**
 * MASTERHRMS — Widget Embed & Template HTML Sanitizer Service
 *
 * Eliminates Stored XSS across third-party live-chat widget integrations and
 * rich tenant HTML templates by:
 *  1. Converting structured chat widget provider configs (Tawk.to, Crisp, Intercom,
 *     Zendesk, Freshchat, Tidio, HubSpot) into strictly validated, parameterized
 *     embed descriptors (`{ provider, safeEmbedUrl, cspFrameSrc }`) rather than
 *     storing or rendering arbitrary raw `<script>` snippets.
 *  2. Failing closed on raw `<script>`, inline `on*=` event handlers, `srcdoc=`,
 *     `javascript:` / `vbscript:` / `data:` URIs (including entity/whitespace
 *     obfuscation), and untrusted `<iframe>` origins.
 *  3. Providing an allowlist-based HTML template sanitizer (`sanitizeTemplateHtml`)
 *     that strips dangerous elements/attributes/URIs while preserving benign
 *     formatting and allowlisted HTTPS `<iframe>` origins with strict sandboxing.
 */

export type HtmlSanitizerErrorCode =
  | "INVALID_EMBED_INPUT"
  | "UNSUPPORTED_PROVIDER"
  | "INVALID_PROVIDER_CONFIG"
  | "SCRIPT_TAG_REJECTED"
  | "EVENT_HANDLER_REJECTED"
  | "DANGEROUS_URI_REJECTED"
  | "UNSAFE_ATTRIBUTE_REJECTED"
  | "DISALLOWED_HTML_TAG"
  | "UNTRUSTED_IFRAME_ORIGIN";

export class HtmlSanitizerError extends Error {
  public readonly code: HtmlSanitizerErrorCode;
  public readonly statusCode = 400;

  constructor(code: HtmlSanitizerErrorCode, message: string) {
    super(message);
    this.name = "HtmlSanitizerError";
    this.code = code;
  }
}

export type ChatWidgetProvider =
  | "tawkto"
  | "crisp"
  | "intercom"
  | "zendesk"
  | "freshchat"
  | "tidio"
  | "hubspot";

export type ChatWidgetProviderConfig =
  | { provider: "tawkto"; propertyId: string; widgetId?: string }
  | { provider: "crisp"; websiteId: string }
  | { provider: "intercom"; appId: string }
  | { provider: "zendesk"; widgetKey: string }
  | { provider: "freshchat"; token: string; host?: string }
  | { provider: "tidio"; publicKey: string }
  | { provider: "hubspot"; portalId: string };

export interface SafeWidgetEmbedDescriptor {
  provider: ChatWidgetProvider | "iframe";
  safeEmbedUrl: string;
  cspFrameSrc: string[];
  sandboxAttributes: string[];
  params?: Record<string, string>;
}

export interface SanitizeWidgetOptions {
  /** Additional HTTPS iframe origins explicitly trusted by the caller (e.g. `https://chat.company.com`). */
  allowedIframeOrigins?: string[];
}

export interface SanitizeTemplateHtmlOptions {
  /** Whether allowlisted HTTPS iframes may be preserved in templates (default: `true`). */
  allowIframes?: boolean;
  /** Additional HTTPS iframe origins allowed beyond the built-in chat widget allowlist. */
  allowedIframeOrigins?: string[];
  /** Allow `http:` image sources in addition to `https:` (default: `false`). */
  allowHttpImages?: boolean;
}

const DEFAULT_SANDBOX_ATTRIBUTES = [
  "allow-scripts",
  "allow-same-origin",
  "allow-forms",
  "allow-popups",
];

const ORIGIN_TO_PROVIDER: Record<string, ChatWidgetProvider> = {
  "https://tawk.to": "tawkto",
  "https://embed.tawk.to": "tawkto",
  "https://go.crisp.chat": "crisp",
  "https://client.crisp.chat": "crisp",
  "https://widget.intercom.io": "intercom",
  "https://static.zdassets.com": "zendesk",
  "https://wchat.freshchat.com": "freshchat",
  "https://wchat.eu.freshchat.com": "freshchat",
  "https://wchat.in.freshchat.com": "freshchat",
  "https://wchat.au.freshchat.com": "freshchat",
  "https://code.tidio.co": "tidio",
  "https://widget-v4.tidiochat.com": "tidio",
  "https://app.hubspot.com": "hubspot",
};

const ALLOWED_FRESHCHAT_HOSTS = new Set([
  "wchat.freshchat.com",
  "wchat.eu.freshchat.com",
  "wchat.in.freshchat.com",
  "wchat.au.freshchat.com",
]);

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TAWK_PROPERTY_REGEX = /^[0-9a-f]{24}$/i;
const TAWK_WIDGET_REGEX = /^[a-z0-9_-]{4,32}$/i;
const INTERCOM_APP_REGEX = /^[a-z0-9]{6,16}$/i;
const TIDIO_KEY_REGEX = /^[a-z0-9]{24,40}$/i;
const HUBSPOT_PORTAL_REGEX = /^[0-9]{4,16}$/;

// ─── HTML Entity Decoding & Escaping Helpers ────────────────────────

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => {
      const codePoint = Number.parseInt(hex, 16);
      return Number.isFinite(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : "";
    })
    .replace(/&#([0-9]+);?/g, (_, dec: string) => {
      const codePoint = Number.parseInt(dec, 10);
      return Number.isFinite(codePoint) && codePoint > 0 && codePoint <= 0x10ffff
        ? String.fromCodePoint(codePoint)
        : "";
    })
    .replace(/&(lt|gt|amp|quot|apos|colon|tab|newline);/gi, (match, name: string) => {
      switch (name.toLowerCase()) {
        case "lt":
          return "<";
        case "gt":
          return ">";
        case "amp":
          return "&";
        case "quot":
          return '"';
        case "apos":
          return "'";
        case "colon":
          return ":";
        case "tab":
          return "\t";
        case "newline":
          return "\n";
        default:
          return match;
      }
    });
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeHtmlText(value: string): string {
  return value.replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function stripControlAndWhitespace(value: string): string {
  return value.replace(/[\x00-\x20\x7f]/g, "");
}

function containsDangerousUriScheme(rawValue: string): boolean {
  const decoded = decodeHtmlEntities(rawValue);
  const compact = stripControlAndWhitespace(decoded).toLowerCase();
  return (
    compact.includes("javascript:") ||
    compact.includes("vbscript:") ||
    compact.includes("data:") ||
    compact.includes("blob:") ||
    compact.includes("file:")
  );
}

function buildAllowedIframeOrigins(extra?: string[]): Set<string> {
  const origins = new Set<string>(Object.keys(ORIGIN_TO_PROVIDER));
  if (Array.isArray(extra)) {
    for (const candidate of extra) {
      if (typeof candidate !== "string") continue;
      try {
        const parsed = new URL(candidate.trim());
        if (parsed.protocol === "https:" && !parsed.username && !parsed.password) {
          origins.add(parsed.origin.toLowerCase());
        }
      } catch {
        // Ignore invalid origin entries
      }
    }
  }
  return origins;
}

// ─── Structured Chat Widget Provider Config Validation ───────────────

/**
 * Strictly validates a structured chat widget provider configuration and returns
 * a safe, parameterized embed descriptor (`{ provider, safeEmbedUrl, cspFrameSrc }`)
 * without ever accepting or outputting arbitrary executable `<script>` markup.
 */
export function validateChatProviderConfig(
  config: ChatWidgetProviderConfig
): SafeWidgetEmbedDescriptor {
  if (!config || typeof config !== "object" || typeof config.provider !== "string") {
    throw new HtmlSanitizerError(
      "INVALID_PROVIDER_CONFIG",
      "Chat widget configuration must be an object with a valid 'provider'."
    );
  }

  switch (config.provider) {
    case "tawkto": {
      const propertyId = typeof config.propertyId === "string" ? config.propertyId.trim() : "";
      const widgetId =
        config.widgetId === undefined
          ? "default"
          : typeof config.widgetId === "string"
            ? config.widgetId.trim()
            : "";

      if (!TAWK_PROPERTY_REGEX.test(propertyId)) {
        throw new HtmlSanitizerError(
          "INVALID_PROVIDER_CONFIG",
          "Invalid Tawk.to propertyId: must be a 24-character hexadecimal ID."
        );
      }
      if (!TAWK_WIDGET_REGEX.test(widgetId)) {
        throw new HtmlSanitizerError(
          "INVALID_PROVIDER_CONFIG",
          "Invalid Tawk.to widgetId: must be 4-32 alphanumeric/hyphen/underscore characters."
        );
      }

      return {
        provider: "tawkto",
        safeEmbedUrl: `https://tawk.to/chat/${propertyId}/${widgetId}`,
        cspFrameSrc: ["https://tawk.to", "https://embed.tawk.to"],
        sandboxAttributes: [...DEFAULT_SANDBOX_ATTRIBUTES],
        params: { propertyId, widgetId },
      };
    }

    case "crisp": {
      const websiteId = typeof config.websiteId === "string" ? config.websiteId.trim() : "";
      if (!UUID_REGEX.test(websiteId)) {
        throw new HtmlSanitizerError(
          "INVALID_PROVIDER_CONFIG",
          "Invalid Crisp websiteId: must be a valid UUID."
        );
      }

      return {
        provider: "crisp",
        safeEmbedUrl: `https://go.crisp.chat/chat/embed/?website_id=${websiteId}`,
        cspFrameSrc: ["https://go.crisp.chat", "https://client.crisp.chat"],
        sandboxAttributes: [...DEFAULT_SANDBOX_ATTRIBUTES],
        params: { websiteId },
      };
    }

    case "intercom": {
      const appId = typeof config.appId === "string" ? config.appId.trim() : "";
      if (!INTERCOM_APP_REGEX.test(appId)) {
        throw new HtmlSanitizerError(
          "INVALID_PROVIDER_CONFIG",
          "Invalid Intercom appId: must be 6-16 alphanumeric characters."
        );
      }

      return {
        provider: "intercom",
        safeEmbedUrl: `https://widget.intercom.io/widget/${appId}`,
        cspFrameSrc: ["https://widget.intercom.io"],
        sandboxAttributes: [...DEFAULT_SANDBOX_ATTRIBUTES],
        params: { appId },
      };
    }

    case "zendesk": {
      const widgetKey = typeof config.widgetKey === "string" ? config.widgetKey.trim() : "";
      if (!UUID_REGEX.test(widgetKey)) {
        throw new HtmlSanitizerError(
          "INVALID_PROVIDER_CONFIG",
          "Invalid Zendesk widgetKey: must be a valid UUID."
        );
      }

      return {
        provider: "zendesk",
        safeEmbedUrl: `https://static.zdassets.com/web_widget/latest/liveChat.html?key=${widgetKey}`,
        cspFrameSrc: ["https://static.zdassets.com"],
        sandboxAttributes: [...DEFAULT_SANDBOX_ATTRIBUTES],
        params: { widgetKey },
      };
    }

    case "freshchat": {
      const token = typeof config.token === "string" ? config.token.trim() : "";
      const host =
        config.host === undefined
          ? "wchat.freshchat.com"
          : typeof config.host === "string"
            ? config.host.trim().toLowerCase()
            : "";

      if (!UUID_REGEX.test(token)) {
        throw new HtmlSanitizerError(
          "INVALID_PROVIDER_CONFIG",
          "Invalid Freshchat token: must be a valid UUID."
        );
      }
      if (!ALLOWED_FRESHCHAT_HOSTS.has(host)) {
        throw new HtmlSanitizerError(
          "INVALID_PROVIDER_CONFIG",
          `Freshchat host '${host}' is not on the allowlist.`
        );
      }

      return {
        provider: "freshchat",
        safeEmbedUrl: `https://${host}/widget/?token=${token}`,
        cspFrameSrc: [`https://${host}`],
        sandboxAttributes: [...DEFAULT_SANDBOX_ATTRIBUTES],
        params: { token, host },
      };
    }

    case "tidio": {
      const publicKey = typeof config.publicKey === "string" ? config.publicKey.trim() : "";
      if (!TIDIO_KEY_REGEX.test(publicKey)) {
        throw new HtmlSanitizerError(
          "INVALID_PROVIDER_CONFIG",
          "Invalid Tidio publicKey: must be 24-40 alphanumeric characters."
        );
      }

      return {
        provider: "tidio",
        safeEmbedUrl: `https://code.tidio.co/${publicKey}.html`,
        cspFrameSrc: ["https://code.tidio.co", "https://widget-v4.tidiochat.com"],
        sandboxAttributes: [...DEFAULT_SANDBOX_ATTRIBUTES],
        params: { publicKey },
      };
    }

    case "hubspot": {
      const portalId = typeof config.portalId === "string" ? config.portalId.trim() : "";
      if (!HUBSPOT_PORTAL_REGEX.test(portalId)) {
        throw new HtmlSanitizerError(
          "INVALID_PROVIDER_CONFIG",
          "Invalid HubSpot portalId: must be 4-16 digits."
        );
      }

      return {
        provider: "hubspot",
        safeEmbedUrl: `https://app.hubspot.com/live-messages/${portalId}`,
        cspFrameSrc: ["https://app.hubspot.com"],
        sandboxAttributes: [...DEFAULT_SANDBOX_ATTRIBUTES],
        params: { portalId },
      };
    }

    default:
      throw new HtmlSanitizerError(
        "UNSUPPORTED_PROVIDER",
        `Unsupported chat widget provider '${String((config as any).provider)}'.`
      );
  }
}

// ─── Attribute Tokenizer (State Machine) ────────────────────────────

interface ParsedAttribute {
  name: string;
  value: string;
}

function parseTagAttributes(attrString: string): ParsedAttribute[] {
  const attrs: ParsedAttribute[] = [];
  let i = 0;
  const len = attrString.length;

  while (i < len) {
    // Skip whitespace & stray slashes
    while (i < len && /[\s/]/.test(attrString[i])) {
      i++;
    }
    if (i >= len) break;

    // Read attribute name
    const nameStart = i;
    while (i < len && !/[\s=/>"']/.test(attrString[i])) {
      i++;
    }
    const rawName = attrString.slice(nameStart, i).toLowerCase();
    if (!rawName) {
      i++;
      continue;
    }

    while (i < len && /\s/.test(attrString[i])) {
      i++;
    }

    let value = "";
    if (i < len && attrString[i] === "=") {
      i++;
      while (i < len && /\s/.test(attrString[i])) {
        i++;
      }

      if (i < len && (attrString[i] === '"' || attrString[i] === "'")) {
        const quote = attrString[i];
        i++;
        const valStart = i;
        while (i < len && attrString[i] !== quote) {
          i++;
        }
        value = attrString.slice(valStart, i);
        if (i < len && attrString[i] === quote) {
          i++;
        }
      } else {
        const valStart = i;
        while (i < len && !/[\s>]/.test(attrString[i])) {
          i++;
        }
        value = attrString.slice(valStart, i);
      }
    }

    attrs.push({ name: rawName, value });
  }

  return attrs;
}

function validateAllowlistedEmbedUrl(
  rawUrl: string,
  allowedOrigins: Set<string>
): SafeWidgetEmbedDescriptor {
  const decodedUrl = decodeHtmlEntities(rawUrl).trim();
  if (!decodedUrl || containsDangerousUriScheme(decodedUrl)) {
    throw new HtmlSanitizerError(
      "DANGEROUS_URI_REJECTED",
      "Widget embed URL uses a prohibited URI scheme."
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(decodedUrl);
  } catch {
    throw new HtmlSanitizerError("INVALID_EMBED_INPUT", "Widget embed URL is malformed.");
  }

  if (parsed.protocol !== "https:") {
    throw new HtmlSanitizerError(
      "UNTRUSTED_IFRAME_ORIGIN",
      `Widget embed URL must use 'https:' (received '${parsed.protocol}').`
    );
  }

  if (parsed.username || parsed.password) {
    throw new HtmlSanitizerError(
      "INVALID_EMBED_INPUT",
      "Widget embed URL must not contain embedded credentials."
    );
  }

  const origin = parsed.origin.toLowerCase();
  if (!allowedOrigins.has(origin)) {
    throw new HtmlSanitizerError(
      "UNTRUSTED_IFRAME_ORIGIN",
      `Widget iframe origin '${origin}' is not on the strict allowlist.`
    );
  }

  const provider = ORIGIN_TO_PROVIDER[origin] ?? "iframe";
  return {
    provider,
    safeEmbedUrl: parsed.toString(),
    cspFrameSrc: [origin],
    sandboxAttributes: [...DEFAULT_SANDBOX_ATTRIBUTES],
  };
}

/**
 * Validates and sanitizes either a structured chat provider config OR a raw widget
 * embed string (iframe snippet or HTTPS URL). Strictly rejects `<script>`, inline
 * `on*=` event handlers, `srcdoc=`, `javascript:`/`vbscript:`/`data:` URIs, and
 * untrusted iframe origins, returning `{ provider, safeEmbedUrl, cspFrameSrc }`.
 */
export function sanitizeWidgetEmbed(
  input: ChatWidgetProviderConfig | string,
  options: SanitizeWidgetOptions = {}
): SafeWidgetEmbedDescriptor {
  if (input && typeof input === "object") {
    return validateChatProviderConfig(input);
  }

  if (typeof input !== "string" || input.trim().length === 0) {
    throw new HtmlSanitizerError(
      "INVALID_EMBED_INPUT",
      "Widget embed input must be a structured provider config or non-empty embed string."
    );
  }

  const trimmed = input.trim();
  const decoded = decodeHtmlEntities(trimmed);

  // 1. Fail closed on <script> tags (raw or entity-decoded)
  if (/<\s*\/?\s*script\b/i.test(trimmed) || /<\s*\/?\s*script\b/i.test(decoded)) {
    throw new HtmlSanitizerError(
      "SCRIPT_TAG_REJECTED",
      "Raw <script> tags are strictly prohibited in widget embeds."
    );
  }

  // 2. Fail closed on inline event handlers (onerror=, onload=, onclick=, etc.)
  if (/\bon[a-z]+\s*=/i.test(trimmed) || /\bon[a-z]+\s*=/i.test(decoded)) {
    throw new HtmlSanitizerError(
      "EVENT_HANDLER_REJECTED",
      "Inline HTML event handlers (on*=) are strictly prohibited in widget embeds."
    );
  }

  // 3. Fail closed on srcdoc attribute
  if (/\bsrcdoc\s*=/i.test(trimmed) || /\bsrcdoc\s*=/i.test(decoded)) {
    throw new HtmlSanitizerError(
      "UNSAFE_ATTRIBUTE_REJECTED",
      "The iframe 'srcdoc' attribute is strictly prohibited in widget embeds."
    );
  }

  // 4. Fail closed on dangerous URI schemes (including whitespace/entity obfuscation)
  if (containsDangerousUriScheme(trimmed)) {
    throw new HtmlSanitizerError(
      "DANGEROUS_URI_REJECTED",
      "Dangerous URI schemes (javascript:, data:, vbscript:, blob:, file:) are strictly prohibited."
    );
  }

  const allowedOrigins = buildAllowedIframeOrigins(options.allowedIframeOrigins);

  // 5. Direct HTTPS URL form (no HTML tags)
  if (!trimmed.includes("<") && !trimmed.includes(">")) {
    return validateAllowlistedEmbedUrl(trimmed, allowedOrigins);
  }

  // 6. Strict single-iframe snippet form: `<iframe ...></iframe>` or `<iframe ... />`
  const iframeMatch = trimmed.match(/^<\s*iframe\b([^>]*)>(?:\s*<\s*\/\s*iframe\s*>)?$/i);
  if (!iframeMatch) {
    throw new HtmlSanitizerError(
      "DISALLOWED_HTML_TAG",
      "Only structured widget provider configs or single allowlisted HTTPS <iframe> embeds are permitted."
    );
  }

  const attrs = parseTagAttributes(iframeMatch[1]);
  let srcValue: string | null = null;

  for (const attr of attrs) {
    if (attr.name.startsWith("on")) {
      throw new HtmlSanitizerError(
        "EVENT_HANDLER_REJECTED",
        `Event handler attribute '${attr.name}' is strictly prohibited.`
      );
    }
    if (attr.name === "srcdoc") {
      throw new HtmlSanitizerError(
        "UNSAFE_ATTRIBUTE_REJECTED",
        "The 'srcdoc' attribute is strictly prohibited."
      );
    }
    if (attr.name === "src") {
      srcValue = attr.value;
    }
  }

  if (!srcValue) {
    throw new HtmlSanitizerError(
      "INVALID_EMBED_INPUT",
      "Iframe widget embed must include a valid HTTPS 'src' attribute."
    );
  }

  return validateAllowlistedEmbedUrl(srcValue, allowedOrigins);
}

// ─── Allowlist-Based Template HTML Sanitizer ────────────────────────

const DANGEROUS_CONTAINER_TAGS = [
  "script",
  "style",
  "noscript",
  "object",
  "embed",
  "applet",
  "svg",
  "math",
  "template",
  "head",
  "title",
  "textarea",
];

const ALLOWED_TEMPLATE_TAGS = new Set([
  "p",
  "br",
  "hr",
  "b",
  "i",
  "u",
  "s",
  "strong",
  "em",
  "small",
  "mark",
  "code",
  "pre",
  "blockquote",
  "span",
  "div",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "a",
  "img",
  "iframe",
]);

const VOID_TAGS = new Set(["br", "hr", "img"]);

const ALLOWED_ATTRS_BY_TAG: Record<string, Set<string>> = {
  a: new Set(["href", "title", "target", "rel"]),
  img: new Set(["src", "alt", "title", "width", "height"]),
  iframe: new Set(["src", "title", "width", "height"]),
  th: new Set(["colspan", "rowspan", "scope"]),
  td: new Set(["colspan", "rowspan"]),
};

function sanitizeHrefUrl(rawHref: string): string | null {
  const decoded = decodeHtmlEntities(rawHref).trim();
  if (!decoded) return null;

  const compact = stripControlAndWhitespace(decoded).toLowerCase();
  if (
    compact.startsWith("javascript:") ||
    compact.startsWith("vbscript:") ||
    compact.startsWith("data:") ||
    compact.startsWith("blob:") ||
    compact.startsWith("file:")
  ) {
    return null;
  }

  // Allow safe relative anchors/paths (excluding protocol-relative `//`)
  if (decoded.startsWith("#") || (decoded.startsWith("/") && !decoded.startsWith("//"))) {
    return decoded;
  }

  try {
    const parsed = new URL(decoded);
    if (parsed.protocol === "https:" || parsed.protocol === "http:" || parsed.protocol === "mailto:") {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function sanitizeImageSrcUrl(rawSrc: string, allowHttpImages: boolean): string | null {
  const decoded = decodeHtmlEntities(rawSrc).trim();
  if (!decoded || containsDangerousUriScheme(decoded)) {
    return null;
  }

  try {
    const parsed = new URL(decoded);
    if (parsed.protocol === "https:" || (allowHttpImages && parsed.protocol === "http:")) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function stripDangerousContainersFixedPoint(html: string): string {
  let current = html;
  let previous = "";
  let iterations = 0;

  while (current !== previous && iterations < 10) {
    previous = current;
    iterations++;

    // Remove HTML comments, XML processing instructions, and doctypes
    current = current
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<\?[\s\S]*?\?>/g, "")
      .replace(/<!doctype[^>]*>/gi, "");

    for (const tag of DANGEROUS_CONTAINER_TAGS) {
      // Remove paired dangerous tags along with their entire inner content
      const pairedRe = new RegExp(`<\\s*${tag}\\b[^>]*>[\\s\\S]*?<\\s*\\/\\s*${tag}\\s*>`, "gi");
      current = current.replace(pairedRe, "");

      // Remove unclosed opening dangerous tags to end of string or self-closing forms
      const selfOrOpenRe = new RegExp(`<\\s*${tag}\\b[^>]*\\/?>`, "gi");
      current = current.replace(selfOrOpenRe, "");

      // Remove stray closing dangerous tags
      const closeRe = new RegExp(`<\\s*\\/\\s*${tag}\\s*>`, "gi");
      current = current.replace(closeRe, "");
    }
  }

  return current;
}

/**
 * Sanitizes untrusted rich template HTML using a strict tag and attribute allowlist.
 * Strips `<script>`, dangerous containers, all inline `on*=` event handlers, `srcdoc`,
 * `javascript:`/`vbscript:`/`data:` URIs, and untrusted `<iframe>` tags, while preserving
 * safe structural markup and allowlisted HTTPS `<iframe>` origins with sandboxing.
 */
export function sanitizeTemplateHtml(
  rawHtml: string,
  options: SanitizeTemplateHtmlOptions = {}
): string {
  if (typeof rawHtml !== "string" || rawHtml.length === 0) {
    return "";
  }

  const allowIframes = options.allowIframes ?? true;
  const allowHttpImages = options.allowHttpImages ?? false;
  const allowedOrigins = buildAllowedIframeOrigins(options.allowedIframeOrigins);

  const stripped = stripDangerousContainersFixedPoint(rawHtml);

  const output: string[] = [];
  const iframeKeepStack: boolean[] = [];
  const tagRegex = /<\/?([a-z][a-z0-9-]*)(\s[^<>]*)?\/?>/gi;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(stripped)) !== null) {
    // Emit escaped text preceding this tag
    if (match.index > lastIndex) {
      output.push(escapeHtmlText(stripped.slice(lastIndex, match.index)));
    }
    lastIndex = tagRegex.lastIndex;

    const fullTag = match[0];
    const isClosing = fullTag.startsWith("</");
    const tagName = match[1].toLowerCase();
    const attrString = match[2] || "";

    if (!ALLOWED_TEMPLATE_TAGS.has(tagName)) {
      continue;
    }

    if (isClosing) {
      if (VOID_TAGS.has(tagName)) continue;
      if (tagName === "iframe") {
        const wasKept = iframeKeepStack.pop();
        if (wasKept) {
          output.push("</iframe>");
        }
        continue;
      }
      output.push(`</${tagName}>`);
      continue;
    }

    // Special handling for <iframe>: keep ONLY allowlisted HTTPS origins with forced sandbox
    if (tagName === "iframe") {
      if (!allowIframes) {
        iframeKeepStack.push(false);
        continue;
      }

      const attrs = parseTagAttributes(attrString);
      const srcAttr = attrs.find((a) => a.name === "src");
      if (!srcAttr) {
        iframeKeepStack.push(false);
        continue;
      }

      let descriptor: SafeWidgetEmbedDescriptor;
      try {
        descriptor = validateAllowlistedEmbedUrl(srcAttr.value, allowedOrigins);
      } catch {
        iframeKeepStack.push(false);
        continue;
      }

      const safeAttrs: string[] = [
        `src="${escapeHtmlAttr(descriptor.safeEmbedUrl)}"`,
        `sandbox="${descriptor.sandboxAttributes.join(" ")}"`,
        'referrerpolicy="no-referrer"',
      ];

      for (const attr of attrs) {
        if (attr.name === "title" && attr.value.trim()) {
          safeAttrs.push(`title="${escapeHtmlAttr(attr.value.trim())}"`);
        } else if ((attr.name === "width" || attr.name === "height") && /^\d{1,4}(px|%)?$/.test(attr.value.trim())) {
          safeAttrs.push(`${attr.name}="${escapeHtmlAttr(attr.value.trim())}"`);
        }
      }

      iframeKeepStack.push(true);
      output.push(`<iframe ${safeAttrs.join(" ")}>`);
      continue;
    }

    // Standard allowed tags: filter strictly by per-tag attribute allowlist
    const allowedAttrSet = ALLOWED_ATTRS_BY_TAG[tagName];
    const parsedAttrs = allowedAttrSet ? parseTagAttributes(attrString) : [];
    const safeAttrs: string[] = [];

    let hasValidImgSrc = false;
    let hasBlankTarget = false;

    for (const attr of parsedAttrs) {
      if (!allowedAttrSet || !allowedAttrSet.has(attr.name)) {
        continue;
      }
      if (attr.name.startsWith("on") || attr.name === "srcdoc" || attr.name === "style") {
        continue;
      }

      if (tagName === "a" && attr.name === "href") {
        const safeHref = sanitizeHrefUrl(attr.value);
        if (safeHref) {
          safeAttrs.push(`href="${escapeHtmlAttr(safeHref)}"`);
        }
        continue;
      }

      if (tagName === "a" && attr.name === "target") {
        if (attr.value.trim() === "_blank") {
          hasBlankTarget = true;
          safeAttrs.push('target="_blank"');
        }
        continue;
      }

      if (tagName === "a" && attr.name === "rel") {
        // Controlled automatically when target="_blank"
        continue;
      }

      if (tagName === "img" && attr.name === "src") {
        const safeSrc = sanitizeImageSrcUrl(attr.value, allowHttpImages);
        if (safeSrc) {
          hasValidImgSrc = true;
          safeAttrs.push(`src="${escapeHtmlAttr(safeSrc)}"`);
        }
        continue;
      }

      if ((attr.name === "width" || attr.name === "height" || attr.name === "colspan" || attr.name === "rowspan")) {
        if (/^\d{1,4}(px|%)?$/.test(attr.value.trim())) {
          safeAttrs.push(`${attr.name}="${escapeHtmlAttr(attr.value.trim())}"`);
        }
        continue;
      }

      if (attr.name === "scope") {
        const lower = attr.value.trim().toLowerCase();
        if (lower === "col" || lower === "row" || lower === "colgroup" || lower === "rowgroup") {
          safeAttrs.push(`scope="${lower}"`);
        }
        continue;
      }

      // Safe text attributes (alt, title)
      safeAttrs.push(`${attr.name}="${escapeHtmlAttr(decodeHtmlEntities(attr.value))}"`);
    }

    // Drop <img> if its src was missing or rejected
    if (tagName === "img" && !hasValidImgSrc) {
      continue;
    }

    if (tagName === "a" && hasBlankTarget) {
      safeAttrs.push('rel="noopener noreferrer"');
    }

    const attrFragment = safeAttrs.length > 0 ? ` ${safeAttrs.join(" ")}` : "";
    output.push(`<${tagName}${attrFragment}>`);
  }

  // Emit remaining trailing text escaped
  if (lastIndex < stripped.length) {
    output.push(escapeHtmlText(stripped.slice(lastIndex)));
  }

  return output.join("");
}

export class HtmlSanitizerService {
  static validateChatProviderConfig = validateChatProviderConfig;
  static sanitizeWidgetEmbed = sanitizeWidgetEmbed;
  static sanitizeTemplateHtml = sanitizeTemplateHtml;
}
