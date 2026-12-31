"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { toast } from "sonner";

const SEMVER_REGEX = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const SAFE_HTTP_URL_REGEX = /^https?:\/\/.+/i;

type PlatformKey = "android" | "ios" | "web";

interface PlatformVersionPolicy {
  platform: PlatformKey;
  latestVersion: string;
  minimumSupportedVersion: string;
  recommendedVersion: string;
  forceUpdate: boolean;
  deprecatedVersions: string[];
  releaseNotes: string[];
  storeUrl: string;
  androidPackageId?: string;
  updateDeadline: string | null;
  rolloutPercentage: number;
  policyUpdatedAt: string;
}

export default function SuperAppVersionsPage() {
  const qc = useQueryClient();
  const [platform, setPlatform] = React.useState<PlatformKey>("android");
  const [latestVersion, setLatestVersion] = React.useState("2.0.6");
  const [minVersion, setMinVersion] = React.useState("2.0.0");
  const [recommendedVersion, setRecommendedVersion] = React.useState("2.0.6");
  const [forceUpdate, setForceUpdate] = React.useState(false);
  const [deprecatedCsv, setDeprecatedCsv] = React.useState("");
  const [releaseNotesText, setReleaseNotesText] = React.useState("");
  const [storeUrl, setStoreUrl] = React.useState("");
  const [androidPackageId, setAndroidPackageId] = React.useState("com.masterhrms.app");
  const [updateDeadline, setUpdateDeadline] = React.useState("");
  const [rolloutPct, setRolloutPct] = React.useState(100);
  const [confirmForceUpdateOpen, setConfirmForceUpdateOpen] = React.useState(false);

  // Live Semver Test Tool
  const [testVersion, setTestVersion] = React.useState("1.9.5");
  const [testResult, setTestResult] = React.useState<any>(null);

  const policiesQuery = useQuery<Record<PlatformKey, PlatformVersionPolicy>>({
    queryKey: ["super-version-policies"],
    queryFn: async () => {
      const res = await api.get("/super/version-policy");
      return ((res as any)?.data?.policies || (res as any)?.policies || {}) as Record<
        PlatformKey,
        PlatformVersionPolicy
      >;
    },
  });

  const currentPolicy = policiesQuery.data?.[platform];

  React.useEffect(() => {
    if (!currentPolicy) return;
    setLatestVersion(currentPolicy.latestVersion || "2.0.6");
    setMinVersion(currentPolicy.minimumSupportedVersion || "2.0.0");
    setRecommendedVersion(currentPolicy.recommendedVersion || currentPolicy.latestVersion || "2.0.6");
    setForceUpdate(Boolean(currentPolicy.forceUpdate));
    setDeprecatedCsv((currentPolicy.deprecatedVersions || []).join(", "));
    setReleaseNotesText((currentPolicy.releaseNotes || []).join("\n"));
    setStoreUrl(currentPolicy.storeUrl || "");
    setAndroidPackageId(currentPolicy.androidPackageId || "com.masterhrms.app");
    setUpdateDeadline(
      currentPolicy.updateDeadline ? new Date(currentPolicy.updateDeadline).toISOString().slice(0, 16) : ""
    );
    setRolloutPct(currentPolicy.rolloutPercentage ?? 100);
    setTestResult(null);
  }, [currentPolicy]);

  const saveMut = useMutation({
    mutationFn: async () => {
      const deprecatedVersions = deprecatedCsv
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const releaseNotes = releaseNotesText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

      return api.put("/super/version-policy", {
        platform,
        latestVersion: latestVersion.trim(),
        minimumSupportedVersion: minVersion.trim(),
        recommendedVersion: recommendedVersion.trim(),
        forceUpdate,
        deprecatedVersions,
        releaseNotes,
        storeUrl: storeUrl.trim(),
        androidPackageId: platform === "android" ? androidPackageId.trim() : undefined,
        updateDeadline: updateDeadline ? new Date(updateDeadline).toISOString() : null,
        rolloutPercentage: Number.isFinite(Number(rolloutPct))
          ? Math.min(100, Math.max(0, Math.round(Number(rolloutPct))))
          : 100,
      });
    },
    onSuccess: () => {
      toast.success(`${platform.toUpperCase()} version policy & store link saved`);
      qc.invalidateQueries({ queryKey: ["super-version-policies"] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.error || err?.message || "Failed to save version policy");
    },
  });

  const validateAndSubmit = () => {
    const lv = latestVersion.trim();
    const mv = minVersion.trim();
    const rv = recommendedVersion.trim();
    const url = storeUrl.trim();
    if (!SEMVER_REGEX.test(lv) || !SEMVER_REGEX.test(mv) || !SEMVER_REGEX.test(rv)) {
      toast.error("All version fields must follow semantic versioning (e.g. 2.0.6).");
      return;
    }
    if (url && !SAFE_HTTP_URL_REGEX.test(url)) {
      toast.error("Store / update URL must begin with http:// or https://.");
      return;
    }
    const pct = Number(rolloutPct);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      toast.error("Rollout percentage must be between 0 and 100.");
      return;
    }
    const enablingForceUpdate = forceUpdate && !currentPolicy?.forceUpdate;
    if (enablingForceUpdate) {
      setConfirmForceUpdateOpen(true);
      return;
    }
    saveMut.mutate();
  };

  const runLiveTest = async () => {
    try {
      const res = await api.get("/v1/public/version-policy", {
        params: { platform, currentVersion: testVersion.trim() },
      });
      setTestResult((res as any)?.data || res);
    } catch (err: any) {
      toast.error(err?.message || "Test check failed");
    }
  };

  return (
    <div className="w-full min-w-0 space-y-6 page-enter">
      <PageHeader
        title="App Versions & Store Links"
        description="Configure Android Play Store links, iOS App Store links, Web release versions, Force Update rules, Minimum Version Blocks, and Deprecation windows."
      />

      {policiesQuery.isError && (
        <Alert variant="ghost-danger" className="flex items-center justify-between gap-4">
          <div>
            <AlertTitle className="text-xs font-bold">Failed to load version policies</AlertTitle>
            <AlertDescription className="text-xs">
              {(policiesQuery.error as any)?.message || "Could not reach /super/version-policy."}
            </AlertDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => policiesQuery.refetch()} className="min-h-11 shrink-0">
            Retry
          </Button>
        </Alert>
      )}

      {policiesQuery.isLoading && (
        <Alert variant="ghost-info">
          <AlertDescription className="text-xs">Loading live version policies...</AlertDescription>
        </Alert>
      )}

      {/* Platform Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { key: "android" as const, label: "Android (Google Play)", icon: "ph-duotone ph-android-logo" },
          { key: "ios" as const, label: "iOS (Apple App Store)", icon: "ph-duotone ph-apple-logo" },
          { key: "web" as const, label: "Web App (CMS)", icon: "ph-duotone ph-globe" },
        ].map((tab) => (
          <Button
            key={tab.key}
            size="sm"
            variant={platform === tab.key ? "primary" : "outline"}
            onClick={() => setPlatform(tab.key)}
          >
            <i className={`${tab.icon} mr-1.5 text-base`} />
            {tab.label}
          </Button>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Policy Form */}
        <Card className="xl:col-span-8 border border-border/80 rounded-xl bg-card shadow-xs">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base font-semibold capitalize">
                  {platform} Version Policy &amp; Store Configuration
                </CardTitle>
                <CardDescription className="text-xs">
                  Evaluated live by all clients using strict semantic versioning (`major.minor.patch`).
                </CardDescription>
              </div>
              {currentPolicy?.policyUpdatedAt && (
                <Badge variant="soft" className="text-[10px]">
                  Updated {new Date(currentPolicy.policyUpdatedAt).toLocaleString()}
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="ver-latest" className="text-xs">Latest Version (Semver) *</Label>
                <Input
                  id="ver-latest"
                  value={latestVersion}
                  onChange={(e) => setLatestVersion(e.target.value)}
                  placeholder="2.0.6"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ver-min" className="text-xs">Minimum Supported Version *</Label>
                <Input
                  id="ver-min"
                  value={minVersion}
                  onChange={(e) => setMinVersion(e.target.value)}
                  placeholder="2.0.0"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ver-rec" className="text-xs">Recommended Version *</Label>
                <Input
                  id="ver-rec"
                  value={recommendedVersion}
                  onChange={(e) => setRecommendedVersion(e.target.value)}
                  placeholder="2.0.6"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="ver-store" className="text-xs">
                  {platform === "android"
                    ? "Google Play Store URL *"
                    : platform === "ios"
                    ? "Apple App Store URL *"
                    : "Web Changelog / Update URL *"}
                </Label>
                <Input
                  id="ver-store"
                  value={storeUrl}
                  onChange={(e) => setStoreUrl(e.target.value)}
                  placeholder={
                    platform === "android"
                      ? "https://play.google.com/store/apps/details?id=com.masterhrms.app"
                      : platform === "ios"
                      ? "https://apps.apple.com/app/master-hrms/id6740000000"
                      : "https://www.masterhrms.com/changelog"
                  }
                />
              </div>

              {platform === "android" && (
                <div className="space-y-1.5">
                  <Label htmlFor="ver-pkg" className="text-xs">Android Package ID (for market:// deep link)</Label>
                  <Input
                    id="ver-pkg"
                    value={androidPackageId}
                    onChange={(e) => setAndroidPackageId(e.target.value)}
                    placeholder="com.masterhrms.app"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="ver-rollout" className="text-xs">Rollout Percentage (0–100%)</Label>
                <Input
                  id="ver-rollout"
                  type="number"
                  min={0}
                  max={100}
                  value={rolloutPct}
                  onChange={(e) => {
                    const parsed = Number(e.target.value);
                    setRolloutPct(Number.isFinite(parsed) ? parsed : 0);
                  }}
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5">
              <div>
                <div className="text-xs font-semibold text-foreground">Force Update Enabled</div>
                <div className="text-[11px] text-muted-foreground">
                  When ON, any {platform.toUpperCase()} client running below <strong>v{latestVersion}</strong> is blocked until updated.
                </div>
              </div>
              <Switch checked={forceUpdate} onCheckedChange={setForceUpdate} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="ver-dep" className="text-xs">Deprecated Versions (comma-separated semvers)</Label>
                <Input
                  id="ver-dep"
                  value={deprecatedCsv}
                  onChange={(e) => setDeprecatedCsv(e.target.value)}
                  placeholder="1.0.0, 1.1.0, 1.2.0"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ver-deadline" className="text-xs">Deprecation Hard Deadline (Optional UTC)</Label>
                <Input
                  id="ver-deadline"
                  type="datetime-local"
                  value={updateDeadline}
                  onChange={(e) => setUpdateDeadline(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ver-notes" className="text-xs">Release Notes (one bullet per line)</Label>
              <Textarea
                id="ver-notes"
                rows={4}
                value={releaseNotesText}
                onChange={(e) => setReleaseNotesText(e.target.value)}
                placeholder="One release highlight per line..."
              />
            </div>

            <div className="flex justify-end pt-2">
              <Button variant="primary" size="sm" disabled={saveMut.isPending} onClick={validateAndSubmit} className="min-h-11">
                <i className="ph-duotone ph-floppy-disk mr-1.5" />
                {saveMut.isPending ? "Saving..." : `Save ${platform.toUpperCase()} Policy`}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Right: Rule Summary & Live Semver Simulator */}
        <div className="xl:col-span-4 space-y-4">
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Condition Precedence Rules</CardTitle>
              <CardDescription className="text-xs">
                Evaluated in strict order on every app launch and web refresh.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <div className="rounded-lg border border-rose-500/30 bg-rose-500/5 p-2.5">
                <strong className="text-rose-600">1. Minimum Version Block (Hard Block)</strong>
                <p className="text-muted-foreground mt-0.5">
                  Triggered automatically whenever installed version &lt; <code>minimumSupportedVersion</code>.
                </p>
              </div>
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5">
                <strong className="text-amber-600">2. Force Update (Hard Block)</strong>
                <p className="text-muted-foreground mt-0.5">
                  Triggered when Force Update is ON and installed version &lt; <code>latestVersion</code>.
                </p>
              </div>
              <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-2.5">
                <strong className="text-sky-600">3. Version Deprecated (Warning → Block after Deadline)</strong>
                <p className="text-muted-foreground mt-0.5">
                  Shows warning banner for listed deprecated versions; blocks after <code>updateDeadline</code> passes.
                </p>
              </div>
              <div className="rounded-lg border border-border/80 bg-muted/30 p-2.5">
                <strong>4. Optional Update / Latest</strong>
                <p className="text-muted-foreground mt-0.5">
                  Dismissible update banner when below <code>recommendedVersion</code> or <code>latestVersion</code>.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Live Semver Policy Tester</CardTitle>
              <CardDescription className="text-xs">
                Simulate any installed {platform.toUpperCase()} version against the saved server policy.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Input
                  value={testVersion}
                  onChange={(e) => setTestVersion(e.target.value)}
                  placeholder="e.g., 1.9.5"
                  className="h-9 text-xs"
                />
                <Button size="sm" variant="outline" onClick={() => void runLiveTest()}>
                  Test
                </Button>
              </div>
              {testResult && (
                <Alert variant={testResult.blocking ? "ghost-danger" : "ghost-info"}>
                  <AlertTitle className="text-xs font-bold uppercase">
                    {testResult.decision} {testResult.blocking ? "(BLOCKING)" : "(NON-BLOCKING)"}
                  </AlertTitle>
                  <AlertDescription className="text-xs mt-1">{testResult.message}</AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmationDialog
        open={confirmForceUpdateOpen}
        onOpenChange={(open) => {
          if (!open && !saveMut.isPending) setConfirmForceUpdateOpen(false);
        }}
        variant="destructive"
        title={`Enable Force Update for ${platform.toUpperCase()}?`}
        description={
          <>
            Enabling Force Update immediately blocks all <strong className="text-foreground">{platform.toUpperCase()}</strong> clients running below{" "}
            <strong className="text-foreground">v{latestVersion.trim()}</strong> from accessing MasterHRMS until they update.
          </>
        }
        confirmLabel={saveMut.isPending ? "Saving..." : "Confirm Force Update"}
        isLoading={saveMut.isPending}
        onConfirm={() => {
          saveMut.mutate(undefined, {
            onSettled: () => setConfirmForceUpdateOpen(false),
          });
        }}
      />
    </div>
  );
}
