"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { SESSION_USER_QUERY_KEY } from "@/lib/session";
import { OnboardingShell } from "@/components/onboarding/OnboardingShell";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  ArrowRight,
  Briefcase,
  Camera,
  Loader2,
  Mail,
  Phone,
  ShieldCheck,
  Trash2,
  User,
} from "lucide-react";

export default function PersonalProfileOnboardingPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [tenantName, setTenantName] = useState("");
  const [workEmail, setWorkEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [designation, setDesignation] = useState("Workspace Administrator");
  const [phone, setPhone] = useState("");
  const [personalEmail, setPersonalEmail] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get("/onboarding/state");
        if (cancelled) return;
        if (!res?.canOnboard) {
          toast.error("Only Tenant Administrators can access workspace onboarding.");
          router.replace("/me/dashboard");
          return;
        }
        if (res?.isCompleted) {
          router.replace("/tenant/dashboard");
          return;
        }
        if (res?.status === "INITIALIZED") {
          router.replace("/onboarding/welcome");
          return;
        }

        setTenantName(res?.tenant?.name || "");
        const pp = res?.personalProfile || {};
        setWorkEmail(pp.workEmail || "");
        setFullName(pp.fullName || "");
        setDesignation(pp.designation || "Workspace Administrator");
        setPhone(pp.phone || "");
        setPersonalEmail(pp.personalEmail || "");
        setAvatarUrl(pp.avatarUrl || "");
      } catch (err: any) {
        if (cancelled) return;
        if (err?.status === 401) {
          router.replace("/login");
          return;
        }
        toast.error(err?.message || "Failed to load profile setup state.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleAvatarSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please select a PNG, JPG, or WEBP image file.");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      toast.error("Avatar image must be smaller than 3 MB.");
      return;
    }

    setUploadingAvatar(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Could not read image file"));
        reader.readAsDataURL(file);
      });
      const res = await api.post("/auth/profile/avatar", { imageDataUrl: dataUrl });
      if (res?.avatarUrl) {
        setAvatarUrl(res.avatarUrl);
        toast.success("Profile photo uploaded!");
      }
    } catch (err: any) {
      toast.error(err?.message || "Avatar upload failed.");
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleRemoveAvatar() {
    setUploadingAvatar(true);
    try {
      await api.delete("/auth/profile/avatar");
      setAvatarUrl("");
      toast.success("Profile photo removed.");
    } catch {
      setAvatarUrl("");
    } finally {
      setUploadingAvatar(false);
    }
  }

  function validate(): boolean {
    const next: Record<string, string> = {};
    if (fullName.trim().length < 2) next.fullName = "Please enter your full name (at least 2 characters).";
    if (designation.trim().length < 2) next.designation = "Please enter your role or designation.";
    if (phone.trim().replace(/\D/g, "").length < 7) {
      next.phone = "Please enter a valid contact phone number.";
    }
    if (personalEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personalEmail.trim())) {
      next.personalEmail = "Please enter a valid email address.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    setSaving(true);
    try {
      const res = await api.put("/onboarding/personal-profile", {
        fullName: fullName.trim(),
        designation: designation.trim(),
        phone: phone.trim(),
        personalEmail: personalEmail.trim(),
        avatarUrl: avatarUrl || "",
      });
      qc.invalidateQueries({ queryKey: SESSION_USER_QUERY_KEY });
      toast.success("Personal profile saved!");
      router.push(res?.nextRoute || "/onboarding/company-profile");
    } catch (err: any) {
      toast.error(err?.message || "Failed to save personal profile.");
    } finally {
      setSaving(false);
    }
  }

  const initials = (fullName || workEmail || "A")
    .split(/\s+/)
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <OnboardingShell activeStep="personal" tenantName={tenantName} adminEmail={workEmail}>
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center gap-3">
          <Loader2 className="size-7 animate-spin text-primary" />
          <p className="text-sm font-medium text-muted-foreground">Loading your administrator profile...</p>
        </div>
      ) : (
        <div className="space-y-6" data-testid="onboarding-personal-profile-page">
          {/* Page Intro */}
          <div className="space-y-1.5">
            <Badge variant="soft" className="text-xs font-semibold">
              Step 1 of 4 &bull; Administrator Profile
            </Badge>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              Set Up Your Administrator Profile
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground">
              Confirm your details as the primary Tenant Administrator for{" "}
              <strong className="text-foreground">{tenantName || "your organization"}</strong>.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Main Form Card */}
            <Card className="lg:col-span-8 border-border/80 shadow-xs">
              <CardHeader className="border-b border-border/60 pb-4">
                <CardTitle className="text-base">Administrator Details</CardTitle>
                <CardDescription className="text-xs">
                  This profile appears on approvals, official letters, and workspace administration records.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-5">
                {/* Avatar Uploader Row */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 pb-5 border-b border-border/60">
                  <div className="relative size-20 rounded-2xl border border-border bg-primary/10 text-primary flex items-center justify-center text-xl font-bold overflow-hidden shrink-0">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt={fullName || "Avatar"} className="size-full object-cover" />
                    ) : (
                      initials
                    )}
                    {uploadingAvatar && (
                      <div className="absolute inset-0 bg-background/70 flex items-center justify-center">
                        <Loader2 className="size-5 animate-spin text-primary" />
                      </div>
                    )}
                  </div>
                  <div className="space-y-2 flex-1">
                    <div>
                      <p className="text-sm font-semibold text-foreground">Profile Picture</p>
                      <p className="text-xs text-muted-foreground">
                        Upload a square photo (PNG, JPG or WEBP, max 3 MB). Optional.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleAvatarSelected}
                        className="hidden"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={uploadingAvatar}
                        onClick={() => fileInputRef.current?.click()}
                        className="gap-1.5 min-h-9"
                      >
                        <Camera className="size-3.5" />
                        {avatarUrl ? "Replace Photo" : "Upload Photo"}
                      </Button>
                      {avatarUrl && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={uploadingAvatar}
                          onClick={handleRemoveAvatar}
                          className="gap-1.5 min-h-9 text-destructive hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" />
                          Remove
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Fields Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="pp-full-name" className="text-sm font-semibold">
                      Full Name <span className="text-destructive">*</span>
                    </Label>
                    <div className="relative">
                      <User className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <Input
                        id="pp-full-name"
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          setErrors((prev) => ({ ...prev, fullName: "" }));
                        }}
                        placeholder="e.g. Rajesh Kumar"
                        className="min-h-11 pl-9 text-base"
                        required
                      />
                    </div>
                    {errors.fullName && <p className="text-xs text-destructive">{errors.fullName}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="pp-designation" className="text-sm font-semibold">
                      Designation / Title <span className="text-destructive">*</span>
                    </Label>
                    <div className="relative">
                      <Briefcase className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <Input
                        id="pp-designation"
                        value={designation}
                        onChange={(e) => {
                          setDesignation(e.target.value);
                          setErrors((prev) => ({ ...prev, designation: "" }));
                        }}
                        placeholder="e.g. Founder & CEO, HR Director"
                        className="min-h-11 pl-9 text-base"
                        required
                      />
                    </div>
                    {errors.designation && <p className="text-xs text-destructive">{errors.designation}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="pp-phone" className="text-sm font-semibold">
                      Contact Number <span className="text-destructive">*</span>
                    </Label>
                    <div className="relative">
                      <Phone className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <Input
                        id="pp-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          setErrors((prev) => ({ ...prev, phone: "" }));
                        }}
                        placeholder="+91 98765 43210"
                        className="min-h-11 pl-9 text-base"
                        required
                      />
                    </div>
                    {errors.phone && <p className="text-xs text-destructive">{errors.phone}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="pp-personal-email" className="text-sm font-semibold">
                      Personal / Recovery Email <span className="text-xs font-normal text-muted-foreground">(Optional)</span>
                    </Label>
                    <div className="relative">
                      <Mail className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <Input
                        id="pp-personal-email"
                        type="email"
                        value={personalEmail}
                        onChange={(e) => {
                          setPersonalEmail(e.target.value);
                          setErrors((prev) => ({ ...prev, personalEmail: "" }));
                        }}
                        placeholder="personal@example.com"
                        className="min-h-11 pl-9 text-base"
                      />
                    </div>
                    {errors.personalEmail && <p className="text-xs text-destructive">{errors.personalEmail}</p>}
                  </div>
                </div>

                {/* Read-only Verified Work Email */}
                <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ShieldCheck className="size-4 text-emerald-600 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Verified Administrator Work Email
                      </p>
                      <p className="text-sm font-semibold text-foreground truncate">{workEmail}</p>
                    </div>
                  </div>
                  <Badge variant="success" className="text-[10px] shrink-0">
                    Verified
                  </Badge>
                </div>

                <div className="pt-4 border-t border-border/60 flex items-center justify-between gap-3">
                  <p className="text-xs text-muted-foreground">
                    Progress is saved automatically to your workspace.
                  </p>
                  <Button
                    type="submit"
                    disabled={saving}
                    className="min-h-11 px-6 font-semibold gap-2"
                    data-testid="personal-profile-continue-btn"
                  >
                    {saving ? <Loader2 className="size-4 animate-spin" /> : null}
                    Save & Continue
                    <ArrowRight className="size-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Right Context Preview */}
            <Card className="lg:col-span-4 border-border/80 shadow-xs lg:sticky lg:top-24">
              <CardContent className="p-5 space-y-4">
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Administrator Card Preview
                </p>
                <div className="rounded-xl border border-border bg-muted/30 p-4 flex items-center gap-3">
                  <div className="size-12 rounded-xl bg-primary text-primary-foreground font-bold flex items-center justify-center overflow-hidden shrink-0">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt="Preview" className="size-full object-cover" />
                    ) : (
                      initials
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-foreground truncate">
                      {fullName.trim() || "Workspace Administrator"}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {designation.trim() || "Primary Admin"}
                    </p>
                    <p className="text-[11px] text-primary font-medium truncate mt-0.5">
                      {tenantName || "Organization"}
                    </p>
                  </div>
                </div>
                <div className="space-y-2 text-xs text-muted-foreground">
                  <p className="font-semibold text-foreground">What happens next?</p>
                  <ol className="list-decimal pl-4 space-y-1.5 leading-relaxed">
                    <li>Complete your Company Profile & branding logo.</li>
                    <li>We initialize your workspace modules & RBAC roles.</li>
                    <li>Optional interactive product tour before opening your dashboard.</li>
                  </ol>
                </div>
              </CardContent>
            </Card>
          </form>
        </div>
      )}
    </OnboardingShell>
  );
}
