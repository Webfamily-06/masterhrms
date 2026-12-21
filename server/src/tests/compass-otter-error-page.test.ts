import { describe, it, expect } from "vitest";
import {
  prefersHtmlErrorResponse,
  renderCompassOtterErrorHtml,
} from "../lib/compass-otter-error-page";

function mockReq(overrides: {
  method?: string;
  originalUrl?: string;
  path?: string;
  accept?: string;
  xhr?: boolean;
  headers?: Record<string, string>;
}): any {
  const accept = overrides.accept ?? "";
  return {
    method: overrides.method ?? "GET",
    originalUrl: overrides.originalUrl ?? overrides.path ?? "/",
    path: overrides.path ?? "/",
    xhr: overrides.xhr ?? false,
    headers: {
      accept,
      ...(overrides.headers || {}),
    },
    accepts(types: string[]) {
      if (accept.includes("text/html") && !accept.startsWith("application/json")) {
        return types.includes("html") ? "html" : false;
      }
      return types.includes("json") ? "json" : false;
    },
  };
}

describe("Compass Otter server error HTML responder", () => {
  it("returns true only for non-API browser HTML GET requests", () => {
    const browserAccept = "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
    expect(prefersHtmlErrorResponse(mockReq({ path: "/unknown-page", accept: browserAccept }))).toBe(true);
    expect(prefersHtmlErrorResponse(mockReq({ path: "/api/unknown", accept: browserAccept }))).toBe(false);
    expect(prefersHtmlErrorResponse(mockReq({ path: "/api/v1/employees", accept: browserAccept }))).toBe(false);
    expect(prefersHtmlErrorResponse(mockReq({ path: "/health/ready", accept: browserAccept }))).toBe(false);
    expect(prefersHtmlErrorResponse(mockReq({ path: "/unknown-page", accept: "application/json" }))).toBe(false);
    expect(prefersHtmlErrorResponse(mockReq({ path: "/unknown-page", accept: "*/*" }))).toBe(false);
    expect(prefersHtmlErrorResponse(mockReq({ path: "/unknown-page", method: "POST", accept: browserAccept }))).toBe(false);
    expect(prefersHtmlErrorResponse(mockReq({ path: "/unknown-page", xhr: true, accept: browserAccept }))).toBe(false);
    expect(prefersHtmlErrorResponse(mockReq({ path: "/favicon.ico", accept: browserAccept }))).toBe(false);
  });

  it("renders Compass Otter HTML with local assets, escapes XSS, and blocks unsafe hrefs", () => {
    const html = renderCompassOtterErrorHtml({
      statusCode: 500,
      codeLabel: "500",
      headline: `<script>alert(1)</script>Off course`,
      subcopy: `Bad "input" & details`,
      ctaLabel: "Go Home",
      ctaHref: "javascript:alert(2)",
      secondaryLabel: "Support",
      secondaryHref: "mailto:support@masterhrms.com",
      requestId: "REQ-<b>123</b>",
    });

    expect(html).toContain("/assets/error-otter/otter.webp");
    expect(html).toContain("/assets/error-otter/otter-iris.webp");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;Off course");
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).not.toContain("javascript:alert(2)");
    expect(html).toContain('href="/"');
    expect(html).toContain('href="mailto:support@masterhrms.com"');
    expect(html).toContain("REQ-&lt;b&gt;123&lt;/b&gt;");
  });
});
