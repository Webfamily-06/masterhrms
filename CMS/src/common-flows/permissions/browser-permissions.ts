/**
 * MasterHRMS — Web Browser Permission Adapter
 * ===========================================
 * Uses real Browser Permission APIs where supported and reports honest
 * `unsupported` states for native-only mobile permissions (never pretends granted!).
 */

export type WebPermissionId = "notifications" | "camera" | "microphone" | "location" | "gallery" | "biometrics";

export type WebPermissionState = "granted" | "denied" | "prompt" | "unsupported";

export interface WebPermissionResult {
  id: WebPermissionId;
  state: WebPermissionState;
  detail: string;
  settingsHint?: string;
}

const SETTINGS_HINT =
  "Click the lock/site-info icon in your browser address bar → Site settings to re-enable this permission.";

export async function queryWebPermission(id: WebPermissionId): Promise<WebPermissionResult> {
  if (typeof window === "undefined") {
    return { id, state: "unsupported", detail: "Browser permissions are evaluated client-side only." };
  }

  if (id === "gallery") {
    return {
      id,
      state: "unsupported",
      detail: "Web browsers use the native file picker directly — no separate photo library permission is needed.",
    };
  }

  if (id === "biometrics") {
    return {
      id,
      state: "unsupported",
      detail: "Native Face ID / Fingerprint app lock is supported on the iOS & Android mobile apps.",
    };
  }

  if (id === "notifications") {
    if (!("Notification" in window)) {
      return { id, state: "unsupported", detail: "Browser desktop notifications are not supported here." };
    }
    const p = window.Notification.permission;
    const state: WebPermissionState = p === "granted" ? "granted" : p === "denied" ? "denied" : "prompt";
    return {
      id,
      state,
      detail:
        state === "granted"
          ? "Browser notifications are enabled."
          : state === "denied"
          ? "Browser notifications are blocked."
          : "Notification permission has not been requested yet.",
      settingsHint: state === "denied" ? SETTINGS_HINT : undefined,
    };
  }

  if (id === "location") {
    if (!("geolocation" in navigator)) {
      return { id, state: "unsupported", detail: "Geolocation is not supported in this browser." };
    }
    try {
      const q = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
      if (q) {
        const st = q.state as WebPermissionState;
        return {
          id,
          state: st,
          detail:
            st === "granted"
              ? "Browser location access is enabled."
              : st === "denied"
              ? "Location access is blocked in browser settings."
              : "Location permission will be requested when punching attendance.",
          settingsHint: st === "denied" ? SETTINGS_HINT : undefined,
        };
      }
    } catch {
      // Safari does not always expose permissions.query('geolocation')
    }
    return { id, state: "prompt", detail: "Location access available on demand." };
  }

  // Camera or Microphone
  if (!navigator.mediaDevices?.getUserMedia) {
    return { id, state: "unsupported", detail: `${id === "camera" ? "Camera" : "Microphone"} access requires HTTPS and a supported browser.` };
  }
  try {
    const q = await navigator.permissions?.query({ name: id as PermissionName });
    if (q) {
      const st = q.state as WebPermissionState;
      return {
        id,
        state: st,
        detail:
          st === "granted"
            ? `${id === "camera" ? "Camera" : "Microphone"} access is enabled.`
            : st === "denied"
            ? `${id === "camera" ? "Camera" : "Microphone"} is blocked in browser settings.`
            : `${id === "camera" ? "Camera" : "Microphone"} permission will be requested when needed.`,
        settingsHint: st === "denied" ? SETTINGS_HINT : undefined,
      };
    }
  } catch {
    // Fallback
  }
  return { id, state: "prompt", detail: "Permission can be requested when starting a call or selfie capture." };
}

export async function requestWebPermission(id: WebPermissionId): Promise<WebPermissionResult> {
  if (typeof window === "undefined") {
    return { id, state: "unsupported", detail: "Client-side only." };
  }

  if (id === "gallery" || id === "biometrics") {
    return queryWebPermission(id);
  }

  if (id === "notifications") {
    if (!("Notification" in window)) return queryWebPermission(id);
    const res = await window.Notification.requestPermission();
    return {
      id,
      state: res === "granted" ? "granted" : res === "denied" ? "denied" : "prompt",
      detail: res === "granted" ? "Notifications enabled." : "Notifications were not granted.",
      settingsHint: res === "denied" ? SETTINGS_HINT : undefined,
    };
  }

  if (id === "location") {
    if (!("geolocation" in navigator)) return queryWebPermission(id);
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        () => resolve({ id, state: "granted", detail: "Location access granted." }),
        (err) =>
          resolve({
            id,
            state: err.code === 1 ? "denied" : "prompt",
            detail: err.message || "Location access denied.",
            settingsHint: err.code === 1 ? SETTINGS_HINT : undefined,
          }),
        { timeout: 8000 }
      );
    });
  }

  if (!navigator.mediaDevices?.getUserMedia) return queryWebPermission(id);
  try {
    const stream = await navigator.mediaDevices.getUserMedia(
      id === "camera" ? { video: true } : { audio: true }
    );
    stream.getTracks().forEach((t) => t.stop());
    return { id, state: "granted", detail: `${id === "camera" ? "Camera" : "Microphone"} permission granted.` };
  } catch (err: any) {
    return {
      id,
      state: "denied",
      detail: err?.message || `${id === "camera" ? "Camera" : "Microphone"} permission denied.`,
      settingsHint: SETTINGS_HINT,
    };
  }
}
