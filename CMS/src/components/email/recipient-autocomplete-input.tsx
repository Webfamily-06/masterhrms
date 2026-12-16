'use client';

import React, { useState, useRef, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { X, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface AutocompleteRecipient {
  email: string;
  name: string;
  source: string;
  subtitle?: string;
}

export function RecipientAutocompleteInput({
  value,
  onChange,
  placeholder = "Type name or email address...",
  id,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  id?: string;
}) {
  const [inputValue, setInputValue] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const { data: suggestions = [] } = useQuery<AutocompleteRecipient[]>({
    queryKey: ["mail-autocomplete-recipients", inputValue.trim()],
    queryFn: async () => {
      const res = await api.get(
        `/user/email-accounts/autocomplete-recipients?q=${encodeURIComponent(inputValue.trim())}`
      );
      return Array.isArray(res?.recipients) ? res.recipients : [];
    },
    enabled: isOpen,
    staleTime: 15000,
  });

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const addRecipient = (raw: string) => {
    const cleaned = raw
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.includes("@"));
    if (cleaned.length === 0) return;
    const existingLower = new Set(value.map((v) => v.toLowerCase()));
    const next = [...value];
    for (const item of cleaned) {
      if (!existingLower.has(item.toLowerCase())) {
        next.push(item);
        existingLower.add(item.toLowerCase());
      }
    }
    onChange(next);
    setInputValue("");
    setIsOpen(false);
  };

  const removeAt = (idx: number) => {
    onChange(value.filter((_, i) => i !== idx));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === "," || (e.key === "Tab" && inputValue.trim().includes("@"))) {
      if (inputValue.trim()) {
        e.preventDefault();
        addRecipient(inputValue);
      }
    } else if (e.key === "Backspace" && !inputValue && value.length > 0) {
      e.preventDefault();
      removeAt(value.length - 1);
    } else if (e.key === "Escape") {
      setIsOpen(false);
    }
  };

  const filteredSuggestions = suggestions.filter(
    (s) => !value.some((v) => v.toLowerCase() === s.email.toLowerCase())
  );

  return (
    <div ref={containerRef} className="relative flex-1 min-w-0">
      <div
        onClick={() => inputRef.current?.focus()}
        className="flex flex-wrap items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-lg border border-input bg-background text-sm cursor-text focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-1"
      >
        {value.map((addr, i) => (
          <span
            key={`${addr}-${i}`}
            className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 text-xs font-medium max-w-[240px]"
          >
            <span className="truncate">{addr}</span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                removeAt(i);
              }}
              className="hover:text-destructive rounded-full p-0.5"
              aria-label={`Remove ${addr}`}
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        <input
          id={id}
          ref={inputRef}
          type="text"
          value={inputValue}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            const val = e.target.value;
            if (val.includes(",")) {
              addRecipient(val);
            } else {
              setInputValue(val);
              setIsOpen(true);
            }
          }}
          onBlur={() => {
            if (inputValue.trim().includes("@")) {
              addRecipient(inputValue);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={value.length === 0 ? placeholder : ""}
          className="flex-1 min-w-[80px] w-full bg-transparent outline-none text-xs placeholder:text-muted-foreground"
        />
      </div>

      {isOpen && filteredSuggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-1 z-50 rounded-xl border border-border bg-popover text-popover-foreground shadow-lg max-h-56 overflow-y-auto p-1">
          <div className="px-2 py-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
            <Users className="size-3" /> Suggested Contacts
          </div>
          {filteredSuggestions.map((s) => (
            <button
              key={s.email}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                addRecipient(s.email);
              }}
              className={cn(
                "w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-accent flex items-center justify-between gap-2 text-xs transition-colors"
              )}
            >
              <div className="min-w-0">
                <p className="font-medium text-foreground truncate">{s.name}</p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {s.email}
                  {s.subtitle ? ` • ${s.subtitle}` : ""}
                </p>
              </div>
              <Badge variant="outline" className="text-[10px] shrink-0">
                {s.source}
              </Badge>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
