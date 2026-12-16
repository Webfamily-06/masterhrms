'use client';

import React, { useMemo, useRef, useState, useEffect } from "react";
import { cn } from "@/lib/utils";

export interface EmailHtmlFrameProps {
  html: string;
  cidBlobMap?: Record<string, string>;
  blockExternalImages?: boolean;
  className?: string;
}

const BLOCKED_TAGS = new Set(["script", "iframe", "frame", "frameset", "object", "embed", "applet", "base"]);

function sanitizeEmailHtml(
  rawHtml: string,
  cidBlobMap: Record<string, string>,
  blockExternalImages: boolean
): { sanitizedHtml: string; hasExternalImages: boolean } {
  if (typeof window === "undefined") {
    return { sanitizedHtml: rawHtml, hasExternalImages: false };
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml || "", "text/html");
  let hasExternalImages = false;

  const elements = Array.from(doc.body?.querySelectorAll("*") || []);
  for (const el of elements) {
    const tag = el.tagName.toLowerCase();
    if (BLOCKED_TAGS.has(tag)) {
      el.remove();
      continue;
    }

    // Strip all inline event handlers and unsafe URIs
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = (attr.value || "").trim();
      if (name.startsWith("on") || name === "srcdoc") {
        el.removeAttribute(attr.name);
        continue;
      }
      if ((name === "href" || name === "src" || name === "action") && /^(javascript|vbscript|data:text\/html)/i.test(val)) {
        el.removeAttribute(attr.name);
      }
    }

    if (tag === "a") {
      el.setAttribute("target", "_blank");
      el.setAttribute("rel", "noopener noreferrer");
    }

    if (tag === "img") {
      const src = el.getAttribute("src") || "";
      if (/^cid:/i.test(src)) {
        const cidKey = src.slice(4).replace(/^<|>$/g, "").trim();
        const blobUrl = cidBlobMap[cidKey];
        if (blobUrl) {
          el.setAttribute("src", blobUrl);
        } else {
          el.setAttribute("alt", el.getAttribute("alt") || "Inline image loading...");
        }
      } else if (/^https?:/i.test(src)) {
        hasExternalImages = true;
        if (blockExternalImages) {
          el.setAttribute("data-blocked-src", src);
          el.removeAttribute("src");
          el.setAttribute("alt", el.getAttribute("alt") || "[External image hidden]");
        }
      }
      const existingStyle = el.getAttribute("style") || "";
      el.setAttribute("style", `${existingStyle}; max-width: 100%; height: auto;`);
    }
  }

  // Also preserve <style> blocks from <head> cleanly inside sandbox
  const headStyles = Array.from(doc.head?.querySelectorAll("style") || [])
    .map((s) => `<style>${s.textContent || ""}</style>`)
    .join("\n");

  const bodyHtml = doc.body?.innerHTML || "";
  const fullDocument = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <base target="_blank" />
  ${headStyles}
  <style>
    html, body {
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      font-size: 13.5px;
      line-height: 1.6;
      color: #111827;
      background: #ffffff;
      overflow-wrap: break-word;
      word-break: break-word;
    }
    img { max-width: 100%; height: auto; }
    table { max-width: 100%; }
    pre { white-space: pre-wrap; max-width: 100%; overflow-x: auto; }
    blockquote {
      margin: 8px 0;
      padding-left: 12px;
      border-left: 3px solid #e5e7eb;
      color: #4b5563;
    }
    a { color: #4f46e5; }
  </style>
</head>
<body>${bodyHtml}</body>
</html>`;

  return { sanitizedHtml: fullDocument, hasExternalImages };
}

export function EmailHtmlFrame({
  html,
  cidBlobMap = {},
  blockExternalImages = false,
  className,
}: EmailHtmlFrameProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [frameHeight, setFrameHeight] = useState<number>(220);

  const { sanitizedHtml } = useMemo(
    () => sanitizeEmailHtml(html, cidBlobMap, blockExternalImages),
    [html, cidBlobMap, blockExternalImages]
  );

  const measureHeight = () => {
    try {
      const doc = iframeRef.current?.contentDocument;
      if (!doc) return;
      doc.querySelectorAll("img").forEach((img) => {
        if (!img.complete) {
          img.addEventListener("load", measureHeight, { once: true });
        }
      });
      const bodyH = doc.body?.scrollHeight || 0;
      const docH = doc.documentElement?.scrollHeight || 0;
      const next = Math.max(160, Math.min(2400, Math.max(bodyH, docH) + 16));
      setFrameHeight(next);
    } catch {}
  };

  useEffect(() => {
    const timer = window.setTimeout(measureHeight, 120);
    return () => window.clearTimeout(timer);
  }, [sanitizedHtml]);

  return (
    <iframe
      ref={iframeRef}
      title="Email Content"
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      srcDoc={sanitizedHtml}
      onLoad={measureHeight}
      style={{ height: `${frameHeight}px` }}
      className={cn("w-full border-0 rounded-lg bg-white", className)}
    />
  );
}
