"use client";

import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Save, User, Shield } from "lucide-react";

function normalizeGender(val?: string | null): "male" | "female" | "other" {
  const clean = String(val || "").trim().toLowerCase();
  if (clean === "female" || clean === "f") return "female";
  if (clean === "other" || clean === "non-binary") return "other";
  return "male";
}

export default function MeProfilePersonalTab() {
  const qc = useQueryClient();
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState<"male" | "female" | "other">("male");

  const { data: profile, isLoading } = useQuery<any>({
    queryKey: ["my-self-profile"],
    queryFn: async () => {
      const res: any = await api.get("/me/profile");
      return res?.data || res || null;
    },
  });

  useEffect(() => {
    if (profile) {
      setPhone(profile.phone || "");
      setGender(normalizeGender(profile.gender));
    }
  }, [profile]);

  const updateMutation = useMutation({
    mutationFn: async () => api.put("/me/profile", { phone: phone.trim(), gender }),
    onSuccess: () => {
      toast.success("Personal contact details updated.");
      qc.invalidateQueries({ queryKey: ["my-self-profile"] });
      qc.invalidateQueries({ queryKey: ["auth-me-profile"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to update details.");
    },
  });

  if (isLoading) {
    return (
      <div className="rounded-xl border border-border/70 bg-card p-10 text-center text-sm text-muted-foreground">
        Loading personal information...
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <User className="size-4 text-primary" />
            Direct Contact &amp; Demographic Info
          </CardTitle>
          <CardDescription className="text-xs">
            Update your phone number and gender directly on your employee profile.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Full Name</Label>
              <Input value={profile?.fullName || `${profile?.firstName || ""} ${profile?.lastName || ""}`.trim()} disabled />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Work Email</Label>
              <Input value={profile?.email || ""} disabled />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="personal-phone" className="text-xs font-semibold">
                Primary Phone
              </Label>
              <Input
                id="personal-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="personal-gender" className="text-xs font-semibold">
                Gender
              </Label>
              <Select value={gender} onValueChange={(v) => setGender(normalizeGender(v))}>
                <SelectTrigger id="personal-gender">
                  <SelectValue placeholder="Select gender" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex justify-end">
              <Button type="submit" variant="primary" disabled={updateMutation.isPending} className="gap-1.5">
                {updateMutation.isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                Save Personal Details
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Shield className="size-4 text-primary" />
            Employment &amp; Statutory Summary
          </CardTitle>
          <CardDescription className="text-xs">
            Official HR-managed fields. Submit a change request under Profile Change Requests to update banking or tax IDs.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="flex justify-between py-2 border-b border-border/60">
            <span className="text-muted-foreground">Employee Code</span>
            <span className="font-semibold text-foreground">{profile?.employeeCode || "—"}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-border/60">
            <span className="text-muted-foreground">Department</span>
            <span className="font-semibold text-foreground">{profile?.department?.name || "—"}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-border/60">
            <span className="text-muted-foreground">Designation</span>
            <span className="font-semibold text-foreground">{profile?.designation?.name || profile?.position || "—"}</span>
          </div>
          <div className="flex justify-between py-2 border-b border-border/60">
            <span className="text-muted-foreground">Branch</span>
            <span className="font-semibold text-foreground">{profile?.branch?.name || "—"}</span>
          </div>
          <div className="flex justify-between py-2">
            <span className="text-muted-foreground">Tax Regime</span>
            <span className="font-semibold uppercase text-foreground">{profile?.taxRegime || "NEW"}</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
