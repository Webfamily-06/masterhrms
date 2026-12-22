"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { WhatsAppEmbeddedSignupPlugin } from "@/components/whatsapp/WhatsAppEmbeddedSignupPlugin";
import { Bell, MessageSquare, Save } from "lucide-react";

const HR_NOTIFICATION_GROUPS: Array<{
  title: string;
  items: Array<{ key: string; label: string }>;
}> = [
  {
    title: "Recruitment & Onboarding",
    items: [
      { key: "jobApplied", label: "Job Applied" },
      { key: "candidateStatusUpdate", label: "Candidate Status Update" },
      { key: "interviewCreate", label: "Interview Scheduled" },
      { key: "interviewStatusUpdate", label: "Interview Status Update" },
      { key: "offerCreate", label: "Offer Issued" },
      { key: "userCreate", label: "Workspace User Provisioned" },
    ],
  },
  {
    title: "Employee Profile & Contracts",
    items: [
      { key: "employeeCreate", label: "Employee Created" },
      { key: "assignDocumentToEmployee", label: "Document Assigned" },
      { key: "employeeContractCreate", label: "Contract Created" },
      { key: "employeeContractStatusUpdate", label: "Contract Status Update" },
      { key: "employeeTransfer", label: "Employee Transfer" },
      { key: "employeeTransferStatusUpdate", label: "Transfer Status Update" },
    ],
  },
  {
    title: "Leave, Travel & Payroll",
    items: [
      { key: "leaveStatusUpdate", label: "Leave Decision Alert" },
      { key: "payrollRunStatusUpdate", label: "Payroll Run Published" },
      { key: "tripCreate", label: "Business Trip Created" },
      { key: "tripStatusUpdate", label: "Trip Status Update" },
      { key: "awardCreate", label: "Award & Recognition" },
      { key: "promotionCreate", label: "Promotion Recorded" },
    ],
  },
  {
    title: "Governance & Exit Lifecycle",
    items: [
      { key: "promotionStatusUpdate", label: "Promotion Status Update" },
      { key: "complaintCreate", label: "Grievance / Complaint Filed" },
      { key: "warningCreate", label: "Disciplinary Warning Issued" },
      { key: "resignationStatusUpdate", label: "Resignation Status Update" },
      { key: "terminationCreate", label: "Termination Recorded" },
      { key: "terminationStatusUpdate", label: "Termination Status Update" },
    ],
  },
];

export default function CommsNotificationsTab() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const initialSub = searchParams?.get("sub") === "whatsapp" ? "whatsapp" : "alerts";
  const [sub, setSub] = useState<"alerts" | "whatsapp">(initialSub);
  const [toggles, setToggles] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const s = searchParams?.get("sub");
    if (s === "whatsapp") setSub("whatsapp");
    else if (s === "alerts") setSub("alerts");
  }, [searchParams]);

  const { data: settingsData } = useQuery({
    queryKey: ["tenant-system-settings", "email-notifications"],
    queryFn: async () => {
      const res: any = await api.get("/workspace/system-settings");
      return res?.data?.settings || res?.settings || res?.data || {};
    },
    staleTime: 30_000,
  });

  useEffect(() => {
    if (settingsData?.email_notifications) {
      setToggles(settingsData.email_notifications);
    }
  }, [settingsData]);

  const saveMutation = useMutation({
    mutationFn: () => api.put("/workspace/system-settings/email_notifications", toggles),
    onSuccess: () => {
      toast.success("Email notification triggers saved.");
      queryClient.invalidateQueries({ queryKey: ["tenant-system-settings"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to save notification settings.");
    },
  });

  return (
    <div className="space-y-4">
      <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border/80 bg-muted/25 p-1">
        <button
          type="button"
          onClick={() => setSub("alerts")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            sub === "alerts"
              ? "bg-background text-primary shadow-xs border border-border/70"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Bell className="h-3.5 w-3.5" /> Automated Email Alerts (24 Events)
        </button>
        <button
          type="button"
          onClick={() => setSub("whatsapp")}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
            sub === "whatsapp"
              ? "bg-background text-primary shadow-xs border border-border/70"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" /> WhatsApp Business Onboarding
        </button>
      </div>

      {sub === "alerts" ? (
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base font-bold">Automated Workspace &amp; HR Email Notifications</CardTitle>
              <CardDescription className="text-xs">
                Control which lifecycle, leave, payroll, and recruitment events trigger automated email alerts.
              </CardDescription>
            </div>
            <Button
              type="button"
              size="sm"
              disabled={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
              className="text-xs gap-1.5"
            >
              <Save className="h-3.5 w-3.5" />
              {saveMutation.isPending ? "Saving..." : "Save Notification Triggers"}
            </Button>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {HR_NOTIFICATION_GROUPS.map((group) => (
              <div
                key={group.title}
                className="rounded-xl border border-border/75 bg-muted/15 p-4 space-y-3"
              >
                <h4 className="text-xs font-bold text-foreground uppercase tracking-wider">
                  {group.title}
                </h4>
                <div className="space-y-2.5">
                  {group.items.map((item) => (
                    <div key={item.key} className="flex items-center justify-between gap-3">
                      <span className="text-xs text-foreground">{item.label}</span>
                      <Switch
                        checked={toggles[item.key] !== false}
                        onCheckedChange={(checked) =>
                          setToggles((prev) => ({ ...prev, [item.key]: checked }))
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : (
        <WhatsAppEmbeddedSignupPlugin />
      )}
    </div>
  );
}
