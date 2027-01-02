'use client';

import React, { useState, useEffect } from "react";
import { WifiOff, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

import { useOfflineQueue } from "@/hooks/web-apis";

export function OfflineBanner() {
  const [isOffline, setIsOffline] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [checking, setChecking] = useState(false);
  const { queueCount, isReplaying, replay } = useOfflineQueue();

  useEffect(() => {
    if ((typeof navigator !== "undefined" && !navigator.onLine) || Boolean((window as any).__MHRMS_OFFLINE__)) {
      setIsOffline(true);
    }
    function onOnline() {
      (window as any).__MHRMS_OFFLINE__ = false;
      setIsOffline(false);
      setDismissed(false);
    }
    function onOffline() {
      (window as any).__MHRMS_OFFLINE__ = true;
      setIsOffline(true);
      setDismissed(false);
    }

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("network:offline", onOffline);

    function onAuthError(e: any) {
      toast.error(e.detail?.error || "Offline sync halted: Session expired or unauthorized. Please log in.");
    }
    function onSessionInvalidated(e: any) {
      toast.warning(`Session changed: ${e.detail?.quarantinedCount || 0} offline action(s) quarantined for security.`);
    }
    function onPermanentError(e: any) {
      toast.error(e.detail?.error || "An offline action failed permanent validation.");
    }

    window.addEventListener("hrms:offline-queue-auth-error", onAuthError);
    window.addEventListener("hrms:offline-queue-session-invalidated", onSessionInvalidated);
    window.addEventListener("hrms:offline-queue-permanent-error", onPermanentError);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("network:offline", onOffline);
      window.removeEventListener("hrms:offline-queue-auth-error", onAuthError);
      window.removeEventListener("hrms:offline-queue-session-invalidated", onSessionInvalidated);
      window.removeEventListener("hrms:offline-queue-permanent-error", onPermanentError);
    };
  }, []);

  if (!isOffline || dismissed) return null;

  async function handleRetry() {
    setChecking(true);
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (res.ok) {
        (window as any).__MHRMS_OFFLINE__ = false;
        setIsOffline(false);
        if (queueCount > 0) {
          await replay();
        }
        toast.success("Connected to server successfully!");
        return;
      }
    } catch {
      toast.error("Still unable to reach server. Check network connection.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-0 left-0 right-0 z-50 bg-amber-500 text-amber-950 px-4 py-2 text-xs font-medium shadow-md flex items-center justify-between transition-transform duration-300"
    >
      <div className="flex items-center gap-2 max-w-4xl mx-auto flex-1">
        <WifiOff className="size-4 shrink-0 animate-pulse text-amber-900" />
        <span>
          <strong>Offline Mode Active:</strong> You are currently disconnected from the server.
          {queueCount > 0 ? (
            <span className="ml-1 bg-amber-600/30 text-amber-950 font-bold px-1.5 py-0.5 rounded">
              {queueCount} mutation{queueCount > 1 ? "s" : ""} queued locally
            </span>
          ) : (
            " Changes are queued locally and will automatically sync when connection returns."
          )}
          {isReplaying && <span className="ml-1 font-bold animate-pulse text-amber-900"> (Syncing now...)</span>}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={handleRetry}
          disabled={checking}
          className="min-h-11 px-4 text-sm bg-amber-600 hover:bg-amber-700 text-white border-transparent gap-1"
        >
          <RefreshCw className={`size-3 ${checking ? "animate-spin" : ""}`} />
          Retry
        </Button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss offline banner"
          className="min-h-11 min-w-11 inline-flex items-center justify-center p-1 hover:bg-amber-600/20 rounded transition-colors text-amber-900"
          title="Dismiss banner"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
}
