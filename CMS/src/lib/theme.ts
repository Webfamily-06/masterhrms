import { useState, useEffect } from "react";

function readStoredThemePreference(): "light" | "dark" | null {
  if (typeof window === "undefined") return null;
  try {
    const scheme = localStorage.getItem("color-scheme") || localStorage.getItem("theme");
    if (scheme === "light" || scheme === "dark") return scheme;
  } catch {}
  return null;
}

/**
 * Returns whether dark mode is currently active (aligned with layout.tsx & theme-toggle.tsx — CHK-02.14).
 */
export function isDarkModeActive(): boolean {
  if (typeof window === "undefined") return false;
  const saved = readStoredThemePreference();
  if (saved === "light") return false;
  if (saved === "dark") return true;
  return document.documentElement.classList.contains("dark");
}

/**
 * React hook that dynamically observes dark / light theme mode changes across the entire app.
 */
export function useThemeMode() {
  const [isDark, setIsDark] = useState<boolean>(() => isDarkModeActive());

  useEffect(() => {
    if (typeof window === "undefined") return;

    const check = () => {
      const saved = readStoredThemePreference();
      if (saved === "light") {
        setIsDark(false);
      } else if (saved === "dark") {
        setIsDark(true);
      } else {
        setIsDark(document.documentElement.classList.contains("dark"));
      }
    };

    check();

    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains("dark"));
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "data-theme-mode"],
    });

    const handleThemeChange = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (typeof detail?.isDark === "boolean") {
        setIsDark(detail.isDark);
      } else {
        check();
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === "color-scheme" || e.key === "theme") check();
    };

    window.addEventListener("theme-change", handleThemeChange);
    window.addEventListener("storage", handleStorage);

    return () => {
      observer.disconnect();
      window.removeEventListener("theme-change", handleThemeChange);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  return { isDark };
}
