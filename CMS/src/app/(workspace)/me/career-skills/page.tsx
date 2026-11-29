"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Link } from "@/src/lib/router-compat";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";

export default function MeCareerSkillsPage() {
  const { data: resData, isLoading, error } = useQuery<any>({
    queryKey: ["me-career-skills"],
    queryFn: async () => {
      const res: any = await api.get("/me/career-skills/my-profile");
      return res?.data || res || {};
    },
    retry: false,
  });

  const addonLocked = (error as any)?.status === 403 || (error as any)?.code === "ADDON_REQUIRED";
  const assessments: any[] = Array.isArray(resData?.assessments) ? resData.assessments : [];
  const nominations: any[] = Array.isArray(resData?.nominations) ? resData.nominations : [];

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-7xl mx-auto">
      <PageHeader
        title="My Skills & Career Readiness"
        description="Track your assessed competencies, targeted upskilling gaps, and leadership succession growth pathways."
        actions={
          <Link href="/me/training/programs">
            <Button size="sm" variant="outline"><i className="ph ph-graduation-cap mr-1.5" />Browse LMS Courses</Button>
          </Link>
        }
      />

      {addonLocked ? (
        <Alert variant="warning">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>The <code>succession-skills</code> add-on is not enabled for your organization yet.</span>
            <Link href="/tenant/addon"><Button size="sm" variant="primary">Open Marketplace</Button></Link>
          </div>
        </Alert>
      ) : isLoading ? (
        <Card className="border border-border/80 rounded-xl bg-card shadow-xs"><CardContent className="p-8 text-center text-muted-foreground text-sm">Loading career profile...</CardContent></Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader><CardTitle className="text-base font-semibold">My Assessed Skills</CardTitle></CardHeader>
            <CardContent className="space-y-2.5">
              {assessments.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4 text-center">No skill assessments recorded yet.</p>
              ) : (
                assessments.map((a) => (
                  <div key={a.id} className="p-3 rounded-lg border border-border/80 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-foreground">{a.skill?.name}</p>
                      <p className="text-muted-foreground">Level {a.currentLevel} of {a.targetLevel}</p>
                    </div>
                    <Badge variant={a.gapInfo?.gap === 0 ? "success" : "info"}>
                      {a.gapInfo?.gap === 0 ? "Target Met" : `Upskill +${a.gapInfo?.gap}`}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="border border-border/80 rounded-xl bg-card shadow-xs">
            <CardHeader><CardTitle className="text-base font-semibold">Succession Career Pathways</CardTitle></CardHeader>
            <CardContent className="space-y-2.5">
              {nominations.length === 0 ? (
                <p className="text-xs text-muted-foreground py-4 text-center">No active leadership succession tracks assigned yet.</p>
              ) : (
                nominations.map((n) => (
                  <div key={n.id} className="p-3.5 rounded-lg border border-primary/25 bg-primary/5 space-y-1 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="font-semibold text-foreground">{n.criticalRole?.roleTitle}</span>
                      <Badge variant="success">{String(n.readinessHorizon).replace(/_/g, " ")}</Badge>
                    </div>
                    {n.developmentPlanNotes && <p className="text-muted-foreground">{n.developmentPlanNotes}</p>}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
