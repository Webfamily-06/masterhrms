'use client';

import React, { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export type SocialProviderId = "google" | "facebook" | "linkedin" | "apple";

interface LinkedOAuthAccount {
  id: string;
  provider: string;
  providerAccountId: string;
  providerEmail?: string | null;
  providerName?: string | null;
  providerAvatarUrl?: string | null;
  linkedAt: string;
  lastLoginAt?: string | null;
}

interface ProviderStatus {
  enabled: boolean;
  configured: boolean;
}

interface LinkedAccountsResponse {
  linkedAccounts: LinkedOAuthAccount[];
  providers: Partial<Record<SocialProviderId, ProviderStatus>>;
}

interface LinkedAccountsCardProps {
  /** Override the callback return path (defaults to current pathname). */
  returnPath?: string;
  className?: string;
}

const PROVIDER_META: Array<{
  id: SocialProviderId;
  name: string;
  description: string;
  accentBg: string;
  icon: React.ReactNode;
}> = [
  {
    id: "google",
    name: "Google",
    description: "Sign in directly with your Google Workspace or personal Gmail account.",
    accentBg: "bg-white dark:bg-slate-900 border-border/80",
    icon: (
      <svg className="size-5" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3a7.17 7.17 0 0 1-10.67-3.77H1.39v3.09A12 12 0 0 0 12 24Z"
        />
        <path
          fill="#FBBC05"
          d="M5.39 14.32A7.21 7.21 0 0 1 5.01 12c0-.81.14-1.59.38-2.32V6.59H1.39A12 12 0 0 0 0 12c0 1.94.46 3.77 1.39 5.41l4-3.09Z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.76 0 3.34.61 4.59 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.39 6.59l4 3.09A7.15 7.15 0 0 1 12 4.75Z"
        />
      </svg>
    ),
  },
  {
    id: "facebook",
    name: "Facebook",
    description: "Link your Facebook profile for one-click direct sign-in.",
    accentBg: "bg-[#1877F2]/10 border-[#1877F2]/25",
    icon: (
      <svg className="size-5" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#1877F2"
          d="M24 12.07C24 5.41 18.63 0 12 0S0 5.41 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.69.24 2.69.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.88v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07Z"
        />
      </svg>
    ),
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    description: "Connect your professional LinkedIn identity for fast sign-in.",
    accentBg: "bg-[#0A66C2]/10 border-[#0A66C2]/25",
    icon: (
      <svg className="size-5" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#0A66C2"
          d="M20.45 20.45h-3.56v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.72v20.56C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.72V1.72C24 .77 23.2 0 22.22 0Z"
        />
      </svg>
    ),
  },
  {
    id: "apple",
    name: "Apple",
    description: "Sign in securely using your Apple ID across web and devices.",
    accentBg: "bg-slate-900/10 dark:bg-white/10 border-slate-900/20 dark:border-white/20",
    icon: (
      <svg className="size-5 text-slate-900 dark:text-white" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M16.37 1.64c0 1.14-.42 2.21-1.18 3.01-.8.85-2.08 1.5-3.25 1.41-.14-1.11.4-2.29 1.15-3.07.82-.85 2.18-1.46 3.28-1.35Zm3.82 16.01c-.56 1.28-.83 1.85-1.56 2.98-1.01 1.55-2.43 3.48-4.2 3.49-1.57.02-1.97-1.02-4.1-.99-2.13.01-2.57 1.01-4.14.99-1.77-.01-3.12-1.76-4.13-3.31-2.83-4.31-3.13-9.37-1.38-12.06 1.24-1.91 3.19-3.03 5.03-3.03 1.87 0 3.05 1.03 4.6 1.03 1.5 0 2.41-1.03 4.58-1.03 1.63 0 3.36.89 4.6 2.43-4.04 2.22-3.38 7.99.7 9.5Z" />
      </svg>
    ),
  },
];

function formatProviderName(provider: string): string {
  const match = PROVIDER_META.find((p) => p.id === provider.toLowerCase());
  return match ? match.name : provider.toUpperCase();
}

export function LinkedAccountsCard({ returnPath, className }: LinkedAccountsCardProps) {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const [linkingProvider, setLinkingProvider] = useState<SocialProviderId | null>(null);
  const [confirmUnlinkProvider, setConfirmUnlinkProvider] = useState<SocialProviderId | null>(null);
  const handledCallbackRef = useRef(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["oauth-linked-accounts"],
    queryFn: async (): Promise<LinkedAccountsResponse> => {
      const res: any = await api.get("/auth/oauth/linked");
      const unwrapped = res?.data || res || {};
      return {
        linkedAccounts: Array.isArray(unwrapped.linkedAccounts) ? unwrapped.linkedAccounts : [],
        providers: unwrapped.providers || {},
      };
    },
    staleTime: 30_000,
  });

  // Process OAuth link redirect query parameters (?oauth_linked=google | ?oauth_link_error=...)
  useEffect(() => {
    if (handledCallbackRef.current || typeof window === "undefined") return;
    const url = new URL(window.location.href);
    const linkedProvider = url.searchParams.get("oauth_linked");
    const linkError = url.searchParams.get("oauth_link_error");

    if (!linkedProvider && !linkError) return;
    handledCallbackRef.current = true;

    if (linkedProvider) {
      const label = formatProviderName(linkedProvider);
      toast.success(`${label} account linked! You can now sign in directly using ${label}.`);
      queryClient.invalidateQueries({ queryKey: ["oauth-linked-accounts"] });
    } else if (linkError) {
      toast.error(linkError);
    }

    url.searchParams.delete("oauth_linked");
    url.searchParams.delete("oauth_link_error");
    const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState({}, "", cleanUrl);
  }, [queryClient]);

  const startLinkMutation = useMutation({
    mutationFn: async (provider: SocialProviderId) => {
      setLinkingProvider(provider);
      const effectiveReturnPath = returnPath || pathname || "/profile";
      const returnOrigin = typeof window !== "undefined" ? window.location.origin : undefined;
      const res: any = await api.post(`/auth/oauth/link/${provider}/start`, {
        returnPath: effectiveReturnPath,
        returnOrigin,
      });
      return res?.data || res || {};
    },
    onSuccess: (payload) => {
      if (payload?.authUrl && typeof window !== "undefined") {
        window.location.href = payload.authUrl;
      } else {
        setLinkingProvider(null);
        toast.error("Unable to generate OAuth authorization URL.");
      }
    },
    onError: (err: any) => {
      setLinkingProvider(null);
      toast.error(err?.message || "Failed to start account linking.");
    },
  });

  const unlinkMutation = useMutation({
    mutationFn: async (provider: SocialProviderId) => {
      const res: any = await api.delete(`/auth/oauth/linked/${provider}`);
      return res?.data || res || {};
    },
    onSuccess: (_res, provider) => {
      setConfirmUnlinkProvider(null);
      queryClient.invalidateQueries({ queryKey: ["oauth-linked-accounts"] });
      toast.success(`${formatProviderName(provider)} account unlinked.`);
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to unlink account.");
    },
  });

  const linkedByProvider = new Map<string, LinkedOAuthAccount>();
  for (const item of data?.linkedAccounts || []) {
    linkedByProvider.set(item.provider.toLowerCase(), item);
  }

  const connectedCount = PROVIDER_META.filter((p) => linkedByProvider.has(p.id)).length;

  return (
    <Card className={cn("border border-border/80 rounded-xl bg-card shadow-xs", className)}>
      <div className="px-6 py-4 border-b border-border/70 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-foreground flex items-center gap-2">
            <i className="ph-duotone ph-link-simple text-lg text-primary" aria-hidden="true" />
            <span>Linked Social Accounts</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Link your Google, Facebook, LinkedIn, or Apple account to sign in directly next time without entering a password.
          </p>
        </div>

        <Badge variant={connectedCount > 0 ? "success" : "soft"} className="text-xs px-2.5 py-0.5 gap-1">
          <i
            className={cn(connectedCount > 0 ? "ph-fill ph-check-circle" : "ph ph-plugs")}
            aria-hidden="true"
          />
          <span>{connectedCount} of {PROVIDER_META.length} Connected</span>
        </Badge>
      </div>

      <CardContent className="p-6 space-y-4">
        {isError && (
          <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-3 flex items-center justify-between gap-3 text-xs text-rose-600 dark:text-rose-400">
            <div className="flex items-center gap-2">
              <i className="ph-fill ph-warning-circle text-base shrink-0" aria-hidden="true" />
              <span>Could not load your linked social accounts.</span>
            </div>
            <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PROVIDER_META.map((provider) => {
            const linked = linkedByProvider.get(provider.id);
            const providerStatus = data?.providers?.[provider.id];
            const isConfigured = Boolean(providerStatus?.configured);
            const isEnabled = Boolean(providerStatus?.enabled);
            const isLinkingThis = linkingProvider === provider.id && startLinkMutation.isPending;
            const isConfirmingUnlink = confirmUnlinkProvider === provider.id;
            const isUnlinkingThis = unlinkMutation.isPending && unlinkMutation.variables === provider.id;

            return (
              <div
                key={provider.id}
                className={cn(
                  "rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors",
                  linked
                    ? "border-emerald-500/30 bg-emerald-500/[0.03]"
                    : "border-border/80 bg-background hover:border-border",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={cn(
                        "size-10 rounded-lg border flex items-center justify-center shrink-0",
                        provider.accentBg,
                      )}
                    >
                      {provider.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-semibold text-foreground">{provider.name}</h3>
                        {linked ? (
                          <Badge variant="success" className="text-[10px] px-2 py-0 h-5 gap-1">
                            <i className="ph-fill ph-check-circle text-xs" aria-hidden="true" />
                            Connected
                          </Badge>
                        ) : isLoading ? (
                          <Badge variant="outline" className="text-[10px] px-2 py-0 h-5 text-muted-foreground">
                            Checking...
                          </Badge>
                        ) : isEnabled ? (
                          <Badge variant="outline" className="text-[10px] px-2 py-0 h-5 text-muted-foreground">
                            Not Linked
                          </Badge>
                        ) : (
                          <Badge variant="warning" className="text-[10px] px-2 py-0 h-5">
                            {isConfigured ? "Disabled" : "Not Configured"}
                          </Badge>
                        )}
                      </div>

                      {linked ? (
                        <div className="mt-1 space-y-0.5">
                          <p className="text-xs font-medium text-foreground truncate" title={linked.providerEmail || linked.providerName || undefined}>
                            {linked.providerEmail || linked.providerName || `${provider.name} Account`}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            Linked {linked.linkedAt ? format(new Date(linked.linkedAt), "dd MMM yyyy") : "recently"}
                            {linked.lastLoginAt
                              ? ` • Last direct sign-in ${format(new Date(linked.lastLoginAt), "dd MMM yyyy")}`
                              : " • Direct sign-in ready"}
                          </p>
                        </div>
                      ) : (
                        <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                          {isEnabled || isLoading
                            ? provider.description
                            : `${provider.name} OAuth is not enabled in Super Admin Platform Settings yet.`}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
                  {linked ? (
                    isConfirmingUnlink ? (
                      <>
                        <span className="text-[11px] text-muted-foreground mr-auto">
                          Remove direct sign-in?
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isUnlinkingThis}
                          onClick={() => setConfirmUnlinkProvider(null)}
                          className="h-8 px-3 text-xs"
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          disabled={isUnlinkingThis}
                          onClick={() => unlinkMutation.mutate(provider.id)}
                          className="h-8 px-3 text-xs gap-1.5"
                        >
                          {isUnlinkingThis ? (
                            <i className="ph ph-spinner-gap animate-spin" aria-hidden="true" />
                          ) : (
                            <i className="ph ph-link-break" aria-hidden="true" />
                          )}
                          Confirm Unlink
                        </Button>
                      </>
                    ) : (
                      <>
                        {isEnabled && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={Boolean(linkingProvider)}
                            onClick={() => startLinkMutation.mutate(provider.id)}
                            className="h-8 px-3 text-xs text-muted-foreground hover:text-foreground gap-1.5"
                          >
                            {isLinkingThis ? (
                              <i className="ph ph-spinner-gap animate-spin" aria-hidden="true" />
                            ) : (
                              <i className="ph ph-arrows-clockwise" aria-hidden="true" />
                            )}
                            Switch Account
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setConfirmUnlinkProvider(provider.id)}
                          className="h-8 px-3 text-xs text-rose-600 border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-700 gap-1.5"
                        >
                          <i className="ph ph-link-break" aria-hidden="true" />
                          Unlink
                        </Button>
                      </>
                    )
                  ) : (
                    <Button
                      type="button"
                      variant={isEnabled ? "default" : "outline"}
                      size="sm"
                      disabled={isLoading || !isEnabled || Boolean(linkingProvider)}
                      onClick={() => startLinkMutation.mutate(provider.id)}
                      className={cn(
                        "h-8 px-3.5 text-xs gap-1.5",
                        isEnabled && "bg-primary hover:bg-primary/90 text-primary-foreground",
                      )}
                    >
                      {isLinkingThis ? (
                        <i className="ph ph-spinner-gap animate-spin" aria-hidden="true" />
                      ) : (
                        <i className="ph ph-link-simple" aria-hidden="true" />
                      )}
                      {isLinkingThis ? "Redirecting..." : `Link ${provider.name}`}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-muted-foreground">
          <i className="ph-fill ph-info text-sky-600 text-base shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Once an account is linked, you can sign in directly from the login page using that provider—even if your social email differs from your workspace work email.
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

export default LinkedAccountsCard;
