export const MAIL_OAUTH_CHANNEL = "masterhrms_mail_oauth";
export const MAIL_OAUTH_STORAGE_KEY = "masterhrms_mail_oauth_result";

export interface MailOAuthBridgeResult {
  type: "MASTERHRMS_MAIL_OAUTH_RESULT";
  status: "success" | "error";
  provider?: string;
  email?: string;
  error?: string;
  ts: number;
  nonce: string;
}

export function createMailOAuthResult(
  payload: Omit<MailOAuthBridgeResult, "type" | "ts" | "nonce">
): MailOAuthBridgeResult {
  return {
    type: "MASTERHRMS_MAIL_OAUTH_RESULT",
    ...payload,
    ts: Date.now(),
    nonce: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
  };
}

/**
 * Broadcast OAuth completion from the external tab back to the originating MasterHRMS tab.
 * Uses BroadcastChannel + localStorage + window.opener.postMessage so COOP policies never drop the event.
 */
export function publishMailOAuthResult(result: MailOAuthBridgeResult): void {
  if (typeof window === "undefined") return;

  try {
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel(MAIL_OAUTH_CHANNEL);
      channel.postMessage(result);
      channel.close();
    }
  } catch {}

  try {
    window.localStorage.setItem(MAIL_OAUTH_STORAGE_KEY, JSON.stringify(result));
  } catch {}

  try {
    if (window.opener && !window.opener.closed) {
      window.opener.postMessage(result, window.location.origin);
    }
  } catch {}
}

export function readRecentMailOAuthResult(maxAgeMs = 120_000): MailOAuthBridgeResult | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(MAIL_OAUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MailOAuthBridgeResult;
    if (
      parsed?.type === "MASTERHRMS_MAIL_OAUTH_RESULT" &&
      typeof parsed.ts === "number" &&
      Date.now() - parsed.ts <= maxAgeMs
    ) {
      return parsed;
    }
  } catch {}
  return null;
}

export function clearMailOAuthResult(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(MAIL_OAUTH_STORAGE_KEY);
  } catch {}
}

export function subscribeMailOAuthResult(
  onResult: (result: MailOAuthBridgeResult) => void
): () => void {
  if (typeof window === "undefined") return () => {};

  const seenNonces = new Set<string>();
  const dispatch = (candidate: any) => {
    if (!candidate || candidate.type !== "MASTERHRMS_MAIL_OAUTH_RESULT") return;
    const nonce = String(candidate.nonce || candidate.ts || "");
    if (nonce && seenNonces.has(nonce)) return;
    if (nonce) seenNonces.add(nonce);
    clearMailOAuthResult();
    onResult(candidate as MailOAuthBridgeResult);
  };

  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(MAIL_OAUTH_CHANNEL);
      channel.onmessage = (evt) => dispatch(evt.data);
    }
  } catch {}

  const onStorage = (evt: StorageEvent) => {
    if (evt.key !== MAIL_OAUTH_STORAGE_KEY || !evt.newValue) return;
    try {
      dispatch(JSON.parse(evt.newValue));
    } catch {}
  };

  const onMessage = (evt: MessageEvent) => {
    if (evt.origin !== window.location.origin) return;
    dispatch(evt.data);
  };

  window.addEventListener("storage", onStorage);
  window.addEventListener("message", onMessage);

  return () => {
    try {
      channel?.close();
    } catch {}
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("message", onMessage);
  };
}
