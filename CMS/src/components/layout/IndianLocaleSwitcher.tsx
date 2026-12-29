'use client';

import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Globe } from "lucide-react";
import {
  getRegisteredLanguages,
  useIndianLocale,
  type SupportedIndianLocale,
} from "@/lib/i18n/indian-locales";
import { cn } from "@/lib/utils";

/**
 * FIX-047 (GAP-037): Scalable, Registry-Driven Multilingual Language Switcher.
 * Dynamically renders all registered languages (`en`, `ta`, `hi`, `ml`, `te`, `kn`,
 * plus any future languages added to `LANGUAGE_REGISTRY`) with zero hardcoded branches.
 */
export function IndianLocaleSwitcher({ className }: { className?: string }) {
  const { locale, setLocale, activeLanguage, t } = useIndianLocale();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const languages = getRegisteredLanguages();

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, []);

  return (
    <div ref={containerRef} className={cn("relative inline-block", className)}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t("settings.selectLanguage", "Select interface language")}
        data-testid="locale-switcher-trigger"
        className="inline-flex items-center gap-2 min-h-11 px-3 py-1.5 rounded-lg border border-border bg-card text-foreground text-sm font-semibold hover:bg-muted/60 transition-colors cursor-pointer"
      >
        <Globe className="size-4 text-primary shrink-0" aria-hidden="true" />
        <span>{activeLanguage.shortLabel}</span>
        <ChevronDown className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t("settings.language", "Language")}
          data-testid="locale-switcher-menu"
          className="absolute right-0 mt-1.5 w-52 rounded-lg border border-border bg-popover text-popover-foreground shadow-lg p-1.5 z-50 space-y-0.5"
        >
          {languages.map((lang) => {
            const active = locale === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                role="option"
                aria-selected={active}
                data-testid={`locale-option-${lang.code}`}
                onClick={() => {
                  setLocale(lang.code as SupportedIndianLocale);
                  setOpen(false);
                }}
                className={cn(
                  "w-full min-h-11 px-3 py-2 rounded-md flex items-center justify-between gap-2 text-left transition-colors cursor-pointer",
                  active
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-foreground hover:bg-muted/60"
                )}
              >
                <span className="min-w-0 flex flex-col">
                  <span className="text-sm leading-tight truncate">{lang.nativeName}</span>
                  <span className="text-xs text-muted-foreground leading-tight">{lang.name}</span>
                </span>
                {active && <Check className="size-4 text-primary shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
