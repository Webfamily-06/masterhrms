"use client";

import { useEffect, useState, type MouseEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Sun, Moon, Monitor } from "lucide-react";

export type WorkspaceThemePreference = "light" | "dark" | "system";

function getSystemPrefersDark(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function resolveRenderedDark(pref: WorkspaceThemePreference): boolean {
  if (pref === "dark") return true;
  if (pref === "light") return false;
  return getSystemPrefersDark();
}

export function readStoredThemePreference(): WorkspaceThemePreference {
  if (typeof window === "undefined") return "dark";
  try {
    const cs = localStorage.getItem("color-scheme");
    if (cs === "light" || cs === "dark") return cs;
    const legacy = localStorage.getItem("theme");
    if (legacy === "light" || legacy === "dark") return legacy;
    if (legacy === "system") return "system";
  } catch {
    // ignore storage restriction
  }
  return "system";
}

function commitThemeDom(pref: WorkspaceThemePreference) {
  if (typeof document === "undefined") return;
  const isDark = resolveRenderedDark(pref);
  const renderedStr = isDark ? "dark" : "light";
  const root = document.documentElement;

  root.classList.toggle("dark", isDark);
  root.setAttribute("data-theme", renderedStr);
  root.setAttribute("data-theme-mode", renderedStr);
  root.setAttribute("data-theme-pref", pref);

  let meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "color-scheme";
    document.head.appendChild(meta);
  }
  meta.content = pref === "system" ? "light dark" : pref;

  try {
    if (pref === "system") {
      localStorage.removeItem("color-scheme");
      localStorage.setItem("theme", "system");
      localStorage.setItem("theme-mode", "system");
    } else {
      localStorage.setItem("color-scheme", pref);
      localStorage.setItem("theme", pref);
      localStorage.setItem("theme-mode", pref);
    }
  } catch {
    // ignore storage restriction
  }

  document.querySelectorAll(".dashboard-scope").forEach((el) => {
    el.setAttribute("data-theme", renderedStr);
    el.setAttribute("data-theme-mode", renderedStr);
  });

  window.dispatchEvent(
    new CustomEvent("theme-change", { detail: { isDark, preference: pref } })
  );
}

/**
 * Authoritative workspace Theme Switch helper with View Transitions API circular reveal
 * and graceful fallback when View Transitions or motion are disabled.
 */
export function applyWorkspaceTheme(
  pref: WorkspaceThemePreference,
  origin?: { x: number; y: number }
) {
  if (typeof document === "undefined") return;
  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { finished: Promise<void> };
  };

  if (!doc.startViewTransition || reducedMotion) {
    commitThemeDom(pref);
    return;
  }

  const root = document.documentElement;
  const x = origin?.x ?? window.innerWidth / 2;
  const y = origin?.y ?? window.innerHeight / 2;
  const maxRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  root.style.setProperty("--theme-origin-x", `${Math.round(x)}px`);
  root.style.setProperty("--theme-origin-y", `${Math.round(y)}px`);
  root.style.setProperty("--theme-reveal-radius", `${Math.ceil(maxRadius)}px`);
  root.classList.add("mh-theme-transitioning");

  try {
    const transition = doc.startViewTransition(() => {
      commitThemeDom(pref);
    });
    transition.finished.finally(() => {
      root.classList.remove("mh-theme-transitioning");
    });
  } catch {
    root.classList.remove("mh-theme-transitioning");
    commitThemeDom(pref);
  }
}

export function ThemeToggle({
  className = "",
  variant = "ghost",
  size = "icon",
  showLabel = false,
}: {
  className?: string;
  variant?: "ghost" | "outline" | "default";
  size?: "icon" | "sm" | "default";
  showLabel?: boolean;
}) {
  const reducedMotion = useReducedMotion();
  const [preference, setPreference] = useState<WorkspaceThemePreference>("dark");
  const [isDark, setIsDark] = useState(true);

  useEffect(() => {
    const initialPref = readStoredThemePreference();
    const domDark = document.documentElement.classList.contains("dark");
    setPreference(initialPref);
    setIsDark(initialPref === "system" ? domDark : resolveRenderedDark(initialPref));

    const handleThemeChange = (e: Event) => {
      const detail = (e as CustomEvent<{ isDark?: boolean; preference?: WorkspaceThemePreference }>).detail;
      if (detail?.preference) setPreference(detail.preference);
      if (typeof detail?.isDark === "boolean") {
        setIsDark(detail.isDark);
      } else {
        setIsDark(document.documentElement.classList.contains("dark"));
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === "color-scheme" || e.key === "theme") {
        const syncedPref = readStoredThemePreference();
        setPreference(syncedPref);
        commitThemeDom(syncedPref);
      }
    };

    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    const handleMediaChange = () => {
      if (readStoredThemePreference() === "system") {
        commitThemeDom("system");
      }
    };

    window.addEventListener("theme-change", handleThemeChange);
    window.addEventListener("storage", handleStorage);
    mq?.addEventListener?.("change", handleMediaChange);
    return () => {
      window.removeEventListener("theme-change", handleThemeChange);
      window.removeEventListener("storage", handleStorage);
      mq?.removeEventListener?.("change", handleMediaChange);
    };
  }, []);

  function toggleTheme(e: MouseEvent<HTMLButtonElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const origin = {
      x: e.clientX || rect.left + rect.width / 2,
      y: e.clientY || rect.top + rect.height / 2,
    };
    // Follow modern dark-mode-toggle two-state override semantics:
    // switch to the opposite of what is currently rendered; if that matches system, revert to system.
    const targetDark = !isDark;
    const systemDark = getSystemPrefersDark();
    const nextPref: WorkspaceThemePreference =
      targetDark === systemDark ? "system" : targetDark ? "dark" : "light";

    setPreference(nextPref);
    setIsDark(targetDark);
    applyWorkspaceTheme(nextPref, origin);
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={toggleTheme}
      className={`relative shrink-0 rounded-lg transition-colors hover:bg-accent overflow-hidden ${className}`}
      title={
        isDark
          ? `Switch to Light Mode${preference === "system" ? " (Following System)" : ""}`
          : `Switch to Dark Mode${preference === "system" ? " (Following System)" : ""}`
      }
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      data-testid="workspace-theme-toggle"
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={isDark ? "sun" : "moon"}
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, rotate: -65, scale: 0.6 }}
          animate={reducedMotion ? { opacity: 1 } : { opacity: 1, rotate: 0, scale: 1 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, rotate: 65, scale: 0.6 }}
          transition={
            reducedMotion
              ? { duration: 0.12 }
              : { type: "spring", stiffness: 420, damping: 24, mass: 0.7 }
          }
          className="inline-flex items-center justify-center gap-1.5"
        >
          {isDark ? (
            <Sun className="size-4 text-amber-400" />
          ) : (
            <Moon className="size-4 text-slate-700 dark:text-slate-200" />
          )}
          {showLabel && (
            <span className="text-xs font-medium">
              {preference === "system" ? "System" : isDark ? "Dark" : "Light"}
            </span>
          )}
        </motion.span>
      </AnimatePresence>
      {preference === "system" && !showLabel && (
        <span
          className="pointer-events-none absolute bottom-1 right-1 size-1.5 rounded-full bg-primary"
          aria-hidden="true"
        />
      )}
      <span className="sr-only">
        {preference === "system" ? (
          <Monitor className="size-3" />
        ) : null}
        Toggle light or dark theme
      </span>
    </Button>
  );
}
