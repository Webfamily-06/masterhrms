"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

type Mode = "entities" | "positions" | "cost-centers";

export default function OrgEntitiesTab({ mode }: { mode: Mode }) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [extra1, setExtra1] = useState(mode === "entities" ? "TN" : mode === "positions" ? "1" : "0");
  const [extra2, setExtra2] = useState(mode === "entities" ? "" : mode === "positions" ? "0" : "");

  const endpoint =
    mode === "entities"
      ? "/hr/org-setup/establishments"
      : mode === "positions"
      ? "/hr/org-setup/positions"
      : "/hr/org-setup/cost-centers";

  const { data: items = [], isLoading } = useQuery<any[]>({
    queryKey: ["org-setup", mode],
    queryFn: async () => {
      const res: any = await api.get(endpoint);
      return res?.data?.data ?? res?.data ?? [];
    },
  });

  const createMut = useMutation({
    mutationFn: async () => {
      if (mode === "entities") {
        return api.post(endpoint, { name, code: code || undefined, stateCode: extra1 || "TN", epfCode: extra2 || undefined });
      }
      if (mode === "positions") {
        return api.post(endpoint, {
          title: name,
          positionCode: code || undefined,
          sanctionedHeadcount: Number(extra1 || 1),
          budgetedAnnualCtcPerSeat: Number(extra2 || 0),
        });
      }
      return api.post(endpoint, {
        name,
        code: code || undefined,
        budgetMonthly: Number(extra1 || 0),
        glPrefix: extra2 || undefined,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["org-setup", mode] });
      toast.success("Record created.");
      setName("");
      setCode("");
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to save record."),
  });

  const deleteMut = useMutation({
    mutationFn: async (id: string) => api.delete(`${endpoint}/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["org-setup", mode] });
      toast.success("Record deleted.");
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to delete record."),
  });

  const meta =
    mode === "entities"
      ? { title: "Legal Entities & Establishments", desc: "Manage statutory entities, state codes, EPF/ESIC/PT/CLRA registrations.", nameLabel: "Entity Name", codeLabel: "Code", e1Label: "State Code", e2Label: "EPF Code (optional)" }
      : mode === "positions"
      ? { title: "Workforce Positions & Headcount", desc: "Track sanctioned headcount, filled seats, and budgeted annual CTC per position.", nameLabel: "Position Title", codeLabel: "Position Code", e1Label: "Sanctioned Seats", e2Label: "Budgeted CTC / Seat (₹)" }
      : { title: "Cost Centers", desc: "Configure accounting cost centers, GL prefixes, and monthly payroll budgets.", nameLabel: "Cost Center Name", codeLabel: "Code", e1Label: "Monthly Budget (₹)", e2Label: "GL Prefix (optional)" };

  return (
    <Card className="border-border/80 rounded-xl shadow-xs">
      <CardHeader className="border-b border-border/60 pb-4">
        <CardTitle className="text-base font-semibold">{meta.title}</CardTitle>
        <CardDescription className="text-sm">{meta.desc}</CardDescription>
      </CardHeader>
      <CardContent className="pt-5 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <div className="space-y-1">
            <Label>{meta.nameLabel}</Label>
            <Input className="text-base min-h-11" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>{meta.codeLabel}</Label>
            <Input className="text-base min-h-11" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Auto" />
          </div>
          <div className="space-y-1">
            <Label>{meta.e1Label}</Label>
            <Input className="text-base min-h-11" value={extra1} onChange={(e) => setExtra1(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>{meta.e2Label}</Label>
            <Input className="text-base min-h-11" value={extra2} onChange={(e) => setExtra2(e.target.value)} />
          </div>
          <Button
            className="min-h-11"
            disabled={createMut.isPending || !name.trim()}
            onClick={() => createMut.mutate()}
          >
            {createMut.isPending ? <Loader2 className="size-4 mr-2 animate-spin" /> : <Plus className="size-4 mr-2" />}
            Add
          </Button>
        </div>

        {isLoading ? (
          <div className="py-8 flex items-center justify-center gap-2 text-muted-foreground text-sm">
            <Loader2 className="size-4 animate-spin" /> Loading...
          </div>
        ) : items.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">No records configured yet.</div>
        ) : (
          <div className="divide-y divide-border/70">
            {items.map((item: any) => (
              <div key={item.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-base font-medium text-foreground">{item.name || item.title}</span>
                    {(item.code || item.positionCode) && (
                      <Badge variant="outline" className="text-xs">{item.code || item.positionCode}</Badge>
                    )}
                    {mode === "entities" && <Badge variant="secondary" className="text-xs">{item.stateCode}</Badge>}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {mode === "entities" && `${item._count?.employees ?? 0} employees · EPF: ${item.epfCode || "—"}`}
                    {mode === "positions" && `Sanctioned: ${item.sanctionedHeadcount} · Filled: ${item.filledHeadcount} · Budget: ₹${Number(item.totalBudgetAmount || 0).toLocaleString("en-IN")}`}
                    {mode === "cost-centers" && `Monthly Budget: ₹${Number(item.budgetMonthly || 0).toLocaleString("en-IN")} · GL: ${item.glPrefix || "—"} · ${item._count?.allocations ?? 0} allocations`}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
                  onClick={() => deleteMut.mutate(item.id)}
                  disabled={deleteMut.isPending}
                  aria-label={`Delete ${item.name || item.title}`}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
