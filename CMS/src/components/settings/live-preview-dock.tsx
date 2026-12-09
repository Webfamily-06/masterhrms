import React, { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Bell, Mail, FileText, Globe, Palette, Sparkles, Building2, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface LivePreviewDockProps {
  appName: string;
  primaryColor: string;
  logoLightUrl?: string;
  logoDarkUrl?: string;
  footerText?: string;
  sidebarStyle?: string;
  navbarStyle?: string;
  layoutMode?: string;
  themeMode?: string;
  // Locale / Currency props
  currencyCode?: string;
  dateFormat?: string;
  timezone?: string;
  // Invoicing props
  companyLegalName?: string;
  companyAddress?: string;
  companyGstin?: string;
  invoicePrefix?: string;
  bankDetails?: string;
  className?: string;
}

export function LivePreviewDock({
  appName = "Master HRMS",
  primaryColor = "#2563EB",
  logoLightUrl = "/logo.webp",
  logoDarkUrl = "/white-logo.webp",
  footerText = "© 2026 Webfamily Tech Solutions. All rights reserved.",
  sidebarStyle = "plain",
  navbarStyle = "default",
  layoutMode = "full-width",
  themeMode = "light",
  currencyCode = "INR",
  dateFormat = "DD-MM-YYYY",
  timezone = "Asia/Kolkata",
  companyLegalName,
  companyAddress,
  companyGstin,
  invoicePrefix = "INV-2026-",
  bankDetails,
  className,
}: LivePreviewDockProps) {
  const [activeTab, setActiveTab] = useState<"branding" | "locale" | "invoice" | "email">("branding");

  // Format currency sample
  const formatCurrencySample = (amount: number, code: string) => {
    try {
      return new Intl.NumberFormat(code === "INR" ? "en-IN" : "en-US", {
        style: "currency",
        currency: code,
      }).format(amount);
    } catch {
      return `${code} ${amount.toFixed(2)}`;
    }
  };

  return (
    <Card className={cn("border border-border/80 shadow-xs bg-card/90 backdrop-blur-md overflow-hidden sticky top-20", className)}>
      <div className="px-3.5 py-2.5 border-b border-border/60 bg-muted/30 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Sparkles className="size-3.5 text-primary shrink-0" />
          <span className="text-xs font-semibold text-foreground truncate">Live Preview</span>
        </div>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 whitespace-nowrap shrink-0">
          Preview
        </span>
      </div>

      <div className="p-3">
        <Tabs sidebarMenu={false} value={activeTab} onValueChange={(v: any) => setActiveTab(v)} className="w-full">
          <TabsList className="grid grid-cols-2 gap-1 h-auto bg-muted/60 p-1 w-full">
            <TabsTrigger value="branding" className="text-[11px] h-7 gap-1.5 px-2 min-w-0">
              <Palette className="size-3 shrink-0" />
              <span>Brand</span>
            </TabsTrigger>
            <TabsTrigger value="locale" className="text-[11px] h-7 gap-1.5 px-2 min-w-0">
              <Globe className="size-3 shrink-0" />
              <span>Locale</span>
            </TabsTrigger>
            <TabsTrigger value="invoice" className="text-[11px] h-7 gap-1.5 px-2 min-w-0">
              <FileText className="size-3 shrink-0" />
              <span>Invoice</span>
            </TabsTrigger>
            <TabsTrigger value="email" className="text-[11px] h-7 gap-1.5 px-2 min-w-0">
              <Mail className="size-3 shrink-0" />
              <span>Email</span>
            </TabsTrigger>
          </TabsList>

          {/* ─── 1. BRANDING PREVIEW ─────────────────────────────────── */}
          <TabsContent value="branding" className="space-y-3.5 pt-3 mt-0 min-w-0">
            {/* Light Mode Header */}
            <div className="space-y-1 min-w-0">
              <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground font-medium">
                <span className="truncate">Portal Shell (Light)</span>
                <span className="uppercase font-mono shrink-0">White</span>
              </div>
              <div className="rounded-xl border bg-white text-slate-900 p-2 shadow-xs overflow-hidden">
                <div className="flex items-center justify-between gap-1.5 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                    {logoLightUrl ? (
                      <img src={logoLightUrl} alt={appName} className="h-4 max-w-[58px] object-contain shrink-0" />
                    ) : (
                      <div
                        className="size-4 rounded flex items-center justify-center text-white text-[9px] font-bold shrink-0"
                        style={{ backgroundColor: primaryColor }}
                      >
                        {appName.slice(0, 1)}
                      </div>
                    )}
                    <span className="text-[11px] font-bold text-slate-800 truncate min-w-0">
                      {appName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className="px-1.5 py-0.5 rounded text-[9px] font-semibold text-white shadow-xs whitespace-nowrap"
                      style={{ backgroundColor: primaryColor }}
                    >
                      Dash
                    </span>
                    <div className="size-4 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 shrink-0">
                      <Bell className="size-2.5" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Dark Mode Header */}
            <div className="space-y-1 min-w-0">
              <div className="flex items-center justify-between gap-2 text-[10px] text-muted-foreground font-medium">
                <span className="truncate">Portal Shell (Dark)</span>
                <span className="uppercase font-mono shrink-0">Slate-950</span>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950 text-slate-100 p-2 shadow-xs overflow-hidden">
                <div className="flex items-center justify-between gap-1.5 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
                    {logoDarkUrl ? (
                      <img src={logoDarkUrl} alt={appName} className="h-4 max-w-[58px] object-contain shrink-0" />
                    ) : (
                      <div
                        className="size-4 rounded flex items-center justify-center text-white text-[9px] font-bold shrink-0"
                        style={{ backgroundColor: primaryColor }}
                      >
                        {appName.slice(0, 1)}
                      </div>
                    )}
                    <span className="text-[11px] font-bold text-slate-200 truncate min-w-0">
                      {appName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className="px-1.5 py-0.5 rounded text-[9px] font-semibold text-white shadow-xs whitespace-nowrap"
                      style={{ backgroundColor: primaryColor }}
                    >
                      Dash
                    </span>
                    <div className="size-4 rounded-full bg-slate-900 flex items-center justify-center text-slate-400 shrink-0">
                      <Bell className="size-2.5" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Active Appearance Badges & Mini Shell Preview */}
            <div className="rounded-xl border border-border/70 bg-muted/20 p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1 text-[10px]">
                <span className="font-semibold text-foreground">Active Shell</span>
                <div className="flex flex-wrap items-center gap-1">
                  <span className="px-1.5 py-0.5 rounded bg-background border text-muted-foreground capitalize">{themeMode}</span>
                  <span className="px-1.5 py-0.5 rounded bg-background border text-muted-foreground capitalize">{navbarStyle} nav</span>
                  <span className="px-1.5 py-0.5 rounded bg-background border text-muted-foreground capitalize">{sidebarStyle} side</span>
                  <span className="px-1.5 py-0.5 rounded bg-background border text-muted-foreground">{layoutMode}</span>
                </div>
              </div>
              <div className="rounded-lg border border-border/70 overflow-hidden bg-background">
                <div
                  className={cn(
                    "h-5 px-2 flex items-center justify-between border-b text-[9px] font-semibold",
                    navbarStyle === "dark" && "bg-slate-900 text-white border-slate-800",
                    navbarStyle === "solid" && "bg-card text-foreground border-border",
                    navbarStyle === "default" && "bg-background/90 text-foreground border-border/60"
                  )}
                  style={navbarStyle === "colored" ? { backgroundColor: primaryColor, color: "#ffffff" } : undefined}
                >
                  <span className="truncate">{appName}</span>
                  <span className="opacity-75">Navbar</span>
                </div>
                <div className="flex h-12">
                  {layoutMode !== "hidden" && (
                    <div
                      className={cn(
                        "border-r border-border/60 p-1.5 space-y-1 shrink-0",
                        layoutMode === "mini" || layoutMode === "hoverview" ? "w-6" : "w-14",
                        sidebarStyle === "plain" && "bg-card"
                      )}
                      style={
                        sidebarStyle === "colored"
                          ? { backgroundColor: primaryColor }
                          : sidebarStyle === "gradient"
                          ? { background: `linear-gradient(180deg, #0f172a 0%, ${primaryColor} 100%)` }
                          : undefined
                      }
                    >
                      <div className="h-1.5 rounded bg-white/40" style={sidebarStyle === "plain" ? { backgroundColor: `${primaryColor}44` } : undefined} />
                      <div className="h-1.5 rounded bg-muted/80" style={sidebarStyle !== "plain" ? { backgroundColor: "rgba(255,255,255,0.22)" } : undefined} />
                    </div>
                  )}
                  <div className="flex-1 p-1.5 space-y-1">
                    <div className="h-2 rounded bg-muted/70 w-2/3" />
                    <div className="flex gap-1 pt-0.5">
                      <div className="h-3.5 w-10 rounded" style={{ backgroundColor: primaryColor }} />
                      <div className="h-3.5 w-8 rounded bg-muted" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Accent Buttons */}
            <div className="pt-1 flex items-center gap-2">
              <button
                type="button"
                className="flex-1 py-1.5 px-3 rounded-lg text-xs font-medium text-white shadow-xs transition-opacity hover:opacity-90"
                style={{ backgroundColor: primaryColor }}
              >
                Primary Button
              </button>
              <div
                className="size-7 rounded-lg border flex items-center justify-center font-mono text-xs font-bold text-white"
                style={{ backgroundColor: primaryColor }}
              >
                A
              </div>
            </div>
          </TabsContent>

          {/* ─── 2. LOCALE & CURRENCY PREVIEW ────────────────────────── */}
          <TabsContent value="locale" className="space-y-3 pt-3 mt-0">
            <div className="rounded-xl border border-border/80 bg-muted/30 p-3 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Currency Formatting:</span>
                <span className="font-mono font-bold text-foreground">
                  {formatCurrencySample(125000.5, currencyCode)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Small Denomination:</span>
                <span className="font-mono font-semibold text-foreground">
                  {formatCurrencySample(499, currencyCode)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Date Format Display:</span>
                <span className="font-mono text-foreground font-medium">
                  {dateFormat === "YYYY-MM-DD"
                    ? "2026-10-12"
                    : dateFormat === "MM/DD/YYYY"
                    ? "10/12/2026"
                    : "12-10-2026"}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Active Timezone:</span>
                <span className="font-mono text-[11px] text-muted-foreground">{timezone}</span>
              </div>
            </div>
          </TabsContent>

          {/* ─── 3. INVOICE PREVIEW ──────────────────────────────────── */}
          <TabsContent value="invoice" className="space-y-2 pt-3 mt-0">
            <div className="rounded-xl border border-border/80 bg-background p-3 shadow-xs space-y-2.5">
              <div className="flex items-start justify-between border-b pb-2">
                <div>
                  <h4 className="text-xs font-bold text-foreground">
                    {companyLegalName || appName}
                  </h4>
                  <p className="text-[10px] text-muted-foreground max-w-[140px] truncate">
                    {companyAddress || "Tower 4, FinTech Park, Mumbai"}
                  </p>
                  {companyGstin && (
                    <p className="text-[10px] font-mono text-muted-foreground">
                      GSTIN: {companyGstin}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <span
                    className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded text-white"
                    style={{ backgroundColor: primaryColor }}
                  >
                    TAX INVOICE
                  </span>
                  <p className="text-[10px] font-mono text-muted-foreground mt-1">
                    {invoicePrefix}0042
                  </p>
                </div>
              </div>

              <div className="space-y-1 text-[11px]">
                <div className="flex justify-between text-muted-foreground">
                  <span>Sovereign HRMS (100 seats)</span>
                  <span className="font-mono">{formatCurrencySample(12000, currencyCode)}</span>
                </div>
                <div className="flex justify-between text-muted-foreground">
                  <span>Integrated GST (18%)</span>
                  <span className="font-mono">{formatCurrencySample(2160, currencyCode)}</span>
                </div>
                <div className="flex justify-between font-bold border-t pt-1 text-foreground">
                  <span>Total Payable:</span>
                  <span className="font-mono">{formatCurrencySample(14160, currencyCode)}</span>
                </div>
              </div>

              {bankDetails && (
                <div className="pt-1 border-t text-[10px] text-muted-foreground font-mono">
                  <span className="font-semibold text-foreground">Wire Instructions:</span> {bankDetails}
                </div>
              )}
            </div>
          </TabsContent>

          {/* ─── 4. EMAIL NOTIFICATION PREVIEW ───────────────────────── */}
          <TabsContent value="email" className="space-y-2 pt-3 mt-0">
            <div className="rounded-xl border border-border/80 bg-background overflow-hidden shadow-xs">
              <div
                className="p-3 text-white flex items-center justify-between"
                style={{ backgroundColor: primaryColor }}
              >
                <span className="text-xs font-bold">{appName}</span>
                <Mail className="size-3.5" />
              </div>
              <div className="p-3 space-y-2 text-xs">
                <p className="font-semibold text-foreground">Welcome to your workspace!</p>
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Your administrator has provisioned an account for you on {appName}.
                </p>
                <div className="pt-1">
                  <span
                    className="inline-block px-3 py-1 rounded-md text-[11px] font-medium text-white shadow-xs"
                    style={{ backgroundColor: primaryColor }}
                  >
                    Confirm Email & Sign In
                  </span>
                </div>
              </div>
              <div className="p-2 border-t bg-muted/30 text-[10px] text-center text-muted-foreground">
                {footerText}
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </Card>
  );
}
