"use client";

import * as React from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { toast } from "sonner";
import {
  CATEGORY_OPTIONS,
  ChannelHealth,
  ChannelsConfig,
  DisplayConfig,
  MAINTENANCE_TYPE_OPTIONS,
  NotificationTemplateItem,
  POPUP_FREQUENCY_OPTIONS,
  POPUP_TYPE_OPTIONS,
  PRIORITY_OPTIONS,
  TEMPLATE_PLACEHOLDERS,
  resolvePreviewImageUrl,
} from "./types";

interface WizardProps {
  channelHealth?: ChannelHealth;
  templates: NotificationTemplateItem[];
  initialTemplate?: NotificationTemplateItem | null;
  initialCategory?: string;
  onSuccess: () => void;
  onCancel?: () => void;
}

const STEPS = [
  { id: 1, title: "Basic Info", icon: "ph-duotone ph-note-pencil" },
  { id: 2, title: "Audience", icon: "ph-duotone ph-users-three" },
  { id: 3, title: "Channels", icon: "ph-duotone ph-paper-plane-tilt" },
  { id: 4, title: "Display Rules", icon: "ph-duotone ph-sliders" },
  { id: 5, title: "Schedule & Publish", icon: "ph-duotone ph-rocket-launch" },
];

export function CreateNotificationWizard({
  channelHealth,
  templates,
  initialTemplate,
  initialCategory,
  onSuccess,
  onCancel,
}: WizardProps) {
  const [step, setStep] = React.useState(1);

  // Step 1: Basic Info
  const [title, setTitle] = React.useState(initialTemplate?.title || "");
  const [shortDescription, setShortDescription] = React.useState(initialTemplate?.shortDescription || "");
  const [message, setMessage] = React.useState(initialTemplate?.message || "");
  const [category, setCategory] = React.useState(initialTemplate?.category || initialCategory || "general_announcement");
  const [customCategory, setCustomCategory] = React.useState("");
  const [priority, setPriority] = React.useState<"low" | "normal" | "high" | "critical">(
    initialTemplate?.defaultPriority || "normal"
  );
  const [icon, setIcon] = React.useState("ph-megaphone");
  const [imageUrl, setImageUrl] = React.useState<string>(initialTemplate?.defaultImageUrl || "");
  const [attachment, setAttachment] = React.useState<{
    url: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  } | null>(null);
  const [actionLabel, setActionLabel] = React.useState(initialTemplate?.defaultCtaLabel || "");
  const [actionUrl, setActionUrl] = React.useState(initialTemplate?.defaultCtaUrl || "");
  const [templateId, setTemplateId] = React.useState<string | null>(initialTemplate?.id || null);

  // Maintenance metadata (shown when category === "maintenance")
  const [maintType, setMaintType] = React.useState("scheduled_maintenance");
  const [maintApp, setMaintApp] = React.useState<"all" | "web_cms" | "mobile_app" | "api" | "ess" | "hr">("all");
  const [maintModulesText, setMaintModulesText] = React.useState("Attendance, Payroll, Mobile Sync");
  const [maintInstructions, setMaintInstructions] = React.useState("Please save all pending edits 10 minutes before the window starts.");
  const [maintSupportContact, setMaintSupportContact] = React.useState("support@masterhrms.com");
  const [maintStartAt, setMaintStartAt] = React.useState("");
  const [maintExpectedEndAt, setMaintExpectedEndAt] = React.useState("");

  // Step 2: Audience Selection
  const [audienceGroup, setAudienceGroup] = React.useState<"global" | "tenant" | "role" | "department" | "individual">("global");
  const [audienceMode, setAudienceMode] = React.useState<string>("global_all_tenants");
  const [selectedTenantIds, setSelectedTenantIds] = React.useState<string[]>([]);
  const [selectedPlanIds, setSelectedPlanIds] = React.useState<string[]>([]);
  const [selectedRoleNames, setSelectedRoleNames] = React.useState<string[]>([]);
  const [selectedWsRoleIds, setSelectedWsRoleIds] = React.useState<string[]>([]);
  const [selectedDepartmentIds, setSelectedDepartmentIds] = React.useState<string[]>([]);
  const [selectedBranchIds, setSelectedBranchIds] = React.useState<string[]>([]);
  const [selectedUsers, setSelectedUsers] = React.useState<
    Array<{ userId: string; tenantId: string; fullName: string; email: string; tenantName: string; role: string }>
  >([]);
  const [userSearchQuery, setUserSearchQuery] = React.useState("");

  // Step 3: Delivery Channels
  const [channels, setChannels] = React.useState<ChannelsConfig>({
    inApp: true,
    mobilePush: true,
    inAppPopup: Boolean(initialTemplate?.defaultChannelsJson?.inAppPopup),
    webPush: true,
    email: false,
  });

  // Step 4: Display Behavior
  const [displayConfig, setDisplayConfig] = React.useState<DisplayConfig>({
    showInNotificationCenter: true,
    showAsPopup: Boolean(initialTemplate?.defaultPopupConfigJson?.showAsPopup),
    showAsPush: true,
    showOnDashboard: false,
    showOnLogin: false,
    pinAnnouncement: false,
    allowDismiss: true,
    requireAcknowledgement: Boolean(initialTemplate?.defaultPopupConfigJson?.requireAcknowledgement),
    popupFrequency: initialTemplate?.defaultPopupConfigJson?.popupFrequency || "once_per_user",
    customFrequencyHours: 24,
    popupType: initialTemplate?.defaultPopupConfigJson?.popupType || "standard_announcement",
  });

  // Step 5: Schedule & Publish
  const [publishMode, setPublishMode] = React.useState<"draft" | "immediate" | "scheduled">("immediate");
  const [scheduledAt, setScheduledAt] = React.useState("");
  const [expiresAt, setExpiresAt] = React.useState("");
  const [confirmGlobalChecked, setConfirmGlobalChecked] = React.useState(false);

  const imageInputRef = React.useRef<HTMLInputElement>(null);
  const attachInputRef = React.useRef<HTMLInputElement>(null);

  // Apply template when clicked
  const applyTemplate = (tpl: NotificationTemplateItem) => {
    setTemplateId(tpl.id);
    setTitle(tpl.title);
    setShortDescription(tpl.shortDescription || "");
    setMessage(tpl.message);
    setCategory(tpl.category);
    setPriority(tpl.defaultPriority);
    if (tpl.defaultImageUrl) setImageUrl(tpl.defaultImageUrl);
    if (tpl.defaultCtaLabel) setActionLabel(tpl.defaultCtaLabel);
    if (tpl.defaultCtaUrl) setActionUrl(tpl.defaultCtaUrl);
    if (tpl.defaultChannelsJson) setChannels((c) => ({ ...c, ...tpl.defaultChannelsJson }));
    if (tpl.defaultPopupConfigJson) setDisplayConfig((d) => ({ ...d, ...tpl.defaultPopupConfigJson }));
    toast.success(`Applied template "${tpl.name}"`);
  };

  // Fetch Targeting Catalog (Tenants, Plans, RBAC Roles, Departments, Branches)
  const catalogQuery = useQuery({
    queryKey: ["super-notif-targeting-catalog"],
    queryFn: async () => {
      const res = await api.get("/super/notifications/targeting-catalog");
      return (res as any)?.data || res || {};
    },
    staleTime: 60_000,
  });

  const catalog = catalogQuery.data || {
    tenants: [],
    plans: [],
    roleNames: [],
    workspaceRoles: [],
    departments: [],
    branches: [],
  };

  // Search individual users
  const userSearchQueryRes = useQuery({
    queryKey: ["super-notif-user-search", userSearchQuery],
    enabled: audienceGroup === "individual",
    queryFn: async () => {
      const res = await api.get("/super/notifications/search-users", {
        params: { q: userSearchQuery, limit: 25 },
      });
      return ((res as any)?.data?.users || (res as any)?.users || []) as Array<any>;
    },
  });

  // Build audience object for live preview & submission
  const audiencePayload = React.useMemo(
    () => ({
      mode: audienceMode,
      tenantIds: selectedTenantIds.length ? selectedTenantIds : undefined,
      planIds: selectedPlanIds.length ? selectedPlanIds : undefined,
      roleNames: selectedRoleNames.length ? selectedRoleNames : undefined,
      workspaceRoleIds: selectedWsRoleIds.length ? selectedWsRoleIds : undefined,
      departmentIds: selectedDepartmentIds.length ? selectedDepartmentIds : undefined,
      branchIds: selectedBranchIds.length ? selectedBranchIds : undefined,
      userIds: selectedUsers.length ? selectedUsers.map((u) => u.userId) : undefined,
    }),
    [
      audienceMode,
      selectedTenantIds,
      selectedPlanIds,
      selectedRoleNames,
      selectedWsRoleIds,
      selectedDepartmentIds,
      selectedBranchIds,
      selectedUsers,
    ]
  );

  // Live Server Recipient Preview (never mocked!)
  const previewQuery = useQuery({
    queryKey: ["super-notif-recipient-preview", JSON.stringify(audiencePayload)],
    enabled: step === 2 || step === 5,
    queryFn: async () => {
      const res = await api.post("/super/notifications/preview-recipients", {
        audience: audiencePayload,
      });
      return (res as any)?.data || res || { tenantCount: 0, userCount: 0, roleBreakdown: {}, tenantBreakdown: [], sampleRecipients: [] };
    },
  });

  const previewData = previewQuery.data || {
    tenantCount: 0,
    userCount: 0,
    roleBreakdown: {},
    tenantBreakdown: [],
    sampleRecipients: [],
  };

  // Image Upload Mutation
  const uploadImageMut = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append("image", file);
      const res = await api.post("/super/notifications/upload-image", fd);
      return (res as any)?.data || res;
    },
    onSuccess: (data) => {
      if (data?.imageUrl) {
        setImageUrl(data.imageUrl);
        toast.success("Notification image uploaded");
      }
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Image upload failed");
    },
  });

  // Optional Attachment Upload
  const uploadAttachMut = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append("file", file);
      const res = await api.post("/super/notifications/upload-attachment", fd);
      return (res as any)?.data || res;
    },
    onSuccess: (data) => {
      if (data?.url) {
        setAttachment(data);
        toast.success(`Attached "${data.fileName}"`);
      }
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Attachment upload failed");
    },
  });

  // Final Submit Mutation
  const createMut = useMutation({
    mutationFn: async () => {
      const toIso = (val: string) => (val ? new Date(val).toISOString() : null);
      const payload = {
        title: title.trim(),
        shortDescription: shortDescription.trim() || null,
        message: message.trim(),
        category,
        customCategory: category === "custom" ? customCategory.trim() || null : null,
        priority,
        icon,
        imageUrl: imageUrl.trim() || null,
        attachmentMetadata: attachment || null,
        actionLabel: actionLabel.trim() || null,
        actionUrl: actionUrl.trim() || null,
        audience: audiencePayload,
        channels: {
          ...channels,
          email: channelHealth?.email?.configured ? channels.email : false,
        },
        displayConfig: {
          ...displayConfig,
          showAsPopup: displayConfig.showAsPopup || channels.inAppPopup,
        },
        maintenance:
          category === "maintenance"
            ? {
                maintenanceType: maintType,
                severity: priority,
                affectedApplication: maintApp,
                affectedModules: maintModulesText
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean),
                instructions: maintInstructions.trim() || null,
                supportContact: maintSupportContact.trim() || null,
                lifecycleStatus:
                  publishMode === "draft"
                    ? "draft"
                    : publishMode === "scheduled"
                    ? "scheduled"
                    : "notification_sent",
                startAt: toIso(maintStartAt || scheduledAt),
                expectedEndAt: toIso(maintExpectedEndAt || expiresAt),
              }
            : null,
        templateId,
        publishMode,
        scheduledAt: publishMode === "scheduled" ? toIso(scheduledAt) : null,
        expiresAt: toIso(expiresAt),
      };

      const res = await api.post("/super/notifications", payload);
      return (res as any)?.data || res;
    },
    onSuccess: (res) => {
      const queued = Boolean(res?.queued);
      toast.success(
        queued
          ? "Notification accepted and queued for asynchronous delivery."
          : publishMode === "scheduled"
          ? "Notification scheduled in UTC."
          : "Draft saved successfully."
      );
      onSuccess();
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to create notification");
    },
  });

  const toggleId = (list: string[], id: string, setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const canNextStep1 = title.trim().length > 0 && message.trim().length > 0;
  const requiresGlobalConfirm =
    publishMode === "immediate" && (previewData.userCount >= 5 || audienceMode.startsWith("global"));

  const resolvedImg = resolvePreviewImageUrl(imageUrl);

  return (
    <div className="space-y-6">
      {/* Stepper Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {STEPS.map((s) => {
          const active = step === s.id;
          const done = step > s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all ${
                active
                  ? "border-primary bg-primary/10 text-primary shadow-xs"
                  : done
                  ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400"
                  : "border-border/80 bg-card text-muted-foreground hover:bg-muted/40"
              }`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                  active
                    ? "bg-primary text-white"
                    : done
                    ? "bg-emerald-600 text-white"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {done ? <i className="ph-bold ph-check" /> : s.id}
              </span>
              <span className="text-xs font-semibold truncate">{s.title}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Wizard Form */}
        <div className="xl:col-span-8 space-y-5">
          {/* ── STEP 1: BASIC INFORMATION ── */}
          {step === 1 && (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <i className="ph-duotone ph-note-pencil text-primary text-lg" />
                  Step 1 — Basic Information &amp; Media
                </CardTitle>
                <CardDescription>
                  Compose the notification payload, choose category &amp; priority, or load a verified template.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {templates.length > 0 && (
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">Quick-Fill From Template</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {templates.slice(0, 6).map((t) => (
                        <Button
                          key={t.id}
                          type="button"
                          variant={templateId === t.id ? "primary" : "outline"}
                          size="xs"
                          onClick={() => applyTemplate(t)}
                        >
                          <i className="ph ph-file-text mr-1" />
                          {t.name}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="gn-category">Category</Label>
                    <select
                      id="gn-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full h-10 rounded-lg border border-input bg-background px-3 text-sm"
                    >
                      {CATEGORY_OPTIONS.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="gn-priority">Priority Level</Label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {PRIORITY_OPTIONS.map((p) => (
                        <Button
                          key={p.value}
                          type="button"
                          size="sm"
                          variant={priority === p.value ? "primary" : "outline"}
                          onClick={() => setPriority(p.value)}
                        >
                          {p.label}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>

                {category === "custom" && (
                  <div className="space-y-1.5">
                    <Label htmlFor="gn-custom-cat">Custom Category Name</Label>
                    <Input
                      id="gn-custom-cat"
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      placeholder="e.g., Compliance Notice, Townhall"
                      maxLength={80}
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="gn-title">Notification Title *</Label>
                  <Input
                    id="gn-title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Scheduled Maintenance Window or Happy Diwali!"
                    maxLength={200}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="gn-short">Short Description (Push / Card Preview)</Label>
                  <Input
                    id="gn-short"
                    value={shortDescription}
                    onChange={(e) => setShortDescription(e.target.value)}
                    placeholder="Brief 1-line summary shown in mobile push & notification bell list"
                    maxLength={320}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="gn-msg">Full Message *</Label>
                    <span className="text-[11px] text-muted-foreground">{message.length} / 5000</span>
                  </div>
                  <Textarea
                    id="gn-msg"
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Full details rendered in the Notification Center and Announcement Popup..."
                  />
                  <div className="flex flex-wrap items-center gap-1 pt-1">
                    <span className="text-[11px] text-muted-foreground mr-1">Insert safe placeholder:</span>
                    {TEMPLATE_PLACEHOLDERS.slice(0, 5).map((ph) => (
                      <button
                        key={ph}
                        type="button"
                        onClick={() => setMessage((m) => `${m}${m.endsWith(" ") || !m ? "" : " "}${ph}`)}
                        className="rounded border border-border/80 bg-muted/40 px-1.5 py-0.5 text-[10px] font-mono text-foreground hover:bg-primary/10 hover:text-primary"
                      >
                        {ph}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Maintenance-specific details */}
                {category === "maintenance" && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                        <i className="ph-duotone ph-wrench text-base" />
                        Maintenance Announcement Metadata (Announcement Only — Does NOT Auto-Lockout Users)
                      </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Maintenance Type</Label>
                        <select
                          value={maintType}
                          onChange={(e) => setMaintType(e.target.value)}
                          className="w-full h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
                        >
                          {MAINTENANCE_TYPE_OPTIONS.map((m) => (
                            <option key={m.value} value={m.value}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Affected Application</Label>
                        <select
                          value={maintApp}
                          onChange={(e) => setMaintApp(e.target.value as any)}
                          className="w-full h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
                        >
                          <option value="all">All Applications (Web + Mobile + API)</option>
                          <option value="web_cms">Web CMS</option>
                          <option value="mobile_app">Mobile App (iOS / Android)</option>
                          <option value="api">Backend API</option>
                          <option value="ess">Employee Self-Service (ESS)</option>
                          <option value="hr">HR Workspace</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Maintenance Start (Local → stored UTC)</Label>
                        <Input
                          type="datetime-local"
                          value={maintStartAt}
                          onChange={(e) => setMaintStartAt(e.target.value)}
                          className="h-9 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Expected End Time</Label>
                        <Input
                          type="datetime-local"
                          value={maintExpectedEndAt}
                          onChange={(e) => setMaintExpectedEndAt(e.target.value)}
                          className="h-9 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Affected Modules (comma-separated)</Label>
                        <Input
                          value={maintModulesText}
                          onChange={(e) => setMaintModulesText(e.target.value)}
                          className="h-9 text-xs"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Support Contact</Label>
                        <Input
                          value={maintSupportContact}
                          onChange={(e) => setMaintSupportContact(e.target.value)}
                          className="h-9 text-xs"
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">User-Facing Instructions</Label>
                      <Input
                        value={maintInstructions}
                        onChange={(e) => setMaintInstructions(e.target.value)}
                        className="h-9 text-xs"
                      />
                    </div>
                  </div>
                )}

                {/* Featured Image & Attachment */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                  <div className="space-y-2 rounded-xl border border-border/80 p-3.5 bg-muted/20">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-semibold">Featured Banner Image (JPG/PNG/WebP)</Label>
                      {imageUrl && (
                        <Button type="button" variant="ghost" size="xs" onClick={() => setImageUrl("")}>
                          Remove
                        </Button>
                      )}
                    </div>
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) uploadImageMut.mutate(f);
                        e.target.value = "";
                      }}
                    />
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={uploadImageMut.isPending}
                        onClick={() => imageInputRef.current?.click()}
                      >
                        <i className="ph ph-upload-simple mr-1.5" />
                        {uploadImageMut.isPending ? "Uploading..." : imageUrl ? "Replace Image" : "Upload Image"}
                      </Button>
                      <Input
                        value={imageUrl}
                        onChange={(e) => setImageUrl(e.target.value)}
                        placeholder="Or paste /uploads/... or https://..."
                        className="h-9 text-xs"
                      />
                    </div>
                    {resolvedImg && (
                      <img
                        src={resolvedImg}
                        alt="Notification preview"
                        className="w-full h-28 object-cover rounded-lg border border-border/80"
                      />
                    )}
                  </div>

                  <div className="space-y-2 rounded-xl border border-border/80 p-3.5 bg-muted/20">
                    <div className="flex items-center justify-between">
                      <Label className="text-xs font-semibold">Optional Attachment &amp; CTA</Label>
                      {attachment && (
                        <Button type="button" variant="ghost" size="xs" onClick={() => setAttachment(null)}>
                          Remove
                        </Button>
                      )}
                    </div>
                    <input
                      ref={attachInputRef}
                      type="file"
                      accept="application/pdf,image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) uploadAttachMut.mutate(f);
                        e.target.value = "";
                      }}
                    />
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={uploadAttachMut.isPending}
                        onClick={() => attachInputRef.current?.click()}
                      >
                        <i className="ph ph-paperclip mr-1.5" />
                        {uploadAttachMut.isPending ? "Uploading..." : attachment ? "Replace File" : "Attach PDF/Image"}
                      </Button>
                      {attachment && (
                        <span className="text-xs text-muted-foreground truncate">{attachment.fileName}</span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <Input
                        value={actionLabel}
                        onChange={(e) => setActionLabel(e.target.value)}
                        placeholder="CTA Label (e.g., View Policy)"
                        className="h-9 text-xs"
                      />
                      <Input
                        value={actionUrl}
                        onChange={(e) => setActionUrl(e.target.value)}
                        placeholder="CTA URL (/me/... or https://...)"
                        className="h-9 text-xs"
                      />
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* ── STEP 2: AUDIENCE SELECTION ── */}
          {step === 2 && (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <i className="ph-duotone ph-users-three text-primary text-lg" />
                  Step 2 — Server-Authoritative Audience Selection
                </CardTitle>
                <CardDescription>
                  Target globally, by tenant/plan, RBAC roles, departments/branches, or specific individuals. Recipients are resolved strictly on the server.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: "global", label: "Global Audience", defaultMode: "global_all_tenants" },
                    { id: "tenant", label: "Tenant-Specific", defaultMode: "tenant_selected" },
                    { id: "role", label: "Role-Based (RBAC)", defaultMode: "role_based" },
                    { id: "department", label: "Department / Branch", defaultMode: "department_based" },
                    { id: "individual", label: "Individual Users", defaultMode: "individual" },
                  ].map((g) => (
                    <Button
                      key={g.id}
                      type="button"
                      size="sm"
                      variant={audienceGroup === g.id ? "primary" : "outline"}
                      onClick={() => {
                        setAudienceGroup(g.id as any);
                        setAudienceMode(g.defaultMode);
                      }}
                    >
                      {g.label}
                    </Button>
                  ))}
                </div>

                {audienceGroup === "global" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {[
                      { mode: "global_all_tenants", label: "All Active Tenants (All Users)", desc: "Every active non-super-admin member across tenants" },
                      { mode: "global_all_hr", label: "All HR Users Across Tenants", desc: "HR Admins, HR Managers, HR Executives & Tenant Admins" },
                      { mode: "global_all_employees", label: "All Employees Across Tenants", desc: "Standard employees, managers & staff" },
                      { mode: "global_all_users", label: "All Active Users", desc: "Complete cross-tenant workspace user directory" },
                      { mode: "global_mobile_users", label: "All Mobile App Users", desc: "Users with active native mobile sessions or push tokens" },
                    ].map((opt) => (
                      <button
                        key={opt.mode}
                        type="button"
                        onClick={() => setAudienceMode(opt.mode)}
                        className={`rounded-xl border p-3 text-left transition-all ${
                          audienceMode === opt.mode
                            ? "border-primary bg-primary/10"
                            : "border-border/80 hover:bg-muted/40"
                        }`}
                      >
                        <div className="text-sm font-semibold text-foreground">{opt.label}</div>
                        <div className="text-xs text-muted-foreground mt-0.5">{opt.desc}</div>
                      </button>
                    ))}
                  </div>
                )}

                {audienceGroup === "tenant" && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { mode: "tenant_selected", label: "Selected Tenants (All)" },
                        { mode: "tenant_admins", label: "Tenant Administrators" },
                        { mode: "tenant_hr", label: "Selected Tenant HR" },
                        { mode: "tenant_employees", label: "Selected Tenant Employees" },
                        { mode: "tenant_plans", label: "By Subscription Plan" },
                      ].map((m) => (
                        <Button
                          key={m.mode}
                          type="button"
                          size="xs"
                          variant={audienceMode === m.mode ? "primary" : "outline"}
                          onClick={() => setAudienceMode(m.mode)}
                        >
                          {m.label}
                        </Button>
                      ))}
                    </div>

                    {audienceMode === "tenant_plans" ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto p-1">
                        {(catalog.plans || []).map((p: any) => (
                          <label
                            key={p.id}
                            className="flex items-center gap-2 rounded-lg border border-border/80 p-2.5 text-sm cursor-pointer hover:bg-muted/40"
                          >
                            <input
                              type="checkbox"
                              checked={selectedPlanIds.includes(p.id)}
                              onChange={() => toggleId(selectedPlanIds, p.id, setSelectedPlanIds)}
                            />
                            <span className="font-medium">{p.name}</span>
                            <Badge variant="soft" className="ml-auto text-[10px]">{p.code}</Badge>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto p-1">
                        {(catalog.tenants || []).map((t: any) => (
                          <label
                            key={t.id}
                            className="flex items-center gap-2 rounded-lg border border-border/80 p-2.5 text-sm cursor-pointer hover:bg-muted/40"
                          >
                            <input
                              type="checkbox"
                              checked={selectedTenantIds.includes(t.id)}
                              onChange={() => toggleId(selectedTenantIds, t.id, setSelectedTenantIds)}
                            />
                            <div className="min-w-0">
                              <div className="font-medium truncate">{t.name}</div>
                              <div className="text-[11px] text-muted-foreground">{t.slug}</div>
                            </div>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {audienceGroup === "role" && (
                  <div className="space-y-3">
                    <p className="text-xs text-muted-foreground">
                      Roles below are loaded live from the MasterHRMS RBAC database (`AppRole` &amp; `WorkspaceRole`).
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {(catalog.roleNames || []).map((r: string) => (
                        <Button
                          key={r}
                          type="button"
                          size="sm"
                          variant={selectedRoleNames.includes(r) ? "primary" : "outline"}
                          onClick={() => toggleId(selectedRoleNames, r, setSelectedRoleNames)}
                        >
                          {r}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}

                {audienceGroup === "department" && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-xs font-semibold">Departments ({selectedDepartmentIds.length} selected)</Label>
                      <div className="max-h-56 overflow-y-auto space-y-1.5 rounded-lg border border-border/80 p-2">
                        {(catalog.departments || []).map((d: any) => (
                          <label key={d.id} className="flex items-center gap-2 text-xs p-1.5 rounded hover:bg-muted/40 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={selectedDepartmentIds.includes(d.id)}
                              onChange={() => toggleId(selectedDepartmentIds, d.id, setSelectedDepartmentIds)}
                            />
                            <span>{d.name}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-xs font-semibold">Branches / Locations ({selectedBranchIds.length} selected)</Label>
                      <div className="max-h-56 overflow-y-auto space-y-1.5 rounded-lg border border-border/80 p-2">
                        {(catalog.branches || []).map((b: any) => (
                          <label key={b.id} className="flex items-center gap-2 text-xs p-1.5 rounded hover:bg-muted/40 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={selectedBranchIds.includes(b.id)}
                              onChange={() => toggleId(selectedBranchIds, b.id, setSelectedBranchIds)}
                            />
                            <span>{b.name}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {audienceGroup === "individual" && (
                  <div className="space-y-3">
                    <Input
                      value={userSearchQuery}
                      onChange={(e) => setUserSearchQuery(e.target.value)}
                      placeholder="Search by employee name, email, or employee ID..."
                    />
                    {selectedUsers.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {selectedUsers.map((u) => (
                          <Badge key={`${u.tenantId}:${u.userId}`} variant="soft" className="gap-1.5 pr-1">
                            {u.fullName} ({u.tenantName})
                            <button
                              type="button"
                              onClick={() => setSelectedUsers((prev) => prev.filter((x) => x.userId !== u.userId))}
                              className="hover:text-rose-600"
                            >
                              <i className="ph ph-x text-xs" />
                            </button>
                          </Badge>
                        ))}
                      </div>
                    )}
                    <div className="max-h-60 overflow-y-auto border border-border/80 rounded-lg divide-y divide-border/60">
                      {(userSearchQueryRes.data || []).map((u: any) => {
                        const checked = selectedUsers.some((x) => x.userId === u.userId);
                        return (
                          <div
                            key={`${u.tenantId}:${u.userId}`}
                            className="flex items-center justify-between p-2.5 text-xs hover:bg-muted/40"
                          >
                            <div>
                              <div className="font-semibold text-foreground">{u.fullName}</div>
                              <div className="text-muted-foreground">
                                {u.email} · {u.tenantName} · <span className="uppercase">{u.role}</span>
                              </div>
                            </div>
                            <Button
                              type="button"
                              size="xs"
                              variant={checked ? "secondary" : "outline"}
                              onClick={() =>
                                checked
                                  ? setSelectedUsers((p) => p.filter((x) => x.userId !== u.userId))
                                  : setSelectedUsers((p) => [...p, u])
                              }
                            >
                              {checked ? "Selected" : "Add"}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Server Recipient Preview Summary */}
                <div className="rounded-xl border border-primary/25 bg-primary/5 p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-primary flex items-center gap-1.5">
                      <i className="ph-duotone ph-shield-check text-base" />
                      Live Server Recipient Preview
                    </span>
                    <Badge variant="info">
                      {previewQuery.isFetching
                        ? "Calculating..."
                        : `${previewData.tenantCount} Tenants · ${previewData.userCount} Users`}
                    </Badge>
                  </div>
                  {previewData.sampleRecipients?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {previewData.sampleRecipients.slice(0, 8).map((r: any) => (
                        <Badge key={`${r.tenantId}:${r.userId}`} variant="secondary" className="text-[11px]">
                          {r.fullName} · {r.primaryRole}
                        </Badge>
                      ))}
                      {previewData.userCount > 8 && (
                        <Badge variant="soft" className="text-[11px]">
                          +{previewData.userCount - 8} more
                        </Badge>
                      )}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* ── STEP 3: DELIVERY CHANNELS ── */}
          {step === 3 && (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <i className="ph-duotone ph-paper-plane-tilt text-primary text-lg" />
                  Step 3 — Delivery Channels (Live Integration Status)
                </CardTitle>
                <CardDescription>
                  Each channel maintains an independent delivery log, retry queue, and status. Unconfigured integrations cannot be enabled.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {[
                  {
                    key: "inApp" as const,
                    label: "In-App Notification Center",
                    desc: channelHealth?.inApp?.detail || "Persistent inbox with realtime Socket.IO & Pusher updates",
                    configured: true,
                    icon: "ph-duotone ph-bell",
                  },
                  {
                    key: "mobilePush" as const,
                    label: "Mobile Push Notification (Android & iOS)",
                    desc: channelHealth?.mobilePush?.detail || "FCM HTTP v1 + Expo Push Service with compact non-PII payload",
                    configured: channelHealth ? channelHealth.mobilePush.configured || channelHealth.mobilePush.expoConfigured : true,
                    icon: "ph-duotone ph-device-mobile",
                  },
                  {
                    key: "inAppPopup" as const,
                    label: "In-App Popup Announcement",
                    desc: channelHealth?.inAppPopup?.detail || "Server-queued Web Dialog & Native iOS 26+ formSheet popup",
                    configured: true,
                    icon: "ph-duotone ph-browsers",
                  },
                  {
                    key: "webPush" as const,
                    label: "Web Browser Push (Service Worker VAPID)",
                    desc: channelHealth?.webPush?.detail || "RFC 8291/8292 desktop & web push notifications",
                    configured: channelHealth ? channelHealth.webPush.configured : true,
                    icon: "ph-duotone ph-globe",
                  },
                  {
                    key: "email" as const,
                    label: "Email Dispatch (Durable Outbox)",
                    desc: channelHealth?.email?.detail || "Verified SMTP transactional outbox",
                    configured: Boolean(channelHealth?.email?.configured),
                    icon: "ph-duotone ph-envelope-simple",
                  },
                ].map((ch) => (
                  <div
                    key={ch.key}
                    className={`flex items-center justify-between rounded-xl border p-3.5 ${
                      ch.configured ? "border-border/80 bg-card" : "border-border/60 bg-muted/30 opacity-70"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="h-9 w-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <i className={`${ch.icon} text-lg`} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-foreground">{ch.label}</span>
                          <Badge variant={ch.configured ? "success" : "destructive"} className="text-[10px]">
                            {ch.configured ? "Configured" : "Not Configured"}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">{ch.desc}</p>
                      </div>
                    </div>
                    <Switch
                      checked={ch.configured && channels[ch.key]}
                      disabled={!ch.configured}
                      onCheckedChange={(checked) => {
                        setChannels((prev) => ({ ...prev, [ch.key]: checked }));
                        if (ch.key === "inAppPopup") {
                          setDisplayConfig((prev) => ({ ...prev, showAsPopup: checked }));
                        }
                      }}
                    />
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* ── STEP 4: DISPLAY BEHAVIOR ── */}
          {step === 4 && (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <i className="ph-duotone ph-sliders text-primary text-lg" />
                  Step 4 — Notification Display &amp; Popup Behavior
                </CardTitle>
                <CardDescription>
                  Configure placement, dismissal rules, acknowledgement requirements, and popup frequency without creating intrusive loops.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { key: "showInNotificationCenter" as const, label: "Show in Notification Center" },
                    { key: "showAsPopup" as const, label: "Show as In-App Popup" },
                    { key: "showAsPush" as const, label: "Show as Push Notification" },
                    { key: "showOnDashboard" as const, label: "Show Banner on Dashboard" },
                    { key: "showOnLogin" as const, label: "Show on Login / Session Start" },
                    { key: "pinAnnouncement" as const, label: "Pin Announcement to Top" },
                    { key: "allowDismiss" as const, label: "Allow User Dismiss" },
                    { key: "requireAcknowledgement" as const, label: "Require Explicit Acknowledgement" },
                  ].map((opt) => (
                    <div
                      key={opt.key}
                      className="flex items-center justify-between rounded-lg border border-border/80 px-3.5 py-2.5"
                    >
                      <span className="text-xs font-medium text-foreground">{opt.label}</span>
                      <Switch
                        checked={Boolean(displayConfig[opt.key])}
                        onCheckedChange={(v) => {
                          setDisplayConfig((prev) => ({ ...prev, [opt.key]: v }));
                          if (opt.key === "showAsPopup") {
                            setChannels((prev) => ({ ...prev, inAppPopup: v }));
                          }
                        }}
                      />
                    </div>
                  ))}
                </div>

                {displayConfig.showAsPopup && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-xl border border-primary/20 bg-primary/5 p-4">
                    <div className="space-y-1.5">
                      <Label className="text-xs">Popup Presentation Type</Label>
                      <select
                        value={displayConfig.popupType || "standard_announcement"}
                        onChange={(e) => setDisplayConfig((p) => ({ ...p, popupType: e.target.value }))}
                        className="w-full h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
                      >
                        {POPUP_TYPE_OPTIONS.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">Popup Frequency Rule</Label>
                      <select
                        value={displayConfig.popupFrequency}
                        onChange={(e) =>
                          setDisplayConfig((p) => ({ ...p, popupFrequency: e.target.value as any }))
                        }
                        className="w-full h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
                      >
                        {POPUP_FREQUENCY_OPTIONS.map((f) => (
                          <option key={f.value} value={f.value}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    {displayConfig.popupFrequency === "custom" && (
                      <div className="space-y-1.5">
                        <Label className="text-xs">Repeat Interval (Hours)</Label>
                        <Input
                          type="number"
                          min={1}
                          max={720}
                          value={displayConfig.customFrequencyHours || 24}
                          onChange={(e) =>
                            setDisplayConfig((p) => ({
                              ...p,
                              customFrequencyHours: Math.max(1, Number(e.target.value || 24)),
                            }))
                          }
                          className="h-9 text-xs"
                        />
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* ── STEP 5: SCHEDULE & PUBLISH ── */}
          {step === 5 && (
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardHeader>
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <i className="ph-duotone ph-rocket-launch text-primary text-lg" />
                  Step 5 — Schedule, Confirmation &amp; Publish
                </CardTitle>
                <CardDescription>
                  Timestamps are stored consistently in UTC. Review the final server-resolved audience before broadcasting.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    { id: "immediate", label: "Send Immediately", desc: "Enqueues async delivery worker right away" },
                    { id: "scheduled", label: "Schedule for Later", desc: "Dispatches automatically at UTC target time" },
                    { id: "draft", label: "Save as Draft", desc: "Save for review without dispatching" },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPublishMode(m.id as any)}
                      className={`rounded-xl border p-3 text-left transition-all ${
                        publishMode === m.id
                          ? "border-primary bg-primary/10"
                          : "border-border/80 hover:bg-muted/40"
                      }`}
                    >
                      <div className="text-sm font-semibold text-foreground">{m.label}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">{m.desc}</div>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {publishMode === "scheduled" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="gn-sched">Scheduled Time (Local → stored UTC) *</Label>
                      <Input
                        id="gn-sched"
                        type="datetime-local"
                        value={scheduledAt}
                        onChange={(e) => setScheduledAt(e.target.value)}
                      />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <Label htmlFor="gn-exp">Expiry Time (Optional — stops popups/banners after)</Label>
                    <Input
                      id="gn-exp"
                      type="datetime-local"
                      value={expiresAt}
                      onChange={(e) => setExpiresAt(e.target.value)}
                    />
                  </div>
                </div>

                {/* Final Confirmation Summary */}
                <div className="rounded-xl border border-border/80 bg-muted/30 p-4 space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Final Broadcast Verification
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="text-muted-foreground block">Target Tenants</span>
                      <span className="font-bold text-sm text-foreground">{previewData.tenantCount}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Estimated Recipients</span>
                      <span className="font-bold text-sm text-foreground">{previewData.userCount}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Priority</span>
                      <Badge variant={priority === "critical" ? "destructive" : priority === "high" ? "warning" : "info"}>
                        {priority.toUpperCase()}
                      </Badge>
                    </div>
                    <div className="col-span-2 sm:col-span-3">
                      <span className="text-muted-foreground block mb-1">Selected Channels</span>
                      <div className="flex flex-wrap gap-1.5">
                        {channels.inApp && <Badge variant="soft">In-App</Badge>}
                        {channels.mobilePush && <Badge variant="soft">Mobile Push</Badge>}
                        {(channels.inAppPopup || displayConfig.showAsPopup) && <Badge variant="purple">In-App Popup</Badge>}
                        {channels.webPush && <Badge variant="soft">Web Push</Badge>}
                        {channels.email && channelHealth?.email?.configured && <Badge variant="soft">Email</Badge>}
                      </div>
                    </div>
                  </div>

                  {requiresGlobalConfirm && (
                    <Alert variant="warning" className="mt-2">
                      <i className="ph-duotone ph-warning text-lg" />
                      <AlertTitle>Global Broadcast Confirmation Required</AlertTitle>
                      <AlertDescription>
                        <label className="flex items-start gap-2 mt-1 cursor-pointer text-xs">
                          <input
                            type="checkbox"
                            checked={confirmGlobalChecked}
                            onChange={(e) => setConfirmGlobalChecked(e.target.checked)}
                            className="mt-0.5"
                          />
                          <span>
                            I confirm this notification should be queued immediately to{" "}
                            <strong>{previewData.userCount} recipient(s)</strong> across{" "}
                            <strong>{previewData.tenantCount} tenant(s)</strong>.
                          </span>
                        </label>
                      </AlertDescription>
                    </Alert>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Wizard Navigation Footer */}
          <div className="flex items-center justify-between pt-2">
            <div className="flex gap-2">
              {onCancel && (
                <Button type="button" variant="ghost" onClick={onCancel}>
                  Cancel
                </Button>
              )}
              {step > 1 && (
                <Button type="button" variant="outline" onClick={() => setStep((s) => Math.max(1, s - 1))}>
                  <i className="ph ph-arrow-left mr-1.5" />
                  Previous
                </Button>
              )}
            </div>
            <div>
              {step < 5 ? (
                <Button
                  type="button"
                  variant="primary"
                  disabled={step === 1 && !canNextStep1}
                  onClick={() => setStep((s) => Math.min(5, s + 1))}
                >
                  Next Step
                  <i className="ph ph-arrow-right ml-1.5" />
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  disabled={
                    createMut.isPending ||
                    !canNextStep1 ||
                    (publishMode === "scheduled" && !scheduledAt) ||
                    (requiresGlobalConfirm && !confirmGlobalChecked)
                  }
                  onClick={() => createMut.mutate()}
                >
                  <i className="ph-duotone ph-paper-plane-tilt mr-1.5" />
                  {createMut.isPending
                    ? "Submitting..."
                    : publishMode === "immediate"
                    ? "Queue & Publish Notification"
                    : publishMode === "scheduled"
                    ? "Schedule Notification"
                    : "Save Draft"}
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Right: Live Mobile Push + In-App Popup Preview */}
        <div className="xl:col-span-4 space-y-4">
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs sticky top-6">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <i className="ph-duotone ph-device-mobile text-primary text-base" />
                Live Multi-Channel Preview
              </CardTitle>
              <CardDescription className="text-xs">
                Real-time preview of lock-screen push &amp; in-app popup rendering.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Lock Screen Push Preview */}
              <div className="rounded-xl bg-slate-900 text-white p-3.5 space-y-2 shadow-sm">
                <div className="flex items-center justify-between text-[10px] text-slate-400">
                  <span className="font-semibold text-white/90 flex items-center gap-1.5">
                    <span className="h-4 w-4 rounded bg-primary inline-flex items-center justify-center text-[9px] font-bold">
                      M
                    </span>
                    MASTER HRMS
                  </span>
                  <span>now</span>
                </div>
                <div className="text-xs font-semibold leading-snug">
                  {title || "Notification Title"}
                </div>
                <div className="text-[11px] text-slate-300 line-clamp-2">
                  {shortDescription || message || "Your concise push preview message will appear here."}
                </div>
                {resolvedImg && (
                  <img
                    src={resolvedImg}
                    alt="Push thumbnail"
                    className="w-full h-24 object-cover rounded-lg mt-1.5"
                  />
                )}
              </div>

              {/* In-App Popup / Card Preview */}
              <div className="rounded-xl border border-border/80 bg-background p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={priority === "critical" ? "destructive" : priority === "high" ? "warning" : "info"}>
                    {category.replace(/_/g, " ")}
                  </Badge>
                  <Badge variant="secondary" className="text-[10px]">
                    {displayConfig.showAsPopup ? "Popup + Inbox" : "Inbox"}
                  </Badge>
                </div>
                {resolvedImg && (
                  <img
                    src={resolvedImg}
                    alt="Popup banner"
                    className="w-full h-28 object-cover rounded-lg border border-border/60"
                  />
                )}
                <div className="text-sm font-bold text-foreground">
                  {title || "Notification Title"}
                </div>
                <p className="text-xs text-muted-foreground whitespace-pre-line line-clamp-4">
                  {message || "Full announcement details, maintenance windows, or festive wishes appear here."}
                </p>
                <div className="flex items-center gap-2 pt-1">
                  {actionLabel && (
                    <span className="inline-flex items-center rounded-lg bg-primary px-3 py-1.5 text-[11px] font-semibold text-white">
                      {actionLabel}
                    </span>
                  )}
                  {displayConfig.requireAcknowledgement && (
                    <span className="inline-flex items-center rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      Acknowledge Required
                    </span>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
