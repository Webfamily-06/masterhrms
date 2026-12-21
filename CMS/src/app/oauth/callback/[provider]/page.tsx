"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { CheckCircle2, AlertTriangle, Loader2, ArrowLeft } from "lucide-react";
import { api } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

function normalizeProviderKey(raw: string): string {
  const cleaned = String(raw || "").trim().toLowerCase().replace(/-/g, "_");
  if (cleaned === "google" || cleaned === "googledrive" || cleaned === "google_drive") {
    return "google_drive";
  }
  if (cleaned === "microsoft_onedrive" || cleaned === "onedrive") {
    return "onedrive";
  }
  if (cleaned === "dropbox") return "dropbox";
  if (cleaned === "box") return "box";
  return cleaned;
}

function OAuthCallbackInner() {
  const params = useParams<{ provider?: string }>();
  const searchParams = useSearchParams();
  const providerRaw = String(params?.provider || "");
  const providerKey = normalizeProviderKey(providerRaw);

  const [status, setStatus] = useState<"processing" | "success" | "error">("processing");
  const [message, setMessage] = useState("Completing secure OAuth 2.0 PKCE handshake...");
  const hasRunRef = useRef(false);

  useEffect(() => {
    if (hasRunRef.current) return;
    hasRunRef.current = true;

    const oauthError = searchParams?.get("error");
    const oauthErrorDesc = searchParams?.get("error_description");
    if (oauthError) {
      setStatus("error");
      setMessage(oauthErrorDesc || `Authorization was cancelled or denied (${oauthError}).`);
      return;
    }

    const code = searchParams?.get("code") || "";
    const state = searchParams?.get("state") || "";

    if (!providerKey || !code || !state) {
      setStatus("error");
      setMessage("Missing OAuth authorization code or signed state parameter. Please restart the connection from Knowledge Base.");
      return;
    }

    (async () => {
      try {
        await api.post(`/tenant/storage/cloud-drives/${encodeURIComponent(providerKey)}/oauth-callback`, {
          code,
          state,
        });
        setStatus("success");
        setMessage(`Successfully connected ${providerKey.replace(/_/g, " ")} and encrypted credentials in your workspace vault.`);
      } catch (err: any) {
        setStatus("error");
        setMessage(
          err?.response?.data?.error ||
            err?.message ||
            "Failed to complete cloud drive OAuth token exchange. Please retry from Knowledge Base."
        );
      }
    })();
  }, [providerKey, searchParams]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <Card className="max-w-md w-full border border-border shadow-sm">
        <CardHeader className="text-center space-y-2">
          <div className="mx-auto size-12 rounded-xl flex items-center justify-center bg-muted">
            {status === "processing" && <Loader2 className="size-6 animate-spin text-primary" />}
            {status === "success" && <CheckCircle2 className="size-6 text-emerald-600" />}
            {status === "error" && <AlertTriangle className="size-6 text-destructive" />}
          </div>
          <CardTitle className="text-base font-bold">
            {status === "processing"
              ? "Connecting Cloud Storage"
              : status === "success"
                ? "Cloud Storage Connected"
                : "Connection Failed"}
          </CardTitle>
          <CardDescription className="text-xs leading-relaxed">{message}</CardDescription>
        </CardHeader>
        <CardContent className="flex justify-center pt-2">
          <Link href="/knowledge-base">
            <Button size="sm" variant={status === "success" ? "default" : "outline"} className="gap-1.5 text-xs">
              <ArrowLeft className="size-3.5" />
              Return to Knowledge Base
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

export default function OAuthProviderCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center p-4">
          <Loader2 className="size-6 animate-spin text-primary" />
        </div>
      }
    >
      <OAuthCallbackInner />
    </Suspense>
  );
}
