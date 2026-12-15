"use client";

import { useEffect, useState, useCallback } from "react";

export type WorkspaceProfileMode = "employee" | "hr";

const STORAGE_KEY = "hrms_profile_mode";
const CHANGE_EVENT = "hrms-profile-mode-changed";

export function getStoredProfileMode(): WorkspaceProfileMode | null {
  if (typeof window === "undefined") return null;
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === "employee" || val === "hr" ? val : null;
  } catch {
    return null;
  }
}

export function setStoredProfileMode(mode: WorkspaceProfileMode): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: mode }));
  } catch {
    // Ignore storage errors in restricted environments
  }
}

/**
 * Resolves the active UI profile mode ("employee" vs "hr") based on the current
 * route prefix first, then the user's persisted switcher preference for shared pages.
 */
export function resolveEffectiveProfileMode(
  currentPath: string,
  storedMode: WorkspaceProfileMode | null,
  canSwitchMode: boolean,
  defaultMode: WorkspaceProfileMode = "hr"
): WorkspaceProfileMode {
  if (currentPath === "/me" || currentPath.startsWith("/me/")) {
    return "employee";
  }
  if (currentPath === "/hr" || currentPath.startsWith("/hr/")) {
    return "hr";
  }
  if (!canSwitchMode) {
    return defaultMode;
  }
  return storedMode || defaultMode;
}

/**
 * Reactive hook that keeps the active Profile Mode ("employee" | "hr") synchronized
 * across Topbar, Profile Dropdown, and Sidebar components.
 */
export function useWorkspaceProfileMode(
  currentPath: string,
  canSwitchMode: boolean,
  defaultMode: WorkspaceProfileMode = "hr"
): {
  profileMode: WorkspaceProfileMode;
  setProfileMode: (mode: WorkspaceProfileMode) => void;
} {
  const [storedMode, setStoredMode] = useState<WorkspaceProfileMode | null>(() => getStoredProfileMode());

  useEffect(() => {
    const sync = () => setStoredMode(getStoredProfileMode());
    const onCustom = (e: Event) => {
      const detail = (e as CustomEvent<WorkspaceProfileMode>).detail;
      if (detail === "employee" || detail === "hr") {
        setStoredMode(detail);
      } else {
        sync();
      }
    };
    window.addEventListener("storage", sync);
    window.addEventListener(CHANGE_EVENT, onCustom);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(CHANGE_EVENT, onCustom);
    };
  }, []);

  // Automatically align stored preference when user navigates into an explicit portal prefix
  useEffect(() => {
    if (!canSwitchMode) return;
    if (currentPath === "/me" || currentPath.startsWith("/me/")) {
      if (storedMode !== "employee") {
        setStoredProfileMode("employee");
      }
    } else if (currentPath === "/hr" || currentPath.startsWith("/hr/")) {
      if (storedMode !== "hr") {
        setStoredProfileMode("hr");
      }
    }
  }, [currentPath, canSwitchMode, storedMode]);

  const setProfileMode = useCallback((mode: WorkspaceProfileMode) => {
    setStoredProfileMode(mode);
    setStoredMode(mode);
  }, []);

  const profileMode = resolveEffectiveProfileMode(currentPath, storedMode, canSwitchMode, defaultMode);
  return { profileMode, setProfileMode };
}
