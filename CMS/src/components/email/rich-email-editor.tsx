'use client';

import React, { useEffect, useRef, useState } from "react";
import {
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Link2,
  Table as TableIcon,
  Image as ImageIcon,
  Type,
  Highlighter,
  Palette,
  Undo2,
  Redo2,
  Eraser,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

function sanitizeComposerHtml(raw: string): string {
  if (typeof window === "undefined") return raw;
  const doc = new DOMParser().parseFromString(raw || "", "text/html");
  const blocked = doc.body.querySelectorAll("script,iframe,object,embed,applet,form,base");
  blocked.forEach((n) => n.remove());
  doc.body.querySelectorAll("*").forEach((el) => {
    for (const attr of Array.from(el.attributes)) {
      if (attr.name.toLowerCase().startsWith("on") || /^(javascript|vbscript):/i.test(attr.value || "")) {
        el.removeAttribute(attr.name);
      }
    }
  });
  return doc.body.innerHTML;
}

export function RichEmailEditor({
  html,
  onChange,
  placeholder = "Write your message...",
  minHeight = 230,
  allowHtmlSource = false,
}: {
  html: string;
  onChange: (nextHtml: string, plainText: string) => void;
  placeholder?: string;
  minHeight?: number;
  allowHtmlSource?: boolean;
}) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const inlineImgRef = useRef<HTMLInputElement | null>(null);
  const lastEmittedHtmlRef = useRef<string>(html || "");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkOpen, setLinkOpen] = useState(false);
  const [imgOpen, setImgOpen] = useState(false);
  const [imgUrl, setImgUrl] = useState("");
  const [sourceMode, setSourceMode] = useState(false);

  useEffect(() => {
    const el = editorRef.current;
    if (!el || sourceMode) return;
    if (html === lastEmittedHtmlRef.current && el.innerHTML === html) return;
    if (el.innerHTML !== html) {
      const safe = sanitizeComposerHtml(html || "");
      el.innerHTML = safe;
      lastEmittedHtmlRef.current = safe;
    }
  }, [html, sourceMode]);

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const nextHtml = sanitizeComposerHtml(el.innerHTML);
    const plain = (el.innerText || el.textContent || "").trim();
    lastEmittedHtmlRef.current = nextHtml;
    onChange(nextHtml, plain);
  };

  const exec = (cmd: string, value?: string) => {
    editorRef.current?.focus();
    try {
      document.execCommand(cmd, false, value);
    } catch {}
    emitChange();
  };

  const insertHtmlAtCursor = (snippet: string) => {
    editorRef.current?.focus();
    try {
      document.execCommand("insertHTML", false, snippet);
    } catch {
      if (editorRef.current) editorRef.current.innerHTML += snippet;
    }
    emitChange();
  };

  const handleInsertTable = () => {
    insertHtmlAtCursor(
      `<table style="border-collapse:collapse;width:100%;margin:8px 0;font-size:13px;">
        <thead><tr>
          <th style="border:1px solid #cbd5e1;padding:6px 8px;background:#f8fafc;text-align:left;">Item</th>
          <th style="border:1px solid #cbd5e1;padding:6px 8px;background:#f8fafc;text-align:left;">Owner</th>
          <th style="border:1px solid #cbd5e1;padding:6px 8px;background:#f8fafc;text-align:left;">Status</th>
        </tr></thead>
        <tbody><tr>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;">Update</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;">Team</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;">Pending</td>
        </tr></tbody>
      </table><p><br/></p>`
    );
  };

  const handleInlineImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      toast.error("Image file must be 3 MB or smaller.");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        insertHtmlAtCursor(
          `<img src="${reader.result}" alt="${file.name.replace(/"/g, "")}" style="max-width:100%;height:auto;border-radius:8px;margin:6px 0;" />`
        );
        setImgOpen(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleInsertImageUrl = () => {
    const clean = imgUrl.trim();
    if (!/^https?:\/\//i.test(clean)) {
      toast.error("Enter a valid https:// or http:// image URL.");
      return;
    }
    insertHtmlAtCursor(
      `<img src="${clean.replace(/"/g, "&quot;")}" alt="Signature image" style="max-width:100%;height:auto;border-radius:8px;margin:6px 0;" />`
    );
    setImgUrl("");
    setImgOpen(false);
  };

  return (
    <div className="rounded-xl border border-border bg-background overflow-hidden flex flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-0.5 px-2 py-1.5 border-b border-border bg-muted/40">
        <Button aria-label="Undo" type="button" variant="ghost" size="icon" className="size-7" title="Undo" onClick={() => exec("undo")}>
          <Undo2 className="size-3.5" />
        </Button>
        <Button aria-label="Redo" type="button" variant="ghost" size="icon" className="size-7" title="Redo" onClick={() => exec("redo")}>
          <Redo2 className="size-3.5" />
        </Button>
        <span className="h-4 w-px bg-border mx-1" />
        <Button aria-label="Bold" type="button" variant="ghost" size="icon" className="size-7" title="Bold" onClick={() => exec("bold")}>
          <Bold className="size-3.5" />
        </Button>
        <Button aria-label="Italic" type="button" variant="ghost" size="icon" className="size-7" title="Italic" onClick={() => exec("italic")}>
          <Italic className="size-3.5" />
        </Button>
        <Button aria-label="Underline" type="button" variant="ghost" size="icon" className="size-7" title="Underline" onClick={() => exec("underline")}>
          <Underline className="size-3.5" />
        </Button>

        <Popover>
          <PopoverTrigger asChild>
            <Button aria-label="Font Size" type="button" variant="ghost" size="icon" className="size-7" title="Font Size">
              <Type className="size-3.5" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-36 p-1" align="start">
            {[
              { label: "Small", size: "2" },
              { label: "Normal", size: "3" },
              { label: "Large", size: "4" },
              { label: "Heading", size: "5" },
            ].map((opt) => (
              <button
                key={opt.size}
                type="button"
                onClick={() => exec("fontSize", opt.size)}
                className="w-full text-left px-2.5 py-1.5 text-xs rounded-md hover:bg-accent"
              >
                {opt.label}
              </button>
            ))}
          </PopoverContent>
        </Popover>

        <Popover>
          <PopoverTrigger asChild>
            <Button aria-label="Text Color" type="button" variant="ghost" size="icon" className="size-7" title="Text Color">
              <Palette className="size-3.5" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-40 p-2" align="start">
            <div className="grid grid-cols-5 gap-1.5">
              {["#0f172a", "#4f46e5", "#0284c7", "#059669", "#dc2626", "#d97706", "#7c3aed", "#475569", "#0ea5e9", "#16a34a"].map(
                (color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => exec("foreColor", color)}
                    className="size-5 rounded-full border border-border"
                    style={{ backgroundColor: color }}
                    aria-label={`Text color ${color}`}
                  />
                )
              )}
            </div>
          </PopoverContent>
        </Popover>

        <Popover>
          <PopoverTrigger asChild>
            <Button aria-label="Highlight Color" type="button" variant="ghost" size="icon" className="size-7" title="Highlight Color">
              <Highlighter className="size-3.5" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-40 p-2" align="start">
            <div className="grid grid-cols-5 gap-1.5">
              {["transparent", "#fef08a", "#bbf7d0", "#bae6fd", "#fecaca", "#e9d5ff"].map((bg) => (
                <button
                  key={bg}
                  type="button"
                  onClick={() => exec("hiliteColor", bg)}
                  className="size-5 rounded border border-border"
                  style={{ backgroundColor: bg === "transparent" ? "#ffffff" : bg }}
                  aria-label={`Highlight ${bg}`}
                />
              ))}
            </div>
          </PopoverContent>
        </Popover>

        <span className="h-4 w-px bg-border mx-1" />
        <Button aria-label="Bullet List" type="button" variant="ghost" size="icon" className="size-7" title="Bullet List" onClick={() => exec("insertUnorderedList")}>
          <List className="size-3.5" />
        </Button>
        <Button aria-label="Numbered List" type="button" variant="ghost" size="icon" className="size-7" title="Numbered List" onClick={() => exec("insertOrderedList")}>
          <ListOrdered className="size-3.5" />
        </Button>

        <Popover open={linkOpen} onOpenChange={setLinkOpen}>
          <PopoverTrigger asChild>
            <Button aria-label="Insert Hyperlink" type="button" variant="ghost" size="icon" className="size-7" title="Insert Hyperlink">
              <Link2 className="size-3.5" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-64 p-2.5 space-y-2" align="start">
            <p className="text-xs font-medium">Insert Link URL</p>
            <Input
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://..."
              className="h-8 text-xs"
            />
            <Button
              type="button"
              size="sm"
              className="w-full h-7 text-xs"
              onClick={() => {
                if (/^https?:\/\//i.test(linkUrl.trim())) {
                  exec("createLink", linkUrl.trim());
                }
                setLinkUrl("");
                setLinkOpen(false);
              }}
            >
              Apply Link
            </Button>
          </PopoverContent>
        </Popover>

        <Button aria-label="Insert Table" type="button" variant="ghost" size="icon" className="size-7" title="Insert Table" onClick={handleInsertTable}>
          <TableIcon className="size-3.5" />
        </Button>
        <Popover open={imgOpen} onOpenChange={setImgOpen}>
          <PopoverTrigger asChild>
            <Button aria-label="Insert Image (Upload or URL)"
              type="button"
              variant="ghost"
              size="icon"
              className="size-7"
              title="Insert Image (Upload or URL)"
            >
              <ImageIcon className="size-3.5" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-64 p-2.5 space-y-2" align="start">
            <p className="text-xs font-semibold">Insert Image</p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="w-full h-7 text-xs justify-start gap-1.5"
              onClick={() => inlineImgRef.current?.click()}
            >
              <ImageIcon className="size-3.5" /> Upload Image File (max 3 MB)
            </Button>
            <div className="space-y-1.5 pt-1 border-t border-border">
              <p className="text-[11px] text-muted-foreground">Or insert image URL</p>
              <Input
                value={imgUrl}
                onChange={(e) => setImgUrl(e.target.value)}
                placeholder="https://example.com/logo.png"
                className="h-7 text-xs"
              />
              <Button type="button" size="sm" className="w-full h-7 text-xs" onClick={handleInsertImageUrl}>
                Insert Image URL
              </Button>
            </div>
          </PopoverContent>
        </Popover>
        <input
          ref={inlineImgRef}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          className="hidden"
          onChange={handleInlineImageFile}
        />
        <Button aria-label="Clear Formatting" type="button" variant="ghost" size="icon" className="size-7" title="Clear Formatting" onClick={() => exec("removeFormat")}>
          <Eraser className="size-3.5" />
        </Button>
        {allowHtmlSource && (
          <Button
            type="button"
            variant={sourceMode ? "secondary" : "ghost"}
            size="sm"
            className="h-7 px-2 text-[11px] ml-auto font-mono"
            onClick={() => setSourceMode((v) => !v)}
          >
            {sourceMode ? "Visual" : "</> HTML"}
          </Button>
        )}
      </div>

      {/* Editable surface or raw HTML source */}
      {sourceMode ? (
        <Textarea
          value={html}
          onChange={(e) => {
            const raw = e.target.value;
            lastEmittedHtmlRef.current = raw;
            onChange(raw, raw.replace(/<[^>]+>/g, " ").trim());
          }}
          style={{ minHeight }}
          placeholder="<table>...</table> or <div>...</div>"
          className="border-0 rounded-none font-mono text-xs focus-visible:ring-0"
        />
      ) : (
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={emitChange}
          data-placeholder={placeholder}
          style={{ minHeight }}
          className={cn(
            "px-3.5 py-2.5 text-sm leading-relaxed text-foreground outline-none overflow-y-auto max-h-[420px]",
            "[&:empty]:before:content-[attr(data-placeholder)] [&:empty]:before:text-muted-foreground [&:empty]:before:pointer-events-none"
          )}
        />
      )}
    </div>
  );
}
