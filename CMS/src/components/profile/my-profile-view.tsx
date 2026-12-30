'use client';

import { useState, useRef, useEffect } from "react";
import { format } from "date-fns";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useCurrentProfile, useSession } from "@/lib/session";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LinkedAccountsCard } from "@/components/profile/linked-accounts-card";
import { AnimatedFileUpload } from "@/components/file-upload";
import { AnimatedOtpVerification } from "@/components/otp-verification";
import { PasswordStrengthField } from "@/components/password-strength";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  HzPageHeader,
  HzPageShell,
  HzSectionCard,
  HzStatusPill,
  HzTabBar,
} from "@/components/humanizen/hz-ui";
import {
  Phone,
  Briefcase,
  ShieldCheck,
  Lock,
  Edit2,
  Send,
  Loader2,
  AlertCircle,
  RefreshCw,
  KeyRound,
  Info,
  CheckCircle2,
  Monitor,
  Eye,
  EyeOff,
  Camera,
  Trash2,
} from "lucide-react";

interface ChangeRequestItem {
  id: string;
  fieldCategory: string;
  fieldKey: string;
  oldValueJson?: string;
  newValueJson?: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
  reviewComments?: string;
}

type ProfileTab = "overview" | "personal" | "statutory" | "security";

export function MyProfileView() {
  const qc = useQueryClient();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileTab>("overview");
  const [avatarImgError, setAvatarImgError] = useState(false);

  // Direct edit dialog
  const [isDirectEditOpen, setIsDirectEditOpen] = useState(false);
  const [phoneInput, setPhoneInput] = useState("");
  const [genderInput, setGenderInput] = useState("male");

  // Change request workflow dialog
  const [isChangeRequestOpen, setIsChangeRequestOpen] = useState(false);
  const [changeCategory, setChangeCategory] = useState("bank");
  const [changeKey, setChangeKey] = useState("bankAccount");
  const [changeValue, setChangeValue] = useState("");

  // Wave FS-3: Audited 30-second sensitive PII unmask state
  const [revealedPii, setRevealedPii] = useState<Record<string, string | null> | null>(null);
  const [revealSecondsLeft, setRevealSecondsLeft] = useState(0);

  useEffect(() => {
    if (revealSecondsLeft <= 0) {
      if (revealedPii) setRevealedPii(null);
      return;
    }
    const timer = window.setInterval(() => {
      setRevealSecondsLeft((prev) => {
        if (prev <= 1) {
          setRevealedPii(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [revealSecondsLeft, revealedPii]);

  const revealSensitiveMutation = useMutation({
    mutationFn: async () => {
      const res: any = await api.post("/me/profile/reveal-sensitive", {
        reason: "cms_self_service_unmask",
      });
      return res?.data ?? res ?? {};
    },
    onSuccess: (data: any) => {
      setRevealedPii(data);
      setRevealSecondsLeft(Number(data?.ttlSeconds || 30));
      toast.success("Sensitive IDs unmasked for 30 seconds (access audited).");
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to unmask sensitive details.");
    },
  });

  // HumaniZen 17.3 – 17.4 Change Password State (supports backend Email OTP verification)
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpInfo, setOtpInfo] = useState<{ maskedEmail?: string; devOtp?: string } | null>(null);
  const [showPwd, setShowPwd] = useState(false);
  const [passwordUpdatedAt, setPasswordUpdatedAt] = useState<string | null>(null);

  const pwdChecks = {
    length: newPassword.length >= 8,
    upper: /[A-Z]/.test(newPassword),
    number: /[0-9]/.test(newPassword),
    special: /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(newPassword),
  };
  const pwdValid =
    Boolean(currentPassword.trim()) &&
    pwdChecks.length &&
    pwdChecks.upper &&
    pwdChecks.number &&
    pwdChecks.special &&
    newPassword === confirmPassword &&
    otpCode.trim().length >= 6;

  const requestPasswordOtpMutation = useMutation({
    mutationFn: async () => {
      if (!currentPassword.trim()) throw new Error("Enter your current password first.");
      return api.post("/auth/change-password/request-otp", {
        currentPassword: currentPassword.trim(),
      });
    },
    onSuccess: (res: any) => {
      const payload = res?.data || res || {};
      setOtpInfo({ maskedEmail: payload.maskedEmail, devOtp: payload.devOtp });
      toast.success(payload.message || "Verification OTP sent to your registered email.");
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to send confirmation OTP"),
  });

  const changePasswordMutation = useMutation({
    mutationFn: async () =>
      api.post("/auth/change-password", {
        currentPassword,
        newPassword,
        otp: otpCode.trim(),
      }),
    onSuccess: () => {
      toast.success("Password updated successfully!");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setOtpCode("");
      setOtpInfo(null);
      setPasswordUpdatedAt(format(new Date(), "dd MMM yyyy, hh:mm a"));
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to change password"),
  });

  const uploadAvatarMutation = useMutation({
    mutationFn: async (imageDataUrl: string) =>
      api.post("/auth/profile/avatar", { imageDataUrl }),
    onSuccess: () => {
      setAvatarImgError(false);
      toast.success("Profile photo updated successfully!");
      qc.invalidateQueries({ queryKey: ["my-self-profile"] });
      qc.invalidateQueries({ queryKey: ["auth-me-profile"] });
      qc.invalidateQueries({ queryKey: ["current-session-user"] });
      qc.invalidateQueries({ queryKey: ["me-dashboard-realtime"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to upload profile photo"),
  });

  const removeAvatarMutation = useMutation({
    mutationFn: async () => api.delete("/auth/profile/avatar"),
    onSuccess: () => {
      setAvatarImgError(false);
      toast.success("Profile photo removed.");
      qc.invalidateQueries({ queryKey: ["my-self-profile"] });
      qc.invalidateQueries({ queryKey: ["auth-me-profile"] });
      qc.invalidateQueries({ queryKey: ["current-session-user"] });
      qc.invalidateQueries({ queryKey: ["me-dashboard-realtime"] });
    },
    onError: (err: any) => toast.error(err?.response?.data?.error || err?.message || "Failed to remove profile photo"),
  });

  const [showAvatarUpload, setShowAvatarUpload] = useState(false);

  const handleAvatarUploadFile = async (file: File, onProgress: (fraction: number) => void) => {
    if (!file.type.startsWith("image/")) {
      throw new Error("Please select a valid image file (PNG, JPG, WebP, GIF).");
    }
    if (file.size > 3 * 1024 * 1024) {
      throw new Error("Image must be 3 MB or smaller.");
    }
    onProgress(0.25);
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => (typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("Failed to read file")));
      reader.onerror = () => reject(new Error("Failed to read file"));
      reader.readAsDataURL(file);
    });
    onProgress(0.7);
    await uploadAvatarMutation.mutateAsync(dataUrl);
    onProgress(1);
    window.setTimeout(() => setShowAvatarUpload(false), 900);
    return { url: dataUrl };
  };

  const { user } = useSession();
  const { data: sessionProfile, isLoading: isSessionLoading } = useCurrentProfile(user);

  // Fetch employee profile from ESS API
  const { data: profileResponse, isLoading: isEssLoading, refetch } = useQuery({
    queryKey: ["my-self-profile"],
    queryFn: async () => {
      try {
        const res = await api.get("/me/profile");
        return res?.data || res;
      } catch {
        return null;
      }
    },
    retry: 1,
  });

  const profile =
    profileResponse ||
    (sessionProfile
      ? {
          id: sessionProfile.id,
          fullName: sessionProfile.full_name || sessionProfile.email?.split("@")[0] || "Staff Member",
          firstName: sessionProfile.full_name?.split(" ")[0] || "Staff",
          lastName: sessionProfile.full_name?.split(" ").slice(1).join(" ") || "Member",
          email: sessionProfile.email,
          employeeCode: (sessionProfile as any)?.employeeCode || "EMP-ADMIN",
          status: "active",
          position: sessionProfile.workspaceRole?.name || sessionProfile.roles?.[0]?.toUpperCase() || "Administrator",
          employmentType: "full_time",
          joinedAt: new Date().toISOString(),
          department: { name: "Operations / HR" },
          designation: { name: sessionProfile.workspaceRole?.name || "Administrator" },
          branch: { name: sessionProfile.tenant?.name || "Corporate Headquarters" },
          taxRegime: "new",
          statutory: {},
          pendingChangeRequests: [],
        }
      : null);

  const directEditMutation = useMutation({
    mutationFn: async (payload: { phone?: string; gender?: string }) => api.put("/me/profile", payload),
    onSuccess: () => {
      toast.success("Profile updated successfully!");
      setIsDirectEditOpen(false);
      qc.invalidateQueries({ queryKey: ["my-self-profile"] });
      refetch();
    },
    onError: (err: any) => toast.error(err.message || "Failed to update profile"),
  });

  const changeRequestMutation = useMutation({
    mutationFn: async (payload: { fieldCategory: string; fieldKey: string; newValue: any }) =>
      api.post("/me/profile/change-requests", payload),
    onSuccess: () => {
      toast.success("Change request submitted to HR for approval.");
      setIsChangeRequestOpen(false);
      setChangeValue("");
      qc.invalidateQueries({ queryKey: ["my-self-profile"] });
      refetch();
    },
    onError: (err: any) => toast.error(err.message || "Failed to submit change request"),
  });

  const handleOpenDirectEdit = () => {
    if (profile) {
      setPhoneInput(profile.phone || "");
      const normalizedGender = String(profile.gender || "male").trim().toLowerCase();
      setGenderInput(
        ["male", "female", "other"].includes(normalizedGender) ? normalizedGender : "male"
      );
      setIsDirectEditOpen(true);
    }
  };

  const formatPendingRequestSummary = (req: ChangeRequestItem): string => {
    const raw = req.newValueJson;
    if (!raw) return "Pending update";
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const changesObj =
          parsed.changes && typeof parsed.changes === "object" ? parsed.changes : parsed;
        const entries = Object.entries(changesObj).filter(
          ([k, v]) => k !== "category" && v !== null && v !== undefined && String(v).trim() !== ""
        );
        if (entries.length > 0) {
          return entries
            .map(([k, v]) => {
              const label = k
                .replace(/([A-Z])/g, " $1")
                .replace(/[_-]+/g, " ")
                .replace(/\b\w/g, (c) => c.toUpperCase())
                .trim();
              const valStr = typeof v === "object" ? JSON.stringify(v) : String(v);
              return `${label}: ${valStr}`;
            })
            .join(" · ");
        }
      }
      if (typeof parsed === "string" || typeof parsed === "number") {
        return String(parsed);
      }
    } catch {
      // Plain scalar value
    }
    return String(raw).replace(/^"+|"+$/g, "");
  };

  const handleOpenChangeRequest = (category: string, key: string) => {
    setChangeCategory(category);
    setChangeKey(key);
    setChangeValue("");
    setIsChangeRequestOpen(true);
  };

  const resolvedAvatarUrl: string | null =
    profile?.avatarUrl || sessionProfile?.avatar_url || null;

  useEffect(() => {
    setAvatarImgError(false);
  }, [resolvedAvatarUrl]);

  const pendingRequests: ChangeRequestItem[] = profile?.pendingChangeRequests || [];

  if (isEssLoading && isSessionLoading && !profile) {
    return (
      <div className="py-24 text-center text-sm text-muted-foreground flex flex-col items-center justify-center gap-3">
        <Loader2 className="size-6 animate-spin text-primary" />
        <span>Loading employee account...</span>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="py-16 text-center text-sm space-y-3">
        <div className="text-destructive font-semibold">Unable to load employee profile context.</div>
        <p className="text-xs text-muted-foreground">Please ensure your account is linked to the active workspace.</p>
        <Button variant="outline" size="sm" onClick={() => refetch()} className="gap-1.5 text-xs">
          <RefreshCw className="size-3.5" />
          <span>Retry Profile Load</span>
        </Button>
      </div>
    );
  }

  return (
    <HzPageShell>
      <HzPageHeader
        title="My Account"
        description="Manage your personal employment record, contact channels, masked statutory & banking credentials, and linked sign-in accounts."
        badge={<HzStatusPill label={String(profile.status || "active")} tone="success" />}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={handleOpenDirectEdit} className="h-9 rounded-lg text-xs">
              <Edit2 className="size-3.5 mr-1.5" />
              Edit Contact
            </Button>
            <Button
              size="sm"
              onClick={() => handleOpenChangeRequest("bank", "bankAccount")}
              className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
            >
              <Lock className="size-3.5 mr-1.5" />
              Request Profile Change
            </Button>
          </>
        }
      />

      {/* Profile Identity Banner & Avatar Photo Upload */}
      <div className="rounded-2xl border border-primary/25 bg-card p-5 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative flex size-16 sm:size-20 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground text-xl font-bold shadow-xs overflow-hidden border border-primary/25">
              {resolvedAvatarUrl && !avatarImgError ? (
                <img
                  src={resolvedAvatarUrl}
                  alt={profile.fullName || "Profile photo"}
                  className="size-full object-cover"
                  onError={() => setAvatarImgError(true)}
                />
              ) : (
                <>
                  {profile.firstName?.slice(0, 1)}
                  {profile.lastName?.slice(0, 1)}
                </>
              )}
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-xl font-bold tracking-tight text-foreground truncate">
                  {profile.fullName}
                </h2>
                <HzStatusPill label={profile.employeeCode || "EMP"} tone="brand" showDot={false} />
              </div>
              <p className="text-xs text-muted-foreground">
                {profile.position || profile.designation?.name || "Team Member"} ·{" "}
                {profile.department?.name || "General"} · {profile.branch?.name || "HQ Office"}
              </p>
              <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 pt-0.5">
                <Info className="size-3.5 text-primary shrink-0" />
                Job title, department, and reporting manager come from your authoritative HR record.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={uploadAvatarMutation.isPending}
              onClick={() => setShowAvatarUpload((v) => !v)}
              className="h-8 rounded-lg text-xs"
            >
              {uploadAvatarMutation.isPending ? (
                <Loader2 className="size-3.5 mr-1.5 animate-spin" />
              ) : (
                <Camera className="size-3.5 mr-1.5 text-primary" />
              )}
              {showAvatarUpload ? "Close Uploader" : resolvedAvatarUrl ? "Change Photo" : "Upload Photo"}
            </Button>
            {resolvedAvatarUrl && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={removeAvatarMutation.isPending}
                onClick={() => removeAvatarMutation.mutate()}
                className="h-8 rounded-lg text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-500/10"
              >
                <Trash2 className="size-3.5 mr-1" />
                Remove
              </Button>
            )}
          </div>
        </div>
        {showAvatarUpload && (
          <div className="mt-4 pt-4 border-t border-border/60">
            <AnimatedFileUpload
              variant="compact"
              title="Upload Profile Photo"
              subtitle="PNG, JPG, WebP or GIF · max 3 MB"
              badgeLabel="Profile Avatar"
              accept="image/png,image/jpeg,image/webp,image/gif"
              maxSizeBytes={3 * 1024 * 1024}
              multiple={false}
              onUploadFile={handleAvatarUploadFile}
            />
          </div>
        )}
      </div>

      {/* Pending Change Requests Banner */}
      {pendingRequests.length > 0 && (
        <div className="rounded-xl border border-amber-500/35 bg-[#FFFBEB] dark:bg-amber-500/10 p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-200">
            <AlertCircle className="size-4 shrink-0" />
            <span>Pending Profile Change Requests ({pendingRequests.length})</span>
          </div>
          <div className="divide-y divide-amber-500/20 text-xs">
            {pendingRequests.map((req) => (
              <div key={req.id} className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                <div>
                  <span className="font-semibold uppercase text-foreground">
                    {String(req.fieldCategory || "profile").replace(/_/g, " ")}
                    {req.fieldKey ? `: ${req.fieldKey.replace(/([A-Z])/g, " $1").replace(/_/g, " ")}` : ""}
                  </span>
                  <span className="text-muted-foreground ml-2">
                    ({formatPendingRequestSummary(req)})
                  </span>
                </div>
                <HzStatusPill label="Pending HR Approval" tone="warning" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* HumaniZen Module 17 Tabs */}
      <HzTabBar
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as ProfileTab)}
        tabs={[
          { id: "overview", label: "Job & Organization", icon: <Briefcase className="size-3.5" /> },
          { id: "personal", label: "Personal & Contact", icon: <Phone className="size-3.5" /> },
          { id: "statutory", label: "Statutory & Bank", icon: <ShieldCheck className="size-3.5" /> },
          { id: "security", label: "Security & Connected Accounts", icon: <KeyRound className="size-3.5" /> },
        ]}
      />

      {activeTab === "overview" && (
        <HzSectionCard
          title="Employment Information"
          description="Your active organizational assignment and reporting line"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <div className="flex justify-between py-2 border-b border-border/60">
                <span className="text-muted-foreground">Department</span>
                <span className="font-semibold text-foreground">{profile.department?.name || "—"}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-border/60">
                <span className="text-muted-foreground">Designation</span>
                <span className="font-semibold text-foreground">{profile.designation?.name || profile.position || "—"}</span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-muted-foreground">Workplace Branch</span>
                <span className="font-semibold text-foreground">{profile.branch?.name || "—"}</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between py-2 border-b border-border/60">
                <span className="text-muted-foreground">Reporting Manager</span>
                <span className="font-semibold text-foreground">
                  {profile.manager ? `${profile.manager.firstName} ${profile.manager.lastName}` : "Executive"}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-border/60">
                <span className="text-muted-foreground">Employment Type</span>
                <span className="font-semibold text-foreground capitalize">
                  {profile.employmentType?.replace("_", " ") || "Full Time"}
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-muted-foreground">Date of Joining</span>
                <span className="font-semibold text-foreground">
                  {profile.joinedAt ? format(new Date(profile.joinedAt), "dd MMMM yyyy") : "—"}
                </span>
              </div>
            </div>
          </div>
        </HzSectionCard>
      )}

      {activeTab === "personal" && (
        <HzSectionCard
          title="Personal & Contact Information"
          description="Direct self-service contact channels and demographic profile"
          actions={
            <Button variant="outline" size="xs" onClick={handleOpenDirectEdit} className="text-xs">
              <Edit2 className="size-3 mr-1" /> Edit Contact
            </Button>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <div className="flex justify-between py-2 border-b border-border/60">
                <span className="text-muted-foreground">Official Email</span>
                <span className="font-semibold text-foreground">{profile.email}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-border/60">
                <span className="text-muted-foreground">Primary Phone</span>
                <span className="font-semibold text-foreground">{profile.phone || "—"}</span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-muted-foreground">Gender</span>
                <span className="font-semibold text-foreground capitalize">{profile.gender || "—"}</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between py-2 border-b border-border/60">
                <span className="text-muted-foreground">Date of Birth</span>
                <span className="font-semibold text-foreground">
                  {profile.dateOfBirth ? format(new Date(profile.dateOfBirth), "dd MMM yyyy") : "—"}
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-muted-foreground">Tax Regime</span>
                <span className="font-semibold text-foreground uppercase">{profile.taxRegime || "new"} Regime</span>
              </div>
            </div>
          </div>
        </HzSectionCard>
      )}

      {activeTab === "statutory" && (
        <HzSectionCard
          title={
            revealedPii
              ? `Statutory Identifiers & Banking Credentials (Unmasked · ${revealSecondsLeft}s)`
              : "Statutory Identifiers & Banking Credentials (Masked)"
          }
          description="Modifying statutory IDs or salary payout bank details requires HR verification and approval."
          actions={
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={revealSensitiveMutation.isPending}
                onClick={() => {
                  if (revealedPii) {
                    setRevealedPii(null);
                    setRevealSecondsLeft(0);
                  } else {
                    revealSensitiveMutation.mutate();
                  }
                }}
                className="text-xs"
              >
                {revealSensitiveMutation.isPending ? (
                  <Loader2 className="size-3 mr-1 animate-spin" />
                ) : revealedPii ? (
                  <EyeOff className="size-3 mr-1" />
                ) : (
                  <Eye className="size-3 mr-1" />
                )}
                {revealedPii ? `Hide (${revealSecondsLeft}s)` : "Reveal Details"}
              </Button>
              <Button
                size="xs"
                onClick={() => handleOpenChangeRequest("bank", "bankAccount")}
                className="bg-primary hover:bg-primary/90 text-primary-foreground text-xs"
              >
                <Send className="size-3 mr-1" /> Request Update
              </Button>
            </div>
          }
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <div className="flex justify-between py-2 border-b border-border/60">
                <span className="text-muted-foreground">PAN</span>
                <span className="font-mono font-semibold text-foreground">
                  {revealedPii?.pan || profile.statutory?.panMasked || "—"}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-border/60">
                <span className="text-muted-foreground">Aadhaar</span>
                <span className="font-mono font-semibold text-foreground">
                  {revealedPii?.aadhaar || profile.statutory?.aadhaarMasked || "—"}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-border/60">
                <span className="text-muted-foreground">UAN</span>
                <span className="font-mono font-semibold text-foreground">
                  {revealedPii?.uan || profile.statutory?.uanMasked || "—"}
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-muted-foreground">PF Number</span>
                <span className="font-mono font-semibold text-foreground">
                  {revealedPii?.pfNumber || profile.statutory?.pfNumberMasked || "—"}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between py-2 border-b border-border/60">
                <span className="text-muted-foreground">Bank Name</span>
                <span className="font-semibold text-foreground">
                  {revealedPii?.bankName || profile.statutory?.bankName || "—"}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-border/60">
                <span className="text-muted-foreground">Account Number</span>
                <span className="font-mono font-semibold text-foreground">
                  {revealedPii?.bankAccount || profile.statutory?.bankAccountMasked || "—"}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-border/60">
                <span className="text-muted-foreground">IFSC Code</span>
                <span className="font-mono font-semibold text-foreground">
                  {revealedPii?.bankIfsc || profile.statutory?.bankIfsc || "—"}
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-muted-foreground">Bank Branch</span>
                <span className="font-semibold text-foreground">
                  {revealedPii?.bankBranch || profile.statutory?.bankBranch || "—"}
                </span>
              </div>
            </div>
          </div>
        </HzSectionCard>
      )}

      {activeTab === "security" && (
        <div className="space-y-6">
          {passwordUpdatedAt && (
            <div className="rounded-xl border border-emerald-500/35 bg-[#ECFDF5] dark:bg-emerald-500/10 p-4 flex items-start gap-3">
              <CheckCircle2 className="size-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="text-xs space-y-0.5">
                <p className="font-semibold text-emerald-800 dark:text-emerald-200">Password updated</p>
                <p className="text-emerald-700/90 dark:text-emerald-300/90">
                  Your new password is active ({passwordUpdatedAt}). You remain signed in on this device.
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <HzSectionCard
              className="lg:col-span-7"
              title="Change Password"
              description="Use at least 8 characters with uppercase, number, and special symbol."
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (pwdValid && !changePasswordMutation.isPending) {
                    changePasswordMutation.mutate();
                  }
                }}
                className="space-y-3.5"
              >
                <input
                  type="text"
                  name="username"
                  autoComplete="username"
                  value={user?.email || sessionProfile?.email || ""}
                  readOnly
                  tabIndex={-1}
                  aria-hidden="true"
                  className="sr-only"
                />
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Current Password</Label>
                  <div className="relative">
                    <Input
                      type={showPwd ? "text" : "password"}
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Enter current password"
                      className="h-9 pr-9 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                      aria-label="Toggle password visibility"
                    >
                      {showPwd ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                    </button>
                  </div>
                </div>
                <PasswordStrengthField
                  variant="inline"
                  label="New Password"
                  placeholder="Create strong password"
                  value={newPassword}
                  onChange={setNewPassword}
                  onSuggest={(generated) => setConfirmPassword(generated)}
                  inputTestId="ess-profile-new-password-input"
                />

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Confirm New Password</Label>
                  <Input
                    type={showPwd ? "text" : "password"}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="h-9 text-xs"
                  />
                  {newPassword && confirmPassword && (
                    <p className={`text-[11px] font-medium ${newPassword === confirmPassword ? "text-emerald-600" : "text-rose-500"}`}>
                      {newPassword === confirmPassword ? "Passwords match" : "Passwords do not match"}
                    </p>
                  )}
                </div>

                <div className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <Label className="text-xs font-semibold">Email Confirmation OTP *</Label>
                      <p className="text-[11px] text-muted-foreground">
                        {otpInfo?.maskedEmail
                          ? `Code sent to ${otpInfo.maskedEmail}`
                          : "Send a 6-digit confirmation code to your registered email."}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      disabled={!currentPassword.trim() || requestPasswordOtpMutation.isPending}
                      onClick={() => requestPasswordOtpMutation.mutate()}
                      className="text-xs"
                    >
                      {requestPasswordOtpMutation.isPending && <Loader2 className="size-3 mr-1 animate-spin" />}
                      {otpInfo ? "Resend OTP" : "Send Email OTP"}
                    </Button>
                  </div>
                  {otpInfo?.devOtp && (
                    <p className="text-[11px] font-mono text-primary font-semibold">
                      Dev OTP: {otpInfo.devOtp}
                    </p>
                  )}
                  <AnimatedOtpVerification
                    embedded
                    showShield={false}
                    showSubmitButton={false}
                    showResend={false}
                    value={otpCode}
                    onChange={setOtpCode}
                    title="6-Digit Email OTP"
                    subtitle={otpInfo?.maskedEmail ? `Code sent to ${otpInfo.maskedEmail}` : "Enter the 6-digit code from your email."}
                  />
                </div>

                <div className="flex justify-end pt-1">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={!pwdValid || changePasswordMutation.isPending}
                    className="h-9 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold"
                  >
                    {changePasswordMutation.isPending && <Loader2 className="size-3.5 mr-1.5 animate-spin" />}
                    Update Password
                  </Button>
                </div>
              </form>
            </HzSectionCard>

            <HzSectionCard
              className="lg:col-span-5"
              title="Active Session & Security"
              description="Current authenticated web workspace session"
            >
              <div className="space-y-3 text-xs">
                <div className="flex items-start gap-3 rounded-xl border border-primary/25 bg-primary/10 dark:bg-primary/10 p-3.5">
                  <Monitor className="size-5 text-primary shrink-0 mt-0.5" />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-foreground">Current Browser Session</p>
                      <HzStatusPill label="Active" tone="success" />
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate">
                      Signed in as {profile.email}
                    </p>
                  </div>
                </div>
                <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Security Checks</span>
                    <HzStatusPill label="Protected" tone="brand" showDot={false} />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Password updates are audited automatically and linked social accounts below support one-click SSO.
                  </p>
                </div>
              </div>
            </HzSectionCard>
          </div>

          <LinkedAccountsCard />
        </div>
      )}

      {/* DIRECT EDIT DIALOG */}
      <Dialog open={isDirectEditOpen} onOpenChange={setIsDirectEditOpen}>
        <DialogContent className="max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle>Edit Contact Profile</DialogTitle>
            <DialogDescription>Directly updates your primary phone number and demographic settings.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="edit-phone" className="text-xs font-semibold">Primary Phone</Label>
              <Input
                id="edit-phone"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="+91 98765 43210"
                className="h-9 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-gender" className="text-xs font-semibold">Gender</Label>
              <Select value={genderInput} onValueChange={setGenderInput}>
                <SelectTrigger id="edit-gender" className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsDirectEditOpen(false)}>Cancel</Button>
            <Button
              size="sm"
              onClick={() => directEditMutation.mutate({ phone: phoneInput, gender: genderInput })}
              disabled={directEditMutation.isPending}
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              {directEditMutation.isPending && <Loader2 className="size-3.5 animate-spin mr-1.5" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CHANGE REQUEST WORKFLOW DIALOG */}
      <Dialog open={isChangeRequestOpen} onOpenChange={setIsChangeRequestOpen}>
        <DialogContent className="max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle>Submit Profile Change Request</DialogTitle>
            <DialogDescription>Official request will be queued for review and approval by HR administration.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Field Category</Label>
              <Select
                value={changeCategory}
                onValueChange={(val) => {
                  setChangeCategory(val);
                  setChangeKey(val === "bank" ? "bankAccount" : val === "statutory" ? "pan" : "legalName");
                }}
              >
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="bank">Banking Details</SelectItem>
                  <SelectItem value="statutory">Statutory ID (PAN / Aadhaar)</SelectItem>
                  <SelectItem value="personal">Legal Name</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Target Field</Label>
              <Select value={changeKey} onValueChange={setChangeKey}>
                <SelectTrigger className="h-9 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {changeCategory === "bank" && (
                    <>
                      <SelectItem value="bankAccount">Bank Account Number</SelectItem>
                      <SelectItem value="bankIfsc">Bank IFSC Code</SelectItem>
                      <SelectItem value="bankName">Bank Institution Name</SelectItem>
                      <SelectItem value="bankBranch">Bank Branch</SelectItem>
                    </>
                  )}
                  {changeCategory === "statutory" && (
                    <>
                      <SelectItem value="pan">Permanent Account Number (PAN)</SelectItem>
                      <SelectItem value="aadhaar">Aadhaar Identifier</SelectItem>
                      <SelectItem value="uan">Universal Account Number (UAN)</SelectItem>
                    </>
                  )}
                  {changeCategory === "personal" && (
                    <SelectItem value="legalName">Legal Full Name</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Proposed New Value *</Label>
              <Input
                value={changeValue}
                onChange={(e) => setChangeValue(e.target.value)}
                placeholder="Enter verified new value"
                className="h-9 text-xs"
                required
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setIsChangeRequestOpen(false)}>Cancel</Button>
            <Button
              size="sm"
              onClick={() => {
                if (!changeValue.trim()) {
                  toast.error("Please provide a new value");
                  return;
                }
                changeRequestMutation.mutate({
                  fieldCategory: changeCategory,
                  fieldKey: changeKey,
                  newValue: changeValue.trim(),
                });
              }}
              disabled={changeRequestMutation.isPending}
              className="bg-primary hover:bg-primary/90 text-primary-foreground"
            >
              {changeRequestMutation.isPending && <Loader2 className="size-3.5 animate-spin mr-1.5" />}
              Submit to HR
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </HzPageShell>
  );
}

export default MyProfileView;
