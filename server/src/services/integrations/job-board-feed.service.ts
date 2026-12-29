/**
 * FIX-052 (GAP-040c): External Job Board XML Feed Generator (Indeed / LinkedIn / Naukri)
 * & Live Accounting ERP Journal Push Adapters (TallyPrime HTTP XML, Zoho Books, QuickBooks, Xero).
 *
 * Fails closed honestly when ERP target URL / OAuth token is unconfigured.
 */

function escapeXml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export interface JobBoardFeedItem {
  id: string;
  title: string;
  departmentName?: string | null;
  location?: string | null;
  employmentType?: string | null;
  description?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  currency?: string | null;
  applyUrl: string;
  postedAt: Date | string;
}

/** Builds standard Indeed / LinkedIn / Naukri compatible XML job feed */
export function buildJobBoardXmlFeed(input: {
  publisherName: string;
  publisherUrl: string;
  jobs: JobBoardFeedItem[];
}): string {
  const items = input.jobs
    .map((j) => {
      const dateStr = new Date(j.postedAt).toUTCString();
      const salary =
        j.salaryMin || j.salaryMax
          ? `${j.currency || "INR"} ${j.salaryMin || 0} - ${j.salaryMax || 0}`
          : "";
      return `  <job>
    <title><![CDATA[${String(j.title || "").replace(/\]\]>/g, "]]]]><![CDATA[>")}]]></title>
    <date>${escapeXml(dateStr)}</date>
    <referencenumber>${escapeXml(j.id)}</referencenumber>
    <url>${escapeXml(j.applyUrl)}</url>
    <company>${escapeXml(input.publisherName)}</company>
    <city>${escapeXml(j.location || "India")}</city>
    <jobtype>${escapeXml(j.employmentType || "full_time")}</jobtype>
    <category>${escapeXml(j.departmentName || "General")}</category>
    ${salary ? `<salary>${escapeXml(salary)}</salary>` : ""}
    <description><![CDATA[${String(j.description || "").replace(/\]\]>/g, "]]]]><![CDATA[>")}]]></description>
  </job>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<source>
  <publisher>${escapeXml(input.publisherName)}</publisher>
  <publisherurl>${escapeXml(input.publisherUrl)}</publisherurl>
  <lastBuildDate>${escapeXml(new Date().toUTCString())}</lastBuildDate>
${items}
</source>`;
}

export interface ErpPushResult {
  ok: boolean;
  provider: "tally_prime" | "zoho_books" | "quickbooks" | "xero";
  status: "pushed" | "unconfigured" | "failed";
  httpStatus?: number;
  error?: string;
}

/** Real HTTP XML push to TallyPrime local/VPN XML server (default port 9000) */
export async function pushTallyPrimeJournalXml(input: {
  tallyServerUrl?: string;
  tallyXmlPayload: string;
  timeoutMs?: number;
}): Promise<ErpPushResult> {
  const url = String(input.tallyServerUrl || process.env.TALLY_SERVER_URL || "").trim();
  if (!url) {
    return { ok: false, provider: "tally_prime", status: "unconfigured", error: "TALLY_SERVER_URL is not configured." };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? 10_000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/xml" },
      body: input.tallyXmlPayload,
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, provider: "tally_prime", status: "failed", httpStatus: res.status, error: `Tally HTTP ${res.status}` };
    return { ok: true, provider: "tally_prime", status: "pushed", httpStatus: res.status };
  } catch (err: any) {
    return { ok: false, provider: "tally_prime", status: "failed", error: err?.message || "Tally server unreachable." };
  } finally {
    clearTimeout(timer);
  }
}

/** Real REST journal push to Zoho Books / QuickBooks / Xero (fail-closed without OAuth token) */
export async function pushCloudAccountingJournal(input: {
  provider: "zoho_books" | "quickbooks" | "xero";
  endpointUrl?: string;
  accessToken?: string;
  payload: Record<string, unknown>;
  timeoutMs?: number;
}): Promise<ErpPushResult> {
  const url = String(input.endpointUrl || "").trim();
  const token = String(input.accessToken || "").trim();
  if (!url || !token) {
    return {
      ok: false,
      provider: input.provider,
      status: "unconfigured",
      error: `${input.provider} OAuth accessToken and endpointUrl must be configured.`,
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? 10_000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(input.payload),
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, provider: input.provider, status: "failed", httpStatus: res.status, error: `${input.provider} HTTP ${res.status}` };
    }
    return { ok: true, provider: input.provider, status: "pushed", httpStatus: res.status };
  } catch (err: any) {
    return { ok: false, provider: input.provider, status: "failed", error: err?.message || `${input.provider} push failed.` };
  } finally {
    clearTimeout(timer);
  }
}
