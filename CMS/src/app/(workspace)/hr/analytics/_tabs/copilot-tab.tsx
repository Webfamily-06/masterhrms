"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { HrSuperAgentPanel } from "@/components/ai/hr-super-agent-panel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KeyRound, Webhook } from "lucide-react";

export default function HrAnalyticsCopilotTab() {
  const queryClient = useQueryClient();
  const [slackSecret, setSlackSecret] = useState("");
  const [teamsSecret, setTeamsSecret] = useState("");
  const [whatsappSecret, setWhatsappSecret] = useState("");

  const { data: channelCfg } = useQuery<any>({
    queryKey: ["copilot-channel-config"],
    queryFn: async () => {
      const res: any = await api.get("/api/v1/figma-suite/copilot/channels/config");
      return res?.data || res || null;
    },
  });

  const saveSecretsMutation = useMutation({
    mutationFn: async () => {
      const body: Record<string, string> = {};
      if (slackSecret.trim()) body.slackSecret = slackSecret.trim();
      if (teamsSecret.trim()) body.teamsSecret = teamsSecret.trim();
      if (whatsappSecret.trim()) body.whatsappSecret = whatsappSecret.trim();
      return api.put("/api/v1/figma-suite/copilot/channels/config", body);
    },
    onSuccess: () => {
      toast.success("Omnichannel Copilot webhook secrets saved securely.");
      setSlackSecret("");
      setTeamsSecret("");
      setWhatsappSecret("");
      queryClient.invalidateQueries({ queryKey: ["copilot-channel-config"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to update channel secrets");
    },
  });

  return (
    <div className="space-y-6">
      <HrSuperAgentPanel />

      {/* Omnichannel Webhook Adapter Config */}
      <Card className="border-border/80">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <Webhook className="size-4 text-primary" /> Omnichannel Webhook Adapters (Slack · Teams · WhatsApp)
              </CardTitle>
              <CardDescription className="text-xs">
                Unified authenticated endpoint:{" "}
                <code className="font-mono text-foreground">POST /api/v1/figma-suite/copilot/channel-webhook</code>{" "}
                (requires Bearer token or verified <code className="font-mono">x-copilot-channel-secret</code>).
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant={channelCfg?.configured?.slack ? "success" : "outline"} className="text-[11px]">
                Slack: {channelCfg?.configured?.slack ? channelCfg?.maskedSecrets?.slack || "Configured" : "Not Set"}
              </Badge>
              <Badge variant={channelCfg?.configured?.teams ? "success" : "outline"} className="text-[11px]">
                Teams: {channelCfg?.configured?.teams ? channelCfg?.maskedSecrets?.teams || "Configured" : "Not Set"}
              </Badge>
              <Badge variant={channelCfg?.configured?.whatsapp ? "success" : "outline"} className="text-[11px]">
                WhatsApp: {channelCfg?.configured?.whatsapp ? channelCfg?.maskedSecrets?.whatsapp || "Configured" : "Not Set"}
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="slack-secret" className="text-xs">Slack Webhook Secret</Label>
              <Input
                id="slack-secret"
                type="password"
                value={slackSecret}
                onChange={(e) => setSlackSecret(e.target.value)}
                placeholder="Enter new Slack secret (min 6 chars)"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="teams-secret" className="text-xs">Microsoft Teams Bot Secret</Label>
              <Input
                id="teams-secret"
                type="password"
                value={teamsSecret}
                onChange={(e) => setTeamsSecret(e.target.value)}
                placeholder="Enter new Teams secret (min 6 chars)"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="whatsapp-secret" className="text-xs">WhatsApp Webhook Secret</Label>
              <Input
                id="whatsapp-secret"
                type="password"
                value={whatsappSecret}
                onChange={(e) => setWhatsappSecret(e.target.value)}
                placeholder="Enter new WhatsApp secret (min 6 chars)"
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <Button
              size="sm"
              disabled={
                saveSecretsMutation.isPending ||
                (!slackSecret.trim() && !teamsSecret.trim() && !whatsappSecret.trim())
              }
              onClick={() => saveSecretsMutation.mutate()}
            >
              <KeyRound className="size-3.5" />
              {saveSecretsMutation.isPending ? "Saving..." : "Update Channel Secrets"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
