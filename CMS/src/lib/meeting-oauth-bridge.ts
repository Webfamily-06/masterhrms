export const MEETING_OAUTH_CHANNEL = "masterhrms_meeting_oauth";
export const MEETING_OAUTH_STORAGE_KEY = "masterhrms_meeting_oauth_result";

export interface MeetingOAuthBridgeResult {
  type: "MASTERHRMS_MEETING_OAUTH_RESULT";
  status: "connected" | "error";
  provider?: string;
  email?: string;
  error?: string;
  ts: number;
  nonce: string;
}

export function createMeetingOAuthResult(
  payload: Omit<MeetingOAuthBridgeResult, "type" | "ts" | "nonce">,
): MeetingOAuthBridgeResult {
  return {
    type: "MASTERHRMS_MEETING_OAUTH_RESULT",
    ...payload,
    ts: Date.now(),
    nonce: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
  };
}

export function publishMeetingOAuthResult(result: MeetingOAuthBridgeResult): void {
  if (typeof window === "undefined") return;

  try {
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel(MEETING_OAUTH_CHANNEL);
      channel.postMessage(result);
      channel.close();
    }
  } catch {}

  try {
    window.localStorage.setItem(MEETING_OAUTH_STORAGE_KEY, JSON.stringify(result));
  } catch {}

  try {
    if (window.opener && !window.opener.closed) {
      window.opener.postMessage(result, window.location.origin);
    }
  } catch {}
}

export function clearMeetingOAuthResult(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(MEETING_OAUTH_STORAGE_KEY);
  } catch {}
}

export function subscribeMeetingOAuthResult(
  onResult: (result: MeetingOAuthBridgeResult) => void,
): () => void {
  if (typeof window === "undefined") return () => {};

  const seenNonces = new Set<string>();
  const dispatch = (candidate: any) => {
    if (!candidate || candidate.type !== "MASTERHRMS_MEETING_OAUTH_RESULT") return;
    const nonce = String(candidate.nonce || candidate.ts || "");
    if (nonce && seenNonces.has(nonce)) return;
    if (nonce) seenNonces.add(nonce);
    clearMeetingOAuthResult();
    onResult(candidate as MeetingOAuthBridgeResult);
  };

  let channel: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(MEETING_OAUTH_CHANNEL);
      channel.onmessage = (evt) => dispatch(evt.data);
    }
  } catch {}

  const onStorage = (evt: StorageEvent) => {
    if (evt.key !== MEETING_OAUTH_STORAGE_KEY || !evt.newValue) return;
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
