"use client";

import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { toast } from "sonner";

const LOCALE_OPTIONS = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिन्दी" },
  { code: "ta", label: "தமிழ்" },
  { code: "te", label: "తెలుగు" },
  { code: "kn", label: "ಕನ್ನಡ" },
  { code: "mr", label: "मराठी" },
];

export default function MeVernacularWorkerHomePage() {
  const queryClient = useQueryClient();
  const [locale, setLocale] = useState("ta");

  const { data: resData, error } = useQuery<any>({
    queryKey: ["me-vernacular-home"],
    queryFn: async () => {
      const res: any = await api.get("/me/vernacular/home");
      return res?.data || res || {};
    },
    retry: false,
  });

  const addonLocked = (error as any)?.status === 403 || (error as any)?.code === "ADDON_REQUIRED";
  const dictMap = resData?.dictionary || {};
  const t = dictMap[locale] || dictMap.en || {
    greeting: "Worker Portal",
    subtitle: "Icon-first access for frontline teams",
    attendance: "Attendance",
    applyLeave: "Apply Leave",
    payslip: "Payslips",
    myShift: "My Shift",
    helpdesk: "Helpdesk",
    ewaAdvance: "Earned Wage",
    presentDays: "Days Present",
    latestNetPay: "Latest Net Pay",
  };
  const stats = resData?.stats || { presentDaysThisMonth: 0, latestNetSalary: 0 };

  useEffect(() => {
    if (resData?.preference?.preferredLocale) {
      setLocale(resData.preference.preferredLocale);
    }
  }, [resData?.preference?.preferredLocale]);

  const prefMut = useMutation({
    mutationFn: async (nextLocale: string) =>
      api.put("/me/vernacular/preference", { preferredLocale: nextLocale, iconFirstMode: true }),
    onSuccess: (_, nextLocale) => {
      setLocale(nextLocale);
      toast.success(`Language switched to ${LOCALE_OPTIONS.find((l) => l.code === nextLocale)?.label}`);
      queryClient.invalidateQueries({ queryKey: ["me-vernacular-home"] });
    },
  });

  const actionTiles = [
    { label: t.attendance, href: "/me/attendance/smart", icon: "ph-scan-smiley", accent: "bg-primary/10 text-primary border-primary/25" },
    { label: t.applyLeave, href: "/me/leave/applications", icon: "ph-calendar-blank", accent: "bg-emerald-500/10 text-emerald-700 border-emerald-500/25" },
    { label: t.payslip, href: "/me/payroll/payslips", icon: "ph-receipt", accent: "bg-sky-500/10 text-sky-700 border-sky-500/25" },
    { label: t.myShift, href: "/me/attendance/shifts", icon: "ph-clock-afternoon", accent: "bg-amber-500/10 text-amber-700 border-amber-500/25" },
    { label: t.ewaAdvance, href: "/me/payroll/ewa", icon: "ph-lightning", accent: "bg-purple-500/10 text-purple-700 border-purple-500/25" },
    { label: t.helpdesk, href: "/me/helpdesk", icon: "ph-lifebuoy", accent: "bg-rose-500/10 text-rose-700 border-rose-500/25" },
  ];

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader title={t.greeting} description={t.subtitle} />

      {addonLocked ? (
        <Alert variant="warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>The <code>vernacular-kiosk</code> add-on is not enabled for your organization yet.</span>
            <Link href="/tenant/addon"><Button size="sm" variant="primary">Open Marketplace</Button></Link>
          </div>
        </Alert>
      ) : (
        <>
          {/* 1-Tap 6-Language Switcher Bar */}
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardContent className="p-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-muted-foreground mr-2">
                <i className="ph ph-translate mr-1" />Language / भाषा / மொழி:
              </span>
              {LOCALE_OPTIONS.map((opt) => (
                <Button
                  key={opt.code}
                  size="sm"
                  variant={locale === opt.code ? "primary" : "outline"}
                  onClick={() => prefMut.mutate(opt.code)}
                >
                  {opt.label}
                </Button>
              ))}
            </CardContent>
          </Card>

          {/* Big High-Contrast Live Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">{t.presentDays}</p>
                  <p className="text-3xl font-bold text-primary mt-1">{stats.presentDaysThisMonth}</p>
                </div>
                <i className="ph ph-calendar-check text-4xl text-primary/70" />
              </CardContent>
            </Card>
            <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">{t.latestNetPay}</p>
                  <p className="text-3xl font-bold text-emerald-600 mt-1">
                    INR {Number(stats.latestNetSalary || 0).toLocaleString("en-IN")}
                  </p>
                </div>
                <Badge variant="success">{stats.latestPayslipPeriod || "Current"}</Badge>
              </CardContent>
            </Card>
          </div>

          {/* Icon-First Large-Tap Frontline Worker Grid */}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {actionTiles.map((tile) => (
              <Link key={tile.href} href={tile.href}>
                <div className={`p-6 rounded-2xl border ${tile.accent} hover:scale-[1.01] transition-transform flex flex-col items-center justify-center text-center gap-3 min-h-[148px]`}>
                  <i className={`ph ${tile.icon} text-4xl`} />
                  <span className="text-base font-bold">{tile.label}</span>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
