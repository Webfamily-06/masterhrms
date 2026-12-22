"use client";

import { useEffect, useState } from "react";

/**
 * Standard 350ms debounced value hook (CHK-02.07).
 * Prevents per-keystroke API storms across directory, payroll, attendance, and POS search inputs.
 */
export function useDebounce<T>(value: T, delayMs = 350): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
