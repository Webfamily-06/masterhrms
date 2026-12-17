'use client';
import { createFileRoute, Link } from "@/src/lib/router-compat";
import { usePermissions } from "@/lib/permissions";
import {
  Users, ShoppingCart, Package, Compass, Landmark, Kanban,
  HelpCircle, FileSpreadsheet, BarChart3, ShieldCheck, ArrowRight,
  Lock, CheckCircle2, Loader2
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BreadcrumbNav } from "@/components/ui/breadcrumb-nav";

const ICON_MAP: Record<string, any> = {
  Users,
  ShoppingCart,
  Package,
  Compass,
  Landmark,
  Kanban,
  HelpCircle,
  FileSpreadsheet,
  BarChart3,
};

const TONE_MAP: Record<string, { bg: string; border: string; text: string }> = {
  hrm: { bg: "bg-blue-500/10", border: "border-blue-500/25", text: "text-blue-600 dark:text-blue-400" },
  pos: { bg: "bg-emerald-500/10", border: "border-emerald-500/25", text: "text-emerald-600 dark:text-emerald-400" },
  inventory: { bg: "bg-amber-500/10", border: "border-amber-500/25", text: "text-amber-600 dark:text-amber-400" },
  crm: { bg: "bg-purple-500/10", border: "border-purple-500/25", text: "text-purple-600 dark:text-purple-400" },
  finance: { bg: "bg-rose-500/10", border: "border-rose-500/25", text: "text-rose-600 dark:text-rose-400" },
  project: { bg: "bg-cyan-500/10", border: "border-cyan-500/25", text: "text-cyan-600 dark:text-cyan-400" },
  support: { bg: "bg-orange-500/10", border: "border-orange-500/25", text: "text-orange-600 dark:text-orange-400" },
  procurement: { bg: "bg-lime-500/10", border: "border-lime-500/25", text: "text-lime-600 dark:text-lime-400" },
  analytics: { bg: "bg-indigo-500/10", border: "border-indigo-500/25", text: "text-indigo-600 dark:text-indigo-400" },
};

function WorkspacePage() {
  const {
    profile,
    workspaceRole,
    allowedModules,
    loading,
    isWorkspaceAdmin,
    isSuperAdmin,
  } = usePermissions();

  if (loading) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground font-medium">
          Loading workspace permissions &amp; authorized modules...
        </p>
      </div>
    );
  }

  return (
    <div className="w-full min-w-0 space-y-8">
      {/* Header Banner */}
      <div className="rounded-[20px] p-6 bg-card text-foreground border border-border">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            {workspaceRole && (
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-xs">
                  Role: {workspaceRole.name}
                </Badge>
              </div>
            )}

            <BreadcrumbNav />

            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              Welcome back, {profile?.full_name || "Team Member"}
            </h1>
            <p className="text-sm md:text-base text-muted-foreground max-w-2xl">
              Your role-governed ERP workspace. All module dashboards and action capabilities are synchronized with your assigned permissions.
            </p>
          </div>

          {(isWorkspaceAdmin || isSuperAdmin) && (
            <div className="flex items-center gap-3 shrink-0">
              <Button
                asChild
                className="bg-primary hover:bg-primary/90 text-primary-foreground"
              >
                <Link to="/settings" search={{ tab: "workspace" } as any}>
                  <ShieldCheck className="w-4 h-4 mr-2" />
                  <span>Manage Roles &amp; Permissions</span>
                </Link>
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Modules Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-foreground tracking-tight">
              Authorized ERP Dashboards
            </h2>
            <p className="text-xs md:text-sm text-muted-foreground">
              Showing {allowedModules.length} permitted module{allowedModules.length === 1 ? "" : "s"} assigned to your role
            </p>
          </div>

          <Badge variant="secondary" className="px-3 py-1 font-mono text-xs">
            {allowedModules.length} Module{allowedModules.length === 1 ? "" : "s"}
          </Badge>
        </div>

        {allowedModules.length === 0 ? (
          <Card className="border-dashed p-10 text-center rounded-[20px]">
            <div className="w-12 h-12 rounded-lg bg-amber-500/10 text-amber-500 mx-auto flex items-center justify-center mb-3">
              <Lock className="w-6 h-6" />
            </div>
            <h3 className="text-base font-semibold text-foreground">
              No Modules Permitted
            </h3>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto mt-1">
              Your current role does not have permission to access any ERP module dashboards. Please request role permissions from your Workspace Administrator.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {allowedModules.map((mod) => {
              const Icon = ICON_MAP[mod.iconName] || Users;
              const style = TONE_MAP[mod.key] || TONE_MAP.hrm;

              return (
                <Link
                  key={mod.key}
                  to={mod.route as any}
                  className="group block focus:outline-none"
                >
                  <Card className="h-full transition-colors duration-150 hover:border-primary/50 cursor-pointer overflow-hidden rounded-[20px] border border-border bg-card">
                    <CardHeader className="p-3 pb-2">
                      <div className="flex items-start justify-between">
                        <div className={`w-10 h-10 rounded-lg ${style.bg} border ${style.border} flex items-center justify-center ${style.text}`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground group-hover:text-foreground">
                          <ArrowRight className="w-4 h-4" />
                        </span>
                      </div>
                      <CardTitle className="text-base font-bold text-foreground mt-2.5 group-hover:text-primary transition-colors">
                        {mod.name}
                      </CardTitle>
                      <CardDescription className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                        {mod.description}
                      </CardDescription>
                    </CardHeader>

                    <CardContent className="p-3 pt-0">
                      <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground pt-2.5 border-t border-border/60">
                        <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Authorized</span>
                        </span>
                        <code className="text-[10px] font-mono opacity-60">
                          {mod.route}
                        </code>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default WorkspacePage;
