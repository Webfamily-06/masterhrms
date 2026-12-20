/**
 * Pure, React-Native-free contract, parsing, and status helpers shared across
 * mobile screens/panels and directly unit-tested with `node --test`.
 */

export function asRecordList(
  obj: Record<string, unknown> | null | undefined,
  keys: readonly string[]
): Record<string, unknown>[] {
  if (!obj || typeof obj !== 'object') return [];
  for (const key of keys) {
    const val = obj[key];
    if (Array.isArray(val)) {
      return val.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
    }
  }
  return [];
}

/**
 * Extracts a clean email address from a header such as `"Jane Doe <jane@acme.com>"`,
 * `<jane@acme.com>`, or `"jane@acme.com"`.
 */
export function extractEmailAddress(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const angleMatch = /<([^<>\s@]+@[^<>\s@]+\.[^<>\s@]+)>/.exec(trimmed);
  if (angleMatch?.[1]) {
    return angleMatch[1].trim();
  }

  const bareMatch = /([^\s<>,;"']+@[^\s<>,;"']+\.[^\s<>,;"']+)/.exec(trimmed);
  if (bareMatch?.[1]) {
    return bareMatch[1].trim();
  }

  return trimmed;
}

const NAMED_HTML_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  rsquo: "'",
  lsquo: "'",
  rdquo: '"',
  ldquo: '"',
  ndash: '–',
  mdash: '—',
  hellip: '…',
};

function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (full, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith('#x')) {
      const code = Number.parseInt(lower.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : full;
    }
    if (lower.startsWith('#')) {
      const code = Number.parseInt(lower.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : full;
    }
    return NAMED_HTML_ENTITIES[lower] ?? full;
  });
}

/**
 * Converts an HTML email body into clean, readable plain text when the message
 * lacks a `text/plain` MIME part.
 */
export function htmlToReadableText(html: unknown): string {
  if (typeof html !== 'string' || !html.trim()) return '';

  const withoutHidden = html
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, ' ')
    .replace(/<object\b[^>]*>[\s\S]*?<\/object>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  const withLineBreaks = withoutHidden
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|section|article|header|footer|h[1-6]|tr|blockquote)>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '\n• ')
    .replace(/<\/li>/gi, '')
    .replace(/<hr\s*\/?>/gi, '\n---\n');

  const stripped = decodeHtmlEntities(withLineBreaks.replace(/<[^>]+>/g, ''));

  return stripped
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function resolveMailBodyText(message: {
  text?: unknown;
  bodyText?: unknown;
  html?: unknown;
  bodyHtml?: unknown;
  snippet?: unknown;
}): string {
  const plainCandidates = [message.text, message.bodyText];
  for (const candidate of plainCandidates) {
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }

  const htmlCandidates = [message.html, message.bodyHtml];
  for (const candidate of htmlCandidates) {
    const rendered = htmlToReadableText(candidate);
    if (rendered) return rendered;
  }

  if (typeof message.snippet === 'string' && message.snippet.trim()) {
    return message.snippet.trim();
  }

  return '';
}

/**
 * Backend `engagement-suite.routes.ts` creates redemptions in status `'requested'`
 * and allows HR to fulfill/reject only while status === `'requested'`.
 */
export function canFulfillEngagementRedemption(status: unknown): boolean {
  const normalized = String(status ?? '').trim().toLowerCase();
  return normalized === 'requested';
}

/**
 * Backend `benefits-admin.routes.ts` marks open claims as `'submitted'` or `'under_review'`.
 */
export function canReviewBenefitClaim(status: unknown): boolean {
  const normalized = String(status ?? '').trim().toLowerCase();
  return normalized === 'submitted' || normalized === 'under_review';
}

export type HrMeetingMode = 'in_person' | 'online' | 'hybrid';

export const SUPPORTED_CONFERENCING_PROVIDERS = [
  'zoom',
  'google-meet',
  'microsoft-teams',
  'zoho-meeting',
] as const;

export type SupportedConferencingProvider = (typeof SUPPORTED_CONFERENCING_PROVIDERS)[number];

export function resolveMeetingProviderForMode(
  mode: HrMeetingMode,
  providerId?: string | null
): SupportedConferencingProvider | null {
  if (mode === 'in_person') return null;
  if (
    providerId &&
    (SUPPORTED_CONFERENCING_PROVIDERS as readonly string[]).includes(providerId)
  ) {
    return providerId as SupportedConferencingProvider;
  }
  return null;
}

/**
 * Normalizes a Helpdesk ticket stage move response / status key for `PUT /api/helpdesk/tickets/:id/status`.
 */
export function normalizeHelpdeskStatus(status: unknown): string {
  const s = String(status ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (!s) return 'open';
  if (s === 'in_progress' || s === 'inprogress' || s === 'working' || s === 'assigned') {
    return 'in_progress';
  }
  if (s === 'on_hold' || s === 'onhold' || s === 'hold') {
    return 'on_hold';
  }
  if (s === 'awaiting_customer' || s === 'waiting_on_customer' || s === 'pending_customer') {
    return 'awaiting_customer';
  }
  if (s === 'resolved' || s === 'done' || s === 'completed') {
    return 'resolved';
  }
  if (s === 'closed' || s === 'cancelled' || s === 'canceled') {
    return 'closed';
  }
  return s;
}
