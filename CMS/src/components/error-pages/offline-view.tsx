"use client";

import React, { useState, useEffect } from "react";
import { RefreshCw, ShoppingCart, Wifi, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { useTenantBranding } from "@/lib/useTenantBranding";
import { CompassOtterErrorShell } from "./compass-otter-error-shell";

export interface OfflineViewProps {
  onReconnected?: () => void;
}

export function OfflineView({ onReconnected }: OfflineViewProps) {
  const { branding } = useTenantBranding();
  const [isChecking, setIsChecking] = useState(false);
  const [isOnline, setIsOnline] = useState(false);

  useEffect(() => {
    setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    function handleOnline() {
      setIsOnline(true);
      toast.success("Network connection restored!");
      if (onReconnected) onReconnected();
    }
    function handleOffline() {
      setIsOnline(false);
      toast.error("Internet disconnected. Running in offline mode.");
    }

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [onReconnected]);

  function resolvePreviousRoute(): string | null {
    if (typeof window === "undefined") return null;
    try {
      const params = new URLSearchParams(window.location.search);
      const fromParam = params.get("from") || params.get("returnTo");
      if (fromParam && fromParam.startsWith("/") && !fromParam.startsWith("//") && !fromParam.startsWith("/offline")) {
        return fromParam;
      }
      const saved = window.sessionStorage.getItem("mhrms_last_online_route");
      if (saved && saved.startsWith("/") && !saved.startsWith("//") && !saved.startsWith("/offline")) {
        return saved;
      }
      if (document.referrer) {
        const refUrl = new URL(document.referrer);
        if (refUrl.origin === window.location.origin && !refUrl.pathname.startsWith("/offline")) {
          return `${refUrl.pathname}${refUrl.search}${refUrl.hash}`;
        }
      }
    } catch {
      // ignore URL / storage errors
    }
    return null;
  }

  function returnToPreviousPage() {
    if (onReconnected) {
      onReconnected();
      return;
    }
    const target = resolvePreviousRoute();
    if (target) {
      window.location.replace(target);
      return;
    }
    if (window.history.length > 1) {
      window.history.back();
      return;
    }
    window.location.replace("/");
  }

  async function checkConnection() {
    setIsChecking(true);
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);
      let ok = false;
      try {
        const res = await fetch("/api/health", { signal: controller.signal, cache: "no-store" });
        ok = res.ok;
      } catch {
        const res2 = await fetch("/api/v1/public/version-policy?platform=web", {
          signal: controller.signal,
          cache: "no-store",
        });
        ok = res2.ok;
      }
      clearTimeout(timeoutId);
      if (ok) {
        setIsOnline(true);
        toast.success("Internet connection verified! Returning to your previous page...");
        setTimeout(() => returnToPreviousPage(), 450);
        return;
      }
    } catch {
      // Still offline
    } finally {
      setIsChecking(false);
    }
    setIsOnline(false);
    toast.error("Still offline. Please check your Wi-Fi or network connection.");
  }

  return (
    <CompassOtterErrorShell
      code="OFF"
      brandName={branding?.name || "MasterHRMS"}
      brandHref="/hrm-dashboard"
      topActionLabel="Dashboard"
      topActionHref="/hrm-dashboard"
      feetYFraction={0.71}
      statusBadge={
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] font-semibold backdrop-blur-md ${
            isOnline
              ? "border-emerald-600/25 bg-emerald-50/90 text-emerald-800"
              : "border-[#C45D14]/25 bg-[#FFF4DC]/90 text-[#9B450C]"
          }`}
        >
          {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
          {isOnline ? "CONNECTION DETECTED" : "OFFLINE MODE ACTIVE"}
        </span>
      }
      headline="You're sailing offline"
      subcopy="We lost your network signal, but locally cached ERP records and offline POS registers stay ready until you reconnect."
      primaryLabel={isChecking ? "Checking Network..." : "Try Reconnecting"}
      onPrimaryClick={checkConnection}
      primaryDisabled={isChecking}
      primaryIcon={<RefreshCw className={`h-[15px] w-[15px] ${isChecking ? "animate-spin" : ""}`} />}
      secondaryAction={
        <a
          href="/pos"
          className="inline-flex h-[46px] items-center justify-center gap-2 rounded-[12px] border border-[#2A2012]/15 bg-white/80 px-4 text-[14px] font-semibold text-[#2A2012] no-underline backdrop-blur-md transition-all hover:bg-white"
        >
          <ShoppingCart className="h-4 w-4" />
          <span>Offline POS</span>
        </a>
      }
    />
  );
}
